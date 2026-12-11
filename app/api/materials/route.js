import { NextResponse } from "next/server";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.js";
import * as pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.js";
// pdfjs without a real Worker thread: point it at the bundled worker module.
globalThis.pdfjsWorker = pdfjsWorker;
import { db } from "../../../lib/db";
import { chunkPages } from "../../../lib/retrieval";
import { chatJson } from "../../../lib/llm";

export const runtime = "nodejs";
export const maxDuration = 60;

// Extract text per page from a PDF buffer using pdfjs legacy build.
async function pdfPages(buf) {
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    pages.push({ page: i, text: tc.items.map((it) => it.str).join(" ") });
  }
  return pages;
}

export async function POST(req) {
  try {
    const form = await req.formData();
    const title = String(form.get("title") || "Untitled material").slice(0, 120);
    const pasted = String(form.get("text") || "").trim();
    const file = form.get("file");
    let pages;
    if (file && file.size > 0) {
      const buf = Buffer.from(await file.arrayBuffer());
      try {
        pages = await pdfPages(buf);
      } catch (e) {
        return NextResponse.json({ error: "Could not read that PDF: " + String(e.message || e).slice(0, 200) }, { status: 400 });
      }
    } else if (pasted) {
      pages = [{ page: 1, text: pasted }];
    } else {
      return NextResponse.json({ error: "Send a PDF or pasted text." }, { status: 400 });
    }
    const total = pages.reduce((n, p) => n + p.text.length, 0);
    if (total < 300) {
      return NextResponse.json({ error: "That material has almost no readable text (a photo-only PDF without a text layer will not work; paste the text instead)." }, { status: 400 });
    }
    const chunks = chunkPages(pages);
    const sample = pages.map((p) => p.text).join(" ").slice(0, 6000);
    let topics = [];
    try {
      const reply = await chatJson(
[
        { role: "system", content: "You derive topic lists from study material. Reply with JSON only." },
        { role: "user", content: 'From this material, list 5-10 study topics it covers, shortest useful names, in English. JSON: {"topics":["...", "..."]}\n\n' + sample },
      ], {
  temperature: 0.2, maxTokens: 400 });
      topics = (reply.topics || []).slice(0, 10).map((t) => String(t).slice(0, 80));
    } catch { topics = []; }
    if (!topics.length) topics = ["General review"];
    const database = await db();
    const mat = await database.collection("materials").insertOne({
      title, createdAt: new Date(), pageCount: pages.length, chunkCount: chunks.length, topics,
    });
    await database.collection("chunks").insertMany(
      chunks.map((c) => ({ materialId: mat.insertedId, idx: c.idx, page: c.page, text: c.text }))
    );
    return NextResponse.json({ id: String(mat.insertedId), topics });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 500 });
  }
}

export async function GET() {
  try {
    const database = await db();
    const mats = await database.collection("materials").find().sort({ createdAt: -1 }).limit(50).toArray();
    return NextResponse.json({
      materials: mats.map((m) => ({ id: String(m._id), title: m.title, pageCount: m.pageCount, topics: m.topics, createdAt: m.createdAt })),
    });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 500 });
  }
}
