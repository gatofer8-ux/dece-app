// Word del informe "ACTIVIDADES - COMUNIDAD EDUCATIVA". Se arma sobre
// `templates/informe_actividad_base.docx`, copia del formato de la institución
// (estilos, viñetas, encabezado con la franja del Gobierno del Ecuador / Ministerio y
// pie con la dirección del Ministerio) sin datos: aquí se escriben el encabezado de la
// institución y todo el cuerpo (tablas de proyecto, objetivo, ejes, estándar,
// participantes, desarrollo, anexo fotográfico y firmas).
import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import { Jimp } from "jimp";
import { STANDARD_PRINT_TEXT } from "./documentStandards";
import {
  ASISTENTES,
  DIMENSIONES,
  EJES,
  PROYECTOS,
  bloques,
  lista,
  type InformeActividad,
} from "./informeActividad";

const TEMPLATE_PATH = () => path.join(process.cwd(), "templates", "informe_actividad_base.docx");

export interface FotoInforme {
  buffer: Buffer;
  caption?: string | null;
}

export interface InformeActividadDocData {
  institucion: string;
  amie: string;
  anioLectivo: string;
  numero: string;
  tema: string;
  informe: InformeActividad;
  elaborado: { nombre: string; cargo: string };
  aprobado: { nombre: string; cargo: string };
  fotos: FotoInforme[];
}

const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SIDE = (s: string) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`;
const TBL_BORDERS = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(SIDE).join("")}</w:tblBorders>`;

type RunOpts = { b?: boolean; i?: boolean; sz?: number };
function r(text: string, o: RunOpts = {}): string {
  const rPr = `<w:rPr>${FONT}${o.b ? "<w:b/><w:bCs/>" : ""}${o.i ? "<w:i/><w:iCs/>" : ""}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ""}</w:rPr>`;
  return `<w:r>${rPr}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}
type ParaOpts = { jc?: "center" | "both" | "left"; before?: number; after?: number; vineta?: boolean; keep?: boolean };
function p(runs: string, o: ParaOpts = {}): string {
  const num = o.vineta ? '<w:pStyle w:val="Prrafodelista"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr>' : "";
  return (
    `<w:p><w:pPr>${num}${o.keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 0}" w:line="240" w:lineRule="auto"/>` +
    `<w:jc w:val="${o.jc ?? "both"}"/></w:pPr>${runs}</w:p>`
  );
}
const vacio = () => p("");

function tc(content: string, width: number, o: { span?: number; fill?: string; vAlign?: "center" | "top" } = {}): string {
  return (
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ""}` +
    `${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ""}<w:vAlign w:val="${o.vAlign ?? "center"}"/></w:tcPr>` +
    `${content || p("")}</w:tc>`
  );
}
const tr = (cells: string, o: { header?: boolean; cantSplit?: boolean } = {}) =>
  `<w:tr><w:trPr>${o.cantSplit !== false ? "<w:cantSplit/>" : ""}${o.header ? "<w:tblHeader/>" : ""}</w:trPr>${cells}</w:tr>`;
function tbl(grid: number[], rows: string[]): string {
  const w = grid.reduce((a, b) => a + b, 0);
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${w}" w:type="dxa"/><w:jc w:val="center"/>${TBL_BORDERS}<w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>` +
    `<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>` +
    `<w:tblGrid>${grid.map((g) => `<w:gridCol w:w="${g}"/>`).join("")}</w:tblGrid>${rows.join("")}</w:tbl>`
  );
}

const FILL_TITULO = "ACB9CA";
const FILL_ASISTENTES = "B4C6E7";
const X = (on: boolean) => p(on ? r("X") : "", { jc: "center" });

/** Tabla de marcas: título, etiquetas y la fila con la X en la opción elegida. */
function tablaMarcas(titulo: string, grid: number[], opciones: readonly { value: string; label: string }[], elegido: string): string {
  const total = grid.reduce((a, b) => a + b, 0);
  return tbl(grid, [
    tr(tc(p(r(titulo, { b: true }), { jc: "center", keep: true }), total, { span: grid.length, fill: FILL_TITULO }), { header: true }),
    tr(opciones.map((o, i) => tc(p(r(o.label), { jc: "center", keep: true }), grid[i])).join("")),
    tr(opciones.map((o, i) => tc(X(o.value === elegido), grid[i])).join("")),
  ]);
}

