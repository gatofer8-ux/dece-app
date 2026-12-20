"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { useToastOnChange } from "@/components/Toast";
import { saveReportNumberingAction, type NumberingActionState } from "./numbering-actions";
import {
  NUMBERED_REPORT_TYPES,
  cleanTypeCode,
  buildTeamReportNumberString,
  buildReportNumberString,
  type ReportNumberingMode,
} from "@/lib/reportNumberingShared";

const initialState: NumberingActionState = { error: null };

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary text-xs px-5 py-2 disabled:opacity-60">
      {pending ? "Guardando..." : "Guardar numeración"}
    </button>
  );
}

export default function ReportNumberingForm({
  mode: initialMode,
  codes: initialCodes,
  lastNumbers,
  siglasSinInstitucion = [],
  parts,
}: {
  mode: ReportNumberingMode;
  /** Sigla por tipo de documento. */
  codes: Record<string, string>;
  /** Último número emitido por sigla en el año lectivo activo. */
  lastNumbers: Record<string, number>;
  /** Siglas cuyo número va sin el código de la institución. */
  siglasSinInstitucion?: string[];
  parts: { mineduc: string; zone: string; district: string; institution: string; dece: string; schoolYear: string };
}) {
  const [state, formAction] = useFormState(saveReportNumberingAction, initialState);
  const [mode, setMode] = useState<ReportNumberingMode>(initialMode);
  const [codes, setCodes] = useState<Record<string, string>>(initialCodes);
  const [lasts, setLasts] = useState<Record<string, string>>(() =>
    Object.fromEntries(NUMBERED_REPORT_TYPES.map((t) => [t.type, String(lastNumbers[initialCodes[t.type]] ?? 0)]))
  );
  const [sinInst, setSinInst] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NUMBERED_REPORT_TYPES.map((t) => [t.type, siglasSinInstitucion.includes(initialCodes[t.type])]))
  );
  useToastOnChange(state.error, "error");
  useToastOnChange(state.savedMessage, "success");

  const teamExample = buildTeamReportNumberString({
    zone: parts.zone,
    district: parts.district,
    institution: parts.institution,
    dece: parts.dece,
    typeCode: codes.SITUACIONAL || "IT",
    schoolYear: parts.schoolYear,
    sequence: (parseInt(lasts.SITUACIONAL || "0", 10) || 0) + 1,
  });
  const professionalExample = buildReportNumberString({
    mineduc: parts.mineduc,
    zone: parts.zone,
    district: parts.district,
    institution: parts.institution,
    dece: parts.dece,
    professional: "MJ",
    schoolYear: parts.schoolYear,
    sequence: 1,
  });

  return (
    <form action={formAction} className="card p-4 space-y-4">
      <div>
        <h2 className="text-sm font-semibold">Numeración de informes del DECE</h2>
        <p className="text-xs text-slate-500">
          Elige cómo numera tu equipo los informes. Los demás datos del número (zona, distrito, siglas de la
          institución y DECE) se toman de la sección de membrete de abajo.
        </p>
      </div>

      <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className={`rounded-lg border p-3 cursor-pointer text-xs ${mode === "PROFESIONAL" ? "border-sky-500 ring-1 ring-sky-500" : "border-slate-200"}`}>
          <span className="flex items-center gap-2 font-semibold">
            <input type="radio" name="report_numbering_mode" value="PROFESIONAL" checked={mode === "PROFESIONAL"} onChange={() => setMode("PROFESIONAL")} />
            Por profesional (formato Mineduc)
          </span>
          <span className="block mt-1 text-slate-500">Un solo contador para todos los informes, con las iniciales de quien lo elabora.</span>
          <span className="block mt-1 font-mono text-[11px] break-all">{professionalExample}</span>
        </label>
        <label className={`rounded-lg border p-3 cursor-pointer text-xs ${mode === "EQUIPO_TIPO" ? "border-sky-500 ring-1 ring-sky-500" : "border-slate-200"}`}>
          <span className="flex items-center gap-2 font-semibold">
            <input type="radio" name="report_numbering_mode" value="EQUIPO_TIPO" checked={mode === "EQUIPO_TIPO"} onChange={() => setMode("EQUIPO_TIPO")} />
            Por equipo y tipo de documento
          </span>
          <span className="block mt-1 text-slate-500">Todo el equipo DECE comparte un contador por cada tipo de documento, con su sigla.</span>
          <span className="block mt-1 font-mono text-[11px] break-all">{teamExample}</span>
        </label>
      </fieldset>

      {mode === "EQUIPO_TIPO" && (
        <div className="space-y-2">
          <p className="text-xs text-slate-500">
            Año lectivo activo: <span className="font-semibold">{parts.schoolYear}</span>. Si el equipo ya emitió documentos
            antes de usar SADEX, escribe el último número emitido para que la numeración continúe desde el siguiente.
            Dos tipos con la misma sigla comparten contador.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-1 pr-2 font-medium">Tipo de documento</th>
                  <th className="py-1 pr-2 font-medium">Sigla</th>
                  <th className="py-1 pr-2 font-medium">Último número emitido</th>
                  <th className="py-1 pr-2 font-medium" title="Para siglas que en la matriz de la institución se escriben sin el código de la institución">
                    Sin «{parts.institution}»
                  </th>
                  <th className="py-1 font-medium">Siguiente número</th>
                </tr>
              </thead>
              <tbody>
                {NUMBERED_REPORT_TYPES.map((t) => {
                  const code = cleanTypeCode(codes[t.type]) || t.defaultCode;
                  const next = (parseInt(lasts[t.type] || "0", 10) || 0) + 1;
                  return (
                    <tr key={t.type} className="border-t border-slate-100">
                      <td className="py-1.5 pr-2">{t.label}</td>
                      <td className="py-1.5 pr-2">
                        <input
                          name={`code_${t.type}`}
                          value={codes[t.type] || ""}
                          onChange={(e) => setCodes((c) => ({ ...c, [t.type]: e.target.value.toUpperCase() }))}
                          maxLength={6}
                          className="input text-xs w-20 font-mono uppercase"
                          aria-label={`Sigla de ${t.label}`}
                        />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input
                          name={`last_${t.type}`}
                          type="number"
                          min={0}
                          max={9999}
                          value={lasts[t.type] ?? "0"}
                          onChange={(e) => setLasts((l) => ({ ...l, [t.type]: e.target.value }))}
                          className="input text-xs w-24"
                          aria-label={`Último número emitido de ${t.label}`}
                        />
                      </td>
                      <td className="py-1.5 pr-2 text-center">
                        <input
                          type="checkbox"
                          name={`noinst_${t.type}`}
                          checked={!!sinInst[t.type]}
                          onChange={(e) => setSinInst((m) => ({ ...m, [t.type]: e.target.checked }))}
                          aria-label={`Número de ${t.label} sin el código de la institución`}
                        />
                      </td>
                      <td className="py-1.5 font-mono text-[11px] whitespace-nowrap">
                        {buildTeamReportNumberString({
                          zone: parts.zone,
                          district: parts.district,
                          institution: parts.institution,
                          dece: parts.dece,
                          typeCode: code,
                          schoolYear: parts.schoolYear,
                          sequence: next,
                          omitInstitution: !!sinInst[t.type],
                        })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === "PROFESIONAL" &&
        NUMBERED_REPORT_TYPES.map((t) => (
          <span key={t.type}>
            <input type="hidden" name={`code_${t.type}`} value={codes[t.type] || ""} />
            {sinInst[t.type] && <input type="hidden" name={`noinst_${t.type}`} value="on" />}
          </span>
        ))}

      <div className="flex justify-end">
        <SaveButton />
      </div>
    </form>
  );
}
