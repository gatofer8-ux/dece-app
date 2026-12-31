// Generación de «Acciones para implementar» del Plan de Atención Psicosocial (reglas puras).
import type { CarePlanAction } from "./carePlan";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** "2026-11-06" → "Noviembre 2026". */
export function mesAnio(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})/.exec(iso || "");
  if (!m) return "";
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12 ? `${MESES[mes - 1]} ${m[1]}` : "";
}

/** "Noviembre 2026 - Junio 2027"; un solo mes si coinciden. */
export function rangoMeses(desde: string, hasta: string): string {
  const a = mesAnio(desde);
  const b = mesAnio(hasta);
  if (!a) return b;
  if (!b || a === b || hasta.slice(0, 7) < desde.slice(0, 7)) return a;
  return `${a} - ${b}`;
}

/** Decisión del representante en el consentimiento informado para la atención psicosocial. */
export type DecisionPlan = "AUTORIZO" | "NO_AUTORIZO" | "PENDIENTE" | "SIN_REGISTRO";

export const ETIQUETA_DECISION: Record<DecisionPlan, string> = {
  AUTORIZO: "el representante AUTORIZA la atención",
  NO_AUTORIZO: "el representante NO AUTORIZA la atención psicosocial del DECE",
  PENDIENTE: "registrado, PENDIENTE de la firma y decisión del representante",
  SIN_REGISTRO: "sin registro",
};

/** Aviso para el profesional cuando la atención no está autorizada (o aún no se sabe). */
export const AVISO_CONSENTIMIENTO: Record<DecisionPlan, string | undefined> = {
  AUTORIZO: undefined,
  NO_AUTORIZO:
    "El representante NO autorizó la atención psicosocial: el plan se limita a registrar la decisión, el acta de compromiso, verificar el informe mensual del acompañamiento psicológico externo (Art. 21, Acuerdo 00044-A), el acercamiento al estudiante y la contención solo en situación de riesgo o de crisis, el seguimiento institucional y las obligaciones de protección. Se omitió la intervención psicosocial programada del DECE.",
  PENDIENTE: "El consentimiento informado está pendiente de firma: la atención psicosocial directa queda sujeta a que el representante la autorice.",
  SIN_REGISTRO: "No hay consentimiento informado registrado: la atención psicosocial directa queda sujeta a que el representante la autorice.",
};

/**
 * Sin autorización del representante, el DECE no brinda atención psicosocial directa al estudiante
 * ni a la familia (contención, orientación, acompañamiento, fortalecimiento socioemocional…). Se
 * mantiene lo que no es ese servicio: registro, información al representante, derivación,
 * coordinación, seguimiento institucional y protección.
 */
const ATENCION_DIRECTA =
  /\b(contenci[oó]n|acompañamiento psicosocial|fortalecimiento (socio)?emocional|habilidades socioemocionales|orientaci[oó]n (psicosocial|individual|en proyecto de vida|para (la )?(construcci[oó]n|definici[oó]n) de(l)? proyecto)|proyecto de vida|intervenci[oó]n (individual|familiar|psicosocial)|sesiones? (individual|de acompañamiento|psicosocial))/i;
// Lo que se hace en situación de riesgo o de crisis se permite sin autorización (criterio confirmado por el profesional).
const NO_ES_ATENCION_DIRECTA = /\b(deriva|coordina|registro|regist|informa|socializa|notifica|protocolo|seguimiento institucional|verifica|solicitud|crisis|situaci[oó]n(es)? de riesgo)/i;
// Entrevistar o conversar con el estudiante: tampoco se programa sin autorización. No incluye las
// entrevistas con el representante o los docentes ni lo que ya se hizo antes de la negativa.
const ACERCAMIENTO_ESTUDIANTE =
  /\b(entrevistas?|di[aá]logos?|conversaci[oó]n(es)?|conversatorios?|acercamientos?|reuni[oó]n(es)?|encuentros?)\b(?:(?!represent|madre|padre|famil|docent|tutor)[^.;]){0,40}?\b(estudiante|adolescente|menor|niñ[oa])\b/i;
const YA_REALIZADO = /\b(realizad|aplicad|efectuad|ejecutad)[oa]s?\b/i;

/**
 * ¿Describe atención psicosocial directa brindada por el DECE (no permitida sin autorización)?
 * No lo es: lo que refieren o deciden otras personas, la derivación, el registro, la protección ni
 * la contención en situación de crisis.
 */
export function esAtencionPsicosocialDirecta(texto: string, ejecutor = ""): boolean {
  if (ejecutor && !/DECE|profesional|psic[oó]log|consejer/i.test(ejecutor)) return false;
  if (/\b(refier|refiri|indic|manifiest|comunic|solicit|decisi[oó]n|autoriz|otorg)/i.test(texto)) return false;
  return ATENCION_DIRECTA.test(texto) && !NO_ES_ATENCION_DIRECTA.test(texto);
}

/** Un documento o actuación ya registrado en el expediente (fuente de fechas y números). */
export interface HitoExpediente {
  fecha: string; // ISO
  tipo: string;
  numero?: string;
  detalle?: string;
}

export function textoHitos(hitos: HitoExpediente[]): string {
  if (hitos.length === 0) return "(No hay documentos ni actuaciones registradas todavía.)";
  return hitos
    .slice()
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((h) => `• ${h.fecha.slice(0, 10)} (${mesAnio(h.fecha)}) · ${h.tipo}${h.numero ? ` · Nro. ${h.numero}` : ""}${h.detalle ? ` · ${h.detalle}` : ""}`)
    .join("\n");
}

