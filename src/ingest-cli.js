// Index every PDF/TXT/MD file in a folder (default: ./docs)
// Usage: npm run ingest            -> indexes ./docs
//        npm run ingest -- ./mydir -> indexes ./mydir

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { ingestFile } from './ingest.js';
import * as store from './store.js';

const dir = path.resolve(process.argv[2] || 'docs');
store.load();

const files = fs.readdirSync(dir).filter((f) => /\.(pdf|txt|md)$/i.test(f));
if (!files.length) {
  console.log(`No PDF/TXT/MD files found in ${dir}`);
  process.exit(0);
}

for (const f of files) {
  process.stdout.write(`Indexing ${f} ... `);
  const n = await ingestFile(fs.readFileSync(path.join(dir, f)), f);
  console.log(`${n} chunks`);
}
console.log(`Done. Knowledge base now has ${store.size()} chunks.`);
