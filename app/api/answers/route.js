import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { db } from "../../../lib/db";
import { chatJson } from "../../../lib/llm";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req) {
  try {
    const body = await req.json();
    const { questionId, answer } = body;
    if (!answer || !answer.trim()) return NextResponse.json({ error: "Write an answer first." }, { status: 400 });
    const database = await db();
    const q = await database.collection("questions").findOne({ _id: new ObjectId(questionId) });
    if (!q) return NextResponse.json({ error: "Question not found" }, { status: 404 });
    const chunkDocs = await database.collection("chunks")
      .find({ materialId: q.materialId, idx: { $in: q.chunkIdxs } }).toArray();
    chunkDocs.sort((a, b) => a.idx - b.idx);
    const context = chunkDocs.map((c) => `[chunk ${c.idx}, page ${c.page}]\n${c.text}`).join("\n\n");
    const sys = "You mark a learner's answer STRICTLY against the provided material chunks. You must never use facts from outside the chunks. If the learner writes something true in the real world but absent from the chunks, treat it as missing, not wrong. Reply with JSON only.";
    const user = `Language for all feedback text: ${q.language}\nQUESTION: ${q.question}\n\nMATERIAL CHUNKS (the only source of truth):\n${context}\n\nWHAT A GOOD ANSWER SHOULD COVER: ${(q.expectedPoints || []).join("; ")}\n\nLEARNER'S ANSWER: ${answer.trim()}\n\nReturn JSON exactly: {"score": 0-10, "verdict": "correct"|"partial"|"wrong", "right": ["what the learner got right"], "missing": ["what was missing or wrong"], "quote": "a short exact quote from the chunks that supports the marking", "pageIndex": <the page number of that quote>, "feedback": "2-3 sentences of feedback in ${q.language}, explaining what to review"}`;
    const reply = await chatJson(
[
      { role: "system", content: sys },
      { role: "user", content: user },
    ], {
  temperature: 0.2, maxTokens: 700 });
    const m = reply;
    const rec = {
      materialId: q.materialId, questionId: q._id, question: q.question,
      answer: answer.trim().slice(0, 4000),
      score: Math.max(0, Math.min(10, Number(m.score) || 0)),
      verdict: ["correct", "partial", "wrong"].includes(m.verdict) ? m.verdict : "partial",
      right: (m.right || []).map(String).slice(0, 6),
      missing: (m.missing || []).map(String).slice(0, 6),
      quote: String(m.quote || "").slice(0, 400),
      page: Number(m.pageIndex) || chunkDocs[0]?.page || 1,
      feedback: String(m.feedback || "").slice(0, 1200),
      topic: q.topic, language: q.language, createdAt: new Date(),
    };
    const inserted = await database.collection("answers").insertOne(rec);
    // Weak topics after this answer (same aggregation the GET route uses).
    const all = await database.collection("answers").find({ materialId: q.materialId }).toArray();
    const byTopic = {};
    for (const a of all) {
      const t = a.topic || "General review";
      (byTopic[t] = byTopic[t] || []).push(a.score ?? 0);
    }
    const weakTopics = Object.entries(byTopic)
      .map(([t, scores]) => ({ topic: t, avg: scores.reduce((s, v) => s + v, 0) / scores.length, attempts: scores.length }))
      .sort((a, b) => a.avg - b.avg);
    return NextResponse.json({ id: String(inserted.insertedId), marking: { score: rec.score, verdict: rec.verdict, right: rec.right, missing: rec.missing, quote: rec.quote, page: rec.page, feedback: rec.feedback }, weakTopics });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 500 });
  }
}
