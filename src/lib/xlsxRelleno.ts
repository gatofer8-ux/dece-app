/**
 * Relleno de plantillas Excel (.xlsx) editando el XML de la hoja: conserva estilos,
 * listas desplegables, fórmulas, comentarios y catálogos del formato original.
 * Solo escribe en celdas sin fórmula; las fórmulas del formato se recalculan al abrir.
 */
import PizZip from "pizzip";

/** `estilo`: índice de estilo a usar solo si la celda del formato no trae uno (p. ej. formato de fecha). */
export type ValorCelda = string | number | { fecha: string; estilo?: string } | null | undefined;
export type FilaXlsx = Record<string, ValorCelda>;

export const escaparXml = (s: string) =>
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
  const nombreXml = escaparXml(nombre).replace(/"/g, "&quot;");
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
  const a = escaparXml(actual);
  const limpio = nuevo.replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || actual;
  zip.file("xl/workbook.xml", wb.replace(`name="${a}"`, `name="${escaparXml(limpio)}"`));
}

function celdaXml(ref: string, estilo: string, valor: ValorCelda): string {
  const s = estilo ? ` s="${estilo}"` : "";
  if (valor === null || valor === undefined || valor === "") return `<c r="${ref}"${s}/>`;
  if (typeof valor === "number") return Number.isFinite(valor) ? `<c r="${ref}"${s}><v>${valor}</v></c>` : `<c r="${ref}"${s}/>`;
  if (typeof valor === "object") {
    const n = serialExcel(valor.fecha);
    return n === null ? `<c r="${ref}"${s}/>` : `<c r="${ref}"${s}><v>${n}</v></c>`;
  }
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor)}</t></is></c>`;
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

/* ───────────── alto de filas y ajuste de texto ───────────── */

function editarFilas(zip: PizZip, nombreHoja: string, fn: (xml: string) => string) {
  const ruta = rutaHoja(zip, nombreHoja);
  zip.file(ruta, fn(zip.file(ruta)!.asText()));
}

/**
 * Líneas que ocupa un texto en una celda de `ancho` (unidades de ancho de columna de Excel).
 * Se calcula a lo alto (cada unidad ≈ un carácter) para que el texto nunca quede cortado.
 */
export function lineasTexto(texto: string, ancho: number, factor = 1.05): number {
  const cpl = Math.max(4, Math.floor(ancho * factor));
  return String(texto || "")
    .split(/\r?\n/)
    .reduce((n, linea) => n + Math.max(1, Math.ceil(linea.trim().length / cpl)), 0);
}

/** Ancho de un rango de columnas ("C:D" o "C") según la hoja, en unidades de Excel. */
export function anchoRango(zip: PizZip, nombreHoja: string, rango: string): number {
  const xml = zip.file(rutaHoja(zip, nombreHoja))!.asText();
  const porDefecto = Number(/<sheetFormatPr [^>]*defaultColWidth="([\d.]+)"/.exec(xml)?.[1] || 0) || Number(/<sheetFormatPr [^>]*baseColWidth="([\d.]+)"/.exec(xml)?.[1] || 8) + 0.71;
  const cols = [...xml.matchAll(/<col [^>]*min="(\d+)"[^>]*max="(\d+)"[^>]*width="([\d.]+)"[^>]*\/>/g)].map((m) => ({ min: Number(m[1]), max: Number(m[2]), w: Number(m[3]) }));
  const [c1, c2] = rango.split(":");
  let total = 0;
  for (let c = columnaANumero(c1); c <= columnaANumero(c2 || c1); c++) total += cols.find((x) => c >= x.min && c <= x.max)?.w ?? porDefecto;
  return total;
}

/** Alto (puntos) para que quepa el texto; `ptLinea` ≈ 15 para letra de 11 pt. */
export function altoParaTexto(texto: string, ancho: number, ptLinea = 15, margen = 6, factor = 1.05): number {
  return Math.min(409, Math.ceil(lineasTexto(texto, ancho, factor) * ptLinea + margen));
}

/** Sube el alto de la fila si `puntos` es mayor que el actual (nunca lo reduce). */
export function asegurarAltoFila(zip: PizZip, nombreHoja: string, fila: number, puntos: number) {
  editarFilas(zip, nombreHoja, (xml) =>
    xml.replace(new RegExp(`<row ([^>]*?)r="${fila}"([^>]*?)(/?)>`), (m, a: string, b: string, cierre: string) => {
      const attrs = `${a}r="${fila}"${b}`;
      const actual = Number(/\bht="([\d.]+)"/.exec(attrs)?.[1] || 15);
      if (puntos <= actual) return m;
      const limpio = attrs.replace(/\s*\bht="[^"]*"/, "").replace(/\s*\bcustomHeight="[^"]*"/, "");
      return `<row ${limpio} ht="${Math.min(409, Math.ceil(puntos))}" customHeight="1"${cierre}>`;
    })
  );
}

const cacheAjuste = new WeakMap<PizZip, Map<string, string>>();

/** Índice de un estilo igual a `s` pero con ajuste de texto (lo crea si hace falta). */
export function estiloConAjuste(zip: PizZip, s: string): string {
  let cache = cacheAjuste.get(zip);
  if (!cache) cacheAjuste.set(zip, (cache = new Map()));
  if (cache.has(s)) return cache.get(s)!;
  let st = zip.file("xl/styles.xml")!.asText();
  const ini = st.indexOf("<cellXfs");
  const fin = st.indexOf("</cellXfs>");
  const bloque = st.slice(ini, fin);
  const xfs = [...bloque.matchAll(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].map((m) => m[0]);
  const base = xfs[Number(s)] || xfs[0];
  if (/wrapText="1"/.test(base)) {
    cache.set(s, s);
    return s;
  }
  let nuevo = base;
  if (/<alignment [^>]*\/>/.test(nuevo)) nuevo = nuevo.replace(/<alignment ([^>]*?)\/>/, (m, a: string) => `<alignment ${a.replace(/\s*wrapText="[^"]*"/, "")} wrapText="1"/>`);
  else if (nuevo.endsWith("/>")) nuevo = nuevo.replace(/\/>$/, '><alignment vertical="top" wrapText="1"/></xf>');
  else nuevo = nuevo.replace(/<\/xf>$/, '<alignment vertical="top" wrapText="1"/></xf>');
  if (!/applyAlignment=/.test(nuevo)) nuevo = nuevo.replace(/^<xf /, '<xf applyAlignment="1" ');
  const idx = String(xfs.length);
  const cabecera = /<cellXfs[^>]*>/.exec(bloque)![0];
  const nuevaCabecera = cabecera.replace(/count="\d+"/, `count="${xfs.length + 1}"`);
  st = st.slice(0, ini) + bloque.replace(cabecera, nuevaCabecera) + nuevo + st.slice(fin);
  zip.file("xl/styles.xml", st);
  cache.set(s, idx);
  return idx;
}

