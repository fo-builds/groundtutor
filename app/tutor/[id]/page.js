"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

const LANGS = [
  { code: "English", label: "English" },
  { code: "Hindi", label: "हिंदी" },
  { code: "Kannada", label: "ಕನ್ನಡ" },
];
const T = {
  English: {
    newQ: "New question", weak: "Practise my weak topics", ask: "Ask anything",
    askBtn: "Ask", answer: "Your answer", submit: "Check my answer",
    weakView: "Weak topics", topics: "Topics", history: "History",
    right: "What was right", missing: "What was missing", from: "From your material",
    notCovered: "Not in your material", loading: "Thinking...", noWeak: "No weak topics yet. Answer a few questions first.",
    del: "Delete material", score: "Score", style: ["Why question", "What-if question", "Explain in your words", "Spot the mistake"],
  },
  Hindi: {
    newQ: "नया सवाल", weak: "कमज़ोर विषयों का अभ्यास करें", ask: "कुछ भी पूछें",
    askBtn: "पूछें", answer: "आपका उत्तर", submit: "मेरा उत्तर जाँचें",
    weakView: "कमज़ोर विषय", topics: "विषय", history: "इतिहास",
    right: "जो सही हुआ", missing: "जो छूट गया", from: "आपकी सामग्री से",
    notCovered: "आपकी सामग्री में नहीं है", loading: "सोच रहे हैं...", noWeak: "अभी कोई कमज़ोर विषय नहीं। पहले कुछ सवालों के उत्तर दें।",
    del: "सामग्री हटाएँ", score: "अंक", style: ["क्यों का सवाल", "क्या होगा अगर", "अपने शब्दों में समझाएँ", "गलती पहचानें"],
  },
  Kannada: {
    newQ: "ಹೊಸ ಪ್ರಶ್ನೆ", weak: "ದುರ್ಬಲ ವಿಷಯಗಳ ಅಭ್ಯಾಸ", ask: "ಏನನ್ನಾದರೂ ಕೇಳಿ",
    askBtn: "ಕೇಳಿ", answer: "ನಿಮ್ಮ ಉತ್ತರ", submit: "ಉತ್ತರ ಪರಿಶೀಲಿಸಿ",
    weakView: "ದುರ್ಬಲ ವಿಷಯಗಳು", topics: "ವಿಷಯಗಳು", history: "ಇತಿಹಾಸ",
    right: "ಸರಿಯಾಗಿದ್ದದ್ದು", missing: "ತಪ್ಪಿದ್ದು", from: "ನಿಮ್ಮ ವಸ್ತುವಿನಿಂದ",
    notCovered: "ನಿಮ್ಮ ವಸ್ತುವಿನಲ್ಲಿ ಇಲ್ಲ", loading: "ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ...", noWeak: "ಇನ್ನೂ ದುರ್ಬಲ ವಿಷಯಗಳಿಲ್ಲ. ಮೊದಲು ಕೆಲವು ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ.",
    del: "ವಸ್ತು ಅಳಿಸಿ", score: "ಅಂಕ", style: ["ಏಕೆ ಪ್ರಶ್ನೆ", "ಇದ್ದರೆ ಏನಾಗುತ್ತದೆ", "ನಿಮ್ಮ ಮಾತಿನಲ್ಲಿ ವಿವರಿಸಿ", "ತಪ್ಪು ಹುಡುಕಿ"],
  },
};

