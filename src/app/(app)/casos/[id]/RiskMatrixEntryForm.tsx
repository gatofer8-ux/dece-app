import AIAssistButton from "@/components/AIAssistButton";
import { currentReportMonth } from "@/lib/riskMatrix";
import { cargarCaso } from "@/lib/matrices18d02";
import { CAMPOS_RPS, SECCIONES_RPS, filaRpsEis, fueraDeRpsEis, type SeccionRps } from "@/lib/matrizRpsEis";
import type { CaseFileRow, InstitutionRow, RiskMatrixEntryRow } from "@/lib/types";
import { db } from "@/lib/db";
import { upsertRiskMatrixEntry } from "../actions";

/** Datos del caso para la Matriz RPS-EIS: las columnas con lista del formato solo se eligen, no se escriben. */
export default function RiskMatrixEntryForm({ caseFile, entries, userName }: { caseFile: CaseFileRow; entries: RiskMatrixEntryRow[]; userName: string }) {
  const mes = currentReportMonth();
  // La del mes actual o, si no hay, la última: así no se vuelve a elegir todo cada mes.
  const entrada = entries.find((e) => e.report_month === mes) ?? entries[0];
  const caso = cargarCaso(caseFile.id, caseFile.institution_id);
  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(caseFile.institution_id) as InstitutionRow;
  const fila = caso ? filaRpsEis({ ...caso, entrada }, ie) : {};
  const sexual = fueraDeRpsEis(caseFile.risk_type);
  const agresora = caseFile.student_role === "PRESUNTA_AGRESORA";
  const secciones = (Object.keys(SECCIONES_RPS) as SeccionRps[]).filter((s) => !(agresora && s === "victima"));

  return (
    <form key={entrada?.updated_at ?? "nueva"} action={upsertRiskMatrixEntry.bind(null, caseFile.id)} className="space-y-4 mt-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label className="block text-xs text-slate-600">
          Mes de reporte *
          <input type="month" name="report_month" defaultValue={mes} className="input text-xs !py-1.5 mt-1" required />
        </label>
        <label className="block text-xs text-slate-600">
          Fecha de registro en la IE
          <input type="date" name="knowledge_date" defaultValue={(entrada?.knowledge_date || caseFile.detection_date || "").slice(0, 10)} className="input text-xs !py-1.5 mt-1" />
        </label>
        <label className="block text-xs text-slate-600">
          Quien registra
          <input name="registered_by_name" defaultValue={entrada?.registered_by_name || userName} className="input text-xs !py-1.5 mt-1" />
        </label>
      </div>

      {sexual ? (
        <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          El formato RPS-EIS no incluye violencia sexual, así que este caso no sale en ese Excel. Se reporta en la matriz de tipologías; aquí puedes guardar los datos que ella usa.
          <input type="hidden" name="case_type" value="Violencia sexual" />
        </p>
      ) : (
        secciones.map((s) => (
          <fieldset key={s}>
            <legend className="text-xs font-semibold text-slate-600 mb-1">{SECCIONES_RPS[s]}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CAMPOS_RPS.filter((c) => c.seccion === s).map((c) => (
                <label key={c.clave} className="block text-xs text-slate-600">
                  {c.etiqueta}
                  {c.clave === "case_type" ? " *" : ""}
                  <select name={c.clave} required={c.clave === "case_type"} defaultValue={String(fila[c.columna] ?? "")} className="select text-xs !py-1.5 mt-1">
                    <option value="">Elegir...</option>
                    {c.opciones.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
        ))
      )}

      <details open={sexual}>
        <summary className="text-xs text-brand-700 cursor-pointer">Datos para otras matrices del distrito</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
          <label className="block text-xs text-slate-600">
            N° trámite en distrito
            <input name="district_case_number" defaultValue={entrada?.district_case_number || ""} className="input text-xs !py-1.5 mt-1" />
          </label>
          <label className="block text-xs text-slate-600">
            Fecha de ingreso en distrito
            <input type="date" name="district_intake_date" defaultValue={entrada?.district_intake_date?.slice(0, 10) || ""} className="input text-xs !py-1.5 mt-1" />
          </label>
        </div>
      </details>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor={`matrix-obs-${caseFile.id}`} className="text-xs text-slate-600">Observaciones y/o nudos críticos (solo si aplica)</label>
          <AIAssistButton targetId={`matrix-obs-${caseFile.id}`} caseId={caseFile.id} fieldLabel="Observaciones en matriz de riesgo" />
        </div>
        <textarea id={`matrix-obs-${caseFile.id}`} name="observations" rows={2} defaultValue={entrada?.observations || ""} className="textarea text-xs" />
      </div>
      <button type="submit" className="btn-secondary text-xs w-full">Guardar en la matriz</button>
    </form>
  );
}