/** Copia el estilo de una celda a otras (p. ej. para que una fila de ayuda luzca como las de contenido). */
export function copiarEstilo(zip: PizZip, nombreHoja: string, desde: string, hacia: string[]) {
  editarFilas(zip, nombreHoja, (xml) => {
    const s = new RegExp(`<c r="${desde}"[^>]*?\\bs="(\\d+)"`).exec(xml)?.[1];
    if (!s) return xml;
    const set = new Set(hacia);
    return xml.replace(/<c r="([A-Z]+\d+)"([^>]*?)(\/>|>)/g, (m, ref: string, attrs: string, cierre: string) =>
      set.has(ref) ? `<c r="${ref}"${attrs.replace(/\s*\bs="\d+"/, "")} s="${s}"${cierre}` : m
    );
  });
}

/** Activa el ajuste de texto en esas celdas (conservando bordes, letra y relleno). */
export function ajustarTexto(zip: PizZip, nombreHoja: string, refs: string[]) {
  const set = new Set(refs);
  editarFilas(zip, nombreHoja, (xml) =>
    xml.replace(/<c r="([A-Z]+\d+)"([^>]*?)(\/>|>)/g, (m, ref: string, attrs: string, cierre: string) => {
      if (!set.has(ref)) return m;
      const s = /\bs="(\d+)"/.exec(attrs)?.[1] || "0";
      const n = estiloConAjuste(zip, s);
      return `<c r="${ref}"${attrs.replace(/\s*\bs="\d+"/, "")} s="${n}"${cierre}`;
    })
  );
}

/* ───────────── reemplazo de un bloque de filas ───────────── */

export interface FilaNueva {
  /** Fila del formato original cuyos estilos se copian. */
  modelo: number;
  valores: FilaXlsx;
  /** Rangos de columnas a combinar en la fila, p. ej. ["A:J"] o ["D:F", "G:J"]. */
  combinar?: string[];
  alto?: number;
}

/**
 * Reemplaza las filas `desde`..`hasta` por `nuevas` y desplaza lo que está debajo.
 * Pensado para hojas sin fórmulas que apunten a filas de más abajo (planes en formato de tabla):
 * si la hoja las tiene, lanza un error en vez de dejar referencias corridas.
 */
