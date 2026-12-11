import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { db } from "../../../lib/db";
import { topChunks } from "../../../lib/retrieval";
import { chatJson } from "../../../lib/llm";

export const runtime = "nodejs";
export const maxDuration = 60;

const STYLES = [
  'Ask a "why" question that tests whether the learner understands the reason behind a fact, not the fact itself.',
  'Ask a "what would happen if" question with a small change to a scenario in the material, so the learner must apply the idea.',
  'Ask the learner to explain one concept from the material in their own words, as if to a friend.',
  'Write a short statement that contains one plausible mistake from the material, and ask the learner to spot it and correct it.',
];

export async function POST(req) {
  try {
    const body = await req.json();
    const { materialId, mode = "mixed", language = "English" } = body;
    const database = await db();
    const _id = new ObjectId(materialId);
    const mat = await database.collection("materials").findOne({ _id });
    if (!mat) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const chunkDocs = await database.collection("chunks").find({ materialId: _id }).sort({ idx: 1 }).toArray();
    const chunks = chunkDocs.map((c) => ({ idx: c.idx, page: c.page, text: c.text }));

    // Choose the topic: weakest topic when asked, else the topic with fewest questions so far.
    const answers = await database.collection("answers").find({ materialId: _id }).toArray();
    let topic = body.topic || null;
    if (!topic) {
      const scored = mat.topics.map((t) => {
        const list = answers.filter((a) => a.topic === t);
        const avg = list.length ? list.reduce((s, a) => s + (a.score ?? 0), 0) / list.length : null;
        return { t, n: list.length, avg: avg === null ? -1 : avg };
      });
      const pool = mode === "weak"
        ? scored.filter((s) => s.n > 0 && s.avg < 7).sort((a, b) => a.avg - b.avg)
        : scored.filter((s) => s.n === 0).concat(scored.filter((s) => s.n > 0).sort((a, b) => a.n - b.n));
      if (mode === "weak" && !pool.length) {
        return NextResponse.json({ done: true, message: "No weak topics yet. Answer a few questions first and the weak ones will show up here." });
      }
      topic = (pool[0] || { t: mat.topics[0] }).t;
    }

    const picked = topChunks(topic, chunks, 5, 0.5);
    if (!picked.length) {
      return NextResponse.json({ error: "Could not find that topic in the material." }, { status: 400 });
    }
    const styleIdx = (answers.length + (body.offset || 0)) % STYLES.length;
    const context = picked.map((c) => `[chunk ${c.idx}, page ${c.page}]\n${c.text}`).join("\n\n");
    const sys = "You write grounded study questions. Use ONLY the provided material chunks; never add outside facts. Reply with JSON only.";
    const user = `Topic: ${topic}\nLanguage for the question: ${language}\nTask: ${STYLES[styleIdx]}\nReturn JSON exactly: {"question": "...", "expectedPoints": ["point", "point", "point"], "chunkRefs": [chunk numbers you used]}\nThe question must be answerable from these chunks only.\n\n${context}`;
    const reply = await chatJson(
[
      { role: "system", content: sys },
      { role: "user", content: user },
    ], {
  temperature: 0.6, maxTokens: 600 });
    const q = reply;
    const refs = (q.chunkRefs || []).map(Number).filter((i) => chunks.some((c) => c.idx === i));
    const doc = {
      materialId: _id, topic, style: styleIdx, language,
      question: String(q.question).slice(0, 600),
      expectedPoints: (q.expectedPoints || []).map(String).slice(0, 6),
      chunkIdxs: refs.length ? refs : picked.map((c) => c.idx),
      createdAt: new Date(),
    };
    const inserted = await database.collection("questions").insertOne(doc);
    return NextResponse.json({
      id: String(inserted.insertedId),
      question: doc.question,
      topic,
      style: styleIdx,
      language,
      pages: [...new Set(doc.chunkIdxs.map((i) => chunks.find((c) => c.idx === i)?.page).filter(Boolean))],
    });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 500 });
  }
}
