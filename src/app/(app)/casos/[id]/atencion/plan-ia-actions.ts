"use server";

import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { requireOwnedCase } from "@/lib/scopedDb";
import { logger } from "@/lib/logger";
import { draftCarePlanActions, isAiConfigured } from "@/lib/ai";
import { buildCaseContext, caseEntities, RISK_TYPE_LABELS } from "@/lib/caseContext";
import { pseudonymize } from "@/lib/aiPrivacy";
import { lineaGeneroEstudiante } from "@/lib/generoEstudiante";
import { getSelectedSchoolYear } from "@/lib/schoolYear";
import { NUMBERED_REPORT_TYPES } from "@/lib/reportNumberingShared";
import { INTERVENTION_TYPE_OPTIONS, type CarePlanAction } from "@/lib/carePlan";
import { conAccionesArt21 } from "@/lib/articulo21";
import { leerAccionesPlan, mesAnio, rangoMeses, textoHitos, AVISO_CONSENTIMIENTO, ETIQUETA_DECISION, type DecisionPlan, type HitoExpediente } from "@/lib/carePlanAcciones";
import type { CaseFileRow, StudentRow } from "@/lib/types";

/** Documentos del expediente: tabla, nombre y columnas candidatas de fecha y número. */
const FUENTES: { tabla: string; tipo: string; fechas: string[]; detalle?: string[] }[] = [
  { tabla: "case_alert_notifications", tipo: "Ficha de notificación de alerta", fechas: ["fecha_entrega_dece", "created_at"] },
  { tabla: "case_interviews", tipo: "Entrevista semiestructurada", fechas: ["application_date", "created_at"] },
  { tabla: "student_question_interviews", tipo: "Entrevista al estudiante", fechas: ["interview_date", "created_at"] },
  { tabla: "case_observation_sheets", tipo: "Ficha de observación", fechas: ["observation_date", "created_at"] },
  { tabla: "referrals", tipo: "Ficha de derivación", fechas: ["referral_date", "created_at"], detalle: ["destination_detail", "institution"] },
  { tabla: "situational_reports", tipo: "Informe técnico situacional", fechas: ["report_date", "created_at"], detalle: ["addressed_to"] },
  { tabla: "violence_reports", tipo: "Reporte de hecho de violencia", fechas: ["report_date", "created_at"] },
  { tabla: "case_corresponsibility_acts", tipo: "Acta de corresponsabilidad / compromiso", fechas: ["act_date", "created_at"] },
  { tabla: "socialization_acts", tipo: "Acta de socialización del caso con docentes", fechas: ["act_date", "created_at"] },
  { tabla: "authority_advisory_acts", tipo: "Acta de asesoramiento a la autoridad", fechas: ["act_date", "created_at"] },
  { tabla: "case_accompaniment_reports", tipo: "Informe técnico de acompañamiento", fechas: ["report_date", "created_at"] },
  { tabla: "case_care_followups", tipo: "Ficha de seguimiento de la atención psicosocial", fechas: ["session_date", "created_at"] },
  { tabla: "case_restitution_plans", tipo: "Plan de restitución de derechos", fechas: ["elaboration_date", "created_at"] },
  { tabla: "bimonthly_reports", tipo: "Informe bimensual", fechas: ["created_at"] },
];
const COLUMNAS_NUMERO = ["report_number", "report_code", "referral_number", "document_number"];

/** Última decisión del representante en el consentimiento informado (o SIN_REGISTRO). */
function consentimientoDelCaso(caseId: string): { decision: DecisionPlan; fecha?: string; motivo?: string } {
  try {
    const c = db
      .prepare("SELECT decision, reason, consent_date, created_at FROM psychosocial_consents WHERE case_file_id = ? ORDER BY COALESCE(consent_date, created_at) DESC, created_at DESC LIMIT 1")
      .get(caseId) as { decision: string; reason: string | null; consent_date: string | null; created_at: string } | undefined;
    if (!c) return { decision: "SIN_REGISTRO" };
    const decision: DecisionPlan = c.decision === "AUTORIZO" || c.decision === "NO_AUTORIZO" ? c.decision : "PENDIENTE";
    return { decision, fecha: c.consent_date || c.created_at, motivo: c.reason || undefined };
  } catch {
    return { decision: "SIN_REGISTRO" };
  }
}

