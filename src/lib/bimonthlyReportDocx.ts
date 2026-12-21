/**
 * «Seguimiento al Plan de Acompañamiento Institucional» (informe bimensual) en el formato
 * actualizado del Ministerio de Educación, Deporte y Cultura: A4 vertical, membrete
 * «Gobierno del Ecuador», Cambria 11, celdas de título en gris.
 */
import fs from "fs";
import path from "path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HorizontalPositionRelativeFrom,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalPositionAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from "docx";
import type { BimonthlyReportRow } from "./types";
import { leerDatosBimensuales, filasDeProceso } from "./bimonthlyModel";
import { parseDocxSignatures, createDocxSignatureParagraphs, createDocxCustodyCalloutTable, type DocxSignerInfo } from "./docxCustodyHelper";
import { injectStandardsIntoDocx } from "./docxStandards";

const FONT = "Cambria";
const SIZE = 22; // 11 pt, como el formato
const GRIS = "BFBFBF";
/** Ancho de la hoja A4 en píxeles a 96 ppp (para el membrete a todo el ancho). */
const PAGE_WIDTH_PX = 794;

function imagenPublica(nombre: string): Buffer | null {
  try {
    const p = path.join(process.cwd(), "public", nombre);
    return fs.existsSync(p) ? fs.readFileSync(p) : null;
  } catch {
    return null;
  }
}

const linea = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const bordes = { top: linea, bottom: linea, left: linea, right: linea, insideHorizontal: linea, insideVertical: linea };

const run = (text: string, bold = false) => new TextRun({ text, bold, font: FONT, size: SIZE });
const parrafo = (text: string, o: { bold?: boolean; centrado?: boolean } = {}) =>
  new Paragraph({ alignment: o.centrado ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { before: 0, after: 0 }, children: [run(text, o.bold)] });
/** Un párrafo por línea del texto (las celdas del formato van línea por línea). */
const lineas = (texto: string | null | undefined, o: { bold?: boolean; centrado?: boolean } = {}) => {
  const ls = (texto || "").split(/\r?\n/).map((l) => l.trimEnd());
  return (ls.length ? ls : [""]).map((l) => parrafo(l, o));
};

const sinBorde = { style: BorderStyle.NIL, size: 0, color: "FFFFFF" };

function celda(children: Paragraph[], o: { ancho: number; gris?: boolean; centro?: boolean; filas?: number; sinArriba?: boolean; sinAbajo?: boolean }) {
  return new TableCell({
    borders: o.sinArriba || o.sinAbajo ? { top: o.sinArriba ? sinBorde : linea, bottom: o.sinAbajo ? sinBorde : linea, left: linea, right: linea } : undefined,
    width: { size: o.ancho, type: WidthType.DXA },
    rowSpan: o.filas && o.filas > 1 ? o.filas : undefined,
    shading: o.gris ? { type: ShadingType.CLEAR, color: "auto", fill: GRIS } : undefined,
    verticalAlign: o.centro ? VerticalAlign.CENTER : VerticalAlign.TOP,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children,
  });
}

/** Encabezado de columna: título en negrita y, debajo, la aclaración del formato. */
const encabezado = (titulo: string, aclaracion: string | null, ancho: number) =>
  celda(
    [
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 0 }, children: [run(titulo, true)] }),
      ...(aclaracion ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 0 }, children: [run(aclaracion)] })] : []),
    ],
    { ancho, gris: true, centro: true }
  );

// Anchos (twips) de las tablas del formato.
const INFO = [3544, 5334];
const PROC = [1918, 1926, 2234, 2234, 2232];
const FIRMAS = [2837, 3403, 3401];

