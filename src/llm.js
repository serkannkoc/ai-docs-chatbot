// Provider-agnostic LLM client.
// Gemini, OpenAI and Ollama all expose an OpenAI-compatible API, so one small
// client covers all three. Switch providers by changing PROVIDER in .env.

const PROVIDERS = {
  gemini: {
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKeyEnv: 'GEMINI_API_KEY',
    chatModel: 'gemini-3.5-flash-lite',
    embedModel: 'gemini-embedding-001',
  },
  openai: {
    baseURL: 'https://api.openai.com/v1',
    apiKeyEnv: 'OPENAI_API_KEY',
    chatModel: 'gpt-4o-mini',
    embedModel: 'text-embedding-3-small',
  },
  ollama: {
    baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
    apiKeyEnv: null, // Ollama needs no key
    chatModel: 'llama3.2',
    embedModel: 'nomic-embed-text',
  },
};

export function getConfig() {
  const name = (process.env.PROVIDER || 'gemini').toLowerCase();
  const p = PROVIDERS[name];
  if (!p) throw new Error(`Unknown PROVIDER "${name}". Use gemini, openai or ollama.`);

  const apiKey = p.apiKeyEnv ? process.env[p.apiKeyEnv] : 'ollama';
  if (!apiKey) throw new Error(`Missing ${p.apiKeyEnv} in .env`);

  return {
    name,
    // LLM_BASE_URL lets you point at any other OpenAI-compatible server (also used by tests)
    baseURL: process.env.LLM_BASE_URL || p.baseURL,
    apiKey,
    chatModel: process.env.CHAT_MODEL || p.chatModel,
    embedModel: process.env.EMBED_MODEL || p.embedModel,
  };
}

async function post(path, body) {
  const cfg = getConfig();
  const res = await fetch(`${cfg.baseURL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`${cfg.name} API error ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Retries on 429 (free-tier rate limits) with a simple backoff.
async function withRetry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (e.status === 429 && i < tries - 1) {
        await sleep(2000 * (i + 1));
        continue;
      }
      throw e;
    }
  }
}

export async function embed(texts) {
  const { embedModel } = getConfig();
  const out = [];
  const BATCH = 20;
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    const json = await withRetry(() => post('/embeddings', { model: embedModel, input: batch }));
    for (const d of json.data) out.push(d.embedding);
  }
  return out;
}

export async function chat(messages) {
  const { chatModel } = getConfig();
  const json = await withRetry(() =>
    post('/chat/completions', { model: chatModel, messages, temperature: 0.2 })
  );
  return json.choices?.[0]?.message?.content?.trim() || '';
}
