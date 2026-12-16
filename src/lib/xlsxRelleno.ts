/**
 * Relleno de plantillas Excel (.xlsx) editando el XML de la hoja: conserva estilos,
 * listas desplegables, fórmulas, comentarios y catálogos del formato original.
 * Solo escribe en celdas sin fórmula; las fórmulas del formato se recalculan al abrir.
 */
import PizZip from "pizzip";

/** `estilo`: índice de estilo a usar solo si la celda del formato no trae uno (p. ej. formato de fecha). */
export type ValorCelda = string | number | { fecha: string; estilo?: string } | null | undefined;
export type FilaXlsx = Record<string, ValorCelda>;

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    // Caracteres de control no válidos en XML
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/** Columna "AB" → 28. */
export function columnaANumero(col: string): number {
  let n = 0;
  for (const ch of col.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

/** Fecha ISO (YYYY-MM-DD) → número de serie de Excel (sistema 1900). */
export function serialExcel(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round(t / 86400000) + 25569;
}

/** Ruta del XML de la hoja con ese nombre. */
export function rutaHoja(zip: PizZip, nombre: string): string {
  const wb = zip.file("xl/workbook.xml")!.asText();
  const rels = zip.file("xl/_rels/workbook.xml.rels")!.asText();
  const nombreXml = esc(nombre).replace(/"/g, "&quot;");
  const m = new RegExp(`<sheet [^>]*name="${nombreXml.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*r:id="([^"]+)"`).exec(wb);
  if (!m) throw new Error(`La plantilla no tiene la hoja «${nombre}»`);
  const rel = new RegExp(`<Relationship [^>]*Id="${m[1]}"[^>]*/>`).exec(rels)?.[0] || "";
  const target = /Target="([^"]+)"/.exec(rel)?.[1];
  if (!target) throw new Error(`No encontré el archivo de la hoja «${nombre}»`);
  return "xl/" + target.replace(/^\/?xl\//, "");
}

/** Cambia el nombre de una hoja (p. ej. el mes de la matriz). */
export function renombrarHoja(zip: PizZip, actual: string, nuevo: string) {
  const wb = zip.file("xl/workbook.xml")!.asText();
  const a = esc(actual);
  const limpio = nuevo.replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || actual;
  zip.file("xl/workbook.xml", wb.replace(`name="${a}"`, `name="${esc(limpio)}"`));
}

function celdaXml(ref: string, estilo: string, valor: ValorCelda): string {
  const s = estilo ? ` s="${estilo}"` : "";
  if (valor === null || valor === undefined || valor === "") return `<c r="${ref}"${s}/>`;
  if (typeof valor === "number") return Number.isFinite(valor) ? `<c r="${ref}"${s}><v>${valor}</v></c>` : `<c r="${ref}"${s}/>`;
  if (typeof valor === "object") {
    const n = serialExcel(valor.fecha);
    return n === null ? `<c r="${ref}"${s}/>` : `<c r="${ref}"${s}><v>${n}</v></c>`;
  }
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(valor)}</t></is></c>`;
}

const RE_CELDA = /<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

/** Escribe las celdas de una fila existente (o de la fila plantilla clonada). */
function escribirEnFila(filaXml: string, r: number, valores: FilaXlsx): string {
  const pendientes = new Map(Object.entries(valores).map(([col, v]) => [col.toUpperCase(), v]));
  let out = filaXml.replace(RE_CELDA, (m, col: string, _r: string, attrs: string, cuerpo?: string) => {
    if (!pendientes.has(col)) return m;
    const v = pendientes.get(col);
    pendientes.delete(col);
    if (cuerpo && /<f[ >]/.test(cuerpo)) return m; // nunca se pisa una fórmula del formato
    const estilo = /\bs="(\d+)"/.exec(attrs)?.[1] || (v && typeof v === "object" ? v.estilo || "" : "");
    return celdaXml(`${col}${r}`, estilo, v);
  });
  if (pendientes.size) {
    // Celdas que la fila no tenía: se insertan en orden de columna.
    const nuevas = [...pendientes.entries()].filter(([, v]) => v !== null && v !== undefined && v !== "");
    if (nuevas.length) {
      const existentes = [...out.matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)].map((m) => ({ col: columnaANumero(m[1]), xml: m[0] }));
      for (const [col, v] of nuevas) existentes.push({ col: columnaANumero(col), xml: celdaXml(`${col}${r}`, v && typeof v === "object" ? v.estilo || "" : "", v) });
      existentes.sort((a, b) => a.col - b.col);
      const apertura = /^<row[^>]*>/.exec(out)![0].replace(/\/>$/, ">");
      out = apertura + existentes.map((e) => e.xml).join("") + "</row>";
    }
  }
  return out;
}

/**
 * Llena filas consecutivas desde `filaInicial`. Si la hoja no tiene esa fila, se crea
 * clonando `filaModelo` (estilos y alto) con los números de fila corregidos.
 */
export function llenarHoja(zip: PizZip, nombreHoja: string, filaInicial: number, filas: FilaXlsx[], opciones: { filaModelo?: number } = {}) {
  const ruta = rutaHoja(zip, nombreHoja);
  let xml = zip.file(ruta)!.asText();
  const ini = xml.indexOf("<sheetData");
  const finApertura = xml.indexOf(">", ini) + 1;
  if (xml.slice(ini, finApertura).endsWith("/>")) {
    xml = xml.slice(0, ini) + "<sheetData></sheetData>" + xml.slice(finApertura);
  }
  const a = xml.indexOf(">", xml.indexOf("<sheetData")) + 1;
  const b = xml.indexOf("</sheetData>");
  const cuerpo = xml.slice(a, b);
  const filasXml = new Map<number, string>();
  const orden: number[] = [];
  for (const m of cuerpo.matchAll(/<row [^>]*?r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) {
    const n = Number(m[1]);
    filasXml.set(n, m[0]);
    orden.push(n);
  }
  const modelo = filasXml.get(opciones.filaModelo ?? filaInicial);
  filas.forEach((valores, i) => {
    const r = filaInicial + i;
    let base = filasXml.get(r);
    if (!base) {
      base = modelo
        ? modelo
            .replace(/^<row ([^>]*?)r="\d+"/, `<row $1r="${r}"`)
            .replace(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>[\s\S]*?<\/c>)/g, (m, col: string, attrs: string) => {
              const estilo = /\bs="(\d+)"/.exec(attrs)?.[1];
              return `<c r="${col}${r}"${estilo ? ` s="${estilo}"` : ""}/>`;
            })
        : `<row r="${r}"></row>`;
      base = base.replace(/\/>$/, "></row>");
      orden.push(r);
    } else if (base.endsWith("/>")) {
      base = base.replace(/\/>$/, "></row>");
    }
    filasXml.set(r, escribirEnFila(base, r, valores));
  });
  const nuevoCuerpo = [...new Set(orden)].sort((x, y) => x - y).map((n) => filasXml.get(n)).join("");
  xml = xml.slice(0, a) + nuevoCuerpo + xml.slice(b);
  const ultima = Math.max(...orden, filaInicial);
  xml = xml.replace(/<dimension ref="([A-Z]+)\d+:([A-Z]+)\d+"\/>/, (m, c1, c2) => `<dimension ref="${c1}1:${c2}${ultima}"/>`);
  zip.file(ruta, xml);
}

/** Pone texto en una celda puntual (títulos, encabezados con el mes, etc.). */
export function escribirCelda(zip: PizZip, nombreHoja: string, ref: string, valor: ValorCelda) {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) throw new Error("Referencia inválida: " + ref);
  llenarHoja(zip, nombreHoja, Number(m[2]), [{ [m[1]]: valor }]);
}

export function generarXlsx(zip: PizZip): Buffer {
  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" }) as Buffer;
}
