/**
 * Word del «Informe de caso» al docente tutor y su «Acta de socialización de caso», con el
 * membrete institucional de la ficha de seguimiento: A4 vertical, Times New Roman.
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import type { ContenidoInformeCaso, MembreteInstitucional } from "./informeCasoTutor";
import { fechaLarga } from "./informeCasoTutor";
import { fechaDmy } from "./seguimientoInstitucional";
import { membreteDocx } from "./seguimientoInstitucionalDocx";

const FONT = "Times New Roman";
const SIZE = 22; // 11 pt
const ANCHO = 9497; // A4 menos márgenes del formato (twips)
const COLS = [3500, ANCHO - 3500];
const FIRMAS = [3700, 2900, 2600];
const PUNTOS = "………………………………………………………………………………………………………………....";
export const FILAS_NOMINA_DOCX = 13;

const t = (text: string, o: { bold?: boolean; italics?: boolean; size?: number } = {}) =>
  new TextRun({ text, bold: o.bold, italics: o.italics, size: o.size ?? SIZE, font: FONT });

const parrafos = (texto: string) =>
  (texto || "").split("\n").map((l) => new Paragraph({ alignment: AlignmentType.BOTH, spacing: { after: 40 }, children: [t(l)] }));

const borde = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const bordes = { top: borde, bottom: borde, left: borde, right: borde, insideHorizontal: borde, insideVertical: borde };

function celda(children: (Paragraph | Table)[], ancho: number, o: { span?: number; fondo?: string; centro?: boolean } = {}) {
  return new TableCell({
    width: { size: ancho, type: WidthType.DXA },
    columnSpan: o.span,
    verticalAlign: o.centro ? VerticalAlign.CENTER : VerticalAlign.TOP,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    shading: o.fondo ? { type: ShadingType.CLEAR, color: "auto", fill: o.fondo } : undefined,
    children,
  });
}

const titulo = (texto: string) => new TableRow({ children: [celda([new Paragraph({ children: [t(texto, { bold: true })] })], ANCHO, { span: 2 })] });

const dato = (etiqueta: string, valor: string) =>
  new TableRow({
    cantSplit: true,
    children: [celda([new Paragraph({ children: [t(etiqueta, { bold: true })] })], COLS[0]), celda([new Paragraph({ children: [t(valor)] })], COLS[1])],
  });

const etiquetado = (etiqueta: string, valor: string) => new Paragraph({ spacing: { before: 60 }, children: [t(etiqueta, { bold: true }), t(valor ? ` ${valor}` : "")] });

function tablaFirmas(c: ContenidoInformeCaso): Table {
  const f = c.firmas;
  const gris = (texto: string, ancho: number, fondo: string, span?: number) =>
    celda([new Paragraph({ alignment: AlignmentType.CENTER, children: [t(texto, { bold: true, size: 20 })] })], ancho, { fondo, span, centro: true });
  const fila = (nombre: string, cargo: string) =>
    new TableRow({
      height: { value: 700, rule: "atLeast" },
      cantSplit: true,
      children: [
        celda([new Paragraph({ children: [t(nombre, { size: 20 })] })], FIRMAS[0], { centro: true }),
        celda([new Paragraph({ alignment: AlignmentType.CENTER, children: [t(cargo, { size: 20 })] })], FIRMAS[1], { centro: true }),
        celda([new Paragraph({})], FIRMAS[2]),
      ],
    });
  const total = FIRMAS.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: FIRMAS,
    layout: TableLayoutType.FIXED,
    borders: bordes,
    rows: [
      new TableRow({ children: [gris("DESARROLLO DEL DOCUMENTO", total, "BFBFBF", 3)] }),
      new TableRow({ children: [gris("Nombre", FIRMAS[0], "D9D9D9"), gris("Cargo", FIRMAS[1], "D9D9D9"), gris("Firma", FIRMAS[2], "D9D9D9")] }),
      fila(f.analista, f.analistaCargo),
      new TableRow({ children: [gris("REVISIÓN DEL DOCUMENTO", total, "BFBFBF", 3)] }),
      fila(f.coordinador, f.coordinadorCargo),
      new TableRow({ children: [gris("APROBACIÓN DEL DOCUMENTO", total, "BFBFBF", 3)] }),
      fila(f.autoridad, f.autoridadCargo),
    ],
  });
}

export async function generateInformeCasoDocx(opts: {
  contenido: ContenidoInformeCaso;
  membrete: MembreteInstitucional;
  numero: string;
  /** «la estudiante» / «el estudiante». */
  articulo: string;
}): Promise<Buffer> {
  const { contenido: c, membrete, numero, articulo } = opts;
  const e = c.estudiante;
  const { encabezado, piePagina } = membreteDocx(membrete);

  const informe: (Paragraph | Table)[] = [
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 120, after: 200 }, children: [t(`${c.ciudad || "……………"}, ${fechaLarga(c.fecha) || "……………………"}`)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [t("INFORME DE CASO", { bold: true })] }),
    new Paragraph({ alignment: AlignmentType.BOTH, children: [t("Sres/as. Docentes de: ", { bold: true }), t(c.docentesDe)] }),
    new Paragraph({ spacing: { after: 160 }, children: [t("Asunto: ", { bold: true }), t(c.asunto)] }),
    new Table({
      width: { size: ANCHO, type: WidthType.DXA },
      columnWidths: COLS,
      layout: TableLayoutType.FIXED,
      borders: bordes,
      rows: [
        titulo("DATOS PERSONALES DEL/LA ESTUDIANTE"),
        dato("Apellidos y nombres completos:", e.nombre),
        dato("Fecha de nacimiento:", e.fechaNacimiento),
        dato("N° documento identidad:", e.cedula),
        dato("Dirección domiciliaria:", e.direccion),
        dato("Nacionalidad:", e.nacionalidad),
        dato("Nombre del representante:", e.representante),
        dato("Número telefónico:", e.telefono),
        titulo("FECHA DE ELABORACIÓN Y DURACIÓN PREVISTA"),
        new TableRow({
          children: [
            celda([new Paragraph({ children: [t("Fecha de elaboración: ", { bold: true }), t(fechaDmy(c.fecha))] })], COLS[0]),
            celda([new Paragraph({ children: [t("Duración prevista: ", { bold: true }), t(c.duracion)] })], COLS[1]),
          ],
        }),
        new TableRow({ children: [celda([new Paragraph({ children: [t("Número de Informe: ", { bold: true }), t(numero)] })], ANCHO, { span: 2 })] }),
        titulo("SÍNTESIS DE LA INFORMACIÓN"),
        new TableRow({
          children: [
            celda(
              [
                new Paragraph({ children: [t("Situación actual", { bold: true })] }),
                ...parrafos(c.situacionActual),
                new Paragraph({ spacing: { before: 120 }, children: [t("Antecedentes familiares, sociales y académicos:", { bold: true })] }),
                etiquetado("Familiar:", ""),
                ...parrafos(c.antecedenteFamiliar),
                etiquetado("Social:", ""),
                ...parrafos(c.antecedenteSocial),
                etiquetado("Académico:", ""),
                ...parrafos(c.antecedenteAcademico),
              ],
              ANCHO,
              { span: 2 }
            ),
          ],
        }),
        titulo("CONCLUSIONES"),
        new TableRow({ children: [celda(parrafos(c.conclusiones), ANCHO, { span: 2 })] }),
        titulo("RECOMENDACIONES"),
        new TableRow({
          children: [
            celda(
              [
                ...parrafos(c.recomendaciones),
                new Paragraph({
                  alignment: AlignmentType.BOTH,
                  spacing: { before: 120 },
                  children: [t("Reserve la confidencialidad del contenido del presente informe emitido por el Departamento de Consejería Estudiantil.", { bold: true, italics: true })],
                }),
              ],
              ANCHO,
              { span: 2 }
            ),
          ],
        }),
        titulo("FIRMAS DE RESPONSABILIDAD"),
        new TableRow({ children: [celda([tablaFirmas(c), new Paragraph({})], ANCHO, { span: 2 })] }),
      ],
    }),
  ];

  const nominaCols = [4300, 2600, ANCHO - 6900];
  const acta: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 120, after: 200 }, children: [t(`${c.ciudad || "……………"}, ……de…………………del 20…`)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [t("ACTA DE SOCIALIZACIÓN DE CASO", { bold: true })] }),
    new Paragraph({
      alignment: AlignmentType.BOTH,
      spacing: { after: 160 },
      children: [
        t(
          `Para constancia de que el informe de caso de ${articulo} ${e.nombre || "………………………………………"} fue recibido y socializado firman los docentes de ${c.cursoActa || "………………………………"}.`
        ),
      ],
    }),
    new Paragraph({ spacing: { after: 80 }, children: [t("Nómina de asistentes", { bold: true })] }),
    new Table({
      width: { size: ANCHO, type: WidthType.DXA },
      columnWidths: nominaCols,
      layout: TableLayoutType.FIXED,
      borders: bordes,
      rows: [
        new TableRow({
          tableHeader: true,
          children: ["Nombre del Docente", "Cargo", "Firma"].map((h, i) =>
            celda([new Paragraph({ alignment: AlignmentType.CENTER, children: [t(h, { bold: true })] })], nominaCols[i], { centro: true })
          ),
        }),
        ...Array.from(
          { length: FILAS_NOMINA_DOCX },
          () => new TableRow({ height: { value: 420, rule: "atLeast" }, cantSplit: true, children: nominaCols.map((w) => celda([new Paragraph({})], w)) })
        ),
      ],
    }),
    new Paragraph({ spacing: { before: 200 }, children: [t("Asuntos tratados", { bold: true })] }),
    ...Array.from({ length: 5 }, () => new Paragraph({ spacing: { line: 360 }, children: [t(PUNTOS)] })),
    new Paragraph({ spacing: { before: 200 }, children: [t("Acuerdos y compromisos", { bold: true })] }),
    ...Array.from({ length: 8 }, () => new Paragraph({ spacing: { line: 360 }, children: [t(PUNTOS)] })),
    new Paragraph({
      alignment: AlignmentType.BOTH,
      spacing: { before: 200, after: 700 },
      children: [t("Segura de que la información será utilizada con la Ética Profesional que los caracteriza y para los fines consiguientes.")],
    }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [t("…………………………………..")] }),
    ...(c.firmas.analista ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [t(c.firmas.analista)] })] : []),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [t((c.firmas.analistaCargo || "Analista DECE").toUpperCase(), { bold: true })] }),
  ];

  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: SIZE }, paragraph: { spacing: { after: 0, line: 259 } } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1701, right: 991, bottom: 1276, left: 1418, header: 708, footer: 708 },
          },
        },
        headers: { default: encabezado },
        footers: { default: piePagina },
        children: [...informe, ...acta],
      },
    ],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}
