"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setEvidenceRetired, transcribeEvidenceWithAi, updateEvidence } from "@/app/(app)/evidencias/actions";

interface Props {
  id: string;
  canEdit: boolean;
  title: string;
  documentKind: string;
  documentDate: string;
  text: string;
  notes: string;
  kindOptions: { value: string; label: string }[];
  kindLocked: boolean;
  ai: { allowed: boolean; reason: string | null };
  retired: boolean;
  backHref: string;
}

export default function EvidenceReviewForm(p: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(p.title);
  const [kind, setKind] = useState(p.documentKind);
  const [date, setDate] = useState(p.documentDate);
  const [text, setText] = useState(p.text);
  const [notes, setNotes] = useState(p.notes);
  const [busy, setBusy] = useState<null | "save" | "ai" | "retire">(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmAi, setConfirmAi] = useState(false);

  async function save() {
    setBusy("save");
    setMsg(null);
    const fd = new FormData();
    fd.append("title", title);
    fd.append("document_kind", kind);
    fd.append("document_date", date);
    fd.append("reviewed_text", text);
    fd.append("notes", notes);
    const r = await updateEvidence(p.id, fd);
    setBusy(null);
    setMsg(r.ok ? { ok: true, text: "Revisión guardada. La evidencia quedó como revisada." } : { ok: false, text: r.error || "No se pudo guardar." });
    if (r.ok) router.refresh();
  }

  async function runAi() {
    setConfirmAi(false);
    setBusy("ai");
    setMsg(null);
    const r = await transcribeEvidenceWithAi(p.id);
    setBusy(null);
    if (r.ok) {
      setText(r.text);
      setMsg({ ok: true, text: "La IA leyó el documento. Compara con la imagen, corrige lo necesario y guarda la revisión." });
      router.refresh();
    } else {
      setMsg({ ok: false, text: r.error });
    }
  }

  async function retire(retired: boolean) {
    if (retired && !window.confirm("¿Retirar esta evidencia? Dejará de contar como respaldo, pero el archivo se conserva y puedes restaurarla.")) return;
    setBusy("retire");
    const r = await setEvidenceRetired(p.id, retired);
    setBusy(null);
    if (r.ok) {
      if (retired) router.push(p.backHref);
      else router.refresh();
    } else setMsg({ ok: false, text: r.error || "No se pudo completar." });
  }

  const ro = !p.canEdit || p.retired;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block sm:col-span-3">
          <span className="text-xs font-semibold text-slate-600">Título</span>
          <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} disabled={ro} maxLength={200} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-semibold text-slate-600">Tipo de documento</span>
          <select className="input mt-1" value={kind} onChange={(e) => setKind(e.target.value)} disabled={ro || p.kindLocked}>
            <option value="">Otro documento</option>
            {p.kindOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Fecha del documento</span>
          <input type="date" className="input mt-1" value={date} onChange={(e) => setDate(e.target.value)} disabled={ro} />
        </label>
      </div>

      <label className="block">
        <span className="text-xs font-semibold text-slate-600">Texto digitalizado (corrígelo comparando con la imagen)</span>
        <textarea
          className="input mt-1 font-mono text-xs leading-relaxed min-h-[22rem]"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={ro}
          spellCheck
          placeholder="No se leyó texto automáticamente. Puedes escribirlo o pegarlo aquí."
        />
      </label>

      <label className="block">
        <span className="text-xs font-semibold text-slate-600">Observaciones (opcional)</span>
        <input className="input mt-1" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={ro} maxLength={2000} />
      </label>

      {msg && (
        <p
          role="status"
          className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}
        >
          {msg.text}
        </p>
      )}

      {p.canEdit && !p.retired && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary" onClick={save} disabled={!!busy}>
            {busy === "save" ? "Guardando…" : "✓ Guardar revisión"}
          </button>
          {p.ai.allowed ? (
            <button type="button" className="btn-secondary" onClick={() => setConfirmAi(true)} disabled={!!busy}>
              {busy === "ai" ? "⏳ La IA está leyendo…" : "✨ Mejorar lectura con IA"}
            </button>
          ) : (
            p.ai.reason && <span className="text-[11px] text-slate-500">✨ IA no disponible: {p.ai.reason}</span>
          )}
          <button type="button" className="btn-secondary text-red-700 ml-auto" onClick={() => retire(true)} disabled={!!busy}>
            Retirar evidencia
          </button>
        </div>
      )}
      {p.canEdit && p.retired && (
        <button type="button" className="btn-secondary" onClick={() => retire(false)} disabled={!!busy}>
          ↩ Restaurar evidencia
        </button>
      )}

      {confirmAi && (
        <div role="dialog" aria-modal="true" aria-labelledby="ai-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-w-md rounded-xl bg-white p-5 shadow-xl space-y-3">
            <h3 id="ai-title" className="text-base font-bold text-slate-900">
              ¿Enviar este documento a la IA?
            </h3>
            <p className="text-sm text-slate-700">
              Para leer mejor la letra manuscrita, la <strong>imagen completa</strong> del documento se enviará a Google Gemini. A diferencia
              del resto del asistente, en una imagen <strong>no se pueden ocultar los nombres</strong> de estudiantes ni de familias.
            </p>
            <p className="text-xs text-slate-500">
              Úsalo solo cuando el OCR local no alcance. Queda registrado en la auditoría. El texto que devuelva la IA reemplaza al actual y
              debes revisarlo antes de guardarlo.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn-secondary" onClick={() => setConfirmAi(false)}>
                Cancelar
              </button>
              <button type="button" className="btn-primary" onClick={runAi}>
                Sí, enviar y leer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
