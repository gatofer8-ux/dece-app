/**
 * Word real (.docx) de la "FICHA PERSONAL DEL ESTUDIANTE", calcado de la vista
 * de impresión (/estudiantes/[id]/imprimir). Reemplaza la descarga anterior,
 * que guardaba el HTML de la página como .doc y no se parecía a la vista previa
 * (sin logos, sin colores y con otra disposición).
 */
import {
  Document,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  ImageRun,
  Packer,
  AlignmentType,
  BorderStyle,
  WidthType,
  VerticalAlign,
  TableLayoutType,
  Header,
  Footer,
  HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom,
  VerticalPositionAlign,
  TableAnchorType,
  OverlapType,
} from "docx";
import path from "path";
import fs from "fs";
import type { InstitutionRow, StudentRow } from "./types";
import { LIVES_WITH_OPTIONS, NEE_TYPE_OPTIONS, EDUCATION_LEVEL_LABELS, parseJsonArray, currentSchoolYearLabel } from "./student";
import { currentSchoolYearSpaced } from "./schoolYearText";
import { createStandardsParagraphs } from "./docxStandards";
import { institutionHeaderName, studentFichaData } from "./studentFicha";

export const FONT = "Calibri";
export const SIZE = 17; // 8,5 pt (la vista previa usa 11 px)
export const BLUE = "2F5496";
export const LABEL_FILL = "F0F4F8";
export const GRID = "97AACB"; // azul institucional al 50 %, como en la vista previa
const BOX = "94A3B8";
export const CONTENT_WIDTH = 10506; // A4 vertical (11906) menos márgenes de 700 + 700
const COLS = [2300, 2953, 2300, 2953];
// Ancho de la hoja A4 en píxeles a 96 ppp (21 cm), para las franjas del membrete.
const PAGE_WIDTH_PX = 794;

function publicImage(fileName: string): Buffer | null {
  try {
    const p = path.join(process.cwd(), "public", fileName);
    if (fs.existsSync(p)) return fs.readFileSync(p);
  } catch {
    // sin imagen: el documento se genera igual
  }
  return null;
}

function dataUrlImage(dataUrl?: string | null): { data: Buffer; type: "png" | "jpg" } | null {
  const m = (dataUrl || "").match(/^data:image\/(png|jpe?g);base64,(.+)$/);
  if (!m) return null;
  try {
    return { data: Buffer.from(m[2], "base64"), type: m[1] === "png" ? "png" : "jpg" };
  } catch {
    return null;
  }
}

export const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
export const line = (color: string) => ({ style: BorderStyle.SINGLE, size: 4, color });

export type Run = { text: string; bold?: boolean; symbol?: boolean };

export function runs(parts: Run[], color?: string, size: number = SIZE): TextRun[] {
  return parts.map(
    (p) =>
      new TextRun({
        text: p.text,
        bold: p.bold,
        font: p.symbol ? "Segoe UI Symbol" : FONT,
        size,
        color,
      })
  );
}

export const chk = (on: boolean): Run => ({ text: on ? "☑" : "☐", symbol: true });

export function cell(
  content: string | Run[],
  opts: { span?: number; label?: boolean; bar?: boolean; center?: boolean; muted?: boolean; width?: number } = {}
): TableCell {
  const parts: Run[] = typeof content === "string" ? [{ text: content }] : content;
  const color = opts.bar ? "FFFFFF" : opts.muted ? "64748B" : opts.label ? "1E293B" : "000000";
  const bold = opts.bar || opts.label;
  const borderColor = opts.bar ? BLUE : GRID;
  const span = opts.span ?? 1;
  return new TableCell({
    columnSpan: span > 1 ? span : undefined,
    width: { size: opts.width ?? COLS.slice(0, span).reduce((a, b) => a + b, 0), type: WidthType.DXA },
    shading: opts.bar ? { fill: BLUE } : opts.label ? { fill: LABEL_FILL } : undefined,
    borders: { top: line(borderColor), bottom: line(borderColor), left: line(borderColor), right: line(borderColor) },
    margins: { top: 25, bottom: 25, left: 90, right: 90 },
    verticalAlign: VerticalAlign.TOP,
    children: [
      new Paragraph({
        alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: runs(
          parts.map((p) => ({ ...p, bold: p.bold ?? bold, text: opts.bar ? p.text.toUpperCase() : p.text })),
          color
        ),
      }),
    ],
  });
}

const row = (...cells: TableCell[]) => new TableRow({ cantSplit: true, children: cells });
const dash = (v?: string | number | null) => (v === null || v === undefined || v === "" ? "—" : String(v));

