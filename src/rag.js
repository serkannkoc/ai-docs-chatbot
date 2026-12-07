// Retrieval-augmented answer: find the most relevant chunks, then ask the model
// to answer ONLY from them. Keeps the bot from inventing prices, hours, policies...

import { embed, chat } from './llm.js';
import * as store from './store.js';

const MIN_SCORE = 0.3; // below this, a chunk is treated as unrelated

function systemPrompt() {
  const bot = process.env.BOT_NAME || 'Support Assistant';
  const biz = process.env.BUSINESS_NAME || 'our company';
  return `You are ${bot}, the customer support assistant for ${biz}.
Answer the customer's question using ONLY the information in the CONTEXT below.
- If the answer is not in the context, say you don't know and suggest contacting a human from the team. Never make up prices, dates, policies or contact details.
- Reply in the same language the customer writes in.
- Be friendly and concise (2-4 sentences unless a list is clearer).`;
}

export async function answer(question, history = []) {
  if (!store.size()) {
    return { answer: 'No documents are loaded yet. Upload a PDF, TXT or MD file first.', sources: [] };
  }

  const [qVec] = await embed([question]);
  const hits = store.search(qVec, 4).filter((h) => h.score >= MIN_SCORE);

  const context = hits.length
    ? hits.map((h, i) => `[${i + 1}] (${h.source})\n${h.text}`).join('\n\n')
    : '(no relevant information found)';

  const messages = [
    { role: 'system', content: `${systemPrompt()}\n\nCONTEXT:\n${context}` },
    // keep the last few turns so follow-up questions work
    ...history.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content) })),
    { role: 'user', content: question },
  ];

  const text = await chat(messages);
  const sources = [...new Set(hits.map((h) => h.source))];
  return { answer: text, sources };
}
