// Keyword-based retrieval over stored chunks. Grounding is enforced by only
// ever handing retrieved chunks to the model, with their page numbers.

const STOP = new Set(
  "a an and are as at be by for from has have in is it its of on or that the to was were what when where which who why how would could should will can not this these those with about into over under your you their they there here them then than also such very more most other some any each".split(" ")
);

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F\u0C80-\u0CFF\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

// Split text into chunks, tracking the page each chunk came from.
export function chunkPages(pages, size = 1100, overlap = 150) {
  const chunks = [];
  for (const { page, text } of pages) {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    let start = 0;
    while (start < clean.length) {
      let end = Math.min(start + size, clean.length);
      if (end < clean.length) {
        const brk = clean.lastIndexOf(". ", end);
        if (brk > start + size * 0.6) end = brk + 1;
      }
      chunks.push({ idx: chunks.length, page, text: clean.slice(start, end) });
      if (end >= clean.length) break;
      start = end - overlap;
    }
  }
  return chunks;
}

// Score chunks against a query; returns [{chunk, score}] sorted best first.
export function scoreChunks(query, chunks) {
  const q = new Set(tokenize(query));
  if (!q.size) return chunks.map((c) => ({ chunk: c, score: 0 }));
  const df = new Map();
  const docTokens = chunks.map((c) => new Set(tokenize(c.text)));
  for (const toks of docTokens)
    for (const t of toks) df.set(t, (df.get(t) || 0) + 1);
  const N = chunks.length || 1;
  const scored = chunks.map((c, i) => {
    const toks = docTokens[i];
    let s = 0;
    for (const t of q) {
      if (toks.has(t)) s += Math.log((N + 1) / ((df.get(t) || 0) + 0.5));
    }
    return { chunk: c, score: s };
  });
  return scored.sort((a, b) => b.score - a.score);
}

export function topChunks(query, chunks, k = 4, minScore = 1.0) {
  const ranked = scoreChunks(query, chunks).filter((r) => r.score > 0);
  if (!ranked.length) return [];
  const best = ranked[0].score;
  if (best < minScore) return []; // nothing in the material matches well
  return ranked.slice(0, k).map((r) => r.chunk);
}