function desarrolloXml(inf: InformeActividad): string {
  const out: string[] = [];
  if (inf.introduccion.trim()) out.push(p(r(inf.introduccion.trim(), { sz: 22 }), { after: 120 }));
  out.push(p(r("Contenidos aplicados:", { b: true, sz: 22 }), { after: 60 }));
  const bs = bloques(inf.contenidos);
  if (!bs.length) out.push(p(r("[COMPLETAR]", { sz: 22 })));
  for (const b of bs) {
    if (b.tipo === "vineta") {
      // "Momento: descripción" → el nombre del momento en negrita, como en el formato.
      const m = b.texto.match(/^([^:]{2,80}):\s*(.+)$/);
      out.push(p(m ? r(`${m[1]}: `, { b: true, sz: 22 }) + r(m[2], { sz: 22 }) : r(b.texto, { sz: 22 }), { vineta: true, after: 40 }));
    } else if (b.tipo === "subtitulo") {
      out.push(p(r(b.texto, { b: true, sz: 22 }), { before: 60, after: 40 }));
    } else {
      out.push(p(r(b.texto, { sz: 22 }), { after: 80 }));
    }
  }
  return out.join("");
}

function logrosXml(inf: InformeActividad): string {
  const out: string[] = [];
  const grupo = (titulo: string, t: string) => {
    const items = lista(t);
    if (!items.length) return;
    // Sin "mantener con el siguiente": dentro de una fila de tabla arrastraría la fila entera a otra hoja.
    out.push(p(r(titulo, { b: true, sz: 22 }), { before: out.length ? 60 : 0 }));
    for (const it of items) out.push(p(r(it, { sz: 22 }), { vineta: true }));
  };
  grupo("Acuerdos", inf.acuerdos);
  grupo("Compromisos", inf.compromisos);
  grupo("Logros alcanzados", inf.logros);
  return out.join("") || p(r("[COMPLETAR]", { sz: 22 }));
}

function firmas(d: InformeActividadDocData): string {
  const G = [3900, 2500, 2100];
  const W = 8500;
  const bloque = (titulo: string, nombre: string, cargo: string) => [
    tr(tc(p(r(titulo, { b: true }), { jc: "center", keep: true }), W, { span: 3, fill: "BFBFBF" })),
    tr(["Nombre", "Cargo", "Firma"].map((t, i) => tc(p(r(t, { b: true }), { jc: "center", keep: true }), G[i], { fill: "D9D9D9" })).join("")),
    `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="700"/></w:trPr>${tc(p(r(nombre), { jc: "center" }), G[0])}${tc(p(r(cargo), { jc: "center" }), G[1])}${tc("", G[2])}</w:tr>`,
  ];
  return tbl(G, [
    ...bloque("DESARROLLO DEL DOCUMENTO", d.elaborado.nombre, d.elaborado.cargo),
    ...bloque("REVISIÓN DEL DOCUMENTO", d.informe.revisado_nombre, d.informe.revisado_cargo),
    ...bloque("APROBACIÓN DEL DOCUMENTO", d.aprobado.nombre, d.aprobado.cargo),
  ]);
}

/* ---------------- Fotos ---------------- */

export type FotoLista = { data: Buffer; ext: "png" | "jpeg"; w: number; h: number; caption: string };

export async function prepararFoto(f: FotoInforme): Promise<FotoLista | null> {
  const b = f.buffer;
  const esPng = b.length > 8 && b.readUInt32BE(0) === 0x89504e47;
  const esJpg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8;
  try {
    // Se reduce a 1600 px de ancho (las fotos del celular pesan varios MB) y se
    // convierte a JPG lo que Word no lee (p. ej. WEBP no; Jimp tampoco lo abre y se omite).
    if (!esPng && !esJpg) return null;
    const img = await Jimp.read(b);
    let data = b;
    let ext: "png" | "jpeg" = esPng ? "png" : "jpeg";
    if (img.width > 1600) {
      img.resize({ w: 1600 });
      data = await img.getBuffer("image/jpeg", { quality: 82 });
      ext = "jpeg";
    }
    return { data, ext, w: img.width, h: img.height, caption: (f.caption || "").trim() };
  } catch {
    return null;
  }
}

