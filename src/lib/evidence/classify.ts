import { DOCUMENT_STANDARDS, type DocumentKind } from "@/lib/documentStandards";

/**
 * Nombre legible de cada tipo de documento de SADEX y las frases que suelen
 * aparecer en su encabezado. Sirve para detectar el tipo de un escaneo a
 * partir del texto reconocido (el DECE siempre puede corregirlo).
 */
export const DOCUMENT_KIND_INFO: Record<DocumentKind, { label: string; keywords: string[] }> = {
  ficha_estudiantil: { label: "Ficha estudiantil", keywords: ["ficha estudiantil", "ficha de datos del estudiante", "ficha acumulativa"] },
  expediente_caso: { label: "Expediente del caso", keywords: ["expediente", "caratula del expediente"] },
  checklist_expediente: { label: "Lista de verificación del expediente", keywords: ["lista de verificacion", "checklist", "documentos del expediente"] },
  informe_situacional: { label: "Informe situacional", keywords: ["informe situacional"] },
  informe_cierre: { label: "Informe de cierre", keywords: ["informe de cierre", "cierre del caso"] },
  informe_acompanamiento: { label: "Informe de acompañamiento", keywords: ["informe de acompanamiento", "acompanamiento tecnico"] },
  registro_atencion_diaria: { label: "Registro de atención diaria", keywords: ["registro de atencion diaria", "registro diario de atencion", "atencion diaria"] },
  registro_atencion_docentes_autoridades: {
    label: "Registro de atención a docentes y autoridades",
    keywords: ["atencion a docentes", "asesoramiento a docentes", "registro de asesoramiento", "docentes tutores"],
  },
  alerta_notificacion: { label: "Ficha de notificación de alerta", keywords: ["notificacion de alerta", "ficha de notificacion", "deteccion de situacion de vulnerabilidad"] },
  hecho_violencia: { label: "Ficha de hecho de violencia", keywords: ["hecho de violencia", "situacion de violencia", "ficha de registro de hechos"] },
  informe_bimensual: { label: "Informe bimensual", keywords: ["informe bimensual", "matriz bimensual"] },
  acta_identificacion_alertas: { label: "Acta de identificación de alertas", keywords: ["identificacion de alertas", "acta de identificacion"] },
  junta_curso: { label: "Reporte para Junta de Grado/Curso", keywords: ["junta de curso", "junta de grado", "junta de docentes"] },
  plan_accion: { label: "Plan de Acción (POA)", keywords: ["plan de accion", "poa"] },
  plan_estrategico: { label: "Plan Estratégico", keywords: ["plan estrategico"] },
  informe_gestion: { label: "Informe de gestión", keywords: ["informe de gestion", "informe anual"] },
  ovp: { label: "Orientación Vocacional y Profesional", keywords: ["orientacion vocacional", "intereses profesionales", "toma de decision", "vocacional"] },
  eneis: { label: "ENEIS / prevención del embarazo", keywords: ["eneis", "educacion integral de la sexualidad", "embarazo adolescente"] },
  ficha_observacion: { label: "Ficha de observación", keywords: ["ficha de observacion", "guia de observacion"] },
  entrevista_estudiante: { label: "Entrevista al estudiante", keywords: ["entrevista al estudiante", "entrevista a estudiante", "entrevista estudiantil"] },
  entrevista_representante: { label: "Entrevista al representante", keywords: ["entrevista al representante", "entrevista a representante", "entrevista a la familia"] },
  entrevista_docente: { label: "Entrevista al docente", keywords: ["entrevista al docente", "entrevista a docente", "entrevista para docentes", "entrevista al tutor"] },
  consentimiento_psicosocial: { label: "Consentimiento informado de atención psicosocial", keywords: ["consentimiento informado para la atencion psicosocial", "consentimiento informado de atencion psicosocial", "autorizacion de representantes"] },
  plan_atencion: { label: "Plan de atención y seguimiento", keywords: ["plan de atencion", "plan de intervencion"] },
  ficha_seguimiento: { label: "Ficha de seguimiento", keywords: ["ficha de seguimiento", "registro de seguimiento"] },
  acta_socializacion: { label: "Acta de socialización", keywords: ["acta de socializacion", "socializacion"] },
  acta_corresponsabilidad: { label: "Acta de compromiso y corresponsabilidad", keywords: ["corresponsabilidad", "acta de compromiso"] },
  derivacion: { label: "Ficha de derivación", keywords: ["derivacion", "ficha de derivacion", "remision"] },
  esquela_citacion: { label: "Esquela de citación", keywords: ["esquela", "citacion"] },
  plan_restitucion: { label: "Plan de acompañamiento y restitución", keywords: ["restitucion", "plan de acompanamiento y restitucion"] },
  acta_reunion: { label: "Acta de reunión", keywords: ["acta de reunion", "convocatoria", "orden del dia"] },
  circulo_restaurativo: { label: "Círculo restaurativo", keywords: ["circulo restaurativo", "practicas restaurativas", "acuerdo de convivencia"] },
};

export const DOCUMENT_KINDS = Object.keys(DOCUMENT_KIND_INFO) as DocumentKind[];

export function isDocumentKind(v: unknown): v is DocumentKind {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(DOCUMENT_STANDARDS, v);
}

export function documentKindLabel(kind: string | null | undefined): string {
  return kind && isDocumentKind(kind) ? DOCUMENT_KIND_INFO[kind].label : "Otro documento";
}

/** Estándar principal (código base) que evidencia un tipo de documento. */
export function primaryStandard(kind: string | null | undefined): string | null {
  return kind && isDocumentKind(kind) ? DOCUMENT_STANDARDS[kind][0] : null;
}

function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Detecta el tipo de documento por sus frases clave. Las frases del
 * encabezado (primeras líneas) pesan el triple. Devuelve null si nada
 * coincide con suficiente claridad.
 */
export function detectDocumentKind(text: string): { kind: DocumentKind; score: number } | null {
  if (!text || !text.trim()) return null;
  const full = fold(text);
  const head = fold(text.split(/\r?\n/).slice(0, 12).join(" "));
  let best: { kind: DocumentKind; score: number } | null = null;
  for (const kind of DOCUMENT_KINDS) {
    let score = 0;
    for (const kw of DOCUMENT_KIND_INFO[kind].keywords) {
      if (head.includes(kw)) score += 3 * kw.split(" ").length;
      else if (full.includes(kw)) score += kw.split(" ").length;
    }
    if (score > 0 && (!best || score > best.score)) best = { kind, score };
  }
  return best && best.score >= 2 ? best : null;
}

/** Fecha dd/mm/aaaa (o d-m-aa) más temprana del encabezado, como AAAA-MM-DD. */
export function detectDocumentDate(text: string): string | null {
  const m = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 2000 && y <= 2100) {
      return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const t = fold(text);
  const m2 = t.match(/\b(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre) (?:de|del) (\d{4})\b/);
  if (m2) {
    const mo = m2[2] === "setiembre" ? 9 : months.indexOf(m2[2]) + 1;
    return `${m2[3]}-${String(mo).padStart(2, "0")}-${String(Number(m2[1])).padStart(2, "0")}`;
  }
  return null;
}
