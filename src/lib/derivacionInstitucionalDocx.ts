/**
 * Word de la «Ficha de derivación» en el formato propio de la institución, con el membrete
 * institucional de la ficha de seguimiento: hoja vertical, Times New Roman.
 */
import { AlignmentType, BorderStyle, Document, Packer, Paragraph, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType } from "docx";
import type { MembreteInstitucional } from "./informeCasoTutor";
import { membreteDocx } from "./seguimientoInstitucionalDocx";
import {
  CASILLAS_EXTERNA,
  CASILLAS_INTERNA,
  OTROS_INTERNA_IE,
  casilla,
  textoExterna,
  textoIntroduccion,
  textoOtroInterna,
  type DatosDerivacionInstitucional,
} from "./derivacionInstitucional";

const FONT = "Times New Roman";
const SIZE = 21; // 10,5 pt
const ANCHO = 10080; // Carta menos márgenes del formato (twips)
const COL = ANCHO / 8;
const COLS = Array.from({ length: 8 }, () => COL);
const FIRMAS = [ANCHO / 3, ANCHO / 3, ANCHO / 3];

const t = (text: string, o: { bold?: boolean; size?: number } = {}) => new TextRun({ text, bold: o.bold, size: o.size ?? SIZE, font: FONT });

const borde = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const bordes = { top: borde, bottom: borde, left: borde, right: borde, insideHorizontal: borde, insideVertical: borde };

type Alineacion = (typeof AlignmentType)[keyof typeof AlignmentType];

function p(texto: string, o: { bold?: boolean; centro?: boolean; justificado?: boolean; size?: number; unido?: boolean } = {}) {
  const alignment: Alineacion | undefined = o.centro ? AlignmentType.CENTER : o.justificado ? AlignmentType.BOTH : undefined;
  return new Paragraph({ alignment, keepNext: o.unido, children: [t(texto, { bold: o.bold, size: o.size })] });
}

// `unido`: no se separa de la fila siguiente, para que las firmas queden en una sola página.
/** Párrafos de un texto con saltos de línea, justificados. */
const parrafos = (texto: string) => (texto || "").split("\n").map((l) => p(l, { justificado: true }));

function celda(children: Paragraph[], span: number, o: { centro?: boolean; ancho?: number } = {}) {
  return new TableCell({
    width: { size: o.ancho ?? COL * span, type: WidthType.DXA },
    columnSpan: span > 1 ? span : undefined,
    verticalAlign: o.centro ? VerticalAlign.CENTER : VerticalAlign.TOP,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children,
  });
}

const fila = (...celdas: TableCell[]) => new TableRow({ cantSplit: true, children: celdas });
/** Fila de texto largo: puede continuar en la página siguiente. */
const filaTexto = (children: Paragraph[]) => new TableRow({ children: [celda(children, 8)] });
const barra = (texto: string) => fila(celda([p(texto, { bold: true, centro: true })], 8));
const dato = (etiqueta: string, valor: string, negrita = true) => fila(celda([p(etiqueta, { bold: negrita })], 3), celda([p(valor)], 5));
const check = (marca: string) => celda([p(marca, { centro: true })], 1, { centro: true });
/** Etiqueta en negrita seguida del texto en la misma celda (bloques del motivo de referencia). */
const bloque = (etiqueta: string, texto: string) => {
  const [primera = "", ...resto] = (texto || "").split("\n");
  return [
    new Paragraph({ alignment: AlignmentType.BOTH, children: [t(etiqueta, { bold: true }), t(primera ? ` ${primera}` : "")] }),
    ...resto.map((l) => p(l, { justificado: true })),
  ];
};

