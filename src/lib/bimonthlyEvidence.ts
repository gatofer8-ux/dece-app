/**
 * Evidencias del periodo para el informe bimensual (casos VS).
 *
 * Reúne, con el filtro de fechas aplicado EN LA CONSULTA (no en el prompt):
 *  - los registros del expediente con fecha de ejecución dentro del bimestre (bimonthlyContext);
 *  - las actividades institucionales del DECE de la misma institución en el periodo (talleres,
 *    campañas, EIS, actas ENEIS), aunque no estén vinculadas al estudiante;
 *  - las juntas de curso del periodo que mencionan este expediente;
 *  - los adjuntos del expediente: su fecha es la del registro al que pertenecen (no la de carga) y
 *    se extrae el texto de Word/TXT; los PDF e imágenes se listan como «no procesados».
 * Además cuenta lo descartado (fuera del periodo, fechas ambiguas, planificado) para el resumen de
 * cobertura. Nada se omite en silencio: cada fuente que falla queda en `avisos`.
 */
import fs from "fs";
import { db } from "./db";
import { logger } from "./logger";
import { registrosDelPeriodo, rangoDelPeriodo, mesInicioDeInstitucion, enlaceDeRegistro, type Registro, type RangoPeriodo } from "./bimonthlyContext";
import { resolveAttachmentPath } from "./uploads";
import { extractEvidenceText } from "./evidence/extractText";
import { leerBeneficiarios, esCursoExclusivo, type Beneficiarios, type TipoHecho } from "./bimonthlyModel";

export interface Candidato extends Registro {
  ref: string;
  tabla: string;
  enlace: string;
  alcance: "individual" | "curso" | "institucional";
  /** Proceso sugerido por el tipo de registro (orientativo; la clasificación final es por contenido). */
  procesoSugerido?: string;
  tipoHecho: TipoHecho;
  beneficiarios?: Beneficiarios;
}

export interface Descartado {
  ref: string;
  fuente: string;
  fecha: string;
  motivo: string;
  enlace?: string;
  /** Escaneado o imagen pendiente de OCR: se puede leer con «Leer documentos escaneados». */
  ocrPendiente?: boolean;
}

export interface AnalisisPeriodo {
  rango: RangoPeriodo | null;
  candidatos: Candidato[];
  /** Registros del expediente fuera del periodo (solo se cuentan). */
  fueraDePeriodo: number;
  /** Registros con fecha no verificable: requieren revisión profesional, no se incorporan solos. */
  fechasAmbiguas: Descartado[];
  /** Actividades planificadas (fecha futura): no se incorporan como ejecutadas. */
  planificadas: Descartado[];
  /** Documentos adjuntos que no se pudieron leer. */
  noProcesados: Descartado[];
  /** Fuentes que fallaron al consultarse. */
  avisos: string[];
}