export function fotoXml(id: number, rid: string, f: FotoLista): string {
  // Ancho máximo 13 cm y alto máximo 9 cm, conservando la proporción.
  const EMU = 360000;
  const scale = Math.min((13 * EMU) / f.w, (9 * EMU) / f.h);
  const cx = Math.round(f.w * scale);
  const cy = Math.round(f.h * scale);
  const pic =
    `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${1000 + id}" name="Foto ${id}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${1000 + id}" name="Foto ${id}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>` +
    `</a:graphicData></a:graphic></wp:inline></w:drawing>`;
  return (
    p(`<w:r>${pic}</w:r>`, { jc: "center", before: 120, keep: Boolean(f.caption) }) +
    (f.caption ? p(r(f.caption, { i: true, sz: 20 }), { jc: "center", after: 120 }) : "")
  );
}

/* ---------------- Documento ---------------- */

export function buildInformeBody(d: InformeActividadDocData, fotosXml = ""): string {
  const inf = d.informe;
  const est = inf.estandar;
  const out: string[] = [];
  out.push(vacio());
  out.push(p(r(`ACTIVIDADES - COMUNIDAD EDUCATIVA N° ${d.numero}`, { b: true }), { jc: "center" }));
  out.push(p(r(`${est}. `, { b: true, i: true, sz: 20 }) + r(STANDARD_PRINT_TEXT[est] || "", { i: true, sz: 20 }), { jc: "center", before: 40, after: 120 }));
  out.push(p(r("Tema: ", { b: true }) + r(d.tema || "[COMPLETAR]")));
  out.push(p(r("Curso/paralelo: ", { b: true })));
  const cursos = inf.cursos.filter((c) => c.curso.trim());
  if (!cursos.length) out.push(p(r("[COMPLETAR]", { sz: 22 }), { vineta: true }));
  for (const c of cursos) {
    const n = c.estudiantes != null ? `: ${c.estudiantes} ${c.estudiantes === 1 ? "estudiante" : "estudiantes"}` : "";
    out.push(p(r(`${c.curso.trim()}${n}`, { sz: 22 }), { vineta: true }));
  }
  out.push(vacio());
  out.push(p(r("Fecha:", { b: true }) + r(` ${inf.fecha || "[COMPLETAR]"}`)));
  out.push(vacio());

  out.push(tablaMarcas("PROYECTO", [1920, 2071, 1665, 1390, 1448], PROYECTOS, inf.proyecto));
  out.push(vacio());

  // Objetivos del Plan Estratégico: los cinco, con la X en el proyecto de la actividad.
  const GO = [1271, 6896, 334];
  out.push(
    tbl(GO, [
      tr(tc(p(r("OBJETIVO", { b: true }), { jc: "center", keep: true }), 8501, { span: 3, fill: FILL_TITULO }), { header: true }),
      ...PROYECTOS.map((pr) =>
        tr(
          tc(p(r(pr.objetivoLabel), { jc: "left" }), GO[0], { vAlign: "top" }) +
            tc(p(r(inf.objetivos[pr.value] || "")), GO[1], { vAlign: "top" }) +
            tc(X(inf.proyecto === pr.value), GO[2])
        )
      ),
    ])
  );
  out.push(vacio());
  out.push(tablaMarcas("EJES DE ACCIÓN:", [1408, 2391, 2317, 2378], EJES, inf.eje));
  out.push(vacio());
  out.push(tablaMarcas("ESTÁNDAR/DIMENSIÓN:", [1363, 2491, 2305, 2335], DIMENSIONES, inf.dimension));
  out.push(vacio());

  const GA = [1271, 1418, 992, 1134, 1139, 1356, 1184];
  out.push(
    tbl(GA, [
      tr(tc(p(r("ACTIVIDAD DIRIGIDA A:", { b: true }), { jc: "center", keep: true }), 8494, { span: 7, fill: FILL_ASISTENTES }), { header: true }),
      tr(ASISTENTES.map((a, i) => tc(p(r(a.label, { sz: 22 }), { jc: "center", keep: true }), GA[i])).join("")),
      tr(ASISTENTES.map((a, i) => tc(p(r(String(inf.asistentes[a.key] || 0)), { jc: "center" }), GA[i])).join("")),
    ])
  );
  out.push(vacio());

  out.push(
    tbl(
      [8500],
      [
        tr(tc(p(r("DESARROLLO:", { b: true }), { jc: "left", keep: true }), 8500, { fill: FILL_TITULO })),
        tr(tc(desarrolloXml(inf), 8500, { vAlign: "top" }), { cantSplit: false }),
        tr(tc(p(r("ACUERDOS/COMPROMISOS/LOGROS ALCANZADOS:", { b: true }), { jc: "left", keep: true }), 8500, { fill: FILL_TITULO })),
        tr(tc(logrosXml(inf), 8500, { vAlign: "top" }), { cantSplit: false }),
      ]
    )
  );

  out.push(p(r("ANEXOS", { b: true }), { jc: "center", before: 240, keep: true }));
  out.push(p(r("REGISTRO FOTOGRÁFICO", { b: true }), { jc: "center", keep: true }));
  out.push(fotosXml || p(r("[Adjuntar registro fotográfico]", { i: true }), { jc: "center", after: 240 }));
  out.push(vacio());
  out.push(firmas(d));
  // Word exige un párrafo después de la última tabla; se deja mínimo para que no abra una hoja en blanco.
  out.push('<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>');
  return out.join("");
}

