import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { getConfig } from './llm.js';
import { ingestFile } from './ingest.js';
import { answer } from './rag.js';
import * as store from './store.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.resolve('public')));

// Optional: protect upload/clear with ADMIN_TOKEN so visitors can chat but not change the knowledge base.
function requireAdmin(req, res, next) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || req.get('x-admin-token') === token) return next();
  res.status(401).json({ error: 'Unauthorized' });
}

app.get('/api/info', (req, res) => {
  const cfg = getConfig();
  res.json({
    bot: process.env.BOT_NAME || 'Support Assistant',
    business: process.env.BUSINESS_NAME || '',
    provider: cfg.name,
    model: cfg.chatModel,
    documents: store.sources(),
  });
});

app.post('/api/upload', requireAdmin, upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files?.length) return res.status(400).json({ error: 'No files uploaded' });
    const results = [];
    for (const f of req.files) {
      const chunks = await ingestFile(f.buffer, f.originalname);
      results.push({ file: f.originalname, chunks });
    }
    res.json({ ok: true, results, documents: store.sources() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/clear', requireAdmin, (req, res) => {
  store.clear();
  res.json({ ok: true });
});

app.post('/api/chat', async (req, res) => {
  try {
    const { message, history } = req.body || {};
    if (!message || typeof message !== 'string') return res.status(400).json({ error: 'message is required' });
    if (message.length > 2000) return res.status(400).json({ error: 'message is too long' });
    const result = await answer(message, Array.isArray(history) ? history : []);
    res.json(result);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.status === 429 ? 'Rate limit reached, please try again in a minute.' : e.message });
  }
});

const port = Number(process.env.PORT) || 3000;
const loaded = store.load();
const cfg = getConfig();
app.listen(port, () => {
  console.log(`Chatbot running on http://localhost:${port}`);
  console.log(`Provider: ${cfg.name} | chat: ${cfg.chatModel} | embeddings: ${cfg.embedModel}`);
  console.log(`Knowledge base: ${loaded} chunks loaded`);
});
