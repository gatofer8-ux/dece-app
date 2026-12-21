/**
 * Contexto para la IA del «Seguimiento al Plan de Acompañamiento Institucional» (informe
 * bimensual): SOLO los registros del caso con fecha dentro de los meses del periodo del
 * informe (seguimientos, atenciones, entrevistas, derivaciones, citas, planes, actas…),
 * en orden cronológico y seudonimizados.
 */
import { lineaGeneroEstudiante } from "./generoEstudiante";
import { db } from "./db";
import { logger } from "./logger";
import { caseEntities, RISK_TYPE_LABELS } from "./caseContext";
import { pseudonymize, isHeightenedConfidentiality, minimalCaseContext } from "./aiPrivacy";
import type { CaseFileRow, StudentRow } from "./types";
import { INTERVENTION_TYPE_LABELS } from "./types";
import { periodosEnOrdenDelAnio } from "./bimonthlyReport";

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
/** Convierte campos guardados como JSON (listas de acciones, instancias…) en texto legible. */
export function legible(v: unknown): string {
  const crudo = String(v ?? "").trim();
  if (!/^[[{]/.test(crudo)) return crudo;
  let data: unknown;
  try {
    data = JSON.parse(crudo);
  } catch {
    return crudo;
  }
  const valor = (x: unknown): string => {
    if (x === null || x === undefined || x === "") return "";
    if (typeof x === "string") return /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10).split("-").reverse().join("/") : x;
    if (typeof x === "number" || typeof x === "boolean") return String(x);
    if (Array.isArray(x)) return x.map(valor).filter(Boolean).join("; ");
    if (typeof x === "object")
      return Object.entries(x as Record<string, unknown>)
        .map(([k, w]) => {
          const t = valor(w);
          return t ? `${k.replace(/_/g, " ")}: ${t}` : "";
        })
        .filter(Boolean)
        .join(", ");
    return "";
  };
  return valor(data);
}

const corto = (v: unknown, max = 700): string => {
  const s = legible(v).replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

export interface Registro {
  fecha: string;
  fuente: string;
  texto: string;
  /** Identificador estable «tabla:id» del registro de origen. */
  ref?: string;
  tabla?: string;
  /** Ruta interna al registro o a su módulo. */
  enlace?: string;
  /** Profesional que registró la información, si consta. */
  profesional?: string;
  /** individual (del expediente) o institucional (actividad colectiva de la institución). */
  /** individual: expediente; curso: actividad exclusiva del curso de la estudiante; institucional: el resto. */
  alcance?: "individual" | "curso" | "institucional";
}

/** Ruta interna del registro de origen (para el panel de evidencias). */
export function enlaceDeRegistro(tabla: string, id: string, caseId: string, fila?: Record<string, unknown>): string {
  const c = `/casos/${caseId}`;
  const mapa: Record<string, string> = {
    case_actions: `${c}/seguimiento`,
    daily_attentions: "/atencion-diaria",
    case_interviews: `${c}/entrevistas`,
    referrals: `${c}/derivaciones`,
    appointments: "/citas",
    case_care_plans: `${c}/atencion`,
    case_care_followups: `${c}/atencion`,
    case_observation_sheets: `${c}/observacion`,
    socialization_acts: `${c}/socializacion`,
    case_corresponsibility_acts: `${c}/corresponsabilidad`,
    case_accompaniment_reports: `${c}/acompanamiento-tecnico`,
    authority_advisory_acts: `${c}/asesoramiento-autoridad`,
    case_restitution_plans: `${c}/restitucion`,
    violence_reports: `${c}/hecho-violencia`,
    situational_reports: `${c}/informe-situacional`,
    case_alert_notifications: `${c}/alertas`,
    dece_esquelas: `/esquelas/${id}`,
    restorative_circle_fichas: `${c}/circulos-restaurativos`,
    oficios: "/oficios",
    student_question_interviews: `${c}/entrevistas-preguntas`,
    evidence_documents: "/evidencias",
    teacher_alerts: "/alertas",
    psychosocial_consents: `${c}/consentimiento`,
    restorative_circle_consents: `${c}/circulos-restaurativos`,
    activities: `/actividades/${id}`,
    activity_reports: fila?.activity_id ? `/actividades/${fila.activity_id}` : "/actividades",
    eneis_fichas: fila?.session_id ? `/eneis/${fila.session_id}` : "/eneis",
    eneis_actas: "/eneis/actas",
    course_board_reports: "/juntas-curso",
    attachments: c,
  };
  return mapa[tabla] || c;
}

/** Mes de inicio del año lectivo de la institución (9 = septiembre, Sierra-Amazonía). */
export function mesInicioDeInstitucion(institutionId: string, schoolYearText: string): number {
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

/** Fechas de inicio y fin (ISO) del año lectivo del informe, según «Años lectivos» de la institución. */
export function fechasDelAnioLectivo(institutionId: string, schoolYearText: string): { inicio: string | null; fin: string | null } {
  try {
    const anio = /(\d{4})/.exec(schoolYearText || "")?.[1] || "";
    const row = db
      .prepare(
        `SELECT start_date, end_date FROM school_years WHERE institution_id = ? AND start_date IS NOT NULL
         ORDER BY (name = ?) DESC, (substr(start_date,1,4) = ?) DESC, is_active DESC LIMIT 1`
      )
      .get(institutionId, (schoolYearText || "").trim(), anio) as { start_date: string | null; end_date: string | null } | undefined;
    // Solo si corresponde al año del informe (no se usa la fecha de otro año lectivo).
    if (!row?.start_date || (anio && !row.start_date.startsWith(anio))) return { inicio: null, fin: null };
    return { inicio: row.start_date.slice(0, 10), fin: row.end_date ? row.end_date.slice(0, 10) : null };
  } catch {
    return { inicio: null, fin: null };
  }
}

/** Reúne los registros del caso con fecha dentro del rango (inclusive). */
export function registrosDelPeriodo(caseId: string, rango: RangoPeriodo): Registro[] {
  const out: Registro[] = [];
  const consulta = (fuente: string, sql: string, armar: (r: Record<string, unknown>) => Registro | null, rangos = 1) => {
    try {
      const params: string[] = [caseId];
      for (let i = 0; i < rangos; i++) params.push(rango.desde, rango.hasta);
      const filas = db.prepare(sql).all(...params) as Record<string, unknown>[];
      const tabla = /FROM\s+(\w+)/i.exec(sql)?.[1] || fuente;
      for (const f of filas) {
        const r = armar(f);
        if (!r || !r.texto.trim()) continue;
        const id = String(f.id ?? "");
        out.push({ ref: `${tabla}:${id}`, tabla, enlace: enlaceDeRegistro(tabla, id, caseId, f), alcance: "individual", ...r });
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

  consulta("plan de intervención", `SELECT * FROM intervention_plans WHERE case_file_id = ? AND ${entre("start_date")}`, (r) => ({
    fecha: String(r.start_date),
    fuente: "Plan de intervención",
    texto: partes(r.objective && `Objetivo: ${corto(r.objective, 400)}`, r.actions && `Acciones: ${corto(r.actions)}`, r.status && `Estado: ${r.status}`),
  }));
  consulta("plan de restitución", `SELECT * FROM case_restitution_plans WHERE case_file_id = ? AND ${entre("elaboration_date")}`, (r) => ({
    fecha: String(r.elaboration_date),
    fuente: "Plan de acompañamiento / restitución de derechos",
    texto: partes(
      r.legal_instances && `Instancias legales: ${corto(r.legal_instances, 500)}`,
      r.accompaniment_actions && `Acciones de acompañamiento: ${corto(r.accompaniment_actions)}`,
      r.risk_factors && `Factores de riesgo: ${corto(r.risk_factors, 300)}`
    ),
  }));
  consulta("asesoría a docentes", `SELECT * FROM case_advisory_logs WHERE case_file_id = ? AND ${entre("log_date")}`, (r) => ({
    fecha: String(r.log_date),
    fuente: "Asesoría al docente tutor",
    texto: partes(r.difficulty_detected && `Dificultad detectada: ${corto(r.difficulty_detected, 400)}`, r.advice_given && `Asesoría brindada: ${corto(r.advice_given)}`),
  }));
  consulta("reporte de violencia", `SELECT * FROM violence_reports WHERE case_file_id = ? AND ${entre("report_date")}`, (r) => ({
    fecha: String(r.report_date),
    fuente: "Ficha de reporte de hecho de violencia",
    texto: partes(r.violence_types && `Tipos: ${corto(r.violence_types, 200)}`, r.summary && `Resumen: ${corto(r.summary)}`, r.observations && `Observaciones: ${corto(r.observations, 400)}`),
  }));
  consulta("informe situacional", `SELECT * FROM situational_reports WHERE case_file_id = ? AND ${entre("report_date")}`, (r) => ({
    fecha: String(r.report_date),
    fuente: "Informe situacional",
    texto: partes(
      r.eje_atencion_psicosocial && `Atención psicosocial: ${corto(r.eje_atencion_psicosocial, 400)}`,
      r.eje_derivacion && `Derivación: ${corto(r.eje_derivacion, 400)}`,
      r.eje_seguimiento && `Seguimiento: ${corto(r.eje_seguimiento, 400)}`,
      r.eje_reparacion && `Reparación: ${corto(r.eje_reparacion, 300)}`,
      r.conclusions && `Conclusiones: ${corto(r.conclusions, 400)}`,
      r.recommendations && `Recomendaciones: ${corto(r.recommendations, 300)}`
    ),
  }));
  consulta(
    "matriz de riesgo",
    `SELECT * FROM case_risk_matrix_entries WHERE case_file_id = ? AND (${entre("knowledge_date")} OR ${entre("fiscalia_date")} OR ${entre("jcpdna_date")} OR ${entre("district_intake_date")})`,
    (r) => {
      const enRango = (v: unknown) => typeof v === "string" && v.slice(0, 10) >= rango.desde && v.slice(0, 10) <= rango.hasta;
      const fecha = [r.knowledge_date, r.fiscalia_date, r.jcpdna_date, r.district_intake_date].find(enRango);
      return {
        fecha: String(fecha || r.knowledge_date),
        fuente: "Matriz de casos (registro distrital)",
        texto: partes(
          enRango(r.fiscalia_date) && `Denuncia en Fiscalía el ${fechaDmy(String(r.fiscalia_date))}`,
          enRango(r.jcpdna_date) && `Denuncia en Junta Cantonal de Protección de Derechos el ${fechaDmy(String(r.jcpdna_date))}`,
          enRango(r.district_intake_date) && `Ingreso del caso en el Distrito el ${fechaDmy(String(r.district_intake_date))}`,
          r.protection_measures_description && `Medidas de protección: ${corto(r.protection_measures_description, 400)}`,
          r.case_current_status && `Estado del caso: ${corto(r.case_current_status, 200)}`,
          r.observations && `Observaciones: ${corto(r.observations, 400)}`
        ),
      };
    },
    4
  );
  consulta("notificación de alerta", `SELECT * FROM case_alert_notifications WHERE case_file_id = ? AND ${entre("COALESCE(fecha_entrega_dece, created_at)")}`, (r) => {
    const alertas = Object.keys(r)
      .filter((k) => k.startsWith("alerta_") && (r[k] === 1 || r[k] === "1" || r[k] === true))
      .map((k) => k.replace("alerta_", "").replace(/_/g, " "));
    return {
      fecha: String(r.fecha_entrega_dece || r.created_at),
      fuente: "Ficha de notificación de alerta",
      texto: partes(alertas.length > 0 && `Alertas: ${alertas.join(", ")}`, r.especificar_alerta && `Detalle: ${corto(r.especificar_alerta, 400)}`),
    };
  });
  consulta("esquela", `SELECT * FROM dece_esquelas WHERE case_file_id = ? AND ${entre("citation_date")}`, (r) => ({
    fecha: String(r.citation_date),
    fuente: "Esquela de citación al representante",
    texto: partes(
      r.citation_reason && `Motivo: ${corto(r.citation_reason, 300)}`,
      r.talon_attended !== null && r.talon_attended !== undefined && `Asistió: ${r.talon_attended ? "sí" : "no"}`,
      r.talon_notes && `Notas: ${corto(r.talon_notes, 300)}`,
      r.observations && `Observaciones: ${corto(r.observations, 300)}`
    ),
  }));
  consulta("círculo restaurativo", `SELECT * FROM restorative_circle_fichas WHERE case_file_id = ? AND ${entre("circle_date")}`, (r) => ({
    fecha: String(r.circle_date),
    fuente: `Círculo restaurativo${r.circle_type ? ` (${r.circle_type})` : ""}`,
    texto: partes(
      r.problematica && `Problemática: ${corto(r.problematica, 300)}`,
      r.participants_count && `Participantes: ${r.participants_count}`,
      r.informe_circulo && `Informe: ${corto(r.informe_circulo, 500)}`,
      r.conclusion && `Conclusión: ${corto(r.conclusion, 400)}`
    ),
  }));
  consulta("oficio", `SELECT * FROM oficios WHERE case_file_id = ? AND ${entre("oficio_date")}`, (r) => ({
    fecha: String(r.oficio_date),
    fuente: `Oficio${r.addressee_institution ? ` a ${corto(r.addressee_institution, 120)}` : ""}`,
    texto: partes(r.asunto && `Asunto: ${corto(r.asunto, 200)}`, r.body_content && `Contenido: ${corto(r.body_content, 500)}`),
  }));
  consulta("entrevista por preguntas", `SELECT * FROM student_question_interviews WHERE case_file_id = ? AND ${entre("application_date")}`, (r) => {
    let respuestas = "";
    try {
      const a = JSON.parse(String(r.answers_json || "{}"));
      respuestas = Object.values(a as Record<string, unknown>).filter((v) => typeof v === "string" && v.trim()).join(" / ");
    } catch {}
    return {
      fecha: String(r.application_date),
      fuente: `Entrevista${r.interviewee_type ? ` a ${String(r.interviewee_type).toLowerCase()}` : ""}`,
      texto: respuestas ? `Respuestas: ${corto(respuestas)}` : "",
    };
  });
  consulta("evidencia", `SELECT * FROM evidence_documents WHERE case_file_id = ? AND deleted_at IS NULL AND ${entre("document_date")}`, (r) => ({
    fecha: String(r.document_date),
    fuente: `Evidencia escaneada${r.document_kind ? ` (${r.document_kind})` : ""}`,
    texto: partes(r.title && corto(r.title, 200), r.notes && `Notas: ${corto(r.notes, 300)}`),
  }));
  consulta("alerta docente", `SELECT * FROM teacher_alerts WHERE case_file_id = ? AND ${entre("created_at")}`, (r) => ({
    fecha: String(r.created_at),
    fuente: "Alerta reportada por docente",
    texto: partes(r.description && corto(r.description, 400), r.status && `Estado: ${r.status}`),
  }));
  consulta("consentimiento", `SELECT * FROM psychosocial_consents WHERE case_file_id = ? AND ${entre("consent_date")}`, (r) => ({
    fecha: String(r.consent_date),
    fuente: "Consentimiento informado de atención psicosocial",
    texto: partes(r.decision && `Decisión del representante: ${r.decision}`, r.reason && `Motivo: ${corto(r.reason, 200)}`),
  }));
  consulta("consentimiento círculo", `SELECT * FROM restorative_circle_consents WHERE case_file_id = ? AND ${entre("consent_date")}`, (r) => ({
    fecha: String(r.consent_date),
    fuente: "Consentimiento para círculo restaurativo",
    texto: "Firmado por el representante legal.",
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
    return {
      texto: [minimalCaseContext({ code: caseFile.code, riskLabel, status: caseFile.status, priority: caseFile.priority }), lineaGeneroEstudiante(student?.gender)].filter(Boolean).join("\n"),
      rango,
      registros: 0,
    };
  }

  const lineas: string[] = [
    `EXPEDIENTE: Código ${caseFile.code} | Tipo de caso: ${riskLabel}${caseFile.risk_type_other ? ` (${caseFile.risk_type_other})` : ""} | Estado: ${caseFile.status}`,
  ];
  const genero = lineaGeneroEstudiante(student?.gender);
  if (genero) lineas.push(genero);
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

export interface ResumenPeriodo {
  periodo: string;
  desde: string;
  hasta: string;
  registros: number;
}

/**
 * Cuántos registros del caso hay en cada bimestre del año lectivo, en el orden del año
 * lectivo de la institución. Sirve para elegir el periodo del informe.
 */
export function resumenPeriodosBimensuales(caseId: string, institutionId: string, schoolYearText: string): ResumenPeriodo[] {
  const owned = db.prepare("SELECT 1 FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId);
  if (!owned) return [];
  const mesInicio = mesInicioDeInstitucion(institutionId, schoolYearText);
  const out: ResumenPeriodo[] = [];
  for (const periodo of periodosEnOrdenDelAnio(mesInicio)) {
    const rango = rangoDelPeriodo(periodo, schoolYearText, mesInicio);
    if (!rango) continue;
    out.push({ periodo, ...rango, registros: registrosDelPeriodo(caseId, rango).length });
  }
  return out;
}

/**
 * Periodo sugerido para un informe nuevo: el bimestre más reciente (ya iniciado) que tiene
 * registros del caso; si ninguno tiene, el bimestre en curso; si no, el primero del año.
 */
export function periodoSugerido(resumen: ResumenPeriodo[], hoyIso: string): string {
  const hoy = hoyIso.slice(0, 10);
  const iniciados = resumen.filter((r) => r.desde <= hoy);
  const conRegistros = iniciados.filter((r) => r.registros > 0);
  if (conRegistros.length > 0) return conRegistros[conRegistros.length - 1].periodo;
  const enCurso = resumen.find((r) => r.desde <= hoy && hoy <= r.hasta);
  return enCurso?.periodo || resumen[0]?.periodo || "";
}
