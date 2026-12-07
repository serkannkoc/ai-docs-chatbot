// Turns files (PDF, TXT, MD) into overlapping text chunks and stores their embeddings.

import { extractText as pdfText, getDocumentProxy } from 'unpdf';
import { embed } from './llm.js';
import * as store from './store.js';

export async function extractText(buffer, filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) {
    const doc = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await pdfText(doc, { mergePages: true });
    return text;
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return buffer.toString('utf8');
  throw new Error('Only PDF, TXT and MD files are supported');
}

// ~800 characters per chunk with 150 overlap, split on paragraph/sentence boundaries when possible.
export function chunkText(text, size = 800, overlap = 150) {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const out = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const cut = Math.max(window.lastIndexOf('\n\n'), window.lastIndexOf('. '));
      if (cut > size * 0.5) end = start + cut + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) out.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return out;
}

export async function ingestFile(buffer, filename) {
  const text = await extractText(buffer, filename);
  const pieces = chunkText(text);
  if (!pieces.length) throw new Error(`No readable text found in ${filename}`);
  const vectors = await embed(pieces);
  store.removeSource(filename); // re-uploading a file replaces it
  store.add(pieces.map((t, i) => ({ source: filename, text: t, vector: vectors[i] })));
  return pieces.length;
}
