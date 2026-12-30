// Decisión del representante en el consentimiento informado para la atención psicosocial, para
// los documentos que redacta la IA. Si NO autoriza, el DECE no brinda atención psicosocial
// directa ni se acerca al estudiante, salvo en situación de riesgo o de crisis (criterio confirmado por el profesional);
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
- Desde esa fecha el DECE no se acerca al estudiante (ni entrevistas, ni diálogos, ni sesiones), salvo situación de riesgo o de crisis.
- Desde esa fecha no afirmes ni recomiendes atención psicosocial directa del DECE (sesiones, contención programada, orientación o acompañamiento psicosocial, intervención individual o familiar). Lo realizado antes de esa fecha sí puede mencionarse, tal como consta en el expediente: no lo describas como «en situación de crisis» ni le cambies el carácter si la fuente no lo dice.
- Sí se permite y puede mencionarse: el acercamiento y la contención emocional en situación de riesgo o de crisis, la derivación a servicios externos si el representante la acepta, el seguimiento institucional (asistencia, rendimiento, convivencia) y las obligaciones de protección.
- Registra la decisión del representante como lo que refirió, sin juzgarla.`;
}

/** Aviso si un texto generado parece describir atención directa del DECE sin autorización. */
export function avisoNoAutorizacion(c: ConsentimientoCaso | null, texto: string): string | undefined {
  if (c?.decision !== "NO_AUTORIZO") return undefined;
  const frases = texto.split(/(?<=[.;])\s+|\n+/).filter((f) => esAtencionPsicosocialDirecta(f));
  if (frases.length === 0) return undefined;
  return `El representante no autorizó la atención psicosocial (${aDmy(c.fecha)}). Revise que el texto no presente como brindada o recomendada atención directa del DECE posterior a esa fecha (salvo situación de riesgo o de crisis): «${frases[0].slice(0, 120)}».`;
}

/**
 * Acuerdo Ministerial Nro. MINEDEC-MINEDEC-2026-00044-A (20 de mayo de 2026), Artículo 21
 * («Corresponsabilidad de las familias»), tercer inciso, transcrito del texto oficial.
 */
export const ART21_ACUERDO_44A =
  "En caso de haber juicios razonables para la negativa por parte de las madres, padres, representantes legales y/o adultos cuidadores del estudiante, estos deberán firmar un acta de compromiso e informar, mensualmente, del acompañamiento psicológico externo que debe recibir el o la estudiante. Si el representante legal no acepta firmar el acta de compromiso o no informe mensualmente del acompañamiento externo que recibe su representado, se deberá elaborar el reporte de hecho de violencia y remitir a la máxima autoridad institucional para activar inmediatamente la ruta por negligencia.";

/** Enunciado que abre los acuerdos del acta de corresponsabilidad cuando el representante no autoriza. */
export function enunciadoNoAutorizacionActa(c: ConsentimientoCaso, refEstudiante = "el/la estudiante"): string {
  return `Ante la decisión del representante legal de no autorizar la atención psicosocial del Departamento de Consejería Estudiantil para ${refEstudiante}, registrada en el consentimiento informado del ${aDmy(c.fecha)}, y de conformidad con el Artículo 21 del Acuerdo Ministerial Nro. MINEDEC-MINEDEC-2026-00044-A, que dispone: «${ART21_ACUERDO_44A}», el representante legal suscribe la presente acta de compromiso.`;
}

const COMPROMISO_INFORME_MENSUAL = /mensual/i;
const COMPROMISO_EXTERNO = /extern/i;

/** Garantiza el compromiso del Art. 21: informar mensualmente del acompañamiento psicológico externo. */
export function conCompromisoInformeMensual(compromisos: string, refEstudiante = "el/la estudiante"): string {
  const lineas = compromisos.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lineas.some((l) => COMPROMISO_INFORME_MENSUAL.test(l) && COMPROMISO_EXTERNO.test(l))) return lineas.join("\n");
  const items = [
    `Informar mensualmente al DECE del acompañamiento psicológico externo que recibe ${refEstudiante}, con el respaldo de la institución que lo brinda.`,
    ...lineas.map((l) => l.replace(/^\d+[.)]\s*/, "")),
  ];
  return items.map((t, i) => `${i + 1}. ${t}`).join("\n");
}
