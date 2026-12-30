/**
 * Informes mensuales del representante sobre el acompañamiento psicológico externo, cuando no
 * autorizó la atención del DECE (Art. 21, Acuerdo MINEDEC-MINEDEC-2026-00044-A).
 *
 * El artículo dice «mensualmente» sin fijar desde qué día. Criterio de SADEX: se cuenta por meses
 * calendario desde el mes siguiente a la negativa, y un mes falta cuando ya terminó sin informe.
 */
import { db } from "./db";

export const TIPO_INFORME_EXTERNO = "Informe mensual del acompañamiento externo";
/** El Acuerdo rige desde su suscripción: no se exigen informes por meses anteriores. */
const VIGENCIA_ACUERDO = "2026-05-20";
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const esMes = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** "2027-01" → "enero 2027". */
export const etiquetaMes = (m: string) => (esMes(m) ? `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}` : m);

export function mesSiguiente(m: string): string {
  const [a, n] = m.split("-").map(Number);
  return n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, "0")}`;
}

/** Meses completos que ya debían informarse: del siguiente a la negativa al anterior a hoy. */
export function mesesExigibles(desde: string, hoy: string): string[] {
  const inicio = desde > VIGENCIA_ACUERDO ? desde : VIGENCIA_ACUERDO;
  const out: string[] = [];
  for (let m = mesSiguiente(inicio.slice(0, 7)); m < hoy.slice(0, 7); m = mesSiguiente(m)) out.push(m);
  return out;
}

interface Decision {
  decision: string;
  fecha: string;
}

/** Inicio de la negativa vigente: volver a registrar otro NO AUTORIZO no reinicia la cuenta. */
export function inicioNegativa(decisiones: Decision[]): string | null {
  if (decisiones[decisiones.length - 1]?.decision !== "NO_AUTORIZO") return null;
  let inicio: string | null = null;
  for (const d of decisiones) {
    if (d.decision === "AUTORIZO") inicio = null;
    else if (d.decision === "NO_AUTORIZO" && !inicio) inicio = d.fecha;
  }
  return inicio;
}

const FECHA = "COALESCE(p.consent_date, substr(p.created_at, 1, 10))";

export interface EstadoInformesExternos {
  desde: string;
  faltan: string[];
  mesActual: string;
  /** Este mes ya se exige (la negativa es de un mes anterior) y todavía no hay informe. */
  pendienteEsteMes: boolean;
  /** Hay un acta registrada en SADEX desde la negativa (no indica si está firmada). */
  hayActa: boolean;
}

/** Estado del caso, o null si el representante no tiene una negativa vigente. */
export function estadoInformesExternos(caseId: string, hoy: string): EstadoInformesExternos | null {
  const desde = inicioNegativa(
    db
      .prepare(`SELECT p.decision, ${FECHA} AS fecha FROM psychosocial_consents p WHERE p.case_file_id = ? ORDER BY fecha, p.created_at`)
      .all(caseId) as Decision[]
  );
  if (!desde) return null;
  const recibidos = new Set(
    (db.prepare("SELECT report_month AS m FROM external_care_reports WHERE case_file_id = ?").all(caseId) as { m: string }[]).map((r) => r.m)
  );
  const mesActual = hoy.slice(0, 7);
  return {
    desde,
    faltan: mesesExigibles(desde, hoy).filter((m) => !recibidos.has(m)),
    mesActual,
    pendienteEsteMes: desde.slice(0, 7) < mesActual && !recibidos.has(mesActual),
    hayActa: !!db.prepare("SELECT 1 FROM case_corresponsibility_acts WHERE case_file_id = ? AND substr(act_date, 1, 10) >= ? LIMIT 1").get(caseId, desde),
  };
}

/** Casos abiertos de la institución a los que les falta al menos un informe mensual. */
export function casosConInformesFaltantes(institutionId: string, hoy: string): Map<string, string[]> {
  const casos = db
    .prepare(
      `SELECT DISTINCT cf.id FROM case_files cf JOIN psychosocial_consents p ON p.case_file_id = cf.id
        WHERE cf.institution_id = ? AND cf.status != 'CERRADO' AND p.decision = 'NO_AUTORIZO'`
    )
    .all(institutionId) as { id: string }[];
  const out = new Map<string, string[]>();
  for (const { id } of casos) {
    const faltan = estadoInformesExternos(id, hoy)?.faltan ?? [];
    if (faltan.length) out.set(id, faltan);
  }
  return out;
}
