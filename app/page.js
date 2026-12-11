"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

export default function Home() {
  const [mats, setMats] = useState([]);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    const r = await fetch("/api/materials");
    const d = await r.json();
    setMats(d.materials || []);
  };
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    const fd = new FormData();
    fd.set("title", title || (file ? file.name.replace(/\.pdf$/i, "") : "Pasted notes"));
    if (file) fd.set("file", file);
    else fd.set("text", text);
    const r = await fetch("/api/materials", { method: "POST", body: fd });
    const d = await r.json();
    setBusy(false);
    if (d.error) { setError(d.error); return; }
    setTitle(""); setText(""); setFile(null);
    load();
  };

  const del = async (id) => {
    if (!confirm("Delete this material and everything built on it?")) return;
    await fetch("/api/materials/" + id, { method: "DELETE" });
    load();
  };

  return (
    <div className="wrap">
      <h1>GroundTutor</h1>
      <p className="tag">Upload your study material. Get a tutor built only on it: questions that test understanding, honest marking with page references, and a weak-topics loop.</p>

      <div className="card">
        <form onSubmit={add}>
          <input type="text" placeholder="Name your material (e.g. Biology chapter 4)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
          <p className="tag">or paste notes below (a photo-only PDF without a text layer will not work):</p>
          <textarea placeholder="Paste your notes, slides text or a chapter here..." value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row">
            <button disabled={busy}>{busy ? "Building your tutor..." : "Create tutor"}</button>
            {file && <span className="tag">{file.name}</span>}
          </div>
          {error && <div className="warnbox">{error}</div>}
        </form>
      </div>

      <h2>Your materials</h2>
      <div className="matlist">
        {mats.length === 0 && <p className="tag">Nothing yet. Add your first material above.</p>}
        {mats.map((m) => (
          <div className="card" key={m.id}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <Link href={"/tutor/" + m.id}>{m.title}</Link>
              <div className="row">
                <span className="tag">{m.pageCount} pages · {m.topics?.length || 0} topics</span>
                <button className="ghost" onClick={() => del(m.id)}>Delete</button>
              </div>
            </div>
            <div>{(m.topics || []).slice(0, 6).map((t) => <span className="chip" key={t}>{t}</span>)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