export async function generateInformeActividadDocx(d: InformeActividadDocData): Promise<Buffer> {
  const zip = new PizZip(fs.readFileSync(TEMPLATE_PATH()));

  // Fotos: se agregan al paquete con sus relaciones.
  let rels = zip.file("word/_rels/document.xml.rels")!.asText();
  let ct = zip.file("[Content_Types].xml")!.asText();
  const fotos: string[] = [];
  let n = 0;
  for (const f of d.fotos.slice(0, 12)) {
    const lista = await prepararFoto(f);
    if (!lista) continue;
    n++;
    const rid = `rIdFoto${n}`;
    const file = `foto${n}.${lista.ext === "png" ? "png" : "jpeg"}`;
    zip.file(`word/media/${file}`, lista.data);
    rels = rels.replace(
      "</Relationships>",
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${file}"/></Relationships>`
    );
    fotos.push(fotoXml(n, rid, lista));
  }
  for (const [ext, mime] of [["jpeg", "image/jpeg"], ["png", "image/png"]] as const) {
    if (!new RegExp(`Extension="${ext}"`, "i").test(ct)) ct = ct.replace("<Default ", `<Default Extension="${ext}" ContentType="${mime}"/><Default `);
  }
  zip.file("word/_rels/document.xml.rels", rels);
  zip.file("[Content_Types].xml", ct);

  const doc = zip.file("word/document.xml")!.asText();
  if (!doc.includes("@@CUERPO@@")) throw new Error("La plantilla base del informe de actividad no es válida.");
  zip.file("word/document.xml", doc.replace("@@CUERPO@@", () => buildInformeBody(d, fotos.join(""))));

  // Encabezado: institución, año lectivo y AMIE.
  let header = zip.file("word/header2.xml")!.asText();
  const valores: Record<string, string> = {
    "{{institucion}}": d.institucion.toUpperCase(),
    "{{anio_amie}}": `AÑO LECTIVO ${d.anioLectivo}${d.amie ? "  AMIE: " : ""}`,
    "{{amie}}": d.amie,
  };
  for (const [k, v] of Object.entries(valores)) header = header.split(k).join(esc(v));
  zip.file("word/header2.xml", header);

  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
}