/** Opciones con casilla, separadas como en la vista previa. */
export function options(list: { on: boolean; label: string }[], tail = ""): Run[] {
  const out: Run[] = [];
  list.forEach((o, i) => {
    if (i > 0) out.push({ text: "     " });
    out.push(chk(o.on), { text: ` ${o.label}` });
  });
  if (tail) out.push({ text: tail });
  return out;
}

/**
 * Membrete oficial (formato del Ministerio que usa el DECE): franja "Gobierno
 * del Ecuador / Ministerio de Educación, Deporte y Cultura" en el encabezado y
 * franja con la dirección del Ministerio en el pie, a todo el ancho de la hoja;
 * entre los logos, el sello y el nombre de la institución; y la barra de título.
 * Lo comparten la ficha personal y el registro acumulativo.
 */
export function officialChrome(
  institution: InstitutionRow,
  title: string,
  subtitle: string,
  /** Documentos de varias hojas: el membrete del cuerpo flota a esta altura (twips desde el borde
   *  superior) sobre la franja, y el margen superior deja libre la franja en todas las hojas. */
  floatTop?: number
) {
  // ---- Membrete oficial (formato del Ministerio que usa el DECE):
  // franja superior "Gobierno del Ecuador / Ministerio de Educación, Deporte y
  // Cultura" en el encabezado y franja con la dirección del Ministerio en el pie,
  // ambas a todo el ancho de la hoja. Entre los logos de la franja van el sello
  // de la institución y su nombre, como en el modelo entregado por el DECE.
  const bandHeader = publicImage("membrete_gobierno_header.png");
  const bandFooter = publicImage("membrete_gobierno_footer.png");
  const seal = dataUrlImage(institution.seal_image) || (() => {
    const b = publicImage("institution-logo-default.png");
    return b ? { data: b, type: "png" as const } : null;
  })();

  const pageHeader = new Header({
    children: [
      new Paragraph({
        children: bandHeader
          ? [
              new ImageRun({
                data: bandHeader,
                type: "png",
                transformation: { width: PAGE_WIDTH_PX, height: Math.round((PAGE_WIDTH_PX * 128) / 1274) },
                floating: {
                  horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
                  verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
                  behindDocument: true,
                  allowOverlap: true,
                },
              }),
            ]
          : [],
      }),
    ],
  });

  const pageFooter = new Footer({
    children: [
      new Paragraph({
        children: bandFooter
          ? [
              new ImageRun({
                data: bandFooter,
                type: "png",
                transformation: { width: PAGE_WIDTH_PX, height: Math.round((PAGE_WIDTH_PX * 108) / 1274) },
                floating: {
                  horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
                  verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, align: VerticalPositionAlign.BOTTOM },
                  behindDocument: true,
                  allowOverlap: true,
                },
              }),
            ]
          : [],
      }),
    ],
  });

  const blueRule = { style: BorderStyle.SINGLE, size: 12, color: BLUE };
  const noCell = { top: none, left: none, right: none, bottom: blueRule };
  // Columnas: hueco bajo el logo "Gobierno del Ecuador" | sello | nombre | hueco bajo "Ministerio..."
  const LH = [1250, 900, 5150, CONTENT_WIDTH - 1250 - 900 - 5150];
  const letterhead = new Table({
    ...(floatTop !== undefined
      ? {
          float: {
            horizontalAnchor: TableAnchorType.MARGIN,
            verticalAnchor: TableAnchorType.PAGE,
            absoluteHorizontalPosition: 0,
            absoluteVerticalPosition: floatTop,
            overlap: OverlapType.NEVER,
          },
        }
      : {}),
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: LH,
    layout: TableLayoutType.FIXED,
    borders: { ...noBorders, bottom: blueRule },
    rows: [
      new TableRow({
        children: [
          new TableCell({ width: { size: LH[0], type: WidthType.DXA }, borders: noCell, children: [new Paragraph({})] }),
          new TableCell({
            width: { size: LH[1], type: WidthType.DXA },
            borders: noCell,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: seal ? [new ImageRun({ data: seal.data, transformation: { width: 46, height: 46 }, type: seal.type })] : [],
              }),
            ],
          }),
          new TableCell({
            width: { size: LH[2], type: WidthType.DXA },
            borders: noCell,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: institutionHeaderName(institution.name, institution.amie_code).toUpperCase(),
                    bold: true,
                    font: FONT,
                    size: 20,
                    color: "475569",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: "DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL", bold: true, font: FONT, size: 16, color: "767171" })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: `AÑO LECTIVO ${currentSchoolYearSpaced()}`, bold: true, font: FONT, size: 15, color: "767171" })],
              }),
            ],
          }),
          new TableCell({ width: { size: LH[3], type: WidthType.DXA }, borders: noCell, children: [new Paragraph({})] }),
        ],
      }),
    ],
  });

  const titleBar = new Paragraph({
    alignment: AlignmentType.CENTER,
    shading: { fill: BLUE },
    border: { top: line(BLUE), bottom: line(BLUE), left: line(BLUE), right: line(BLUE) },
    spacing: { before: 140, after: 0 },
    children: [
      new TextRun({ text: title, bold: true, font: FONT, size: 22, color: "FFFFFF" }),
      new TextRun({ text: subtitle, font: FONT, size: 17, color: "DBEAFE", break: 1 }),
    ],
  });

  return { pageHeader, pageFooter, letterhead, titleBar };
}

