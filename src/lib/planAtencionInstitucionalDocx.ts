/** Word del plan de atención en el formato propio de la institución: A4, Times New Roman 11, medidas del formato. */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  HorizontalPositionRelativeFrom,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from "docx";
import { COLUMNAS_PLAN, TEXTOS_PLAN, type DatosPlanInstitucional } from "./planAtencionInstitucional";
import { injectStandardsIntoDocx } from "./docxStandards";
import { imageSize } from "./entrevistaPreguntasDocx";
import { imagenDeDataUrl, imagenPublica } from "./seguimientoInstitucionalDocx";

const FONT = "Times New Roman";
const SIZE = 22; // 11 pt
/** EMU (medida del formato) a píxeles, con decimales: `docx` redondea al convertir de vuelta. */
const px = (emu: number) => emu / 9525;
const ANCHO = COLUMNAS_PLAN.reduce((a, b) => a + b, 0);
const borde = { style: BorderStyle.SINGLE, size: 4, color: "000000" };

type Estilo = { bold?: boolean; italics?: boolean; size?: number };
type Alineacion = (typeof AlignmentType)[keyof typeof AlignmentType];
const t = (text: string, o: Estilo = {}) => new TextRun({ text, font: FONT, size: SIZE, ...o });
const p = (children: (TextRun | ImageRun)[], alignment?: Alineacion, keepNext?: boolean) => new Paragraph({ alignment, keepNext, children });
const centrado = (texto: string, o: Estilo = {}) => texto.split(/\r?\n/).map((l) => p([t(l, o)], AlignmentType.CENTER));
/** Etiqueta en negrita y, a continuación, el valor. */
const dato = (etiqueta: string, valor: string) => [p([t(etiqueta, { bold: true }), t(valor ? ` ${valor}` : "")])];

/** Celda que ocupa las columnas `desde`..`hasta` (base 0, `hasta` incluida) de la cuadrícula. */
function celda(desde: number, hasta: number, children: Paragraph[], fondo?: string) {
  return new TableCell({
    width: { size: COLUMNAS_PLAN.slice(desde, hasta + 1).reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnSpan: hasta > desde ? hasta - desde + 1 : undefined,
    verticalAlign: VerticalAlign.CENTER,
    shading: fondo ? { type: ShadingType.CLEAR, color: "auto", fill: fondo } : undefined,
    children,
  });
}
const fila = (alto: number, ...children: TableCell[]) => new TableRow({ cantSplit: true, height: { value: alto, rule: HeightRule.ATLEAST }, children });

/** Tamaño de la imagen dentro del máximo, sin deformarla. */
function ajustar(img: { data: Buffer; type: "png" | "jpg" }, maxAncho: number, maxAlto: number) {
  const m = imageSize(img.data, img.type);
  if (!m?.w || !m.h) return { width: Math.min(maxAncho, maxAlto), height: Math.min(maxAncho, maxAlto) };
  const k = Math.min(maxAncho / m.w, maxAlto / m.h);
  return { width: Math.round(m.w * k), height: Math.round(m.h * k) };
}

function encabezado(m: DatosPlanInstitucional["membrete"]): Header {
  const banda = imagenPublica("membrete_plan_header.png");
  // Sin sello registrado no se pone ninguno: el de muestra es de otra institución.
  const sello = imagenDeDataUrl(m.sello);
  const linea = (texto: string, bold = false) => p([t(texto, { bold, size: 24 })], AlignmentType.CENTER);
  return new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          ...(banda
            ? [
                new ImageRun({
                  data: banda,
                  type: "png",
                  transformation: { width: px(7710170), height: px(838200) },
                  floating: {
                    horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: -7620 },
                    verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 7620 },
                    behindDocument: true,
                    allowOverlap: true,
                  },
                }),
              ]
            : []),
          ...(sello
            ? [
                new ImageRun({
                  data: sello.data,
                  type: sello.type,
                  transformation: ajustar(sello, 72, 72),
                  floating: {
                    horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, offset: 806450 },
                    verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: -128905 },
                    allowOverlap: true,
                  },
                }),
              ]
            : []),
          t(m.nombre, { bold: true, size: 24 }),
        ],
      }),
      linea("Departamento de Consejería Estudiantil"),
      linea(`Año Lectivo ${m.anioLectivo}`),
    ],
  });
}