const corto = (v: unknown, max = 600) => {
  const t = String(v ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
};
const partes = (...p: unknown[]) => p.filter((x): x is string => typeof x === "string" && x.length > 0).join(" | ");
const enRango = (iso: string, r: RangoPeriodo) => iso >= r.desde && iso <= r.hasta;

/** Hoy en America/Guayaquil (YYYY-MM-DD). */
export function hoyGuayaquil(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

/** El módulo es exclusivo de casos de violencia sexual (tipo de riesgo o ficha de hecho de violencia). */
export function esCasoVS(caseId: string, institutionId: string): boolean {
  const c = db.prepare("SELECT risk_type FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as { risk_type: string } | undefined;
  if (!c) return false;
  if (c.risk_type === "VIOLENCIA_SEXUAL") return true;
  try {
    const filas = db.prepare("SELECT violence_types FROM violence_reports WHERE case_file_id = ?").all(caseId) as { violence_types: string | null }[];
    return filas.some((f) => /SEXUAL/i.test(f.violence_types || ""));
  } catch {
    return false;
  }
}

/** Proceso orientativo según el módulo de origen. */
function procesoPorTabla(tabla: string, texto: string): string | undefined {
  const t = texto.toLowerCase();
  if (/fiscal|junta cantonal|jcpd|unidad judicial|medidas? de protecci|dinapen|denuncia/.test(t)) return "proc-1";
  switch (tabla) {
    case "socialization_acts":
    case "case_advisory_logs":
    case "course_board_reports":
    case "case_accompaniment_reports":
      return "proc-7";
    case "case_corresponsibility_acts":
    case "home_visits":
    case "dece_esquelas":
      return "proc-3";
    case "activities":
    case "activity_reports":
    case "eneis_fichas":
    case "eneis_actas":
      return /contenci|salud mental|socioemocional|bienestar/.test(t) && !/prevenci/.test(t) ? "proc-4" : "proc-8";
    case "case_risk_matrix_entries":
    case "violence_reports":
      return "proc-1";
    default:
      if (/m[eé]dic|centro de salud|hospital|control de salud/.test(t)) return "proc-5";
      if (/docente|tutor|vicerrector|inspecci|ajuste|acad[eé]mic|calificaci/.test(t)) return "proc-7";
      if (/representante|madre|padre|familia/.test(t)) return "proc-3";
      return "proc-2";
  }
}

/** Actividades colectivas del DECE de la institución con fecha en el periodo. */
/** Curso y paralelo de la estudiante del expediente (para reconocer las actividades de su curso). */
function cursoDelCaso(caseId: string): { course: string | null; parallel: string | null } | null {
  try {
    return (
      (db.prepare("SELECT s.course, s.parallel FROM case_files c JOIN students s ON s.id = c.student_id WHERE c.id = ?").get(caseId) as
        | { course: string | null; parallel: string | null }
        | undefined) || null
    );
  } catch {
    return null;
  }
}

function actividadesInstitucionales(institutionId: string, caseId: string, rango: RangoPeriodo, hoy: string, avisos: string[], planificadas: Descartado[]): Candidato[] {
  const out: Candidato[] = [];
  const curso = cursoDelCaso(caseId);
  /**
   * `cursos`: a quién se dirigió la actividad. Solo si es exclusivamente el curso de la estudiante se
   * marca «curso» (apartado 4); todo lo demás es institucional (apartado 8).
   */
  const agregar = (c: Omit<Candidato, "alcance" | "procesoSugerido" | "tipoHecho"> & { tipoHecho?: TipoHecho; cursos?: unknown }) => {
    const { cursos, ...cand } = c;
    const fechaIso = cand.fecha.slice(0, 10);
    if (fechaIso > hoy) {
      planificadas.push({ ref: cand.ref, fuente: cand.fuente, fecha: fechaIso, motivo: "Actividad con fecha futura: planificada, no ejecutada.", enlace: cand.enlace });
      return;
    }
    const delCurso = !!curso && esCursoExclusivo(typeof cursos === "string" ? cursos : "", curso.course, curso.parallel);
    const sugerido = procesoPorTabla(cand.tabla, `${cand.fuente} ${cand.texto}`);
    out.push({
      ...cand,
      fuente: delCurso ? cand.fuente.replace(/^([^:]+?)(?: institucional)?:/, "$1 del curso de la estudiante:") : cand.fuente,
      alcance: delCurso ? "curso" : "institucional",
      procesoSugerido: delCurso ? "proc-4" : sugerido === "proc-4" ? "proc-8" : sugerido,
      tipoHecho: cand.tipoHecho || "confirmado",
    });
  };
  const consulta = (nombre: string, fn: () => void) => {
    try {
      fn();
    } catch (e) {
      avisos.push(`No se pudo consultar ${nombre}.`);
      logger.warn("bimensual", `fuente institucional omitida (${nombre})`, e);
    }
  };

  consulta("actividades de promoción y prevención", () => {
    const filas = db
      .prepare(
        `SELECT a.*, (SELECT COUNT(*) FROM activity_reports r WHERE r.activity_id = a.id) AS informes
         FROM activities a WHERE a.institution_id = ? AND substr(a.date,1,10) BETWEEN ? AND ?`
      )
      .all(institutionId, rango.desde, rango.hasta) as Record<string, unknown>[];
    for (const r of filas) {
      const ben = leerBeneficiarios(`${r.participants_count ?? ""} ${r.target_audience ?? ""}`);
      if (Object.keys(ben).length === 0 && Number(r.participants_count) > 0) ben.otros = Number(r.participants_count);
      agregar({
        ref: `activities:${r.id}`,
        tabla: "activities",
        enlace: enlaceDeRegistro("activities", String(r.id), caseId),
        fecha: String(r.date),
        fuente: `Actividad institucional: ${corto(r.title, 160)}`,
        texto: partes(
          r.axis && `Eje: ${r.axis}`,
          r.prevention_theme && `Temática: ${corto(r.prevention_theme, 200)}`,
          r.target_audience && `Población: ${corto(r.target_audience, 200)}`,
          r.courses && `Cursos: ${corto(r.courses, 200)}`,
          r.participants_count && `Participantes registrados: ${r.participants_count}`,
          r.description && `Descripción: ${corto(r.description, 500)}`,
          r.evidence_notes && `Evidencias: ${corto(r.evidence_notes, 300)}`,
          Number(r.informes) > 0 ? "Con informe de actividad registrado" : "Sin informe de ejecución registrado"
        ),
        beneficiarios: ben,
        tipoHecho: Number(r.informes) > 0 || r.evidence_notes ? "confirmado" : "pendiente",
        cursos: r.courses,
      });
    }
  });
  consulta("informes de actividad", () => {
    const filas = db
      .prepare(
        `SELECT r.*, a.courses AS cursos_actividad FROM activity_reports r LEFT JOIN activities a ON a.id = r.activity_id
         WHERE r.institution_id = ? AND substr(COALESCE(r.activity_date, r.report_date),1,10) BETWEEN ? AND ?`
      )
      .all(institutionId, rango.desde, rango.hasta) as Record<string, unknown>[];
    for (const r of filas) {
      agregar({
        ref: `activity_reports:${r.id}`,
        tabla: "activity_reports",
        enlace: enlaceDeRegistro("activity_reports", String(r.id), caseId, r),
        fecha: String(r.activity_date || r.report_date),
        fuente: `Informe de actividad: ${corto(r.activity_name || r.tema, 160)}`,
        texto: partes(
          r.activity_axis && `Eje: ${r.activity_axis}`,
          r.objective_general && `Objetivo: ${corto(r.objective_general, 300)}`,
          r.activity_beneficiaries && `Beneficiarios: ${corto(r.activity_beneficiaries, 200)}`,
          r.participants_count && `Participantes: ${r.participants_count}`,
          r.development_analysis && `Desarrollo: ${corto(r.development_analysis, 500)}`,
          r.advances && `Avances: ${corto(r.advances, 300)}`
        ),
        beneficiarios: leerBeneficiarios(`${r.activity_beneficiaries ?? ""} ${r.participants_count ?? ""}`),
        tipoHecho: "confirmado",
        cursos: r.cursos_actividad,
      });
    }
  });
  consulta("fichas de Educación Integral en Sexualidad (ENEIS)", () => {
    const filas = db
      .prepare("SELECT * FROM eneis_fichas WHERE institution_id = ? AND substr(fecha_desde,1,10) BETWEEN ? AND ?")
      .all(institutionId, rango.desde, rango.hasta) as Record<string, unknown>[];
    for (const r of filas) {
      const n = Number(r.num_estudiantes_capacitados);
      agregar({
        ref: `eneis_fichas:${r.id}`,
        tabla: "eneis_fichas",
        enlace: enlaceDeRegistro("eneis_fichas", String(r.id), caseId, r),
        fecha: String(r.fecha_desde),
        fuente: `Aplicación de ficha EIS: ${corto(r.nombre_ficha, 160)}`,
        texto: partes(
          r.objetivo_eis && `Objetivo EIS: ${corto(r.objetivo_eis, 300)}`,
          r.curso && `Curso: ${r.curso}${r.paralelo ? ` ${r.paralelo}` : ""}`,
          r.fecha_hasta && `Hasta: ${String(r.fecha_hasta).slice(0, 10)}`,
          n > 0 && `Estudiantes capacitados: ${n}`
        ),
        beneficiarios: n > 0 ? { estudiantes: n } : {},
        tipoHecho: "confirmado",
        cursos: r.curso ? `${r.curso} ${r.paralelo || ""}`.trim() : "",
      });
    }
  });
  consulta("actas ENEIS", () => {
    const filas = db
      .prepare("SELECT * FROM eneis_actas WHERE institution_id = ? AND substr(meeting_date,1,10) BETWEEN ? AND ?")
      .all(institutionId, rango.desde, rango.hasta) as Record<string, unknown>[];
    for (const r of filas) {
      agregar({
        ref: `eneis_actas:${r.id}`,
        tabla: "eneis_actas",
        enlace: enlaceDeRegistro("eneis_actas", String(r.id), caseId),
        fecha: String(r.meeting_date),
        fuente: `Acta de reunión ENEIS: ${corto(r.tema, 160)}`,
        texto: partes(r.lugar && `Lugar: ${corto(r.lugar, 120)}`, r.desarrollo && `Desarrollo: ${corto(r.desarrollo, 500)}`),
        tipoHecho: "confirmado",
      });
    }
  });
  return out;
}

/** Juntas de curso del periodo que mencionan este expediente (acompañamiento pedagógico). */
function juntasDeCurso(institutionId: string, caseId: string, rango: RangoPeriodo, avisos: string[]): Candidato[] {
  const out: Candidato[] = [];
  try {
    const filas = db
      .prepare("SELECT * FROM course_board_reports WHERE institution_id = ? AND substr(report_date,1,10) BETWEEN ? AND ? AND cases_json LIKE ?")
      .all(institutionId, rango.desde, rango.hasta, `%${caseId}%`) as Record<string, unknown>[];
    for (const r of filas) {
      let item: Record<string, unknown> | undefined;
      try {
        item = (JSON.parse(String(r.cases_json || "[]")) as Record<string, unknown>[]).find((c) => c.case_id === caseId || c.id === caseId);
      } catch {}
      if (!item) continue;
      out.push({
        ref: `course_board_reports:${r.id}`,
        tabla: "course_board_reports",
        enlace: enlaceDeRegistro("course_board_reports", String(r.id), caseId),
        fecha: String(r.report_date),
        fuente: `Junta de curso (${corto(r.trimester, 40)})`,
        texto: partes(
          item.actions_taken && `Acciones: ${corto(item.actions_taken, 400)}`,
          item.teacher_advice && `Recomendaciones a docentes: ${corto(item.teacher_advice, 400)}`,
          r.general_actions && `Acciones generales: ${corto(r.general_actions, 200)}`
        ),
        alcance: "individual",
        procesoSugerido: "proc-7",
        tipoHecho: "confirmado",
      });
    }
  } catch (e) {
    avisos.push("No se pudo consultar las juntas de curso.");
    logger.warn("bimensual", "juntas de curso omitidas", e);
  }
  return out;
}

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MIME_POR_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  docx: DOCX,
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  txt: "text/plain",
};
/** Tamaño de cada parte de un documento extenso que se entrega a la IA. */
const PARTE = 1500;
/** Partes máximas por documento (≈ 30 000 caracteres); si hay más, se avisa. */
const MAX_PARTES = 20;
/** Texto máximo que se guarda por adjunto. */
const MAX_GUARDADO = 300_000;
/** Tiempo máximo de lectura de adjuntos nuevos durante un análisis (lo demás queda pendiente). */
const PRESUPUESTO_ANALISIS_MS = 30_000;

interface TextoAdjunto {
  texto: string;
  metodo: string;
  confianza: number | null;
  aviso: string | null;
  necesitaOcr: boolean;
}

function mimeDeAdjunto(a: Record<string, unknown>): string {
  const ext = String(a.filename || a.path || "").toLowerCase().split(".").pop() || "";
  return MIME_POR_EXTENSION[ext] || String(a.mime_type || "").toLowerCase();
}

/**
 * Texto de un adjunto. Usa el texto ya guardado; si no lo hay, lo extrae (Word, Excel, PDF con texto,
 * y con `conOcr` también PDF escaneados e imágenes) y lo guarda para no repetir el trabajo.
 * El contenido nunca se registra en los logs.
 */
async function textoDeAdjunto(a: Record<string, unknown>, conOcr: boolean): Promise<TextoAdjunto> {
  const metodoGuardado = String(a.extracted_text_method || "");
  const reintentar = conOcr && (metodoGuardado === "PENDIENTE_OCR" || metodoGuardado === "NINGUNO");
  if (a.extracted_text_at && !reintentar) {
    return {
      texto: String(a.extracted_text || ""),
      metodo: metodoGuardado,
      confianza: typeof a.extracted_text_confidence === "number" ? a.extracted_text_confidence : null,
      aviso: a.extracted_text_warning ? String(a.extracted_text_warning) : null,
      necesitaOcr: metodoGuardado === "PENDIENTE_OCR",
    };
  }
  const ruta = resolveAttachmentPath(String(a.path || ""));
  if (!ruta || !fs.existsSync(ruta)) throw new Error("archivo no encontrado");
  const buffer = fs.readFileSync(ruta);
  const mime = mimeDeAdjunto(a);
  let r: TextoAdjunto;
  if (mime.startsWith("text/")) {
    r = { texto: buffer.toString("utf8"), metodo: "TEXTO_DIGITAL", confianza: null, aviso: null, necesitaOcr: false };
  } else {
    const x = await extractEvidenceText(buffer, mime, String(a.filename || "documento"), { ocr: conOcr });
    r = {
      texto: x.text,
      metodo: x.necesitaOcr ? "PENDIENTE_OCR" : x.method,
      confianza: x.confidence,
      aviso: x.warning || null,
      necesitaOcr: !!x.necesitaOcr,
    };
  }
  try {
    db.prepare(
      `UPDATE attachments SET extracted_text = ?, extracted_text_method = ?, extracted_text_confidence = ?,
         extracted_text_warning = ?, extracted_text_at = datetime('now') WHERE id = ?`
    ).run(r.texto.slice(0, MAX_GUARDADO), r.metodo, r.confianza, r.aviso, String(a.id));
  } catch (e) {
    logger.warn("bimensual", "no se guardó el texto extraído de un adjunto", e instanceof Error ? e.message : e);
  }
  return r;
}

/** Divide un texto largo en partes por párrafos, sin cortar palabras cuando es posible. */
export function partesDeTexto(texto: string, tam = PARTE): string[] {
  const limpio = texto.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!limpio) return [];
  const partes: string[] = [];
  let resto = limpio;
  while (resto.length > tam) {
    let corte = resto.lastIndexOf("\n", tam);
    if (corte < tam * 0.5) corte = resto.lastIndexOf(" ", tam);
    if (corte < tam * 0.5) corte = tam;
    partes.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte).trim();
  }
  if (resto) partes.push(resto);
  return partes;
}

