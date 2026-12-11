// Thin OpenAI-compatible chat helper with provider fallback.
// Providers are read from env: RUNCOMPUTER_* first, then OPENROUTER_*.

const PROVIDERS = () => {
  const list = [];
  if (process.env.RUNCOMPUTER_KEY) {
    list.push({
      name: "runcomputer",
      base: process.env.RUNCOMPUTER_BASE || "https://api.runcomputer.id/v1",
      key: process.env.RUNCOMPUTER_KEY,
      model: process.env.RUNCOMPUTER_MODEL || "deepseek-v4.1-flash-1017",
    });
  }
  if (process.env.OPENROUTER_KEY) {
    list.push({
      name: "openrouter",
      base: "https://openrouter.ai/api/v1",
      key: process.env.OPENROUTER_KEY,
      model: process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free",
    });
  }
  if (process.env.KITANI_KEY) {
    list.push({
      name: "kitani",
      base: process.env.KITANI_BASE || "https://api.kitani.ai/v1",
      key: process.env.KITANI_KEY,
      model: process.env.KITANI_MODEL || "qwen/qwen4-35b-a3b",
    });
  }
  return list;
};

async function callProvider(p, messages, opts) {
  const res = await fetch(p.base + "/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + p.key,
    },
    body: JSON.stringify({
      model: p.model,
      messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.maxTokens ?? 900,
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(p.name + " HTTP " + res.status);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error(p.name + " empty response");
  return content;
}

export async function chat(messages, opts = {}) {
  const providers = PROVIDERS();
  if (!providers.length) throw new Error("No LLM provider configured");
  let lastErr;
  for (let pass = 0; pass < 2; pass++) {
    for (const p of providers) {
      try {
        return await callProvider(p, messages, opts);
      } catch (e) {
        lastErr = e;
      }
    }
  }
  throw lastErr || new Error("All LLM providers failed");
}

// Parse a JSON object out of a model reply, tolerating code fences and prose.
export function parseJson(text) {
  let t = String(text).trim();
  t = t.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON in reply: " + t.slice(0, 180));
  const body = t.slice(start, end + 1);
  try { return JSON.parse(body); } catch (e) {
    // tolerate single quotes / trailing commas lightly
    try { return JSON.parse(body.replace(/,(\s*[}\]])/g, "$1").replace(/([{,]\s*)'([^']*)'/g, '$1"$2"')); }
    catch (e2) { throw new Error("Bad JSON in reply: " + t.slice(0, 180)); }
  }
}

// Ask for JSON, retry once with a stricter instruction if parsing fails.
export async function chatJson(messages, opts = {}) {
  let last, convo = messages;
  for (let i = 0; i < 2; i++) {
    const reply = await chat(convo, opts);
    try { return parseJson(reply); } catch (e) {
      last = e;
      convo = [...convo, { role: "assistant", content: reply }, { role: "user", content: "Respond ONLY with the JSON object itself. No prose, no markdown fences." }];
    }
  }
  throw last;
}
