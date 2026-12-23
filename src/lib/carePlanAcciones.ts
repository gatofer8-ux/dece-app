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

/**
 * Lee la respuesta de la IA ({"acciones":[…]}) y la deja lista para la tabla:
 * - descarta filas vacías y duplicadas, y limita la cantidad;
 * - quita números de documento que no constan en el expediente (la IA no puede inventarlos);
 * - completa el profesional y el tiempo por defecto.
 */
export function leerAccionesPlan(
  texto: string,
  opts: { numerosValidos: string[]; profesionalPorDefecto: string; tiempoPorDefecto: string; max?: number }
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
  const limpiar = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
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
