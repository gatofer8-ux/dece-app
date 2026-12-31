/** Word del «Plan de acompañamiento y restitución» en el formato de la institución, con su membrete vigente. */
import { AlignmentType, BorderStyle, Document, ImageRun, Packer, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType } from "docx";
import type { MembreteInstitucional } from "./informeCasoTutor";
import { injectStandardsIntoDocx } from "./docxStandards";
import { membreteDocx } from "./seguimientoInstitucionalDocx";
import { ANCHO_TABLA, COLUMNAS, type Celda, type Fila } from "./planRestitucionInstitucional";

const FONT = "Times New Roman";
const linea = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const nada = { style: BorderStyle.NONE, size: 0, color: "auto" };

function celda(c: Celda, inicio: number, unida?: boolean): TableCell {
  const ancho = COLUMNAS.slice(inicio, inicio + c.span).reduce((a, b) => a + b, 0);
  return new TableCell({
    width: { size: ancho, type: WidthType.DXA },
    columnSpan: c.span > 1 ? c.span : undefined,
    verticalAlign: c.medio ? VerticalAlign.CENTER : VerticalAlign.TOP,
    shading: c.fondo ? { type: ShadingType.CLEAR, color: "auto", fill: c.fondo } : undefined,
    margins: { top: 20, bottom: 20, left: c.centro ? 40 : 100, right: c.centro ? 40 : 100 },
    children: [
      ...c.parrafos.map(
        (tramos) =>
          new Paragraph({
            alignment: c.centro ? AlignmentType.CENTER : undefined,
            keepNext: unida,
            children: tramos.map((x) => new TextRun({ text: x.t, bold: x.b, size: x.s ?? 20, font: FONT })),
          })
      ),
      ...(c.firma
        ? [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              keepNext: unida,
              children: [
                new ImageRun({
                  data: Buffer.from(c.firma.split(",")[1], "base64"),
                  type: /^data:image\/png/.test(c.firma) ? "png" : "jpg",
                  transformation: { width: 120, height: 42 },
                }),
              ],
            }),
          ]
        : []),
    ],
  });
}

function fila(f: Fila): TableRow {
  if (f.separador)
    return new TableRow({
      height: { value: 80, rule: "exact" },
      children: [
        new TableCell({
          columnSpan: COLUMNAS.length,
          width: { size: ANCHO_TABLA, type: WidthType.DXA },
          shading: { type: ShadingType.CLEAR, color: "auto", fill: f.separador },
          children: [new Paragraph({ keepNext: true, spacing: { line: 60, lineRule: "exact" }, children: [new TextRun({ text: "", size: 2 })] })],
        }),
      ],
    });
  let i = 0;
  return new TableRow({
    cantSplit: true,
    height: f.alto ? { value: f.alto, rule: "atLeast" } : undefined,
    children: (f.celdas || []).map((c) => {
      const t = celda(c, i, f.unida);
      i += c.span;
      return t;
    }),
  });
}

export async function generatePlanRestitucionInstitucionalDocx(filas: Fila[], membrete: MembreteInstitucional): Promise<Buffer> {
  const { encabezado, piePagina } = membreteDocx(membrete);
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 20 }, paragraph: { spacing: { after: 0, line: 240 } } } } },
    sections: [
      {
        properties: {
          page: { size: { width: 12240, height: 15840 }, margin: { top: 2100, right: 1080, bottom: 1701, left: 1080, header: 708, footer: 691 } },
        },
        headers: { default: encabezado },
        footers: { default: piePagina },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 160, after: 200 },
            indent: { left: 300, right: 300 },
            border: { top: { ...linea, space: 3 }, bottom: { ...linea, space: 3 }, left: { ...linea, space: 4 }, right: { ...linea, space: 4 } },
            children: [new TextRun({ text: "PLAN DE ACOMPAÑAMIENTO Y RESTITUCIÓN", bold: true, size: 24, font: FONT })],
          }),
          new Table({
            width: { size: ANCHO_TABLA, type: WidthType.DXA },
            columnWidths: COLUMNAS,
            layout: TableLayoutType.FIXED,
            // Como en el formato: sin líneas a los costados.
            borders: { top: linea, bottom: linea, left: nada, right: nada, insideHorizontal: linea, insideVertical: linea },
            rows: filas.map(fila),
          }),
        ],
      },
    ],
  });
  return injectStandardsIntoDocx(await Packer.toBuffer(doc), "plan_restitucion", { font: FONT, afterLast: 80 });
}
