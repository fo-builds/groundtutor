# GroundTutor

A tutor built **only** on the material you give it. Upload a PDF or paste notes, and GroundTutor turns them into an active-recall loop: it picks a topic, writes a question that tests understanding (not recall), marks your free-text answer strictly against your own pages, and tracks which topics you are weakest at.

## What it does

- **Understands your material**: upload a PDF or paste plain text. GroundTutor extracts the text page by page, chunks it with page references, and derives the topic list with an LLM.
- **Tests understanding, four ways**: questions rotate through four styles: why does this happen, what would happen if, explain it in your own words, and spot-the-mistake (a short statement with one plausible planted error).
- **Marks like a strict examiner**: your answer is scored 0 to 10 against retrieved chunks only. The marker is instructed never to use outside facts, to list exactly what was right and missing, to cite a short supporting quote with its page, and to treat true-but-absent claims as missing rather than wrong. When the question's own topic is not supported by the material, it says so honestly.
- **Finds your weak topics**: every marked answer updates a per-topic average score. Weak topics are ranked, and a "practise my weak topics" mode pulls questions from the worst one.
- **Answers only from your pages**: ask anything about the material and it answers from retrieved chunks with a quote and page number. If the answer is not in your material, it refuses to guess and says so.
- **Speaks your language**: questions, marking and feedback work in English, Hindi (हिंदी) and Kannada (ಕನ್ನಡ).

## How it stays grounded

The model never sees the full document on an answer turn. Every question, marking and chat answer is built from a small set of retrieved chunks (a lightweight BM25-style keyword scorer with inverse document frequency), each carrying its page number. Quotes shown in the UI come from those same chunks. The "not covered" answers are triggered by retrieval (a low best-match score), not by the model's opinion.

## Stack

- Next.js 14 (App Router, server routes)
- MongoDB Atlas (materials, chunks, questions, answers)
- pdfjs-dist (server-side PDF text extraction with per-page tracking)
- OpenAI-compatible LLM endpoints, provider-fallback configured by env: RunComputer first, then Kitani (both free tiers)

## Running it

```bash
npm install
npm run dev
```

Environment variables (`.env.local`):

```
MONGODB_URI=      # MongoDB connection string
MONGODB_DB=       # database name (default groundtutor)
RUNCOMPUTER_KEY=  # https://runcomputer.id API key (primary)
RUNCOMPUTER_MODEL=deepseek-v4.1-flash-1017
KITANI_KEY=       # https://kitani.ai free tier key (fallback)
KITANI_MODEL=qwen/qwen4-35b-a3b
```

## API

| Route | What it does |
|---|---|
| `POST /api/materials` | multipart upload: PDF file or `text` field; chunks, derives topics |
| `GET /api/materials` | list materials |
| `GET/DELETE /api/materials/[id]` | material detail with weak topics + history / delete |
| `POST /api/questions` | generate one grounded question (`mode: mixed or weak`, `language`) |
| `POST /api/answers` | mark a learner answer against the question's chunks, update weak topics |
| `POST /api/ask` | answer a free question from chunks only, or honestly refuse |

## Hackathon submission notes

Built for the Edvinci AI Hackathon 2026, problem statement PS-01 (Intermediate, AI for learning), track "AI for learning". All must-haves implemented: PDF + pasted text upload, understanding questions across four styles, free-text marking with score and quote/page reference, weak-topics view and practice mode, honest not-covered answers, and multi-language support.
