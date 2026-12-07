# AI Docs Chatbot

A customer-support chatbot that answers **only from your own documents** (FAQ, price lists, policies, manuals).
Upload a PDF, TXT or Markdown file and the bot answers customer questions from it, in the customer's language, and says where the answer came from.

Built with **Node.js + Express**, uses **retrieval-augmented generation (RAG)**, and works with three AI providers:

| Provider | Cost | Notes |
|---|---|---|
| **Gemini** (default) | Free tier | Get a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| **OpenAI** | Pay as you go | Set `PROVIDER=openai` |
| **Ollama** | Free, runs locally | Set `PROVIDER=ollama`, no data leaves your machine |

![Demo screenshot](assets/screenshot.png)

## Features

- Embeddable chat widget (floating bubble) with source citations
- Drag-and-drop document upload (PDF, TXT, MD)
- Answers only from your content, says "I don't know" instead of making things up
- Multi-language replies (answers in the language the customer writes in)
- Remembers the last few messages for follow-up questions
- Switch AI provider with one line in `.env`
- Automatic retry on free-tier rate limits
- Optional `ADMIN_TOKEN` to protect uploads
- Docker-ready, no database needed

## Quick start

```bash
git clone https://github.com/<your-username>/ai-docs-chatbot.git
cd ai-docs-chatbot
npm install
cp .env.example .env      # then paste your GEMINI_API_KEY into .env
npm run ingest            # indexes the sample FAQ in ./docs
npm start                 # open http://localhost:3000
```

Click the chat bubble and ask something like *"Is delivery free?"* or *"Köpeğimi getirebilir miyim?"*.

## How it works

1. **Ingest** – Files are converted to text and split into ~800-character overlapping chunks.
2. **Embed** – Each chunk is turned into a vector with the provider's embedding model and saved to `data/index.json`.
3. **Retrieve** – For each question, the most similar chunks are found with cosine similarity.
4. **Answer** – The chat model gets only those chunks as context and is instructed not to answer beyond them.

```
src/
  server.js      Express API + static widget
  llm.js         Provider-agnostic client (Gemini / OpenAI / Ollama via OpenAI-compatible API)
  ingest.js      Text extraction + chunking + embedding
  store.js       Minimal vector store (JSON file, cosine similarity)
  rag.js         Retrieval + grounded prompt
  ingest-cli.js  Index a whole folder from the command line
public/index.html  Demo page + chat widget
```

## API

| Method | Path | Body | Description |
|---|---|---|---|
| `GET` | `/api/info` | – | Bot name, provider, loaded documents |
| `POST` | `/api/upload` | `multipart/form-data` with `files` | Index documents |
| `POST` | `/api/chat` | `{ "message": "...", "history": [] }` | Ask a question |
| `POST` | `/api/clear` | – | Empty the knowledge base |

## Run with Docker

```bash
docker build -t ai-docs-chatbot .
docker run -p 3000:3000 --env-file .env ai-docs-chatbot
```

## Tests

`npm test` runs an end-to-end test against a fake AI server, so no API key is needed.

## Next steps for production

- Swap the JSON store for pgvector, Qdrant or MongoDB Atlas Vector Search
- Add authentication to the admin endpoints (`ADMIN_TOKEN` is a start)
- Stream responses for a faster feel
- Connect to WhatsApp / Telegram / a CRM

## License

MIT