function piePagina(): Footer {
  const pie = imagenPublica("membrete_plan_footer.png");
  const num = (campo: (typeof PageNumber)[keyof typeof PageNumber]) => new TextRun({ children: [campo], bold: true, font: "Calibri", size: SIZE });
  const txt = (text: string) => new TextRun({ text, font: "Calibri", size: SIZE });
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [
          ...(pie
            ? [
                new ImageRun({
                  data: pie,
                  type: "png",
                  transformation: { width: px(8692515), height: px(807720) },
                  floating: {
                    horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, offset: -877570 },
                    verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: -26035 },
                    behindDocument: true,
                    allowOverlap: true,
                  },
                }),
              ]
            : []),
          txt("Página "),
          num(PageNumber.CURRENT),
          txt(" de "),
          num(PageNumber.TOTAL_PAGES),
        ],
      }),
      new Paragraph({}),
    ],
  });
}

export async function generatePlanAtencionInstitucionalDocx(d: DatosPlanInstitucional): Promise<Buffer> {
  const firma = imagenDeDataUrl(d.firma);
  const [diagnostico = "", ...masDiagnostico] = d.diagnostico.split(/\r?\n/);
  const acciones = d.acciones.length ? d.acciones : [{ accion: "", profesional: "", tiempo: "", observaciones: "" }];
  const tabla = new Table({
    width: { size: ANCHO, type: WidthType.DXA },
    columnWidths: COLUMNAS_PLAN,
    layout: TableLayoutType.FIXED,
    borders: { top: borde, bottom: borde, left: borde, right: borde, insideHorizontal: borde, insideVertical: borde },
    margins: { left: 108, right: 108 },
    rows: [
      fila(384, celda(0, 5, centrado(TEXTOS_PLAN.titulo, { bold: true, size: 20 }), "DDD9C3")),
      fila(498, celda(0, 5, centrado(TEXTOS_PLAN.datos, { bold: true }))),
      fila(525, celda(0, 1, [p([t("Nombre de estudiante a atender:", { bold: true })])]), celda(2, 5, [p([t(d.estudiante)])])),
      fila(498, celda(0, 3, dato("Grado/curso:", d.curso)), celda(4, 5, dato("Jornada:", d.jornada))),
      fila(498, celda(0, 3, dato("Nombre docente tutor/a:", d.tutor)), celda(4, 5, dato("Fecha de elaboración del plan:", d.fecha))),
      new TableRow({
        // Un diagnóstico largo puede pasar de página; el resto de filas no se parte.
        height: { value: 1283, rule: HeightRule.ATLEAST },
        children: [
          celda(0, 5, [
            p([t("Resumen del diagnóstico situacional: ", { bold: true }), t(diagnostico)], AlignmentType.BOTH),
            ...masDiagnostico.map((l) => p([t(l)], AlignmentType.BOTH)),
          ]),
        ],
      }),
      fila(498, celda(0, 5, [p([t("Tipo o tipos de intervención psicosocial a realizar:", { bold: true }), t(`     ${d.tipos.join("     ")}`)], AlignmentType.CENTER)])),
      fila(498, celda(0, 5, centrado(TEXTOS_PLAN.acciones, { bold: true }))),
      fila(
        498,
        ...([[0, 0], [1, 2], [3, 4], [5, 5]] as const).map(([a, b], i) => celda(a, b, centrado(TEXTOS_PLAN.columnas[i], { bold: true })))
      ),
      ...acciones.map((a) =>
        fila(498, celda(0, 0, centrado(a.accion || "")), celda(1, 2, centrado(a.profesional || "")), celda(3, 4, centrado(a.tiempo || "")), celda(5, 5, centrado(a.observaciones || "")))
      ),
      // El título de la firma va siempre en la misma página que la firma.
      fila(498, celda(0, 5, [p([t(TEXTOS_PLAN.firma, { bold: true })], AlignmentType.CENTER, true)])),
      fila(
        498,
        celda(0, 5, [
          ...(firma
            ? [p([new ImageRun({ data: firma.data, type: firma.type, transformation: ajustar(firma, 200, 80) })], AlignmentType.CENTER, true)]
            : Array.from({ length: 5 }, () => new Paragraph({ keepNext: true }))),
          p([t(`Nombre profesional DECE: ${d.profesional}`)], AlignmentType.CENTER, true),
        ])
      ),
      fila(498, celda(0, 5, centrado(TEXTOS_PLAN.confidencial, { italics: true }))),
    ],
  });
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: SIZE }, paragraph: { spacing: { after: 0, line: 240 } } } } },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1560, right: 991, bottom: 568, left: 1418, header: 426, footer: 708 } } },
        headers: { default: encabezado(d.membrete) },
        footers: { default: piePagina() },
        children: [tabla, new Paragraph({})],
      },
    ],
  });
  return injectStandardsIntoDocx(await Packer.toBuffer(doc), "plan_atencion", { font: FONT, afterLast: 80 });
}
