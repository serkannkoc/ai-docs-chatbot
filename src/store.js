// Tiny vector store: chunks + embeddings kept in memory and saved to data/index.json.
// Good enough for a few hundred pages; swap for pgvector / Qdrant for bigger projects.

import fs from 'node:fs';
import path from 'node:path';

const FILE = path.resolve('data/index.json');
let chunks = []; // { id, source, text, vector }

export function load() {
  if (fs.existsSync(FILE)) chunks = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  return chunks.length;
}

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(chunks));
}

export function removeSource(source) {
  chunks = chunks.filter((c) => c.source !== source);
}

export function add(items) {
  for (const it of items) chunks.push({ id: `${it.source}#${chunks.length}`, ...it });
  save();
}

export function sources() {
  const counts = {};
  for (const c of chunks) counts[c.source] = (counts[c.source] || 0) + 1;
  return Object.entries(counts).map(([source, count]) => ({ source, chunks: count }));
}

export function clear() {
  chunks = [];
  save();
}

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

export function search(vector, k = 4) {
  return chunks
    .map((c) => ({ ...c, score: cosine(vector, c.vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

export const size = () => chunks.length;
