/**
 * Word de la ficha «Seguimiento de la atención psicosocial» en el formato propio de la
 * institución: A4 vertical, Times New Roman, membrete «Gobierno del Ecuador» con el sello,
 * nombre y lema de la institución, datos informativos, profesional que lleva el caso y
 * registro de seguimiento con el tipo de intervención marcado.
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
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalPositionAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from "docx";
import type { DatosSeguimientoInstitucional, FilaSeguimiento, TipoIntervencion } from "./seguimientoInstitucional";
import { injectStandardsIntoDocx } from "./docxStandards";

const FONT = "Times New Roman";
const SIZE = 22; // 11 pt
const TABLA = 18; // 9 pt
const AZUL = "002060";
const GRIS = "3B3838";
const PAGE_WIDTH_PX = 794;
/** Columnas del registro (twips), como el formato. */
const COLS = [1756, 4286, 1884, 1270];
const PUNTOS = "………………………………………………..";
const PUNTOS_CORTOS = "…………………..";
const PUNTOS_OTRAS = "………………";

export function imagenPublica(nombre: string): Buffer | null {
  try {
    const p = path.join(process.cwd(), "public", nombre);
    return fs.existsSync(p) ? fs.readFileSync(p) : null;
  } catch {
    return null;
  }
}

export function imagenDeDataUrl(dataUrl: string | null): { data: Buffer; type: "png" | "jpg" } | null {
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(dataUrl || "");
  if (!m) return null;
  try {
    return { data: Buffer.from(m[2], "base64"), type: m[1].toLowerCase() === "png" ? "png" : "jpg" };
  } catch {
    return null;
  }
}

const t = (text: string, o: { bold?: boolean; italics?: boolean; color?: string; size?: number; underline?: boolean; font?: string } = {}) =>
  new TextRun({
    text,
    bold: o.bold,
    italics: o.italics,
    color: o.color,
    size: o.size ?? SIZE,
    font: o.font ?? FONT,
    underline: o.underline ? {} : undefined,
  });

/** Valor del formulario: el dato o, si falta, los puntos del formato para llenar a mano. */
const valor = (dato: string, puntos: string) => t(dato.trim() ? ` ${dato.trim()}` : puntos);

const linea = (...runs: TextRun[]) => new Paragraph({ spacing: { after: 80 }, children: runs });

export interface OpcionesSeguimientoDocx {
  /** Filas en blanco al final, para llenar a mano. */
  filasEnBlanco: number;
  /** Hoja de continuación (2 en adelante): solo el registro de seguimiento. */
  hoja: number;
}

const ETIQUETAS: [TipoIntervencion, string][] = [
  ["INDIVIDUAL", "Individual"],
  ["FAMILIAR", "Familiar"],
  ["GRUPAL", "Grupal"],
  ["CRISIS", "Crisis"],
];

