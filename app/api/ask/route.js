import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { db } from "../../../lib/db";
import { topChunks } from "../../../lib/retrieval";
import { chatJson } from "../../../lib/llm";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req) {
  try {
    const body = await req.json();
    const { materialId, question, language = "English" } = body;
    if (!question || !question.trim()) return NextResponse.json({ error: "Ask something first." }, { status: 400 });
    const database = await db();
    const _id = new ObjectId(materialId);
    const chunkDocs = await database.collection("chunks").find({ materialId: _id }).sort({ idx: 1 }).toArray();
    const chunks = chunkDocs.map((c) => ({ idx: c.idx, page: c.page, text: c.text }));
    const picked = topChunks(question.trim(), chunks, 4, 1.5);
    if (!picked.length) {
      return NextResponse.json({
        notCovered: true,
        reply: "That is not covered in your material, so I will not guess. Ask me something from what you uploaded.",
      });
    }
    const context = picked.map((c) => `[chunk ${c.idx}, page ${c.page}]\n${c.text}`).join("\n\n");
    const sys = "You answer ONLY from the provided material chunks. If the chunks do not contain the answer, say so. Reply with JSON only.";
    const user = `Language for the answer: ${language}\nLEARNER'S QUESTION: ${question.trim()}\n\nMATERIAL CHUNKS:\n${context}\n\nReturn JSON exactly: {"answer": "2-4 sentences grounded in the chunks", "quote": "a short exact quote from a chunk that supports the answer", "pageIndex": <page number>, "covered": true}\nIf the chunks genuinely do not answer the question, return {"covered": false, "answer": "a short honest note in ${language} saying this is not in the material"}`;
    const reply = await chatJson(
[
      { role: "system", content: sys },
      { role: "user", content: user },
    ], {
  temperature: 0.3, maxTokens: 600 });
    const a = reply;
    if (a.covered === false) {
      return NextResponse.json({
        notCovered: true,
        reply: a.answer || "That is not covered in your material, so I will not guess.",
      });
    }
    return NextResponse.json({
      notCovered: false,
      reply: a.answer,
      quote: String(a.quote || "").slice(0, 400),
      page: Number(a.pageIndex) || picked[0].page,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 500 });
  }
}
