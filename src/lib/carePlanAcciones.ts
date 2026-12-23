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
  const vistas = new Set<string>();
  const out: CarePlanAction[] = [];
  for (const it of lista) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const accion = sinCodigosAjenos(limpiar(o.accion));
    if (!accion) continue;
    const clave = accion.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    out.push({
      accion: /[.!?]$/.test(accion) ? accion : `${accion}.`,
      profesional: limpiar(o.profesional) || opts.profesionalPorDefecto,
      tiempo: limpiar(o.tiempo) || opts.tiempoPorDefecto,
      observaciones: sinCodigosAjenos(limpiar(o.observaciones)),
    });
    if (out.length >= (opts.max ?? 16)) break;
  }
  return out;
}
