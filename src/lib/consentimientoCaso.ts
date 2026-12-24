// Decisión del representante en el consentimiento informado para la atención psicosocial, para
// los documentos que redacta la IA. Si NO autoriza, el DECE no brinda atención psicosocial
// directa, salvo la contención en situación de crisis (criterio confirmado por el profesional);
// las obligaciones de protección, la derivación aceptada y el seguimiento institucional siguen.
import { db } from "./db";
import { esAtencionPsicosocialDirecta } from "./carePlanAcciones";

export interface ConsentimientoCaso {
  decision: "AUTORIZO" | "NO_AUTORIZO" | "PENDIENTE";
  fecha: string;
  motivo?: string;
}

/** Último consentimiento registrado del caso (hasta la fecha indicada, si se da). */
export function ultimoConsentimiento(caseId: string, hasta?: string): ConsentimientoCaso | null {
  try {
    const c = db
      .prepare(
        `SELECT decision, reason, COALESCE(consent_date, substr(created_at, 1, 10)) AS fecha
           FROM psychosocial_consents
          WHERE case_file_id = ? AND COALESCE(consent_date, substr(created_at, 1, 10)) <= ?
          ORDER BY fecha DESC, created_at DESC LIMIT 1`
      )
      .get(caseId, hasta || "9999-12-31") as { decision: string; reason: string | null; fecha: string } | undefined;
    if (!c) return null;
    const decision = c.decision === "AUTORIZO" || c.decision === "NO_AUTORIZO" ? c.decision : "PENDIENTE";
    return { decision, fecha: c.fecha, motivo: c.reason || undefined };
  } catch {
    return null;
  }
}

const aDmy = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

/** Instrucción para la IA cuando el representante no autorizó la atención ("" en otro caso). */
export function reglaNoAutorizacion(c: ConsentimientoCaso | null): string {
  if (c?.decision !== "NO_AUTORIZO") return "";
  return `CONSENTIMIENTO INFORMADO: el ${aDmy(c.fecha)} el representante legal NO AUTORIZÓ la atención psicosocial del DECE${c.motivo ? ` (motivo registrado: ${c.motivo.slice(0, 200)})` : ""}.
- Desde esa fecha no afirmes ni recomiendes atención psicosocial directa del DECE (sesiones, contención programada, orientación o acompañamiento psicosocial, intervención individual o familiar). Lo realizado antes de esa fecha sí puede mencionarse, tal como consta en el expediente: no lo describas como «en situación de crisis» ni le cambies el carácter si la fuente no lo dice.
- Sí se permite y puede mencionarse: la contención emocional en situación de crisis, la derivación a servicios externos si el representante la acepta, el seguimiento institucional (asistencia, rendimiento, convivencia) y las obligaciones de protección.
- Registra la decisión del representante como lo que refirió, sin juzgarla.`;
}

/** Aviso si un texto generado parece describir atención directa del DECE sin autorización. */
export function avisoNoAutorizacion(c: ConsentimientoCaso | null, texto: string): string | undefined {
  if (c?.decision !== "NO_AUTORIZO") return undefined;
  const frases = texto.split(/(?<=[.;])\s+|\n+/).filter((f) => esAtencionPsicosocialDirecta(f));
  if (frases.length === 0) return undefined;
  return `El representante no autorizó la atención psicosocial (${aDmy(c.fecha)}). Revise que el texto no presente como brindada o recomendada atención directa del DECE posterior a esa fecha (salvo contención en crisis): «${frases[0].slice(0, 120)}».`;
}