/**
 * Adjuntos del expediente. La fecha válida es la del registro al que pertenecen (seguimiento o
 * derivación); la fecha de carga NO sirve como fecha de intervención, así que los adjuntos sueltos
 * quedan para revisión profesional. Los documentos extensos se entregan en partes.
 */
async function adjuntos(caseId: string, rango: RangoPeriodo, avisos: string[], ambiguas: Descartado[], noProcesados: Descartado[], conOcr = false): Promise<Candidato[]> {
  const out: Candidato[] = [];
  let filas: Record<string, unknown>[] = [];
  try {
    filas = db
      .prepare(
        `SELECT a.*, ca.date AS fecha_accion, rf.referral_date AS fecha_derivacion
         FROM attachments a
         LEFT JOIN case_actions ca ON ca.id = a.case_action_id
         LEFT JOIN referrals rf ON rf.id = a.referral_id
         WHERE a.case_file_id = ?
         ORDER BY COALESCE(ca.date, rf.referral_date, a.uploaded_at)`
      )
      .all(caseId) as Record<string, unknown>[];
  } catch (e) {
    avisos.push("No se pudo consultar los documentos adjuntos.");
    logger.warn("bimensual", "adjuntos omitidos", e);
    return out;
  }
  const inicio = Date.now();
  for (const a of filas) {
    const ref = `attachments:${a.id}`;
    const nombre = String(a.caption || a.document_type || a.filename || "Documento adjunto");
    // La descarga valida la institución del adjunto; los antiguos sin institución se abren desde el caso.
    const enlace = a.institution_id ? `/api/attachments/${a.id}` : `/casos/${caseId}`;
    const fecha = String(a.fecha_accion || a.fecha_derivacion || "").slice(0, 10);
    if (!fecha) {
      ambiguas.push({ ref, fuente: `Adjunto: ${nombre}`, fecha: String(a.uploaded_at || "").slice(0, 10), motivo: "Solo tiene fecha de carga, no fecha de intervención: requiere revisión profesional.", enlace });
      continue;
    }
    if (!enRango(fecha, rango)) continue;
    if (!a.extracted_text_at && !conOcr && Date.now() - inicio > PRESUPUESTO_ANALISIS_MS) {
      noProcesados.push({ ref, fuente: `Adjunto: ${nombre}`, fecha, motivo: "Pendiente de lectura (hay muchos documentos nuevos): use «Leer documentos pendientes».", enlace, ocrPendiente: true });
      continue;
    }
    let t: TextoAdjunto;
    try {
      t = await textoDeAdjunto(a, conOcr);
    } catch {
      noProcesados.push({ ref, fuente: `Adjunto: ${nombre}`, fecha, motivo: "No se pudo leer el archivo (no se encontró o está dañado).", enlace });
      continue;
    }
    if (t.necesitaOcr) {
      noProcesados.push({ ref, fuente: `Adjunto: ${nombre}`, fecha, motivo: "Documento escaneado o imagen: falta reconocer su texto (OCR). Use «Leer documentos pendientes».", enlace, ocrPendiente: true });
      continue;
    }
    if (!t.texto.trim()) {
      noProcesados.push({ ref, fuente: `Adjunto: ${nombre}`, fecha, motivo: t.aviso || "El documento no tiene texto legible.", enlace });
      continue;
    }
    const esOcr = t.metodo === "OCR_LOCAL";
    const nota = esOcr ? `[Texto reconocido por OCR${t.confianza !== null ? `, confianza ${t.confianza} %` : ""}; puede contener errores] ` : "";
    const partes = partesDeTexto(t.texto);
    if (partes.length > MAX_PARTES) avisos.push(`El adjunto «${nombre}» es extenso: se analizaron sus primeras ${MAX_PARTES * PARTE} letras; revise el resto manualmente.`);
    const usadas = partes.slice(0, MAX_PARTES);
    usadas.forEach((p, i) => {
      out.push({
        ref: usadas.length > 1 ? `${ref}#${i + 1}` : ref,
        tabla: "attachments",
        enlace,
        fecha,
        fuente: `Documento adjunto${esOcr ? " (OCR)" : ""}: ${nombre}${usadas.length > 1 ? ` (parte ${i + 1} de ${usadas.length})` : ""}`,
        texto: nota + p,
        alcance: "individual",
        procesoSugerido: procesoPorTabla("attachments", p),
        tipoHecho: "confirmado",
      });
    });
  }
  return out;
}

