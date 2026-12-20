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
import JSZip from "jszip";
import { db } from "./db";
import { logger } from "./logger";
import { registrosDelPeriodo, rangoDelPeriodo, mesInicioDeInstitucion, enlaceDeRegistro, type Registro, type RangoPeriodo } from "./bimonthlyContext";
import { resolveAttachmentPath } from "./uploads";
import { leerBeneficiarios, type Beneficiarios, type TipoHecho } from "./bimonthlyModel";

export interface Candidato extends Registro {
  ref: string;
  tabla: string;
  enlace: string;
  alcance: "individual" | "institucional";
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
function actividadesInstitucionales(institutionId: string, caseId: string, rango: RangoPeriodo, hoy: string, avisos: string[], planificadas: Descartado[]): Candidato[] {
  const out: Candidato[] = [];
  const agregar = (c: Omit<Candidato, "alcance" | "procesoSugerido" | "tipoHecho"> & { tipoHecho?: TipoHecho }) => {
    const fechaIso = c.fecha.slice(0, 10);
    if (fechaIso > hoy) {
      planificadas.push({ ref: c.ref, fuente: c.fuente, fecha: fechaIso, motivo: "Actividad con fecha futura: planificada, no ejecutada.", enlace: c.enlace });
      return;
    }
    out.push({ ...c, alcance: "institucional", procesoSugerido: procesoPorTabla(c.tabla, `${c.fuente} ${c.texto}`), tipoHecho: c.tipoHecho || "confirmado" });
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
      });
    }
  });
  consulta("informes de actividad", () => {
    const filas = db
      .prepare("SELECT * FROM activity_reports WHERE institution_id = ? AND substr(COALESCE(activity_date, report_date),1,10) BETWEEN ? AND ?")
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

/** Texto de un .docx (sin dependencias nuevas: JSZip + XML). */
async function textoDocx(ruta: string): Promise<string> {
  const zip = await JSZip.loadAsync(fs.readFileSync(ruta));
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) return "";
  return xml
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/**
 * Adjuntos del expediente. La fecha válida es la del registro al que pertenecen (seguimiento o
 * derivación); la fecha de carga NO sirve como fecha de intervención, así que los adjuntos sueltos
 * quedan para revisión profesional.
 */
async function adjuntos(caseId: string, rango: RangoPeriodo, avisos: string[], ambiguas: Descartado[], noProcesados: Descartado[]): Promise<Candidato[]> {
  const out: Candidato[] = [];
  let filas: Record<string, unknown>[] = [];
  try {
    filas = db
      .prepare(
        `SELECT a.*, ca.date AS fecha_accion, rf.referral_date AS fecha_derivacion
         FROM attachments a
         LEFT JOIN case_actions ca ON ca.id = a.case_action_id
         LEFT JOIN referrals rf ON rf.id = a.referral_id
         WHERE a.case_file_id = ?`
      )
      .all(caseId) as Record<string, unknown>[];
  } catch (e) {
    avisos.push("No se pudo consultar los documentos adjuntos.");
    logger.warn("bimensual", "adjuntos omitidos", e);
    return out;
  }
  for (const a of filas) {
    const ref = `attachments:${a.id}`;
    const nombre = String(a.caption || a.document_type || a.filename || "Documento adjunto");
    const fecha = String(a.fecha_accion || a.fecha_derivacion || "").slice(0, 10);
    if (!fecha) {
      ambiguas.push({ ref, fuente: `Adjunto: ${nombre}`, fecha: String(a.uploaded_at || "").slice(0, 10), motivo: "Solo tiene fecha de carga, no fecha de intervención: requiere revisión profesional.", enlace: `/casos/${caseId}` });
      continue;
    }
    if (!enRango(fecha, rango)) continue;
    const mime = String(a.mime_type || "").toLowerCase();
    const archivo = String(a.filename || "").toLowerCase();
    let texto = "";
    try {
      const ruta = resolveAttachmentPath(String(a.path || ""));
      if (!ruta || !fs.existsSync(ruta)) throw new Error("archivo no encontrado");
      if (archivo.endsWith(".docx") || mime.includes("wordprocessingml")) texto = await textoDocx(ruta);
      else if (archivo.endsWith(".txt") || mime.startsWith("text/")) texto = fs.readFileSync(ruta, "utf8");
      else {
        noProcesados.push({ ref, fuente: `Adjunto: ${nombre}`, fecha, motivo: archivo.endsWith(".pdf") || mime.includes("pdf") ? "PDF: su texto no se extrae automáticamente; revíselo y registre lo pertinente." : "Imagen o formato sin extracción de texto: revíselo manualmente.", enlace: `/casos/${caseId}` });
        continue;
      }
    } catch {
      noProcesados.push({ ref, fuente: `Adjunto: ${nombre}`, fecha, motivo: "No se pudo leer el archivo.", enlace: `/casos/${caseId}` });
      continue;
    }
    if (!texto.trim()) {
      noProcesados.push({ ref, fuente: `Adjunto: ${nombre}`, fecha, motivo: "El documento no tiene texto legible.", enlace: `/casos/${caseId}` });
      continue;
    }
    out.push({
      ref,
      tabla: "attachments",
      enlace: `/casos/${caseId}`,
      fecha,
      fuente: `Documento adjunto: ${nombre}`,
      texto: corto(texto, 1500),
      alcance: "individual",
      procesoSugerido: procesoPorTabla("attachments", texto),
      tipoHecho: "confirmado",
    });
  }
  return out;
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
