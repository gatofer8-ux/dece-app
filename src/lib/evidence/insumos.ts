/**
 * Insumos / medios de verificación de una actividad del Plan de Acción.
 *
 * El campo `supplies_inputs` es texto libre: una línea (o viñeta) por insumo.
 * Cada insumo recibe una clave estable derivada de su texto normalizado, para
 * que las evidencias subidas sigan vinculadas aunque se reordenen las líneas.
 */

export interface Insumo {
  key: string;
  text: string;
}

const BULLET = /^\s*(?:[-–—•·*▪►✓✔]+|\d{1,2}[.)-]|[a-zA-Z][.)])\s*/;

export function normalizeInsumoText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Hash FNV-1a de 32 bits en base 36: corto, estable y sin dependencias. */
export function insumoKey(text: string): string {
  const s = normalizeInsumoText(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return "i" + h.toString(36);
}

/** Separa el texto de insumos en una lista, sin duplicados ni líneas vacías. */
export function parseInsumos(raw: string | null | undefined): Insumo[] {
  if (!raw) return [];
  const lines = raw
    .split(/\r?\n|;\s+/)
    .map((l) => l.replace(BULLET, "").trim())
    .filter((l) => normalizeInsumoText(l).length >= 3);
  const seen = new Set<string>();
  const out: Insumo[] = [];
  for (const text of lines) {
    const key = insumoKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ key, text });
  }
  return out;
}

/** Porcentaje entero (0-100) de insumos con al menos una evidencia. */
export function coveragePct(total: number, covered: number): number {
  if (total <= 0) return 0;
  return Math.round((Math.min(covered, total) / total) * 100);
}