export async function generateStudentFichaDocx(opts: { student: StudentRow; institution: InstitutionRow }): Promise<Buffer> {
  const { student, institution } = opts;
  const f = studentFichaData(student);
  const nee = parseJsonArray<string>(student.nee_types);

  const { pageHeader, pageFooter, letterhead, titleBar } = officialChrome(
    institution,
    "FICHA PERSONAL DEL ESTUDIANTE",
    "Departamento de Consejería Estudiantil — DECE"
  );

  // ---- Tabla principal (cuatro columnas, como en la vista previa)
  const n = f.nationality;
  const rows: TableRow[] = [
    row(cell("1.- Datos del estudiante", { span: 4, bar: true })),
    row(cell("Apellidos y nombres", { label: true }), cell(student.full_name, { span: 3, width: COLS[1] + COLS[2] + COLS[3] })),
    row(cell("Grado / curso", { label: true }), cell(student.course || ""), cell("Paralelo", { label: true }), cell(dash(student.parallel))),
    row(cell("Jornada", { label: true }), cell(dash(f.jornada)), cell("Año lectivo", { label: true }), cell(currentSchoolYearLabel())),
    row(
      cell("Nivel educativo", { label: true }),
      cell(student.education_level ? EDUCATION_LEVEL_LABELS[student.education_level] || student.education_level : "—"),
      cell("Especialidad de bachillerato", { label: true }),
      cell(student.bachillerato_specialty || (student.education_level === "BACHILLERATO" ? "—" : "N/A"))
    ),
    row(cell("Lugar de nacimiento", { label: true, span: 4 })),
    row(cell("País", { label: true }), cell(dash(student.birth_country)), cell("Provincia", { label: true }), cell(dash(student.birth_province))),
    row(cell("Cantón", { label: true }), cell(dash(student.birth_canton)), cell("Parroquia", { label: true }), cell(dash(student.birth_parish))),
    row(cell("Fecha de nacimiento", { label: true }), cell(dash(f.birthDate)), cell(f.documentLabel, { label: true }), cell(dash(student.document_id))),
    row(cell("Años cumplidos", { label: true }), cell(dash(f.age)), cell("Género", { label: true }), cell(dash(student.gender))),
    row(cell("Nacionalidad", { label: true, span: 4 })),
    row(
      cell(
        options(
          [
            { on: n.natEcuatoriana, label: "Ecuatoriana" },
            { on: n.natColombiana, label: "Extranjera colombiana" },
            { on: n.natVenezolana, label: "Extranjera venezolana" },
            { on: n.natEstadounidense, label: "Extranjera estadounidense" },
            { on: n.natOtra, label: `Otra: ${n.natOtra ? student.nationality : "____________________"}` },
          ]
        ),
        { span: 4 }
      )
    ),
    row(cell("Dirección", { label: true }), cell(dash(student.address), { span: 3, width: COLS[1] + COLS[2] + COLS[3] })),
    row(cell("Barrio o caserío", { label: true }), cell(dash(student.neighborhood), { span: 3, width: COLS[1] + COLS[2] + COLS[3] })),
    row(cell("El estudiante vive con", { label: true, span: 4 })),
    row(
      cell(
        options(
          LIVES_WITH_OPTIONS.map((o) => ({ on: student.lives_with === o.value, label: o.label })),
          student.lives_with === "OTRO" ? ` — ${student.lives_with_other || ""}` : ""
        ),
        { span: 4 }
      )
    ),

    row(cell("2.- Datos familiares del estudiante", { span: 4, bar: true })),
    row(
      cell(
        'Marcado con X quién es el representante legal del estudiante. Si no es papá ni mamá, se completa además la columna "Representante".',
        { span: 4, muted: true }
      )
    ),
    row(
      cell("Datos", { label: true }),
      cell([chk(student.legal_guardian === "PADRE"), { text: " Padre" }], { label: true, center: true }),
      cell([chk(student.legal_guardian === "MADRE"), { text: " Madre" }], { label: true, center: true }),
      cell([chk(student.legal_guardian === "REPRESENTANTE"), { text: " Representante" }], { label: true, center: true })
    ),
    ...f.familyRows.map((r) => row(cell(r.label, { label: true }), cell(dash(r.father)), cell(dash(r.mother)), cell(dash(r.rep)))),

    row(cell("3.- Necesidad educativa específica del estudiante", { span: 4, bar: true })),
    row(cell(options(NEE_TYPE_OPTIONS.map((o) => ({ on: nee.includes(o.value), label: o.label }))), { span: 4 })),
    row(cell("En caso de poseer carnet de discapacidad, detallar aquí", { label: true, span: 4 })),
    row(cell(dash(student.disability_card_detail), { span: 4 })),

    row(cell("4.- Datos médicos del estudiante", { span: 4, bar: true })),
    row(cell("Enfermedad", { label: true }), cell(dash(student.medical_condition), { span: 3, width: COLS[1] + COLS[2] + COLS[3] })),
    row(cell("Alergias", { label: true }), cell(dash(student.medical_allergies), { span: 3, width: COLS[1] + COLS[2] + COLS[3] })),
    row(
      cell("Intolerancia a medicamentos", { label: true }),
      cell(dash(student.medical_medication_intolerance), { span: 3, width: COLS[1] + COLS[2] + COLS[3] })
    ),
    row(
      cell("Intolerancia a alimentos", { label: true }),
      cell(dash(student.medical_food_intolerance), { span: 3, width: COLS[1] + COLS[2] + COLS[3] })
    ),
  ];

  const mainTable = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: COLS,
    layout: TableLayoutType.FIXED,
    rows,
  });

  // ---- Autorización de salida
  const authText: Run[] = [
    { text: "Por medio de la presente yo, " },
    { text: f.authName || "________________________________", bold: true },
    { text: ", con N° C.I. " },
    { text: f.authDoc || "________________", bold: true },
    { text: ", padre/madre de familia o representante legal del estudiante " },
    { text: student.full_name, bold: true },
    { text: ", estudiante de " },
    { text: student.course || "", bold: true },
    ...(student.parallel ? [{ text: " paralelo “" }, { text: student.parallel, bold: true }, { text: "”" }] : []),
    { text: ", jornada " },
    { text: f.jornada || "____________", bold: true },
    { text: "." },
  ];

  const authBox = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: [CONTENT_WIDTH],
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: CONTENT_WIDTH, type: WidthType.DXA },
            borders: { top: line(BOX), bottom: line(BOX), left: line(BOX), right: line(BOX) },
            margins: { top: 80, bottom: 80, left: 160, right: 160 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 100 },
                children: [new TextRun({ text: "AUTORIZACIÓN", bold: true, font: FONT, size: SIZE })],
              }),
              new Paragraph({ alignment: AlignmentType.JUSTIFIED, children: runs(authText) }),
              new Paragraph({
                spacing: { before: 120 },
                children: runs([
                  chk(student.leaves_alone_authorized === 1),
                  { text: " SI     " },
                  chk(student.leaves_alone_authorized === 0),
                  { text: " NO     AUTORIZO que mi representado/a salga solo/a de la institución educativa al domicilio." },
                ]),
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 520 },
                indent: { left: 3300, right: 3300 },
                border: { top: line("1E293B") },
                children: [new TextRun({ text: "FIRMA", font: FONT, size: SIZE })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    creator: "SADEX",
    title: `Ficha personal del estudiante - ${student.full_name}`,
    styles: {
      default: {
        document: { run: { font: FONT, size: SIZE }, paragraph: { spacing: { line: 240, after: 0 } } },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            // Arriba: el membrete del cuerpo queda a la altura de los logos de la franja.
            // Abajo: se deja libre la franja del pie (1,8 cm).
            margin: { top: 560, bottom: 1080, left: 700, right: 700, header: 0, footer: 0 },
          },
        },
        headers: { default: pageHeader },
        footers: { default: pageFooter },
        children: [
          letterhead,
          titleBar,
          ...createStandardsParagraphs("ficha_estudiantil", { font: FONT, size: 15, afterLast: 120 }),
          mainTable,
          new Paragraph({ spacing: { after: 100 } }),
          authBox,
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
