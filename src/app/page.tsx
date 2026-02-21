"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { normalizeName } from "@/lib/normalize";

type Player = { id: number; name: string; positions: string };
type Row = Player & { score: string };

const STEP = 0.25;
const MIN = 1.0;
const MAX = 5.0;

function isValidStep(value: number): boolean {
  const scaled = Math.round(value / STEP);
  return Math.abs(value - scaled * STEP) < 1e-9;
}

export default function Page() {
  const [title, setTitle] = useState("Avaliação");
  const [assessmentId, setAssessmentId] = useState<number | null>(null);
  const [isOpen, setIsOpen] = useState(true);

  const [voterName, setVoterName] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [sortMode, setSortMode] = useState<"name" | "score">("name");
  const [status, setStatus] = useState("");

  useEffect(() => {
    (async () => {
      const a = await supabase
        .from("assessments")
        .select("id,title,is_open,created_at")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (a.data) {
        setAssessmentId(a.data.id);
        setTitle(a.data.title);
        setIsOpen(a.data.is_open);
      }

      const p = await supabase.from("players").select("id,name,positions").order("name");
      if (p.data) setRows(p.data.map((pl) => ({ ...pl, score: "" })));
    })();
  }, []);

  const displayedRows = useMemo(() => {
    const copy = [...rows];
    if (sortMode === "name") {
      copy.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    } else {
      copy.sort((a, b) => {
        const av = a.score === "" ? -Infinity : Number(a.score);
        const bv = b.score === "" ? -Infinity : Number(b.score);
        return bv - av || a.name.localeCompare(b.name, "pt-BR");
      });
    }
    return copy;
  }, [rows, sortMode]);

  const filledCount = useMemo(() => rows.filter((r) => r.score !== "").length, [rows]);
  const minRequired = Math.ceil(rows.length * 0.8);

  function setScore(id: number, value: string) {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, score: value.replace(",", ".") } : r))
    );
  }

  async function submit() {
    setStatus("");

    if (!assessmentId) return setStatus("Avaliação não carregou ainda.");
    if (!isOpen) return setStatus("Avaliação fechada.");
    if (voterName.trim().length < 2) return setStatus("Digite seu nome.");
    if (filledCount < minRequired)
      return setStatus(`Preencha pelo menos ${minRequired} notas (80% da lista).`);

    for (const r of rows) {
      if (r.score === "") continue;
      const n = Number(r.score);
      if (Number.isNaN(n) || n < MIN || n > MAX || !isValidStep(n)) {
        return setStatus(`Nota inválida em "${r.name}". Use 1,00 a 5,00 de 0,25 em 0,25.`);
      }
    }

    const voter_name_norm = normalizeName(voterName);

    const v = await supabase
      .from("votes")
      .insert({
        assessment_id: assessmentId,
        voter_name: voterName.trim(),
        voter_name_norm,
      })
      .select("id")
      .single();

    if (v.error) {
      if (String(v.error.message).toLowerCase().includes("duplicate")) {
        return setStatus("Esse nome já votou nesta avaliação.");
      }
      return setStatus(`Erro ao salvar voto: ${v.error.message}`);
    }

    const voteId = v.data.id;

    const payload = rows
      .filter((r) => r.score !== "")
      .map((r) => ({
        vote_id: voteId,
        player_id: r.id,
        score: Number(r.score),
      }));

    const ins = await supabase.from("ratings").insert(payload);
    if (ins.error) return setStatus(`Erro ao salvar notas: ${ins.error.message}`);

    setStatus("✅ Voto enviado!");
    setVoterName("");
    setRows((prev) => prev.map((r) => ({ ...r, score: "" })));
    setSortMode("name");
  }

  return (
    <main style={{ maxWidth: 720, margin: "24px auto", padding: 16, fontFamily: "system-ui" }}>
      <h1 style={{ marginBottom: 4 }}>{title}</h1>
      <p style={{ marginTop: 0, opacity: 0.8 }}>
        Dê notas de <b>1,00</b> a <b>5,00</b> (de <b>0,25</b> em <b>0,25</b>).
      </p>

      <label style={{ display: "block", marginBottom: 14 }}>
        Seu nome
        <input
          value={voterName}
          onChange={(e) => setVoterName(e.target.value)}
          placeholder="Ex: Felipe"
          style={{ width: "100%", padding: 10, marginTop: 6 }}
        />
      </label>

      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <button onClick={() => setSortMode("score")} style={{ padding: "10px 12px" }}>
          Ordenar por nota ↓
        </button>
        <button onClick={() => setSortMode("name")} style={{ padding: "10px 12px" }}>
          Ordenar por nome A–Z
        </button>
        <div style={{ marginLeft: "auto", opacity: 0.8, paddingTop: 10 }}>
          Preenchidos: {filledCount}/{rows.length} (mín: {minRequired})
        </div>
      </div>

      <div style={{ border: "1px solid #ddd", borderRadius: 8 }}>
        {displayedRows.map((r) => (
          <div
            key={r.id}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 160px",
              gap: 12,
              padding: 12,
              borderTop: "1px solid #eee",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>{r.name}</div>
              <div style={{ fontSize: 12, opacity: 0.75 }}>{r.positions}</div>
            </div>

            <input
              inputMode="decimal"
              placeholder="Ex: 4,25"
              value={r.score.replace(".", ",")}
              onChange={(e) => setScore(r.id, e.target.value)}
              style={{ padding: 10, textAlign: "right" }}
            />
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 10, marginTop: 16, alignItems: "center" }}>
        <button onClick={submit} style={{ padding: "12px 16px", fontWeight: 700 }}>
          ENVIAR
        </button>
        <span style={{ opacity: 0.85 }}>{status}</span>
      </div>
    </main>
  );
}