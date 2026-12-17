/**
 * Contexto para la IA del «Seguimiento al Plan de Acompañamiento Institucional» (informe
 * bimensual): SOLO los registros del caso con fecha dentro de los meses del periodo del
 * informe (seguimientos, atenciones, entrevistas, derivaciones, citas, planes, actas…),
 * en orden cronológico y seudonimizados.
 */
import { db } from "./db";
import { logger } from "./logger";
import { caseEntities, RISK_TYPE_LABELS } from "./caseContext";
import { pseudonymize, isHeightenedConfidentiality, minimalCaseContext } from "./aiPrivacy";
import type { CaseFileRow, StudentRow } from "./types";
import { INTERVENTION_TYPE_LABELS } from "./types";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export interface RangoPeriodo {
  desde: string; // YYYY-MM-DD
  hasta: string; // YYYY-MM-DD
}

/**
 * Rango de fechas del periodo bimensual. «Septiembre - Octubre» del año lectivo «2026-2027»
 * → 2026-09-01 a 2026-10-31. Los meses anteriores al mes de inicio del año lectivo
 * pertenecen al segundo año («Enero - Febrero» → 2027). Null si no se reconoce el periodo.
 */
export function rangoDelPeriodo(periodMonths: string, schoolYearText: string, mesInicioAnio = 9): RangoPeriodo | null {
  const texto = sinAcentos(periodMonths || "");
  const meses = MESES.map((m, i) => ({ i: i + 1, pos: texto.indexOf(m) })).filter((m) => m.pos >= 0).sort((a, b) => a.pos - b.pos);
  const anios = /(\d{4})\D+(\d{4})/.exec(schoolYearText || "") || /(\d{4})/.exec(schoolYearText || "");
  if (meses.length === 0 || !anios) return null;
  const a1 = Number(anios[1]);
  const a2 = anios[2] ? Number(anios[2]) : a1 + 1;
  const anioDe = (mes: number) => (mes >= mesInicioAnio ? a1 : a2);
  const primero = meses[0].i;
  const ultimo = meses[meses.length - 1].i;
  const y1 = anioDe(primero);
  let y2 = anioDe(ultimo);
  if (y2 < y1) y2 = y1;
  const finDeMes = new Date(Date.UTC(y2, ultimo, 0)).getUTCDate();
  const dd = (n: number) => String(n).padStart(2, "0");
  return { desde: `${y1}-${dd(primero)}-01`, hasta: `${y2}-${dd(ultimo)}-${dd(finDeMes)}` };
}

const fechaDmy = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || "s/f";
};

/** Recorta un texto largo para no desbordar el contexto. */
const corto = (v: unknown, max = 700): string => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

interface Registro {
  fecha: string;
  fuente: string;
  texto: string;
}

/** Mes de inicio del año lectivo de la institución (9 = septiembre, Sierra-Amazonía). */
function mesInicioDeInstitucion(institutionId: string, schoolYearText: string): number {
  try {
    const anio = /(\d{4})/.exec(schoolYearText || "")?.[1];
    const row = db
      .prepare(
        "SELECT start_date FROM school_years WHERE institution_id = ? AND start_date IS NOT NULL ORDER BY (substr(start_date,1,4) = ?) DESC, is_active DESC LIMIT 1"
      )
      .get(institutionId, anio || "") as { start_date: string } | undefined;
    const mes = Number(/^\d{4}-(\d{2})/.exec(row?.start_date || "")?.[1]);
    return mes >= 1 && mes <= 12 ? mes : 9;
  } catch {
    return 9;
  }
}