export async function generateBimonthlyReportDocx(report: BimonthlyReportRow): Promise<Buffer> {
  // Una fila real por intervención; la celda del proceso se combina verticalmente.
  const procesos = leerDatosBimensuales(report.processes_data).procesos.map((p) => filasDeProceso(p, { marcarVacios: true }));
  const firmas = parseDocxSignatures(report.signatures_json);
  const buscar = (...ids: string[]) => firmas.find((s) => ids.includes(s.signer_id || "")) || null;
  const tipoFirma = (s: DocxSignerInfo | null) => (s?.tipo === "digital" ? "DIGITAL" : s?.tipo === "fisica" ? "FISICA" : report.signature_type);

  const membrete = imagenPublica("membrete_gobierno_header.png");
  const pie = imagenPublica("membrete_gobierno_footer.png");
  const flotante = (vertical: { offset?: number; align?: (typeof VerticalPositionAlign)[keyof typeof VerticalPositionAlign] }) => ({
    horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
    verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, ...vertical },
    behindDocument: true,
    allowOverlap: true,
  });

  const info = new Table({
    alignment: AlignmentType.CENTER,
    width: { size: INFO[0] + INFO[1], type: WidthType.DXA },
    columnWidths: INFO,
    borders: bordes,
    rows: [
      ["Nombre de la institución educativa:", report.institution_name],
      ["Código AMIE:", report.amie_code],
      ["N° de presuntas víctimas:", report.victim_initials],
    ].map(
      ([etiqueta, valor]) =>
        new TableRow({ children: [celda([parrafo(etiqueta, { bold: true })], { ancho: INFO[0], gris: true, centro: true }), celda(lineas(valor), { ancho: INFO[1], centro: true })] })
    ),
  });

  const tablaProcesos = new Table({
    alignment: AlignmentType.CENTER,
    width: { size: PROC.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: PROC,
    borders: bordes,
    rows: [
      // Títulos de columna una sola vez, como en el formato (no se repiten en cada hoja).
      new TableRow({
        children: [
          encabezado("PROCESO IMPLEMENTADO", null, PROC[0]),
          encabezado("¿QUIÉNES EJECUTARÁN?", "(institución que brindará el servicio)", PROC[1]),
          encabezado("NÚMERO DE PERSONAS QUE RECIBIRÁN EL ACOMPAÑAMIENTO", "(N° de personas que recibirán el servicio)", PROC[2]),
          encabezado("FECHA DE INICIO DEL ACOMPAÑAMIENTO", "(fecha de inicio del servicio)", PROC[3]),
          encabezado("FECHA DE FINALIZACIÓN DEL ACOMPAÑAMIENTO", "(fecha de finalización del servicio)", PROC[4]),
        ],
      }),
      ...procesos.flatMap((filas) =>
        filas.map(
          (f, i) =>
            new TableRow({
              cantSplit: true,
              children: [
                ...(i === 0 ? [celda(lineas(f.proceso), { ancho: PROC[0], centro: true, filas: filas.length })] : []),
                // Acciones preventivas: una fila por acción en el mismo recuadro (sin línea entre ellas),
                // con sus personas y fechas a la altura de su actividad.
                ...((o) => [
                  celda(lineas(f.texto), { ancho: PROC[1], ...o }),
                  celda(lineas(f.personas, { centrado: true }), { ancho: PROC[2], centro: !o.seguida, ...o }),
                  celda(lineas(f.inicio, { centrado: true }), { ancho: PROC[3], centro: !o.seguida, ...o }),
                  celda(lineas(f.fin, { centrado: true }), { ancho: PROC[4], centro: !o.seguida, ...o }),
                ])({ sinArriba: !!f.continua, sinAbajo: !!filas[i + 1]?.continua, seguida: !!(f.continua || filas[i + 1]?.continua) }),
              ],
            })
        )
      ),
    ],
  });

  const filaFirma = (etiqueta: string, rol: string | null, nombre: string | null, firma: DocxSignerInfo | null) =>
    new TableRow({
      cantSplit: true,
      children: [
        celda([parrafo(etiqueta, { bold: true }), ...lineas(rol, { bold: true })], { ancho: FIRMAS[0], gris: true, centro: true }),
        celda([parrafo("Nombre:"), ...lineas(nombre)], { ancho: FIRMAS[1] }),
        celda([parrafo("Firma:"), ...createDocxSignatureParagraphs({ signer: firma, signatureType: tipoFirma(firma), font: FONT })], { ancho: FIRMAS[2] }),
      ],
    });

  const tablaFirmas = new Table({
    alignment: AlignmentType.CENTER,
    width: { size: FIRMAS.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: FIRMAS,
    borders: bordes,
    rows: [
      filaFirma("Elaborado por:", report.elaborated_by_role, report.elaborated_by_name, buscar("elaborated", "elaborated_0")),
      filaFirma("Revisado por:", report.reviewed_by_role, report.reviewed_by_name, buscar("reviewed", "reviewer")),
      filaFirma("Aprobado por:", report.approved_by_role, report.approved_by_name, buscar("approved", "approver")),
    ],
  });

  const custodia = createDocxCustodyCalloutTable({
    physicalFileRef: report.physical_file_ref,
    physicalEvidenceUrl: report.physical_evidence_url,
    widthDxa: INFO[0] + INFO[1],
    font: FONT,
  });

  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1985, right: 1701, bottom: 1843, left: 1701, header: 567, footer: 567 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: membrete
                  ? [new ImageRun({ data: membrete, type: "png", transformation: { width: PAGE_WIDTH_PX, height: Math.round((PAGE_WIDTH_PX * 128) / 1274) }, floating: flotante({ offset: 0 }) })]
                  : [],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                children: pie
                  ? [new ImageRun({ data: pie, type: "png", transformation: { width: PAGE_WIDTH_PX, height: Math.round((PAGE_WIDTH_PX * 108) / 1274) }, floating: flotante({ align: VerticalPositionAlign.BOTTOM }) })]
                  : [],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 0 }, children: [run("SEGUIMIENTO AL PLAN DE ACOMPAÑAMIENTO INSTITUCIONAL", true)] }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 200 },
            children: [run(`Año lectivo ${report.school_year_text} (Meses: ${report.period_months})`, true)],
          }),
          info,
          new Paragraph({ spacing: { before: 0, after: 200 }, children: [] }),
          tablaProcesos,
          new Paragraph({ spacing: { before: 0, after: 300 }, children: [] }),
          tablaFirmas,
          ...(custodia ? [new Paragraph({ spacing: { before: 120, after: 60 }, children: [] }), custodia] : []),
        ],
      },
    ],
  });

  return injectStandardsIntoDocx(await Packer.toBuffer(doc), "informe_bimensual");
}