function hitosDelExpediente(caseId: string, caseFile: CaseFileRow, consentimiento: ReturnType<typeof consentimientoDelCaso>): HitoExpediente[] {
  const hitos: HitoExpediente[] = [];
  if (consentimiento.fecha)
    hitos.push({
      fecha: consentimiento.fecha,
      tipo: `Consentimiento informado para la atención psicosocial: ${ETIQUETA_DECISION[consentimiento.decision]}`,
      detalle: consentimiento.motivo ? `motivo: ${consentimiento.motivo.slice(0, 200)}` : undefined,
    });
  if (caseFile.detection_date)
    hitos.push({ fecha: caseFile.detection_date, tipo: "Detección del caso", detalle: caseFile.detection_source || undefined });
  for (const f of FUENTES) {
    try {
      const filas = db.prepare(`SELECT * FROM ${f.tabla} WHERE case_file_id = ? LIMIT 15`).all(caseId) as Record<string, unknown>[];
      for (const r of filas) {
        const fecha = f.fechas.map((c) => r[c]).find((v) => typeof v === "string" && /^\d{4}-\d{2}/.test(v)) as string | undefined;
        if (!fecha) continue;
        const numero = COLUMNAS_NUMERO.map((c) => r[c]).find((v) => typeof v === "string" && v.trim()) as string | undefined;
        const detalle = (f.detalle || []).map((c) => r[c]).find((v) => typeof v === "string" && v.trim()) as string | undefined;
        hitos.push({ fecha, tipo: f.tipo, numero: numero?.trim(), detalle: detalle ? String(detalle).slice(0, 120) : undefined });
      }
    } catch {
      /* tabla o columnas ausentes en esta base: se omite */
    }
  }
  // Documentos numerados por SADEX que no se vieron arriba (p. ej. informe de caso al tutor).
  try {
    const emitidos = db
      .prepare("SELECT report_number, report_type, created_at FROM dece_issued_reports WHERE case_file_id = ? ORDER BY created_at")
      .all(caseId) as { report_number: string; report_type: string; created_at: string }[];
    const vistos = new Set(hitos.map((h) => h.numero).filter(Boolean));
    for (const e of emitidos) {
      if (!e.report_number || vistos.has(e.report_number)) continue;
      const tipo = NUMBERED_REPORT_TYPES.find((t) => t.type === e.report_type)?.label || e.report_type;
      hitos.push({ fecha: e.created_at, tipo, numero: e.report_number });
    }
  } catch {
    /* sin numeración */
  }
  // Bitácora: solo tipo y fecha (el contenido ya va en el contexto del caso).
  try {
    const acciones = db
      .prepare("SELECT date, type FROM case_actions WHERE case_file_id = ? AND date IS NOT NULL ORDER BY date DESC LIMIT 25")
      .all(caseId) as { date: string; type: string }[];
    for (const a of acciones) if (a.type && a.type !== "Plan de atención") hitos.push({ fecha: a.date, tipo: `Bitácora: ${a.type}` });
  } catch {
    /* sin bitácora */
  }
  return hitos;
}

/** Estudiantes por profesional DECE activo (referencia de carga para planificar acciones alcanzables). */
function cargaPorProfesional(institutionId: string): number | undefined {
  try {
    const p = (db.prepare("SELECT COUNT(*) AS n FROM users WHERE institution_id = ? AND role = 'DECE' AND active = 1 AND deleted_at IS NULL").get(institutionId) as { n: number }).n;
    let e: number;
    try {
      e = (db.prepare("SELECT COUNT(*) AS n FROM students WHERE institution_id = ? AND deleted_at IS NULL").get(institutionId) as { n: number }).n;
    } catch {
      e = (db.prepare("SELECT COUNT(*) AS n FROM students WHERE institution_id = ?").get(institutionId) as { n: number }).n;
    }
    return p > 0 && e > 0 ? Math.round(e / p) : undefined;
  } catch {
    return undefined;
  }
}