// Códigos de documento del estilo 001-CZ3-18D01-UER-DECE-MJ-26/27 o Mineduc-CZ3-…-001.
const CODIGO_DOC = /(?:(?:\bNro|N°|\bNo)\.?\s*)?\b(\d{1,4}-CZ\d+[A-Z0-9/-]*|Mineduc-[A-Z0-9/-]+)/gi;

/**
 * Quita frecuencias que el DECE, los docentes o las familias no pueden sostener con su carga
 * («semanal», «diario», «cada 15 días»…). Conserva los saltos de línea.
 */
export function sinFrecuenciasExigentes(t: string): string {
  return t
    .split("\n")
    .map((l) =>
      l
        .replace(/\s*\b(cada semana|todas las semanas|todos los días|a diario|cada (?:15|quince) días)\b/gi, "")
        .replace(/\s+\b(semanal(?:es|mente)?|diari(?:[oa]s?|amente)|quincenal(?:es|mente)?)\b/gi, "")
        .replace(/\s+([;,.])/g, "$1")
        .replace(/[ \t]{2,}/g, " ")
        .trim()
    )
    .join("\n");
}

/**
 * Acciones que no son competencia del DECE cuando él las ejecuta (terapia, diagnóstico clínico,
 * tutoría académica, sanciones). Derivar o coordinar esas atenciones sí lo es.
 */
const ACCION_FUERA_DE_COMPETENCIA =
  /^(?!.*\b(deriva|coordina|gesti[oó]n|solicitud|seguimiento|verificaci[oó]n)).*\b(psicoterapia|terapia|tratamiento psicol[oó]gico|diagn[oó]stico cl[ií]nico|test psicom[eé]trico|bater[ií]a psicom[eé]trica|tutor[ií]as? acad[eé]micas?|refuerzo acad[eé]mico|recuperaci[oó]n acad[eé]mica|sanci[oó]n)\b/i;

export const esAccionFueraDeCompetencia = (t: string) => ACCION_FUERA_DE_COMPETENCIA.test(t);

/** Atención o acercamiento al estudiante que el DECE no puede programar sin autorización del representante. */
export const noPermitidaSinAutorizacion = (t: string) =>
  !NO_ES_ATENCION_DIRECTA.test(t) && (ATENCION_DIRECTA.test(t) || ACERCAMIENTO_ESTUDIANTE.test(t));

/**
 * Lee la respuesta de la IA ({"acciones":[…]}) y la deja lista para la tabla:
 * - descarta filas vacías y duplicadas, y limita la cantidad;
 * - quita números de documento que no constan en el expediente (la IA no puede inventarlos);
 * - completa el profesional y el tiempo por defecto.
 */
export function leerAccionesPlan(
  texto: string,
  opts: { numerosValidos: string[]; profesionalPorDefecto: string; tiempoPorDefecto: string; max?: number; sinAutorizacion?: boolean }
): CarePlanAction[] {
  const m = (texto || "").match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) return [];
  let crudo: unknown;
  try {
    crudo = JSON.parse(m[0]);
  } catch {
    return [];
  }
  const lista = Array.isArray(crudo) ? crudo : Array.isArray((crudo as { acciones?: unknown })?.acciones) ? (crudo as { acciones: unknown[] }).acciones : [];
  const validos = new Set(opts.numerosValidos.map((n) => n.trim().toUpperCase()));
  // Fechas ISO que la IA copia de los hitos → dd/mm/aaaa, como en el formato.
  const limpiar = (v: unknown) =>
    String(v ?? "")
      .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1")
      .replace(/\s+/g, " ")
      .trim();
  const sinCodigosAjenos = (t: string) =>
    t
      .replace(CODIGO_DOC, (todo, codigo: string) => (validos.has(codigo.toUpperCase()) ? todo : ""))
      .replace(/\(\s*\)/g, "")
      .replace(/\s+([;,.])/g, "$1")
      .replace(/\s{2,}/g, " ")
      .trim();
  const sostenible = sinFrecuenciasExigentes;
  const vistas = new Set<string>();
  const out: CarePlanAction[] = [];
  for (const it of lista) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const profesional = limpiar(o.profesional) || opts.profesionalPorDefecto;
    // Ni el DECE ni los docentes pueden sostener frecuencias semanales o diarias con su carga.
    const esDece = /DECE/i.test(profesional);
    const ajustar = sostenible;
    const accion = ajustar(sinCodigosAjenos(limpiar(o.accion)));
    if (esDece && ACCION_FUERA_DE_COMPETENCIA.test(accion)) continue;
    if (opts.sinAutorizacion && !NO_ES_ATENCION_DIRECTA.test(accion)) {
      if (ATENCION_DIRECTA.test(accion)) continue;
      if (ACERCAMIENTO_ESTUDIANTE.test(accion) && !YA_REALIZADO.test(`${accion} ${limpiar(o.observaciones)}`)) continue;
    }
    if (!accion) continue;
    const clave = accion.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    out.push({
      accion: /[.!?]$/.test(accion) ? accion : `${accion}.`,
      profesional,
      tiempo: limpiar(o.tiempo) || opts.tiempoPorDefecto,
      observaciones: ajustar(sinCodigosAjenos(limpiar(o.observaciones))),
    });
    if (out.length >= (opts.max ?? 16)) break;
  }
  return out;
}