function tablaPrincipal(d: DatosDerivacionInstitucional): Table {
  const e = d.estudiante;
  return new Table({
    width: { size: ANCHO, type: WidthType.DXA },
    columnWidths: COLS,
    layout: TableLayoutType.FIXED,
    borders: bordes,
    rows: [
      dato("Nro. de informe:", d.numero),
      dato("Tipo de derivación:", d.tipo),
      barra("DATOS INSTITUCIONALES"),
      dato("Nombre de la Institución Educativa:", d.institucion.nombre, false),
      dato("Dirección y número telefónico de la institución:", d.institucion.direccionTelefono, false),
      dato("Fecha de derivación:", d.fecha, false),
      barra("INTERNA"),
      fila(celda([p("INTERNA A LA INSTITUCIÓN EDUCATIVA", { bold: true, centro: true })], 4), celda([p("INTERNA AL MINISTERIO DE EDUCACIÓN", { bold: true, centro: true })], 4)),
      ...CASILLAS_INTERNA.map(([ie, me]) =>
        fila(celda([p(ie.etiqueta)], 3), check(casilla(d, ie.valor)), celda([p(me.etiqueta)], 3), check(casilla(d, me.valor)))
      ),
      fila(celda([p("Otro (indique):")], 3), check(casilla(d, OTROS_INTERNA_IE)), celda([p(textoOtroInterna(d))], 4)),
      barra("EXTERNA"),
      ...CASILLAS_EXTERNA.map((c) => fila(celda([p(c.etiqueta)], 3), check(casilla(d, c.valor)), celda([p(textoExterna(d, c.valor))], 4))),
      barra("DATOS PERSONALES DE ÉL/LA ESTUDIANTE DERIVADO/A"),
      dato("Apellidos y nombres completos:", e.nombre),
      fila(
        celda([p("Edad:", { bold: true })], 1),
        celda([p(e.edad)], 1),
        celda([p("Fecha de nacimiento:", { bold: true })], 1),
        celda([p(e.fechaNacimiento)], 1),
        celda([p("Grado/curso:")], 1),
        celda([p(e.curso)], 1),
        celda([p("Género:")], 1),
        celda([p(e.genero)], 1)
      ),
      dato("N° documento identidad:", e.cedula),
      dato("Dirección domiciliaria:", e.direccion),
      dato("Nacionalidad:", e.nacionalidad),
      ...(e.discapacidad ? [dato("Discapacidad:", e.discapacidad)] : []),
      dato("Nombre del representante:", e.representante),
      dato("Número telefónico:", e.telefono),
      barra("MOTIVO DE REFERENCIA"),
      filaTexto([
            ...bloque("Situación actual:", d.situacionActual),
            new Paragraph({ spacing: { before: 120 }, alignment: AlignmentType.BOTH, children: [t("Antecedentes familiares, sociales y académicos:", { bold: true })] }),
            ...parrafos(d.antecedentes),
      ]),
      filaTexto(bloque("Acciones desarrolladas:", d.acciones)),
      fila(celda(bloque("Tipo de atención que se requiere de parte de la entidad interna/externa:", d.atencion), 8)),
      filaTexto(bloque("Observaciones:", d.observaciones)),
    ],
  });
}

function tablaFirmas(d: DatosDerivacionInstitucional): Table {
  const f = d.firmas;
  const c = (children: Paragraph[], o: { centro?: boolean } = {}) => celda(children, 1, { ancho: FIRMAS[0], centro: o.centro });
  return new Table({
    width: { size: ANCHO, type: WidthType.DXA },
    columnWidths: FIRMAS,
    layout: TableLayoutType.FIXED,
    borders: bordes,
    rows: [
      fila(...["FICHA ELABORADA POR:", "AUTORIZADA POR:", "RECIBIDA POR:"].map((h) => c([p(h, { bold: true, centro: true, unido: true })]))),
      new TableRow({
        height: { value: 1100, rule: "atLeast" },
        cantSplit: true,
        children: [
          c([p("", { unido: true })]),
          c([p("", { unido: true })]),
          c(["Nombres y apellidos:", "Número de cédula:", "Cargo:", "Sello de la Institución:"].map((x) => p(x, { bold: true, unido: true }))),
        ],
      }),
      fila(
        c([p(f.elaboro, { centro: true, unido: true }), p(f.elaboroCargo, { bold: true, centro: true, unido: true })]),
        c([p(f.autorizo, { centro: true, unido: true }), p(f.autorizoCargo, { bold: true, centro: true, unido: true })]),
        c([p("", { unido: true })])
      ),
      fila(c([p(`Fecha: ${d.fecha}`, { bold: true })]), c([p("Fecha:", { bold: true })]), c([p("Fecha:", { bold: true })])),
    ],
  });
}

export async function generateDerivacionInstitucionalDocx(datos: DatosDerivacionInstitucional, membrete: MembreteInstitucional): Promise<Buffer> {
  const { encabezado, piePagina } = membreteDocx(membrete);
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: SIZE }, paragraph: { spacing: { after: 0, line: 252 } } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: 2100, right: 1080, bottom: 1701, left: 1080, header: 708, footer: 691 },
          },
        },
        headers: { default: encabezado },
        footers: { default: piePagina },
        children: [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 160 }, children: [t("FICHA DE DERIVACIÓN", { bold: true, size: 24 })] }),
          new Paragraph({ alignment: AlignmentType.BOTH, spacing: { after: 160 }, children: [t(textoIntroduccion(datos), { bold: true })] }),
          tablaPrincipal(datos),
          tablaFirmas(datos),
        ],
      },
    ],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}