/** Fin del año lectivo activo; si no está configurado, junio siguiente (régimen Sierra-Amazonía). */
async function finDelAnioLectivo(institutionId: string, fechaPlan: string): Promise<string> {
  try {
    const sy = await getSelectedSchoolYear(institutionId);
    if (sy?.end_date && sy.end_date >= fechaPlan) return sy.end_date;
  } catch {
    /* sin año lectivo */
  }
  const y = Number(fechaPlan.slice(0, 4));
  const m = Number(fechaPlan.slice(5, 7));
  return `${m >= 7 ? y + 1 : y}-06-30`;
}

export async function generarAccionesPlanAtencion(params: {
  caseId: string;
  diagnostico: string;
  tiposIntervencion: string[];
  fechaPlan: string;
}): Promise<{ acciones?: CarePlanAction[]; aviso?: string; error?: string }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!isAiConfigured()) return { error: "La ayuda de IA todavía no está configurada en este sistema." };
  try {
    requireOwnedCase(params.caseId, institutionId);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Caso no encontrado." };
  }
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ?").get(params.caseId) as CaseFileRow;
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow | undefined;
  const entidades = caseEntities(caseFile, student);

  const fechaPlan = /^\d{4}-\d{2}-\d{2}$/.test(params.fechaPlan) ? params.fechaPlan : new Date().toISOString().slice(0, 10);
  const fin = await finDelAnioLectivo(institutionId, fechaPlan);
  const consentimiento = consentimientoDelCaso(params.caseId);
  const hitos = hitosDelExpediente(params.caseId, caseFile, consentimiento);
  const tipos = params.tiposIntervencion.map((v) => INTERVENTION_TYPE_OPTIONS.find((o) => o.value === v)?.label || v);
  const inicio = hitos.map((h) => h.fecha).sort()[0] || fechaPlan;

  const res = await draftCarePlanActions({
    diagnostico: pseudonymize(params.diagnostico || "", entidades),
    tiposIntervencion: tipos,
    contextoCaso: `${RISK_TYPE_LABELS[caseFile.risk_type] ? `Problemática registrada: ${RISK_TYPE_LABELS[caseFile.risk_type]}\n` : ""}${buildCaseContext(params.caseId, institutionId)}`,
    hitos: pseudonymize(textoHitos(hitos), entidades),
    mesPlan: mesAnio(fechaPlan),
    rangoAnio: rangoMeses(inicio < fechaPlan ? inicio : fechaPlan, fin),
    lineaGenero: lineaGeneroEstudiante(student?.gender),
    cargaPorProfesional: cargaPorProfesional(institutionId),
    consentimiento: consentimiento.decision,
  });
  if ("error" in res) {
    logger.warn("plan-atencion-ia", "la IA no respondió");
    return { error: `La IA no respondió (${res.error}). Puede escribir las acciones manualmente.` };
  }
  const acciones = leerAccionesPlan(res.text, {
    numerosValidos: hitos.map((h) => h.numero).filter((n): n is string => !!n),
    profesionalPorDefecto: "Profesional DECE",
    tiempoPorDefecto: rangoMeses(fechaPlan, fin),
    sinAutorizacion: consentimiento.decision === "NO_AUTORIZO",
  });
  if (acciones.length === 0) return { error: "La IA no devolvió acciones válidas. Intente de nuevo." };
  const finales =
    consentimiento.decision === "NO_AUTORIZO" ? conAccionesArt21(acciones, rangoMeses(fechaPlan, fin), mesAnio(fechaPlan)) : acciones;
  return { acciones: finales, aviso: AVISO_CONSENTIMIENTO[consentimiento.decision] };
}
