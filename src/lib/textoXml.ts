/**
 * Limpieza de texto antes de escribirlo en un Word (.docx).
 *
 * El XML de un .docx no admite caracteres de control (U+0000–U+001F salvo
 * tabulación, salto de línea y retorno de carro), ni sustitutos UTF-16 sueltos,
 * ni U+FFFE/U+FFFF. Llegan a la base al pegar texto copiado de Word (el salto
 * de línea manual, Mayús+Intro, se copia como tabulación vertical U+000B) o de
 * un PDF (salto de página U+000C). Con uno solo de esos caracteres:
 *  - docxtemplater (formatos 18D02, plantillas propias) lanza «Multi error» y
 *    la descarga falla con error 500;
 *  - la librería `docx` genera el archivo, pero Word no puede abrirlo
 *    («contenido ilegible»).
 */

// Tabulación vertical, salto de página y separadores de línea/párrafo Unicode: son saltos de línea.
const SALTOS = /[\u000B\u000C\u2028\u2029]/g;
// Controles prohibidos en XML 1.0 (se conservan \t, \n y \r).
const CONTROLES = /[\u0000-\u0008\u000E-\u001F\uFFFE\uFFFF]/g;
// Pares de sustitutos UTF-16 válidos (emojis, etc.) o sustitutos sueltos, que se quitan.
const SUSTITUTOS = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g;

/** Texto apto para un .docx: los saltos raros pasan a "\n" y el resto de caracteres inválidos se quita. */
export function limpiarTextoXml(texto: string): string {
  return texto
    .replace(SALTOS, "\n")
    .replace(CONTROLES, "")
    .replace(SUSTITUTOS, (m) => (m.length === 2 ? m : ""));
}

function esObjetoPlano(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/**
 * Copia de los datos con todos sus textos limpios (recorre objetos planos y
 * listas). Lo demás (números, fechas, Buffer de imágenes) queda igual.
 */
export function limpiarDatosXml<T>(datos: T): T {
  if (typeof datos === "string") return limpiarTextoXml(datos) as T;
  if (Array.isArray(datos)) return datos.map((v) => limpiarDatosXml(v)) as T;
  if (esObjetoPlano(datos)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(datos)) out[k] = limpiarDatosXml(v);
    return out as T;
  }
  return datos;
}