export function reemplazarFilas(zip: PizZip, nombreHoja: string, desde: number, hasta: number, nuevas: FilaNueva[]) {
  const ruta = rutaHoja(zip, nombreHoja);
  let xml = zip.file(ruta)!.asText();
  if (/<f[ >]/.test(xml)) throw new Error(`La hoja «${nombreHoja}» tiene fórmulas: no se pueden mover sus filas sin corregirlas.`);
  const delta = nuevas.length - (hasta - desde + 1);
  const a = xml.indexOf(">", xml.indexOf("<sheetData")) + 1;
  const b = xml.indexOf("</sheetData>");
  const filas = new Map<number, string>();
  for (const m of xml.slice(a, b).matchAll(/<row [^>]*?r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) filas.set(Number(m[1]), m[0]);
  const renumerar = (fila: string, de: number, a2: number) =>
    fila
      .replace(new RegExp(`^<row ([^>]*?)r="${de}"`), `<row $1r="${a2}"`)
      .replace(new RegExp(`<c r="([A-Z]+)${de}"`, "g"), `<c r="$1${a2}"`);
  const salida: string[] = [];
  for (const [n, fila] of [...filas.entries()].sort((x, y) => x[0] - y[0])) {
    if (n < desde) salida.push(fila);
    else if (n > hasta) salida.push(renumerar(fila, n, n + delta));
  }
  nuevas.forEach((f, i) => {
    const r = desde + i;
    const modelo = filas.get(f.modelo);
    let base = modelo
      ? renumerar(modelo, f.modelo, r).replace(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>[\s\S]*?<\/c>)/g, (m, col: string, n: string, attrs: string) => {
          const estilo = /\bs="(\d+)"/.exec(attrs)?.[1];
          return `<c r="${col}${n}"${estilo ? ` s="${estilo}"` : ""}/>`;
        })
      : `<row r="${r}"></row>`;
    base = base.replace(/\/>$/, "></row>");
    if (f.alto) base = base.replace(/^<row ([^>]*?)>/, (m, at: string) => `<row ${at.replace(/\s*\bht="[^"]*"/, "").replace(/\s*\bcustomHeight="[^"]*"/, "")} ht="${Math.min(409, Math.ceil(f.alto!))}" customHeight="1">`);
    salida.push(escribirEnFila(base, r, f.valores));
  });
  salida.sort((x, y) => Number(/r="(\d+)"/.exec(x)![1]) - Number(/r="(\d+)"/.exec(y)![1]));
  xml = xml.slice(0, a) + salida.join("") + xml.slice(b);

  // Celdas combinadas: se quitan las del bloque, se corren las de abajo y se agregan las nuevas.
  const merges: string[] = [];
  for (const m of xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)) {
    const [c1, r1, c2, r2] = [m[1], Number(m[2]), m[3], Number(m[4])];
    if (r2 < desde) merges.push(m[0]);
    else if (r1 > hasta) merges.push(`<mergeCell ref="${c1}${r1 + delta}:${c2}${r2 + delta}"/>`);
  }
  nuevas.forEach((f, i) => {
    for (const rango of f.combinar || []) {
      const [c1, c2] = rango.split(":");
      merges.push(`<mergeCell ref="${c1}${desde + i}:${c2}${desde + i}"/>`);
    }
  });
  const bloqueMerges = merges.length ? `<mergeCells count="${merges.length}">${merges.join("")}</mergeCells>` : "";
  if (/<mergeCells[^>]*>[\s\S]*?<\/mergeCells>|<mergeCells[^>]*\/>/.test(xml)) {
    xml = xml.replace(/<mergeCells[^>]*>[\s\S]*?<\/mergeCells>|<mergeCells[^>]*\/>/, bloqueMerges);
  } else if (bloqueMerges) {
    // Orden del esquema: mergeCells va antes de estos elementos.
    const siguiente = /<(phoneticPr|conditionalFormatting|dataValidations|hyperlinks|printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|drawing|legacyDrawing|tableParts|extLst)[ >\/]/.exec(xml);
    xml = siguiente ? xml.slice(0, siguiente.index) + bloqueMerges + xml.slice(siguiente.index) : xml.replace("</worksheet>", bloqueMerges + "</worksheet>");
  }
  xml = xml.replace(/<dimension ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/, (m, c1, r1, c2, r2) => `<dimension ref="${c1}${r1}:${c2}${Number(r2) + delta}"/>`);
  // Saltos de página manuales debajo del bloque.
  xml = xml.replace(/<brk id="(\d+)"/g, (m, id) => (Number(id) > hasta ? `<brk id="${Number(id) + delta}"` : m));
  zip.file(ruta, xml);
  correrDibujos(zip, ruta, hasta, delta);
}

/** Corre las imágenes y líneas ancladas debajo de la fila `hasta` (p. ej. las líneas de firma). */
function correrDibujos(zip: PizZip, rutaXmlHoja: string, hasta: number, delta: number) {
  if (!delta) return;
  const rels = zip.file(rutaXmlHoja.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels"))?.asText();
  for (const m of rels?.matchAll(/<Relationship [^>]*Type="[^"]*\/drawing"[^>]*Target="([^"]+)"/g) || []) {
    const destino = m[1].startsWith("/") ? m[1].slice(1) : "xl/" + m[1].replace(/^\.\.\//, "");
    const archivo = zip.file(destino);
    if (!archivo) continue;
    const dibujo = archivo.asText().replace(/<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g, (ancla) => {
      const desde0 = Number(/<xdr:from>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/.exec(ancla)?.[1] ?? -1);
      if (desde0 + 1 <= hasta) return ancla; // filas en base 0
      return ancla.replace(/<xdr:row>(\d+)<\/xdr:row>/g, (r, n) => `<xdr:row>${Math.max(0, Number(n) + delta)}</xdr:row>`);
    });
    zip.file(destino, dibujo);
  }
}

export function generarXlsx(zip: PizZip): Buffer {
  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" }) as Buffer;
}
