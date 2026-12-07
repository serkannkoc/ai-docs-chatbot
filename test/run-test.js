// End-to-end test without any API key: starts a fake OpenAI-compatible server,
// runs the chatbot against it, uploads the demo FAQ and asks a question.
// Usage: npm test

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const MOCK_PORT = 4555;
const APP_PORT = 4556;

// Bag-of-words hashing "embedding" so similar texts get similar vectors.
function fakeEmbed(text) {
  const v = new Array(256).fill(0);
  for (const w of text.toLowerCase().match(/[a-zçğıöşü0-9]+/g) || []) {
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    v[h % 256] += 1;
  }
  return v;
}

const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const json = JSON.parse(body || '{}');
    res.setHeader('Content-Type', 'application/json');
    if (req.url.endsWith('/embeddings')) {
      const input = Array.isArray(json.input) ? json.input : [json.input];
      return res.end(JSON.stringify({ data: input.map((t, i) => ({ index: i, embedding: fakeEmbed(t) })) }));
    }
    if (req.url.endsWith('/chat/completions')) {
      const sys = json.messages[0].content;
      const ctx = sys.split('CONTEXT:\n')[1] || '';
      return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: `MOCK ANSWER based on: ${ctx.slice(0, 200)}` } }] }));
    }
    res.statusCode = 404;
    res.end('{}');
  });
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (cond, msg) => { if (!cond) { throw new Error('FAIL: ' + msg); } console.log('  ok -', msg); };

await new Promise((r) => mock.listen(MOCK_PORT, r));

// isolated data dir so the test never touches the real index
const tmp = fs.mkdtempSync(path.join(process.cwd(), '.test-'));
fs.cpSync(path.resolve('public'), path.join(tmp, 'public'), { recursive: true });

const app = spawn(process.execPath, [path.resolve('src/server.js')], {
  cwd: tmp,
  env: { ...process.env, PROVIDER: 'gemini', GEMINI_API_KEY: 'test', LLM_BASE_URL: `http://localhost:${MOCK_PORT}`, PORT: String(APP_PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
app.stderr.on('data', (d) => process.stderr.write(d));

let ok = false;
try {
  for (let i = 0; i < 40; i++) {
    try { await fetch(`http://localhost:${APP_PORT}/api/info`); break; } catch { await sleep(150); }
  }
  const base = `http://localhost:${APP_PORT}`;
  console.log('Running chatbot e2e test');

  const info = await (await fetch(`${base}/api/info`)).json();
  assert(info.provider === 'gemini', 'server reports provider');

  const empty = await (await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'hi' }) })).json();
  assert(/No documents/.test(empty.answer), 'empty knowledge base is handled');

  const fd = new FormData();
  const buf = fs.readFileSync(path.resolve('docs/demo-coffee-faq.md'));
  fd.append('files', new Blob([buf]), 'demo-coffee-faq.md');
  const up = await (await fetch(`${base}/api/upload`, { method: 'POST', body: fd })).json();
  assert(up.ok && up.results[0].chunks > 0, `file indexed into ${up.results?.[0]?.chunks} chunks`);

  const r = await (await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'What is the minimum order for delivery?' }) })).json();
  assert(r.sources.includes('demo-coffee-faq.md'), 'answer cites the uploaded document');
  assert(/delivery|Delivery/.test(r.answer), 'retrieved context is about delivery');

  const bad = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
  assert(bad.status === 400, 'missing message returns 400');

  assert(fs.existsSync(path.join(tmp, 'data/index.json')), 'index persisted to data/index.json');
  ok = true;
  console.log('All tests passed');
} finally {
  app.kill();
  mock.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exitCode = ok ? 0 : 1;
}