export default function Tutor() {
  const { id } = useParams();
  const [mat, setMat] = useState(null);
  const [lang, setLang] = useState("English");
  const [q, setQ] = useState(null);
  const [answer, setAnswer] = useState("");
  const [marking, setMarking] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ask, setAsk] = useState("");
  const [askReply, setAskReply] = useState(null);
  const t = T[lang] || T.English;

  const load = async () => {
    const r = await fetch("/api/materials/" + id);
    const d = await r.json();
    if (d.error) { setError(d.error); return; }
    setMat(d);
  };
  useEffect(() => { load(); }, [id]);

  const nextQuestion = async (mode = "mixed") => {
    setBusy("q"); setError(""); setMarking(null); setAnswer(""); setAskReply(null);
    const r = await fetch("/api/questions", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ materialId: id, mode, language: lang }),
    });
    const d = await r.json();
    setBusy("");
    if (d.error) { setError(d.error); return; }
    if (d.done) { setError(d.message); return; }
    setQ(d);
  };

  const check = async () => {
    setBusy("a"); setError("");
    const r = await fetch("/api/answers", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: q.id, answer }),
    });
    const d = await r.json();
    setBusy("");
    if (d.error) { setError(d.error); return; }
    setMarking(d.marking);
    load();
  };

  const doAsk = async () => {
    setBusy("ask"); setError(""); setAskReply(null);
    const r = await fetch("/api/ask", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ materialId: id, question: ask, language: lang }),
    });
    const d = await r.json();
    setBusy("");
    if (d.error) { setError(d.error); return; }
    setAskReply(d);
  };

  const del = async () => {
    if (!confirm("Delete this material and everything built on it?")) return;
    await fetch("/api/materials/" + id, { method: "DELETE" });
    window.location = "/";
  };

  if (error && !mat) return <div className="wrap"><div className="warnbox">{error}</div><Link href="/">Back</Link></div>;
  if (!mat) return <div className="wrap"><p className="muted">Loading...</p></div>;

  return (
    <div className="wrap">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>{mat.title}</h1>
          <p className="tag">{mat.pageCount} pages · answers grounded in your material only</p>
        </div>
        <div className="row">
          {LANGS.map((l) => (
            <button key={l.code} className={lang === l.code ? "" : "ghost"} onClick={() => setLang(l.code)}>{l.label}</button>
          ))}
          <button className="ghost" onClick={del}>{t.del}</button>
        </div>
      </div>

      <h2>{t.topics}</h2>
      <div>{mat.topics.map((x) => <span className="chip" key={x}>{x}</span>)}</div>
      <div className="row" style={{ marginTop: 14 }}>
        <button onClick={() => nextQuestion("mixed")}>{busy === "q" ? t.loading : t.newQ}</button>
        <button className="ghost" onClick={() => nextQuestion("weak")}>{t.weak}</button>
      </div>
      {error && <div className="warnbox">{error}</div>}

      {q && (
        <div className="card" style={{ marginTop: 16 }}>
          <span className="tag">{t.style[q.style] || "Question"} · {q.topic} {q.pages?.length ? "· p." + q.pages.join(", p.") : ""}</span>
          <p className="q">{q.question}</p>
          <textarea placeholder={t.answer} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          <button disabled={busy === "a"} onClick={check}>{busy === "a" ? t.loading : t.submit}</button>
          {marking && (
            <div style={{ marginTop: 14 }}>
              <span className={"score verdict-" + marking.verdict}>{t.score}: {marking.score}/10 — {marking.verdict}</span>
              {marking.right?.length > 0 && <p><b>{t.right}:</b> {marking.right.join("; ")}</p>}
              {marking.missing?.length > 0 && <p><b>{t.missing}:</b> {marking.missing.join("; ")}</p>}
              <p>{marking.feedback}</p>
              {marking.quote && (
                <div>
                  <p className="tag" style={{ margin: 0 }}>{t.from} (p. {marking.page}):</p>
                  <div className="quote">“{marking.quote}”</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {askReply && (
        <div className="card" style={{ marginTop: 14 }}>
          {askReply.notCovered
            ? <p className="verdict-wrong"><b>{t.notCovered}.</b> {askReply.reply}</p>
            : (
              <div>
                <p>{askReply.reply}</p>
                {askReply.quote && (
                  <div>
                    <p className="tag" style={{ margin: 0 }}>{t.from} (p. {askReply.page}):</p>
                    <div className="quote">“{askReply.quote}”</div>
                  </div>
                )}
              </div>
            )}
        </div>
      )}
      <div className="card" style={{ marginTop: 14 }}>
        <div className="row">
          <input type="text" placeholder={t.ask} value={ask} onChange={(e) => setAsk(e.target.value)} style={{ flex: 1, margin: 0 }} />
          <button disabled={busy === "ask"} onClick={doAsk}>{busy === "ask" ? t.loading : t.askBtn}</button>
        </div>
      </div>

      <h2>{t.weakView}</h2>
      {mat.weakTopics?.length ? (
        <table className="weak">
          <tbody>
            {mat.weakTopics.map((w) => (
              <tr key={w.topic}>
                <td>{w.topic}</td>
                <td className="muted">{w.attempts} · avg {w.avg.toFixed(1)}/10</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="tag">{t.noWeak}</p>}

      <h2>{t.history}</h2>
      {mat.history?.length ? mat.history.slice(0, 10).map((h, i) => (
        <div className="msg" key={i}>
          <span className={"verdict-" + h.verdict}><b>{h.score}/10</b></span> <span className="tag">{h.topic}</span>
          <p style={{ margin: "6px 0" }}>{h.question}</p>
          <p className="tag" style={{ margin: 0 }}>You: {h.answer}</p>
          {h.missing?.length > 0 && <p className="tag" style={{ margin: "4px 0 0" }}>Missing: {h.missing.join("; ")}</p>}
        </div>
      )) : <p className="tag">—</p>}
    </div>
  );
}