/**
 * Lee (con OCR) los adjuntos del periodo que quedaron pendientes y guarda su texto.
 * Se detiene al agotar el tiempo y devuelve cuántos quedan.
 */
export async function leerAdjuntosPendientes(
  caseId: string,
  institutionId: string,
  periodMonths: string,
  schoolYearText: string,
  presupuestoMs = 240_000
): Promise<{ leidos: number; sinTexto: number; pendientes: number }> {
  const owned = db.prepare("SELECT 1 FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId);
  const rango = owned ? rangoDelPeriodo(periodMonths, schoolYearText, mesInicioDeInstitucion(institutionId, schoolYearText)) : null;
  if (!rango) return { leidos: 0, sinTexto: 0, pendientes: 0 };
  const filas = db
    .prepare(
      `SELECT a.*, COALESCE(ca.date, rf.referral_date) AS fecha
       FROM attachments a
       LEFT JOIN case_actions ca ON ca.id = a.case_action_id
       LEFT JOIN referrals rf ON rf.id = a.referral_id
       WHERE a.case_file_id = ? AND (a.extracted_text_at IS NULL OR a.extracted_text_method IN ('PENDIENTE_OCR', 'NINGUNO'))`
    )
    .all(caseId) as Record<string, unknown>[];
  const delPeriodo = filas.filter((a) => {
    const f = String(a.fecha || "").slice(0, 10);
    return f && enRango(f, rango);
  });
  const inicio = Date.now();
  let leidos = 0;
  let sinTexto = 0;
  let pendientes = 0;
  for (const a of delPeriodo) {
    if (Date.now() - inicio > presupuestoMs) {
      pendientes++;
      continue;
    }
    try {
      const t = await textoDeAdjunto(a, true);
      if (t.texto.trim()) leidos++;
      else sinTexto++;
    } catch {
      sinTexto++;
    }
  }
  return { leidos, sinTexto, pendientes };
}

const PLANIFICADO = /\b(se (realizar[áa]|programar[áa]|planifica|tiene previsto)|est[áa] (programad|previst|planificad)|pr[óo]xim[ao] (semana|mes|sesi[óo]n))/i;

/** Análisis completo del periodo: candidatos y descartes con su motivo. */
export async function analizarPeriodoBimensual(caseId: string, institutionId: string, periodMonths: string, schoolYearText: string): Promise<AnalisisPeriodo> {
  const vacio: AnalisisPeriodo = { rango: null, candidatos: [], fueraDePeriodo: 0, fechasAmbiguas: [], planificadas: [], noProcesados: [], avisos: [] };
  const owned = db.prepare("SELECT 1 FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId);
  if (!owned) return vacio;
  const rango = rangoDelPeriodo(periodMonths, schoolYearText, mesInicioDeInstitucion(institutionId, schoolYearText));
  if (!rango) return vacio;
  const hoy = hoyGuayaquil();
  const r: AnalisisPeriodo = { ...vacio, rango };

  // Registros del expediente: los del periodo y, aparte, el total para contar descartes.
  const delPeriodo = registrosDelPeriodo(caseId, rango);
  const todos = registrosDelPeriodo(caseId, { desde: "0000-01-01", hasta: "9999-12-31" });
  const enPeriodo = new Set(delPeriodo.map((x) => x.ref));
  for (const x of todos) {
    if (enPeriodo.has(x.ref)) continue;
    if (/^\d{4}-\d{2}-\d{2}/.test(x.fecha)) r.fueraDePeriodo++;
    else r.fechasAmbiguas.push({ ref: x.ref || "", fuente: x.fuente, fecha: x.fecha, motivo: "Fecha en formato no verificable: requiere revisión profesional.", enlace: x.enlace });
  }
  for (const x of delPeriodo) {
    const fechaIso = x.fecha.slice(0, 10);
    const futura = fechaIso > hoy;
    if (futura || (PLANIFICADO.test(x.texto) && !/se realiz[óo]|se mantuvo|asisti[óo]|se brind[óo]/i.test(x.texto) && x.tabla === "appointments")) {
      r.planificadas.push({ ref: x.ref || "", fuente: x.fuente, fecha: fechaIso, motivo: futura ? "Fecha posterior a hoy: no ejecutada todavía." : "Cita programada sin constancia de ejecución.", enlace: x.enlace });
      continue;
    }
    r.candidatos.push({
      ...x,
      ref: x.ref || `${x.tabla}:?`,
      tabla: x.tabla || "",
      enlace: x.enlace || `/casos/${caseId}`,
      alcance: "individual",
      procesoSugerido: procesoPorTabla(x.tabla || "", `${x.fuente} ${x.texto}`),
      tipoHecho: x.tabla === "appointments" && !/realizad|atendid|asisti/i.test(x.texto) ? "pendiente" : "confirmado",
    });
  }
  r.candidatos.push(...juntasDeCurso(institutionId, caseId, rango, r.avisos));
  r.candidatos.push(...actividadesInstitucionales(institutionId, caseId, rango, hoy, r.avisos, r.planificadas));
  r.candidatos.push(...(await adjuntos(caseId, rango, r.avisos, r.fechasAmbiguas, r.noProcesados)));
  r.candidatos.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return r;
}