function celdaTipo(fila: FilaSeguimiento | null) {
  const marca = (tipo: TipoIntervencion) => (fila?.tipo === tipo ? "☒" : "☐");
  return new TableCell({
    width: { size: COLS[0], type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: { left: 80, right: 60 },
    children: [
      ...ETIQUETAS.map(
        ([tipo, etiqueta]) =>
          new Paragraph({
            tabStops: [{ type: "left", position: 1150 }],
            children: [t(`${etiqueta}\t`), t(marca(tipo), { font: "MS Gothic" })],
          })
      ),
      new Paragraph({ children: [t("Otras:", { bold: true })] }),
      new Paragraph({ children: [t(fila?.tipo === "OTRA" && fila.otra ? fila.otra : PUNTOS_OTRAS)] }),
    ],
  });
}

function celdaTexto(lineas: Paragraph[], ancho: number, centro = false) {
  return new TableCell({
    width: { size: ancho, type: WidthType.DXA },
    verticalAlign: centro ? VerticalAlign.CENTER : VerticalAlign.TOP,
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: lineas,
  });
}

const parrafos = (texto: string, o: { centrado?: boolean; izquierda?: boolean } = {}) =>
  texto
    .split(/\r?\n/)
    .map((l) => new Paragraph({ alignment: o.centrado ? AlignmentType.CENTER : o.izquierda ? AlignmentType.LEFT : AlignmentType.BOTH, spacing: { after: 40 }, children: [t(l)] }));

const puntos = (n: number, texto: string) =>
  Array.from({ length: n }, () => new Paragraph({ spacing: { line: 360 }, children: [t(texto)] }));

function filaRegistro(fila: FilaSeguimiento | null) {
  if (!fila) {
    return new TableRow({
      cantSplit: true,
      children: [celdaTipo(null), celdaTexto(puntos(8, PUNTOS), COLS[1]), celdaTexto(puntos(8, PUNTOS_CORTOS), COLS[2]), celdaTexto([new Paragraph({})], COLS[3])],
    });
  }
  // Si el tipo quedó marcado en una casilla, el tipo de acción de SADEX encabeza la descripción.
  const encabezado = fila.tipo !== "OTRA" && fila.accion.trim() ? [new Paragraph({ spacing: { after: 40 }, children: [t(fila.accion.trim(), { bold: true })] })] : [];
  return new TableRow({
    cantSplit: false,
    children: [
      celdaTipo(fila),
      celdaTexto([...encabezado, ...parrafos(fila.descripcion || "")], COLS[1]),
      celdaTexto(parrafos(fila.observaciones || "", { izquierda: true }), COLS[2]),
      celdaTexto(
        [
          new Paragraph({ alignment: AlignmentType.CENTER, children: [t(fila.fecha)] }),
          new Paragraph({ spacing: { before: 600 }, alignment: AlignmentType.CENTER, children: [t("……………", { size: TABLA })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [t("Firma", { size: 16, color: GRIS })] }),
        ],
        COLS[3]
      ),
    ],
  });
}

/** Membrete institucional (franja del Gobierno, sello, nombre, lema, DECE y año lectivo) y pie del Ministerio. */
export function membreteDocx(inst: { nombre: string; lema: string; anioLectivo: string; sello: string | null }): { encabezado: Header; piePagina: Footer } {
  const banda = imagenPublica("membrete_gobierno_header.png");
  const pie = imagenPublica("membrete_gobierno_footer.png");
  const sello = imagenDeDataUrl(inst.sello) || (() => {
    const b = imagenPublica("institution-logo-default.png");
    return b ? { data: b, type: "png" as const } : null;
  })();

  const encabezado = new Header({
    children: [
      new Paragraph({
        children: banda
          ? [
              new ImageRun({
                data: banda,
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
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 280, after: 0 },
        children: [
          ...(sello
            ? [
                new ImageRun({
                  data: sello.data,
                  type: sello.type,
                  transformation: { width: 60, height: 60 },
                  floating: {
                    horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, offset: 365760 },
                    verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 95000 },
                    behindDocument: true,
                    allowOverlap: true,
                    // Por encima de la franja del Gobierno (le tapaba la parte superior) y debajo de su logotipo.
                    zIndex: 10_000_000,
                  },
                }),
              ]
            : []),
          t(inst.nombre, { bold: true, color: AZUL, size: 20, underline: true }),
        ],
      }),
      ...(inst.lema ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [t(`“${inst.lema.replace(/^[“"]|[”"]$/g, "")}”`, { italics: true, color: GRIS, size: 20 })] })] : []),
      new Paragraph({ alignment: AlignmentType.CENTER, children: [t("DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL", { bold: true, size: 20 })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, children: [t(`Año Lectivo ${inst.anioLectivo}`, { color: GRIS, size: 20 })] }),
    ],
  });

  const piePagina = new Footer({
    children: [
      new Paragraph({
        children: pie
          ? [
              new ImageRun({
                data: pie,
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
  return { encabezado, piePagina };
}

export async function generateSeguimientoInstitucionalDocx(datos: DatosSeguimientoInstitucional, opciones: OpcionesSeguimientoDocx): Promise<Buffer> {
  const { institucion: inst, estudiante: e, representante: r, profesional: p } = datos;
  const { encabezado, piePagina } = membreteDocx(inst);

  const seccion = (texto: string) =>
    new Paragraph({ numbering: { reference: "secciones", level: 0 }, spacing: { before: 120, after: 80 }, children: [t(texto, { bold: true })] });

  const continuacion = opciones.hoja > 1;
  const cuerpo: (Paragraph | Table)[] = [];
  if (!continuacion) {
    cuerpo.push(
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [t("SEGUIMIENTO DE LA ATENCIÓN PSICOSOCIAL", { bold: true })] }),
      seccion("DATOS INFORMATIVOS:"),
      linea(t("Nombre:", { bold: true }), valor(e.nombre, "…………………………………………………………"), t("   C.C.:", { bold: true }), valor(e.cedula, " ………………………..")),
      linea(
        t("Curso:", { bold: true }),
        valor(e.curso, "……………………………………."),
        t("   Paralelo:", { bold: true }),
        valor(e.paralelo ? `“${e.paralelo}”` : "", " “……..”"),
        t("   Jornada:", { bold: true }),
        valor(e.jornada, " …………………….")
      ),
      linea(t("Dirección:", { bold: true }), valor(e.direccion, " ………………………………………………………………………………………..")),
      linea(t("Fecha de nacimiento:", { bold: true }), valor(e.fechaNacimiento, " ……………………………………"), t("   Edad:", { bold: true }), valor(e.edad, " ………………………………")),
      linea(t("Dificultad detectada:", { bold: true }), valor(e.dificultad, " ……………………………………………………………………………")),
      linea(t("Nombre del padre, madre y/o representante legal:", { bold: true }), valor(r.nombre, " ……………………………………………")),
      linea(t("C.C.:", { bold: true }), valor(r.cedula, " ……………………………"), t("   Número Telefónico:", { bold: true }), valor(r.telefono, " ……………..…………………………...")),
      seccion("PROFESIONAL DECE QUE LLEVA EL CASO:"),
      new Paragraph({ children: [t("Nombre:", { bold: true }), valor(p.nombre, " ……………………………………")] }),
      new Paragraph({ children: [t("Cargo:", { bold: true }), valor(p.cargo, " ……………………………………")] }),
      new Paragraph({ children: [t("Correo:", { bold: true }), valor(p.correo, " ……………………………………")] }),
      new Paragraph({ spacing: { after: 80 }, children: [t("Teléfono:", { bold: true }), valor(p.telefono, " ……………………………………")] }),
      seccion("REGISTRO DE SEGUIMIENTO:")
    );
  } else {
    cuerpo.push(new Paragraph({ spacing: { after: 120 }, children: [t(`REGISTRO DE SEGUIMIENTO (continuación, hoja ${opciones.hoja}) — ${e.nombre}`, { bold: true })] }));
  }

  const cabecera = (texto: string, ancho: number) =>
    new TableCell({
      width: { size: ancho, type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 60, bottom: 60, left: 60, right: 60 },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [t(texto, { bold: true, size: TABLA })] })],
    });

  const filas = [...datos.filas.map((f) => filaRegistro(f)), ...Array.from({ length: Math.max(0, opciones.filasEnBlanco) }, () => filaRegistro(null))];
  const borde = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  cuerpo.push(
    new Table({
      width: { size: COLS.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      columnWidths: COLS,
      layout: TableLayoutType.FIXED,
      borders: { top: borde, bottom: borde, left: borde, right: borde, insideHorizontal: borde, insideVertical: borde },
      rows: [
        new TableRow({
          tableHeader: true,
          height: { value: 1115, rule: "atLeast" },
          children: [
            cabecera("TIPO DE INTERVENCIÓN", COLS[0]),
            cabecera("DESCRIPCIÓN DE LA ATENCIÓN PSICOSOCIAL REALIZADA", COLS[1]),
            cabecera("OBSERVACIONES", COLS[2]),
            cabecera("FECHA DE ATENCIÓN Y FIRMAS DE LA PERSONA ABORDADA", COLS[3]),
          ],
        }),
        ...(filas.length ? filas : [filaRegistro(null)]),
      ],
    })
  );

  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: SIZE }, paragraph: { spacing: { after: 0, line: 259 } } } } },
    numbering: {
      config: [
        {
          reference: "secciones",
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 360 } } } }],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1417, right: 1701, bottom: 1417, left: 1701, header: 708, footer: 708 },
          },
        },
        headers: { default: encabezado },
        footers: { default: piePagina },
        children: cuerpo,
      },
    ],
  });

  return injectStandardsIntoDocx(await Packer.toBuffer(doc), "ficha_seguimiento", { font: FONT });
}