/** Reúne los registros del caso con fecha dentro del rango (inclusive). */
export function registrosDelPeriodo(caseId: string, rango: RangoPeriodo): Registro[] {
  const out: Registro[] = [];
  const consulta = (fuente: string, sql: string, armar: (r: Record<string, unknown>) => Registro | null) => {
    try {
      const filas = db.prepare(sql).all(caseId, rango.desde, rango.hasta) as Record<string, unknown>[];
      for (const f of filas) {
        const r = armar(f);
        if (r && r.texto.trim()) out.push(r);
      }
    } catch (e) {
      logger.warn("ai-context", `registros del periodo omitidos (${fuente})`, e);
    }
  };
  const entre = (col: string) => `substr(${col},1,10) BETWEEN ? AND ?`;
  const partes = (...p: unknown[]) => p.filter((x): x is string => typeof x === "string" && x.length > 0).join(" | ");

  consulta("seguimiento", `SELECT * FROM case_actions WHERE case_file_id = ? AND ${entre("date")}`, (r) => ({
    fecha: String(r.date),
    fuente: `Seguimiento: ${corto(r.type, 120)}${r.intervention_type ? ` (${INTERVENTION_TYPE_LABELS[String(r.intervention_type)] || r.intervention_type})` : ""}`,
    texto: partes(r.description && `Descripción: ${corto(r.description)}`, r.observations && `Observaciones: ${corto(r.observations)}`),
  }));
  consulta("atención diaria", `SELECT * FROM daily_attentions WHERE case_file_id = ? AND ${entre("attention_date")}`, (r) => ({
    fecha: String(r.attention_date),
    fuente: `Atención diaria a ${corto(r.attendee_type, 60) || "s/d"}`,
    texto: partes(r.reason && `Motivo: ${corto(r.reason)}`, r.observations && `Observaciones: ${corto(r.observations)}`),
  }));
  consulta("entrevista", `SELECT * FROM case_interviews WHERE case_file_id = ? AND ${entre("application_date")}`, (r) => ({
    fecha: String(r.application_date),
    fuente: "Entrevista semiestructurada",
    texto: partes(
      r.emotional_state && `Estado emocional: ${corto(r.emotional_state, 400)}`,
      r.family_relation && `Dinámica familiar: ${corto(r.family_relation, 400)}`,
      r.academic_history && `Desempeño académico: ${corto(r.academic_history, 400)}`,
      r.summary && `Resumen: ${corto(r.summary)}`,
      r.recommendations && `Recomendaciones: ${corto(r.recommendations, 400)}`,
      r.commitment && `Compromisos: ${corto(r.commitment, 400)}`
    ),
  }));
  consulta("derivación", `SELECT * FROM referrals WHERE case_file_id = ? AND ${entre("referral_date")}`, (r) => ({
    fecha: String(r.referral_date),
    fuente: `Derivación ${r.scope === "INTERNA" ? "interna" : "externa"} a ${corto(r.destination_detail || r.institution, 160)}`,
    texto: partes(
      r.care_type_required && `Atención requerida: ${corto(r.care_type_required, 300)}`,
      r.actions_taken && `Acciones desarrolladas: ${corto(r.actions_taken)}`,
      r.status && `Estado: ${r.status}`,
      r.response_notes && `Respuesta de la entidad: ${corto(r.response_notes)}`,
      r.follow_up_date && `Fecha de seguimiento: ${fechaDmy(String(r.follow_up_date))}`
    ),
  }));
  consulta("cita", `SELECT * FROM appointments WHERE case_file_id = ? AND ${entre("date")}`, (r) => ({
    fecha: String(r.date),
    fuente: `Cita con ${corto(r.attendee_type, 60) || "s/d"}`,
    texto: partes(r.title && corto(r.title, 160), r.status && `Estado: ${r.status}`, r.notes && `Notas: ${corto(r.notes, 400)}`),
  }));
  consulta("plan de atención", `SELECT * FROM case_care_plans WHERE case_file_id = ? AND ${entre("plan_date")}`, (r) => ({
    fecha: String(r.plan_date),
    fuente: "Plan de atención psicosocial",
    texto: partes(r.intervention_types && `Tipos de intervención: ${corto(r.intervention_types, 300)}`, r.actions && `Acciones: ${corto(r.actions)}`, r.status && `Estado: ${r.status}`),
  }));
  consulta("observación áulica", `SELECT * FROM case_observation_sheets WHERE case_file_id = ? AND ${entre("observation_date")}`, (r) => ({
    fecha: String(r.observation_date),
    fuente: "Ficha de observación áulica",
    texto: partes(
      r.risk_level && `Nivel de riesgo: ${r.risk_level}`,
      r.observations && `Observaciones: ${corto(r.observations)}`,
      r.protective_factors && `Factores protectores: ${corto(r.protective_factors, 400)}`,
      r.institutional_actions && `Acciones institucionales: ${corto(r.institutional_actions, 400)}`
    ),
  }));
  consulta("socialización", `SELECT * FROM socialization_acts WHERE case_file_id = ? AND ${entre("act_date")}`, (r) => ({
    fecha: String(r.act_date),
    fuente: "Acta de socialización con docentes",
    texto: partes(r.psychosocial_strategies && `Estrategias: ${corto(r.psychosocial_strategies)}`, r.agreements && `Acuerdos: ${corto(r.agreements)}`),
  }));
  consulta("corresponsabilidad", `SELECT * FROM case_corresponsibility_acts WHERE case_file_id = ? AND ${entre("act_date")}`, (r) => ({
    fecha: String(r.act_date),
    fuente: "Acta de corresponsabilidad con el representante",
    texto: partes(
      r.agreements_and_commitments && `Acuerdos: ${corto(r.agreements_and_commitments)}`,
      r.commitments_representative && `Compromisos del representante: ${corto(r.commitments_representative, 400)}`,
      r.commitments_dece && `Compromisos del DECE: ${corto(r.commitments_dece, 400)}`,
      r.observations && `Observaciones: ${corto(r.observations, 400)}`
    ),
  }));
  consulta("visita domiciliaria", `SELECT * FROM home_visits WHERE case_file_id = ? AND ${entre("visit_date")}`, (r) => ({
    fecha: String(r.visit_date),
    fuente: "Visita domiciliaria",
    texto: partes(
      r.reason && `Motivo: ${corto(r.reason, 300)}`,
      r.rep_interview_summary && `Entrevista al representante: ${corto(r.rep_interview_summary, 400)}`,
      r.student_interview_summary && `Entrevista al estudiante: ${corto(r.student_interview_summary, 400)}`,
      r.observations && `Observaciones: ${corto(r.observations, 400)}`
    ),
  }));
  consulta("llamada", `SELECT * FROM case_call_logs WHERE case_file_id = ? AND ${entre("call_date")}`, (r) => ({
    fecha: String(r.call_date),
    fuente: `Llamada a ${corto(r.contact_relation, 60) || "contacto"}`,
    texto: partes(r.reason && `Motivo: ${corto(r.reason, 300)}`, r.result && `Resultado: ${corto(r.result, 400)}`, r.notes && `Notas: ${corto(r.notes, 300)}`),
  }));
  consulta("sesión de atención", `SELECT * FROM case_care_followups WHERE case_file_id = ? AND ${entre("session_date")}`, (r) => ({
    fecha: String(r.session_date),
    fuente: `Sesión de atención${r.intervention_type ? ` (${r.intervention_type})` : ""}`,
    texto: partes(r.description && `Descripción: ${corto(r.description)}`, r.observations && `Observaciones: ${corto(r.observations, 400)}`),
  }));
  consulta("acompañamiento", `SELECT * FROM case_accompaniment_reports WHERE case_file_id = ? AND ${entre("report_date")}`, (r) => ({
    fecha: String(r.report_date),
    fuente: "Informe técnico de acompañamiento",
    texto: partes(r.accompaniment_actions && `Acciones de acompañamiento: ${corto(r.accompaniment_actions)}`, r.academic_performance && `Desempeño académico: ${corto(r.academic_performance, 400)}`),
  }));
  consulta("asesoramiento", `SELECT * FROM authority_advisory_acts WHERE case_file_id = ? AND ${entre("act_date")}`, (r) => ({
    fecha: String(r.act_date),
    fuente: "Acta de asesoramiento a la autoridad",
    texto: partes(r.measures && `Medidas: ${corto(r.measures, 500)}`, r.conclusion && `Conclusión: ${corto(r.conclusion, 400)}`),
  }));

  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export interface ContextoBimensual {
  texto: string;
  rango: RangoPeriodo | null;
  registros: number;
}

const MAX_CONTEXTO = 16000;

export function buildBimonthlyContext(caseId: string, institutionId: string, periodMonths: string, schoolYearText: string): ContextoBimensual {
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as CaseFileRow | undefined;
  if (!caseFile) return { texto: "", rango: null, registros: 0 };
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow | undefined;
  const riskLabel = RISK_TYPE_LABELS[caseFile.risk_type] || caseFile.risk_type;
  const rango = rangoDelPeriodo(periodMonths, schoolYearText, mesInicioDeInstitucion(institutionId, schoolYearText));

  if (isHeightenedConfidentiality(caseFile.risk_type)) {
    return { texto: minimalCaseContext({ code: caseFile.code, riskLabel, status: caseFile.status, priority: caseFile.priority }), rango, registros: 0 };
  }

  const lineas: string[] = [
    `EXPEDIENTE: Código ${caseFile.code} | Tipo de caso: ${riskLabel}${caseFile.risk_type_other ? ` (${caseFile.risk_type_other})` : ""} | Estado: ${caseFile.status}`,
  ];
  if (!rango) {
    lineas.push(`PERIODO DEL INFORME: «${periodMonths}» del año lectivo ${schoolYearText} (no se pudo determinar el rango de fechas).`);
    lineas.push("No hay registros del periodo disponibles: usa [COMPLETAR] en todo lo que dependa de lo actuado en el periodo.");
    return { texto: pseudonymize(lineas.join("\n"), caseEntities(caseFile, student)), rango, registros: 0 };
  }

  const registros = registrosDelPeriodo(caseId, rango);
  lineas.push(`PERIODO DEL INFORME: ${periodMonths} del año lectivo ${schoolYearText}, del ${fechaDmy(rango.desde)} al ${fechaDmy(rango.hasta)}.`);
  if (registros.length === 0) {
    lineas.push("REGISTROS DEL PERIODO: ninguno. En SADEX no hay seguimientos, atenciones, entrevistas, derivaciones ni actas del caso con fecha dentro del periodo.");
  } else {
    lineas.push(`\n--- REGISTROS DEL CASO DENTRO DEL PERIODO (${registros.length}, en orden cronológico) ---`);
    let total = lineas.join("\n").length;
    let incluidos = 0;
    for (const r of registros) {
      const linea = `• ${fechaDmy(r.fecha)} · ${r.fuente}: ${r.texto}`;
      if (total + linea.length > MAX_CONTEXTO) break;
      lineas.push(linea);
      total += linea.length + 1;
      incluidos++;
    }
    if (incluidos < registros.length) lineas.push(`(Se omitieron ${registros.length - incluidos} registros más por extensión.)`);
  }
  return { texto: pseudonymize(lineas.join("\n"), caseEntities(caseFile, student)), rango, registros: registros.length };
}
