"use client";

import { useState } from "react";
import VoiceDictationButton from "@/components/VoiceDictationButton";
import { createCircleFicha, updateCircleFicha, draftFichaField, suggestCircleQuestions } from "../actions";
import { CIRCLE_TYPES, CIRCLE_MODALITIES, QUESTION_STAGES, type AiFieldKey } from "@/lib/restorativeCircleFicha";
import type { RestorativeCircleFichaRow } from "@/lib/types";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";

type Prefill = Record<string, string>;

function getVal(id: string): string {
  const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
  return el?.value || "";
}
function setVal(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function ctx() {
  return {
    problematica: getVal("f-problematica"),
    participantType: getVal("f-participant_type"),
    circleType: getVal("f-circle_type"),
    circleModality: getVal("f-circle_modality"),
    circleDate: getVal("f-circle_date"),
    circleTime: getVal("f-circle_time"),
  };
}

function AiButton({ fieldKey, targetId }: { fieldKey: AiFieldKey; targetId: string }) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run() {
    setLoading(true);
    setErr(null);
    try {
      const res = await draftFichaField(fieldKey, getVal(targetId), ctx());
      if (res.error) setErr(res.error);
      else if (res.text) setVal(targetId, res.text);
    } catch {
      setErr("Error al conectar con la IA.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={run}
        disabled={loading}
        className="inline-flex items-center gap-1 rounded-full border bg-violet-50 border-violet-300 text-violet-700 hover:bg-violet-100 disabled:opacity-60 text-[11px] px-2 py-0.5 font-medium"
      >
        ✨ {loading ? "Redactando…" : "IA"}
      </button>
      {err && <span className="text-[11px] text-red-600">{err}</span>}
    </span>
  );
}

const STAGE_LABELS: Record<string, string> = {
  q_icebreaker: "5.1 Preguntas para romper el hielo",
  q_intro: "5.2 Preguntas para introducir la temática",
  q_develop: "5.3 Preguntas para desarrollar la temática",
  q_actions: "5.4 Preguntas para definir acciones y compromisos",
};

function QuestionGenerator({ caseFileId }: { caseFileId?: string }) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [banks, setBanks] = useState<Record<string, string[]>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  async function generate() {
    const prob = getVal("f-problematica").trim();
    if (!prob) {
      setErr("Escribe primero la problemática en Datos Generales para generar las preguntas.");
      return;
    }
    setLoading(true);
    setErr(null);
    setSuccess(null);
    try {
      const res = await suggestCircleQuestions(prob, {
        circleType: getVal("f-circle_type"),
        participantType: getVal("f-participant_type"),
        modality: getVal("f-circle_modality"),
        participantsCount: getVal("f-participants_count"),
        caseFileId: caseFileId || undefined,
      });
      if ("error" in res) {
        setErr(res.error);
      } else {
        setBanks(res.questions);
        setChecked({});

        // Auto-llenar DIRECTAMENTE cada uno de los 4 recuadros con sus preguntas respectivas
        let filledCount = 0;
        if (res.questions.q_icebreaker?.length) {
          setVal("f-q_icebreaker", res.questions.q_icebreaker.join("\n"));
          filledCount++;
        }
        if (res.questions.q_intro?.length) {
          setVal("f-q_intro", res.questions.q_intro.join("\n"));
          filledCount++;
        }
        if (res.questions.q_develop?.length) {
          setVal("f-q_develop", res.questions.q_develop.join("\n"));
          filledCount++;
        }
        if (res.questions.q_actions?.length) {
          setVal("f-q_actions", res.questions.q_actions.join("\n"));
          filledCount++;
        }

        setSuccess(
          `✅ ¡Se generaron e insertaron preguntas en los ${filledCount} recuadros automáticamente según lo que solicita cada uno! Puedes ajustarlas en cada recuadro o seleccionar alternativas del banco abajo.`
        );
      }
    } catch {
      setErr("Error al conectar con la IA.");
    } finally {
      setLoading(false);
    }
  }

  function addSelected(stageKey: string) {
    const picked = (banks[stageKey] || []).filter((_, i) => checked[`${stageKey}:${i}`]);
    const itemsToAdd = picked.length > 0 ? picked : (banks[stageKey] || []);
    if (itemsToAdd.length === 0) return;
    const targetId = `f-${stageKey}`;
    const cur = getVal(targetId).trim();
    const existing = new Set(cur.split("\n").map((s) => s.trim()));
    const merged = [...cur.split("\n").filter(Boolean), ...itemsToAdd.filter((p) => !existing.has(p.trim()))];
    setVal(targetId, merged.join("\n"));
    setChecked((prev) => {
      const next = { ...prev };
      (banks[stageKey] || []).forEach((_, i) => delete next[`${stageKey}:${i}`]);
      return next;
    });
  }

  function replaceWithBank(stageKey: string) {
    const list = banks[stageKey] || [];
    if (list.length === 0) return;
    setVal(`f-${stageKey}`, list.join("\n"));
  }

  function insertAllToAllStages() {
    if (banks.q_icebreaker?.length) setVal("f-q_icebreaker", banks.q_icebreaker.join("\n"));
    if (banks.q_intro?.length) setVal("f-q_intro", banks.q_intro.join("\n"));
    if (banks.q_develop?.length) setVal("f-q_develop", banks.q_develop.join("\n"));
    if (banks.q_actions?.length) setVal("f-q_actions", banks.q_actions.join("\n"));
    setSuccess("✅ Los 4 recuadros han sido actualizados con todas las preguntas del banco.");
  }

  const hasBanks = Object.values(banks).some((a) => a.length > 0);

  return (
    <div className="border border-violet-200 bg-violet-50/40 rounded-lg p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-violet-900">Generar preguntas para los 4 recuadros con IA</p>
          <p className="text-xs text-slate-500">
            Formula preguntas para cada fase (romper el hielo, introducir, desarrollar la temática y definir acuerdos) según la problemática y modalidad.
          </p>
        </div>
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="shrink-0 inline-flex items-center gap-1 rounded-full border bg-violet-600 border-violet-600 text-white hover:bg-violet-700 disabled:opacity-60 text-xs px-3.5 py-1.5 font-semibold shadow-sm"
        >
          ✨ {loading ? "Generando para los 4 recuadros…" : "Generar preguntas en los 4 recuadros"}
        </button>
      </div>
      {err && <p className="text-xs text-red-600 font-medium">⚠️ {err}</p>}
      {success && <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-2 rounded">{success}</p>}

      {hasBanks && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-violet-900">Banco de preguntas sugeridas por la IA:</span>
            <button
              type="button"
              onClick={insertAllToAllStages}
              className="text-[11px] font-semibold text-violet-700 hover:text-violet-900 underline"
            >
              ✨ Reinsertar todo el banco en los 4 recuadros
            </button>
          </div>
          {QUESTION_STAGES.map((stage) => {
            const list = banks[stage.key] || [];
            if (list.length === 0) return null;
            return (
              <div key={stage.key} className="rounded border border-violet-200 bg-white p-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <p className="text-xs font-semibold text-slate-800">{STAGE_LABELS[stage.key]}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => replaceWithBank(stage.key)}
                      className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline"
                      title="Reemplaza el texto del recuadro con estas preguntas"
                    >
                      Reemplazar en recuadro
                    </button>
                    <button
                      type="button"
                      onClick={() => addSelected(stage.key)}
                      className="text-[11px] font-semibold text-violet-700 hover:text-violet-900"
                      title="Agrega las preguntas marcadas (o todas si ninguna está marcada) al recuadro"
                    >
                      + Agregar al recuadro
                    </button>
                  </div>
                </div>
                <ul className="space-y-1">
                  {list.map((q, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="mt-0.5 rounded text-violet-600"
                        checked={!!checked[`${stage.key}:${i}`]}
                        onChange={(e) =>
                          setChecked((prev) => ({ ...prev, [`${stage.key}:${i}`]: e.target.checked }))
                        }
                      />
                      <span className="text-slate-700">{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AutoDraftAllFichaButton() {
  const [drafting, setDrafting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function runAll() {
    const prob = getVal("f-problematica").trim();
    if (!prob) {
      alert("Por favor escribe primero la Problemática en Datos Generales para redactar la ficha con IA.");
      const el = document.getElementById("f-problematica");
      el?.focus();
      return;
    }
    setDrafting(true);
    setStatus("Redactando diagnóstico, objetivos y declaraciones...");
    try {
      const c = ctx();
      // 1. Diagnóstico, Objetivos y Declaración inicial
      const [diagRes, objRes, initRes] = await Promise.all([
        draftFichaField("diagnostico", getVal("f-diagnostico"), c),
        draftFichaField("objetivos", getVal("f-objetivos"), c),
        draftFichaField("declaracion_inicial", getVal("f-declaracion_inicial"), c),
      ]);
      if (diagRes.text) setVal("f-diagnostico", diagRes.text);
      if (objRes.text) setVal("f-objetivos", objRes.text);
      if (initRes.text) setVal("f-declaracion_inicial", initRes.text);

      // 2. Preguntas restaurativas para los 4 recuadros
      setStatus("Generando preguntas para los 4 recuadros...");
      const questRes = await suggestCircleQuestions(prob, {
        circleType: c.circleType,
        participantType: c.participantType,
        modality: c.circleModality,
        participantsCount: getVal("f-participants_count"),
      });
      if ("questions" in questRes) {
        if (questRes.questions.q_icebreaker?.length) setVal("f-q_icebreaker", questRes.questions.q_icebreaker.join("\n"));
        if (questRes.questions.q_intro?.length) setVal("f-q_intro", questRes.questions.q_intro.join("\n"));
        if (questRes.questions.q_develop?.length) setVal("f-q_develop", questRes.questions.q_develop.join("\n"));
        if (questRes.questions.q_actions?.length) setVal("f-q_actions", questRes.questions.q_actions.join("\n"));
      }

      // 3. Declaración de cierre y conclusiones
      setStatus("Redactando declaración de cierre y conclusiones...");
      const [closeRes, concRes] = await Promise.all([
        draftFichaField("declaracion_cierre", getVal("f-declaracion_cierre"), c),
        draftFichaField("conclusion", getVal("f-conclusion"), c),
      ]);
      if (closeRes.text) setVal("f-declaracion_cierre", closeRes.text);
      if (concRes.text) setVal("f-conclusion", concRes.text);

      setStatus("✅ ¡Toda la ficha ha sido completada con IA según la problemática!");
      setTimeout(() => setStatus(null), 6000);
    } catch {
      setStatus("⚠️ Ocurrió un error al redactar con IA.");
    } finally {
      setDrafting(false);
    }
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-violet-50/90 border border-violet-200 rounded-xl shadow-xs">
      <div className="space-y-0.5">
        <p className="text-xs font-bold text-violet-950 flex items-center gap-1.5">
          <span>✨</span>
          <span>Asistente Integral de la Ficha Restaurativa</span>
        </p>
        <p className="text-[11px] text-slate-600">
          Completa todos los recuadros de la ficha (Diagnóstico, Objetivos, Declaraciones, las 4 fases de preguntas y Conclusiones) según la problemática.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={runAll}
          disabled={drafting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400 bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60 text-xs px-3.5 py-1.5 font-semibold shadow-sm transition-colors"
        >
          <span>✨</span>
          <span>{drafting ? "Redactando con IA..." : "Completar toda la ficha con IA"}</span>
        </button>
      </div>
      {status && <p className="text-xs text-violet-900 font-medium w-full mt-1">{status}</p>}
    </div>
  );
}

export default function FichaCirculoForm({
  mode,
  fichaId,
  prefill,
  initialData,
}: {
  mode: "create" | "edit";
  fichaId?: string;
  prefill: Prefill;
  initialData?: RestorativeCircleFichaRow;
}) {
  const v = (k: string): string => {
    const fromInitial = initialData ? (initialData as unknown as Record<string, unknown>)[k] : undefined;
    if (fromInitial != null) return String(fromInitial);
    const p = prefill[k];
    return p == null ? "" : String(p);
  };

  const [physicalFileRef, setPhysicalFileRef] = useState(initialData?.physical_file_ref || "");
  const [physicalEvidenceUrl, setPhysicalEvidenceUrl] = useState(initialData?.physical_evidence_url || "");
  const [physicalEvidenceName, setPhysicalEvidenceName] = useState("");

  function handleEvidenceUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      alert("El archivo no debe exceder los 15 MB.");
      return;
    }
    setPhysicalEvidenceName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPhysicalEvidenceUrl((ev.target?.result as string) || "");
    };
    reader.readAsDataURL(file);
  }

  const action = mode === "edit" ? updateCircleFicha.bind(null, fichaId!) : createCircleFicha;

  const Label = ({ children }: { children: React.ReactNode }) => (
    <label className="label text-xs">{children}</label>
  );

  const IN = ({ name, type = "text", w, voice }: { name: string; type?: string; w?: string; voice?: boolean }) => (
    <div className={w}>
      <div className="flex items-center justify-between">
        <Label>{LABELS[name] || name}</Label>
        {voice && <VoiceDictationButton targetId={`f-${name}`} />}
      </div>
      <input id={`f-${name}`} name={name} type={type} defaultValue={v(name)} className="input text-sm" />
    </div>
  );

  const TA = ({
    name,
    rows = 4,
    ai,
    hint,
  }: {
    name: string;
    rows?: number;
    ai?: AiFieldKey;
    hint?: string;
  }) => (
    <div>
      <div className="flex items-center justify-between mb-1">
        <Label>{LABELS[name] || name}</Label>
        <div className="flex items-center gap-2">
          <VoiceDictationButton targetId={`f-${name}`} />
          {ai && <AiButton fieldKey={ai} targetId={`f-${name}`} />}
        </div>
      </div>
      <textarea id={`f-${name}`} name={name} rows={rows} defaultValue={v(name)} className="textarea text-sm" />
      {hint && <p className="text-[11px] text-slate-400 mt-0.5">{hint}</p>}
    </div>
  );

  return (
    <form action={action} className="card p-6 space-y-6 max-w-4xl">
      <input type="hidden" name="case_file_id" defaultValue={v("case_file_id")} />
      <input type="hidden" name="student_id" defaultValue={v("student_id")} />
      <input type="hidden" name="ficha_code" defaultValue={v("ficha_code")} />

      <AutoDraftAllFichaButton />

      {mode === "create" && (
        <p className="text-xs text-slate-500">
          El código de la ficha se asigna automáticamente al guardar.
          {v("case_file_id") && " Esta ficha quedará vinculada al caso."}
        </p>
      )}

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Datos generales</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {IN({ name: "center_name", voice: true })}
          {IN({ name: "district_name", voice: true })}
          {IN({ name: "facilitator_name", voice: true })}
          <div>
            <Label>{LABELS.circle_type}</Label>
            <select
              id="f-circle_type"
              name="circle_type"
              defaultValue={v("circle_type") || "Reactivo"}
              className="select text-sm"
            >
              {CIRCLE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>{LABELS.circle_modality}</Label>
            <select
              id="f-circle_modality"
              name="circle_modality"
              defaultValue={v("circle_modality") || "grupal"}
              className="select text-sm"
            >
              {CIRCLE_MODALITIES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Define si la IA formula preguntas para el grupo o dirigidas por rol (quien causó el daño / quien fue afectado).
            </p>
          </div>
          {IN({ name: "participants_count" })}
          {IN({ name: "participant_type", voice: true })}
          {IN({ name: "circle_date", type: "date" })}
          {IN({ name: "circle_time", type: "time" })}
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between mb-1">
            <Label>{LABELS.problematica}</Label>
            <VoiceDictationButton targetId="f-problematica" />
          </div>
          <input id="f-problematica" name="problematica" defaultValue={v("problematica")} className="input text-sm" />
          <p className="text-[11px] text-slate-400 mt-0.5">
            Ej.: Acoso escolar, conflicto entre pares, violencia entre estudiantes, convivencia de aula.
          </p>
        </div>
      </section>

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">1) Diágnostico de la problemática</h3>
        {TA({ name: "diagnostico", rows: 6, ai: "diagnostico" })}
      </section>

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">2) Objetivo(s) del círculo restaurativo</h3>
        {TA({ name: "objetivos", rows: 3, ai: "objetivos", hint: "Un objetivo por línea." })}
      </section>

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">
          3) Declaración afectiva / declaración inicial
        </h3>
        {TA({ name: "declaracion_inicial", rows: 6, ai: "declaracion_inicial" })}
      </section>

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">4) Preguntas restaurativas</h3>
        <QuestionGenerator caseFileId={v("case_file_id") || undefined} />
        <div className="space-y-4 mt-4">
          {QUESTION_STAGES.map((stage) => (
            <div key={stage.key}>
              <div className="flex items-center justify-between mb-1">
                <Label>
                  {stage.numeral}. {stage.title}
                </Label>
                <div className="flex items-center gap-2">
                  <VoiceDictationButton targetId={`f-${stage.key}`} />
                  <AiButton fieldKey={stage.key as AiFieldKey} targetId={`f-${stage.key}`} />
                </div>
              </div>
              <textarea
                id={`f-${stage.key}`}
                name={stage.key}
                rows={stage.key === "q_develop" ? 6 : 3}
                defaultValue={v(stage.key)}
                className="textarea text-sm"
              />
              <p className="text-[11px] text-slate-400 mt-0.5">Una pregunta por línea.</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">5) Declaración de cierre</h3>
        {TA({ name: "declaracion_cierre", rows: 4, ai: "declaracion_cierre" })}
      </section>

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">6) Informe del círculo realizado</h3>
        {TA({ name: "informe_circulo", rows: 7, ai: "informe_circulo" })}
      </section>

      <section>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">
          7) Conclusión de la información recolectada
        </h3>
        {TA({ name: "conclusion", rows: 5, ai: "conclusion", hint: "Una conclusión por línea." })}
      </section>

      {/* Respaldo Físico DECE y Evidencia de Auditoría Distrital */}
      <section className="bg-amber-50/70 p-5 rounded-xl border border-amber-200 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
            <span>📁</span> Respaldo Físico DECE y Evidencia de Auditoría Distrital
          </span>
          <span className="text-[11px] text-amber-700 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full font-medium">
            Normativa Ministerial
          </span>
        </div>
        <p className="text-xs text-amber-800/90 leading-relaxed">
          Permite registrar la ubicación en archivador físico institucional de la ficha técnica firmada en papel, y adjuntar el escaneo o foto para auditoría distrital.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-amber-900 mb-1">
              Ubicación en Archivo Físico Institucional
            </label>
            <input
              type="text"
              name="physical_file_ref"
              value={physicalFileRef}
              onChange={(e) => setPhysicalFileRef(e.target.value)}
              placeholder="Ej. Carpeta DECE 2026 / Fichas de Círculos / Exp #14"
              className="w-full text-xs rounded-lg border border-amber-300 bg-white px-3 py-2 text-slate-800 placeholder-slate-400 focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-amber-900 mb-1">
              Adjuntar Foto o Escaneo de la Ficha Firmada (PDF o Imagen)
            </label>
            <input type="hidden" name="physical_evidence_url" value={physicalEvidenceUrl} />
            {physicalEvidenceUrl ? (
              <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-amber-300">
                <span className="text-xs text-emerald-800 font-medium flex items-center gap-1.5 truncate max-w-[200px]">
                  <span>📎</span> {physicalEvidenceName || "Ficha_Firmada_Escaneada"}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={physicalEvidenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Ver
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setPhysicalEvidenceUrl("");
                      setPhysicalEvidenceName("");
                    }}
                    className="text-xs text-rose-600 hover:underline font-medium"
                  >
                    Quitar
                  </button>
                </div>
              </div>
            ) : (
              <input
                type="file"
                accept="application/pdf,image/*"
                onChange={handleEvidenceUpload}
                className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-amber-100 file:text-amber-800 hover:file:bg-amber-200 cursor-pointer"
              />
            )}
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button type="submit" className="btn-primary">
          {mode === "edit" ? "Guardar cambios" : "Guardar y ver ficha"}
        </button>
      </div>
      <GuiaArchivoFisico documento="circulo_restaurativo" />
    </form>
  );
}

const LABELS: Record<string, string> = {
  center_name: "Centro educativo",
  district_name: "Distrito educativo",
  facilitator_name: "Facilitador / facilitadora",
  circle_type: "Tipo de círculo restaurativo",
  circle_modality: "Modalidad del círculo",
  participants_count: "N.º participantes",
  participant_type: "Tipo de participantes",
  problematica: "Problemática",
  circle_date: "Fecha del círculo restaurativo",
  circle_time: "Horario del círculo restaurativo",
  diagnostico: "Diágnostico de la problemática",
  objetivos: "Objetivo(s) del círculo restaurativo",
  declaracion_inicial: "Declaración afectiva / declaración inicial",
  declaracion_cierre: "Declaración de cierre",
  informe_circulo: "Informe del círculo realizado",
  conclusion: "Conclusión de la información recolectada",
};
