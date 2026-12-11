import { NextResponse } from "next/server";
import { db } from "../../../../lib/db";
import { scoreChunks, tokenize } from "../../../../lib/retrieval";

export const runtime = "nodejs";

export async function GET(_req, { params }) {
  try {
    const { ObjectId } = await import("mongodb");
    const database = await db();
    const _id = new ObjectId(params.id);
    const mat = await database.collection("materials").findOne({ _id });
    if (!mat) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const chunkDocs = await database.collection("chunks").find({ materialId: _id }).sort({ idx: 1 }).toArray();
    const chunks = chunkDocs.map((c) => ({ idx: c.idx, page: c.page, text: c.text }));
    const answers = await database.collection("answers").find({ materialId: _id }).sort({ createdAt: -1 }).limit(100).toArray();
    // Weak topics: average score per topic, weakest first.
    const byTopic = {};
    for (const a of answers) {
      const t = a.topic || "General review";
      (byTopic[t] = byTopic[t] || []).push(a.score ?? 0);
    }
    const weakTopics = Object.entries(byTopic)
      .map(([topic, scores]) => ({
        topic,
        avg: scores.reduce((s, v) => s + v, 0) / scores.length,
        attempts: scores.length,
      }))
      .sort((a, b) => a.avg - b.avg);
    return NextResponse.json({
      id: String(mat._id),
      title: mat.title,
      pageCount: mat.pageCount,
      topics: mat.topics,
      weakTopics,
      history: answers.map((a) => ({
        question: a.question, answer: a.answer, score: a.score, verdict: a.verdict,
        missing: a.missing, right: a.right, quote: a.quote, page: a.page,
        topic: a.topic, language: a.language, at: a.createdAt,
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export async function DELETE(_req, { params }) {
  try {
    const { ObjectId } = await import("mongodb");
    const database = await db();
    const _id = new ObjectId(params.id);
    await database.collection("materials").deleteOne({ _id });
    await database.collection("chunks").deleteMany({ materialId: _id });
    await database.collection("questions").deleteMany({ materialId: _id });
    await database.collection("answers").deleteMany({ materialId: _id });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 500 });
  }
}
