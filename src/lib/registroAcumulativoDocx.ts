// Word (.docx) del "Registro acumulativo general" (ficha de datos informativos
// del estudiante): formato de la U.E. Rumiñahui unido a la ficha de SADEX, con
// el membrete oficial del Ministerio (franjas de encabezado y pie).
import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  HeightRule,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import type { InstitutionRow, StudentRow } from "./types";
import { EDUCATION_LEVEL_LABELS } from "./student";
import { createStandardsParagraphs } from "./docxStandards";
import { currentSchoolYearText } from "./schoolYearText";
import { ATRIBUCION_OSM, enlaceGoogleMaps } from "./croquisMapa";

/** Ancho del mapa del croquis en el Word, en píxeles (alto = la mitad). */
const CROQUIS_DOCX_ANCHO = 440;
import {
  ESTRUCTURA_OPTIONS,
  GRADE_KEYS,
  PADRES_SITUACION_OPTIONS,
  PARTO_OPTIONS,
  SERVICIOS_OPTIONS,
  VIVIENDA_TENENCIA_OPTIONS,
  VIVIENDA_TIPO_OPTIONS,
  ETNIA_OPTIONS,
  registroVista,
  type GradeKey,
} from "./registroAcumulativo";
import {
  BLUE,
  CONTENT_WIDTH,
  FONT,
  GRID,
  LABEL_FILL,
  SIZE,
  chk,
  line,
  officialChrome,
  options,
  runs,
  type Run,
} from "./studentFichaDocx";

const W = CONTENT_WIDTH;
// El membrete del cuerpo flota a la altura de los logos de la franja; el margen
// superior deja libre la franja (2,1 cm) en todas las hojas.
const TOP_LETTERHEAD = 560;
const TOP_MARGIN = 1300;
const borders = (c = GRID) => ({ top: line(c), bottom: line(c), left: line(c), right: line(c) });

/** Celda con uno o varios párrafos. */
function c(
  content: string | Run[] | Run[][],
  width: number,
  o: { label?: boolean; center?: boolean; span?: number; rowSpan?: number; minHeight?: boolean; vcenter?: boolean; keep?: boolean } = {}
): TableCell {
  const lines: Run[][] =
    typeof content === "string" ? [[{ text: content }]] : Array.isArray(content[0]) ? (content as Run[][]) : [content as Run[]];
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    columnSpan: o.span && o.span > 1 ? o.span : undefined,
    rowSpan: o.rowSpan && o.rowSpan > 1 ? o.rowSpan : undefined,
    shading: o.label ? { fill: LABEL_FILL } : undefined,
    borders: borders(),
    margins: { top: 20, bottom: 20, left: 80, right: 80 },
    verticalAlign: o.vcenter ? VerticalAlign.CENTER : VerticalAlign.TOP,
    children: lines.map(
      (l) =>
        new Paragraph({
          alignment: o.center ? AlignmentType.CENTER : AlignmentType.LEFT,
          keepNext: o.keep || undefined,
          children: runs(l.map((p) => ({ ...p, bold: p.bold ?? o.label })), o.label ? "1E293B" : "000000"),
        })
    ),
  });
}

function table(cols: number[], rows: TableRow[]) {
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cols, layout: TableLayoutType.FIXED, rows });
}
const tr = (cells: TableCell[], minTwips?: number, header = false) =>
  new TableRow({
    cantSplit: true,
    tableHeader: header || undefined,
    children: cells,
    height: minTwips ? { value: minTwips, rule: HeightRule.ATLEAST } : undefined,
  });

function bar(text: string) {
  return new Paragraph({
    shading: { fill: BLUE },
    border: { top: line(BLUE), bottom: line(BLUE), left: line(BLUE), right: line(BLUE) },
    spacing: { before: 120, after: 0 },
    keepNext: true,
    children: [new TextRun({ text: text.toUpperCase(), bold: true, font: FONT, size: SIZE, color: "FFFFFF" })],
  });
}

const L = 2500; // columna de etiquetas
const V = W - L;
const labelRow = (label: string, value: string | Run[] | Run[][], min?: number) =>
  tr([c(label, L, { label: true }), c(value, V)], min);
const yn = (v: boolean | null | "SI" | "NO" | ""): Run[] => [
  chk(v === true || v === "SI"),
  { text: " SI   " },
  chk(v === false || v === "NO"),
  { text: " NO" },
];
const opts = (list: { value: string; label: string }[], selected: string[] | string) =>
  options(list.map((o) => ({ label: o.label, on: Array.isArray(selected) ? selected.includes(o.value) : selected === o.value })));
const kv = (label: string, value: string): Run[] => [{ text: `${label}: `, bold: true }, { text: value }];

export async function generateRegistroAcumulativoDocx(opts2: {
  student: StudentRow;
  institution: InstitutionRow;
  /** Imagen del mapa del domicilio (ver croquisMapa.ts); sin ella el recuadro queda para dibujar a mano. */
  croquisPng?: Buffer | null;
}): Promise<Buffer> {
  const { student, institution, croquisPng } = opts2;
  const v = registroVista(student, currentSchoolYearText());
  const { r, f } = v;
  const { pageHeader, pageFooter, letterhead, titleBar } = officialChrome(
    institution,
    "REGISTRO ACUMULATIVO GENERAL",
    "Ficha de datos informativos del estudiante — DECE",
    TOP_LETTERHEAD
  );

  // ---- Grados (registro acumulativo)
  const G = 1500;
  const GC = [G, G, G, G, G, G, W - 6 * G];
  const gradeLines = (k: GradeKey): Run[][] => {
    const g = v.grados[k];
    return [
      [{ text: `${v.gradeLabels[k]} “${g?.paralelo || "   "}”`, bold: Boolean(g) }],
      [{ text: "M " }, chk(g?.jornada === "M"), { text: "   V " }, chk(g?.jornada === "V")],
      ...(k.startsWith("i") ? [] : [[{ text: `AÑO: ${g?.anio || ""}` }]]),
    ];
  };
  const keys = GRADE_KEYS.slice(2);
  const gradesTable = table(GC, [
    tr([c([...gradeLines("i1"), ...gradeLines("i2")], GC[0]), ...keys.slice(0, 6).map((k, i) => c(gradeLines(k), GC[i + 1]))]),
    tr(keys.slice(6).map((k, i) => c(gradeLines(k), GC[i]))),
  ]);

  // ---- 1. Identificación (con recuadro para la foto)
  const PH = 1700;
  const IC = [L, (V - PH) / 2, (V - PH) / 2, PH];
  const level = student.education_level ? EDUCATION_LEVEL_LABELS[student.education_level] || student.education_level : "";
  const cursoTxt = [
    student.course || "",
    student.parallel ? `paralelo “${student.parallel}”` : "",
    f.jornada ? `jornada ${f.jornada}` : "",
    level ? `nivel ${level}` : "",
    v.especialidadTexto,
  ]
    .filter(Boolean)
    .join(" — ");
  const ident = table(IC, [
    tr([c("Apellidos y nombres del/la estudiante", L, { label: true }), c(student.full_name, IC[1] + IC[2], { span: 2 }), c([[{ text: "FOTO" }]], PH, { rowSpan: 4, center: true, vcenter: true })]),
    tr([c(f.documentLabel === "N° de cédula" ? "Cédula de ciudadanía" : f.documentLabel, L, { label: true }), c(student.document_id || "", IC[1]), c(kv("Género", student.gender || ""), IC[2])]),
    tr([c("Lugar y fecha de nacimiento", L, { label: true }), c(v.birthPlace, IC[1]), c(kv("Fecha", `${f.birthDate}${f.age != null ? `  (${f.age} años)` : ""}`), IC[2])]),
    tr([c("Nacionalidad", L, { label: true }), c(student.nationality || "", IC[1] + IC[2], { span: 2 })]),
    tr([c("Curso actual", L, { label: true }), c(cursoTxt, V, { span: 3 })]),
    tr([c("Grupo étnico", L, { label: true }), c([...opts(ETNIA_OPTIONS, v.etnia.marcada), ...(v.etnia.otra ? [{ text: `     Otro: ${v.etnia.otra}` }] : [])], V, { span: 3 })]),
    tr([c("Necesidad educativa específica", L, { label: true }), c(options(v.nee.lista), V, { span: 3 })]),
    tr([
      c("Discapacidad", L, { label: true }),
      c(
        [
          { text: "NO " }, chk(v.nee.discapacidad === false), { text: "     SI " }, chk(v.nee.discapacidad === true),
          { text: "     Porcentaje: " }, { text: r.disc_porcentaje },
          { text: "     N° carné: " }, { text: v.nee.carnet },
          { text: "     A.C.: " }, { text: r.disc_ac },
        ],
        V,
        { span: 3 }
      ),
    ]),
    tr([c("Domicilio", L, { label: true }), c(student.address || "", V, { span: 3 })]),
    tr([c("Sector – referencias", L, { label: true }), c(student.neighborhood || "", V, { span: 3 })]),
    tr([c("Cambios de domicilio", L, { label: true }), c(r.cambios_domicilio, V, { span: 3 })]),
    tr([c("Teléfonos", L, { label: true }), c(v.telefonos, V, { span: 3 })]),
  ]);

  // ---- 2. Datos familiares
  const FC = [3000, 650, 1150, 1250, 1500, 1456, 1500];
  const famHeader = tr(
    ["Nombre", "Edad", "Estado civil", "Instrucción", "Profesión u ocupación", "Lugar de trabajo", "Teléfonos de contacto"].map((h, i) =>
      c(h, FC[i], { label: true, center: true })
    ),
    undefined,
    true
  );
  const famRows = v.personas.map((p) =>
    tr(
      [
        c(
          [
            [
              { text: p.rol === "Representante" ? "Representante (si no es el padre ni la madre)" : p.rol, bold: true },
              ...(p.esRepresentante ? [{ text: "  " }, chk(true), { text: " representante legal" }] : []),
            ],
            [{ text: p.nombre }],
            [{ text: `C.C.: ${p.cedula}` }],
            ...(p.domicilio ? [[{ text: `Domicilio: ${p.domicilio}` }]] : []),
          ],
          FC[0]
        ),
        c(p.edad, FC[1], { center: true }),
        c(p.estado_civil, FC[2]),
        c(p.instruccion, FC[3]),
        c(p.ocupacion, FC[4]),
        c(p.trabajo, FC[5]),
        c(p.telefono, FC[6]),
      ],
      700
    )
  );
  const familia = table(FC, [
    famHeader,
    ...famRows,
    tr([c(kv("Nombre y números adicionales de referencia (hermanos, tíos, vecinos)", r.referencias_adicionales), W, { span: 7 })]),
  ]);

  // ---- 3. Estructura familiar y situación socioeconómica
  const estructura = table([L, V], [
    labelRow("Padres", opts(PADRES_SITUACION_OPTIONS, r.padres_situacion)),
    labelRow("Estructura familiar", opts(ESTRUCTURA_OPTIONS, r.estructura)),
    labelRow("Descripción de la estructura familiar – antecedentes familiares", r.antecedentes_familiares, 450),
    labelRow("Hermanos", [{ text: r.hermanos }, { text: "          Lugar que ocupa: ", bold: true }, { text: r.lugar_que_ocupa }]),
    labelRow("El estudiante vive con", [
      [
        ...options([
          { on: v.viveCon.padres, label: "Padre/Madre" },
          { on: v.viveCon.madre, label: "Madre" },
          { on: v.viveCon.padre, label: "Padre" },
          { on: v.viveCon.solo, label: "Solo/a" },
          { on: v.viveCon.otros, label: "Otros" },
        ]),
      ],
      ...(v.viveCon.especificar ? [kv("Especificar", v.viveCon.especificar)] : []),
    ]),
  ]);
  const MC = [2400, 1400, 1150, 650, 1300, 1906, 1700];
  const fam = r.familiares.length > 0 ? r.familiares : [null, null, null];
  const miembros = table(MC, [
    tr(["Nombre", "Parentesco", "Estado civil", "Edad", "Instrucción", "Profesión / ocupación", "Lugar / empresa"].map((h, i) => c(h, MC[i], { label: true, center: true, keep: true })), undefined, true),
    ...fam.map((m, k) =>
      tr(
        // La tabla no se parte: sus títulos siempre van con las filas.
        [m?.nombre, m?.parentesco, m?.estado_civil, m?.edad, m?.instruccion, m?.ocupacion, m?.lugar].map((x, i) =>
          c(x || "", MC[i], { center: i === 3, keep: k < fam.length - 1 })
        ),
        300
      )
    ),
  ]);

  // ---- 3.1 Vivienda y 3.2 Salud
  const vivienda = table([L, V], [
    labelRow("Tenencia", opts(VIVIENDA_TENENCIA_OPTIONS, r.vivienda_tenencia)),
    labelRow("Tipo", opts(VIVIENDA_TIPO_OPTIONS, r.vivienda_tipo)),
    labelRow("Servicios", opts(SERVICIOS_OPTIONS, r.servicios)),
  ]);
  const SC = [2101, 2101, 2101, 2101, W - 4 * 2101];
  const cual = (txt: string): Run[] => [{ text: "Cuál: ", bold: true }, { text: txt }];
  const salud = table(SC, [
    tr(["Tiene alguna enfermedad", "Tiene alergias", "Recibe tratamientos médicos", "Medicamentos que utiliza", "Dónde recibe atención"].map((h, i) => c(h, SC[i], { label: true }))),
    tr(
      [
        c([yn(v.salud.enfermedad), cual(v.salud.enfermedadCual)], SC[0]),
        c([yn(v.salud.alergia), cual(v.salud.alergiaCual)], SC[1]),
        c([yn(r.tratamiento), cual(r.tratamiento_cual)], SC[2]),
        c([yn(r.medicamentos), cual(r.medicamentos_cual)], SC[3]),
        c(r.atencion_lugar, SC[4]),
      ],
      500
    ),
    tr([c([kv("Intolerancia a medicamentos", v.salud.intolMedicamentos), kv("Intolerancia a alimentos", v.salud.intolAlimentos)], W, { span: 5 })]),
  ]);

  // ---- Anamnesis
  const anamnesis = table([L, V], [
    labelRow("Embarazo", r.embarazo),
    labelRow("Parto", [
      [...opts(PARTO_OPTIONS, r.parto), { text: "          Complicaciones: ", bold: true }, ...yn(r.complicaciones)],
      ...(r.complicaciones_detalle ? [kv("Especificar", r.complicaciones_detalle)] : []),
    ]),
    labelRow("Desarrollo motor", [
      ...kv("Gatear", r.gatear), { text: "     " }, ...kv("Caminar", r.caminar),
      { text: "     " }, ...kv("Control de esfínteres – urinal", r.esfinter_urinal), { text: "   " }, ...kv("anal", r.esfinter_anal),
    ]),
    labelRow("Destete y lenguaje", [
      ...kv("Destete", r.destete), { text: "     " }, ...kv("Balbuceo", r.balbuceo), { text: "     " },
      ...kv("Primeras palabras", r.primeras_palabras), { text: "     " }, ...kv("Primeras oraciones", r.primeras_oraciones),
    ]),
    labelRow("Antecedentes médicos familiares", r.antecedentes_medicos_familiares),
  ]);

  // ---- 4. Antecedentes académicos, observaciones y croquis
  const textBox = (title: string, text: string, min: number, hint = "") =>
    table([W], [
      tr([c([[{ text: title, bold: true }, ...(hint ? [{ text: ` ${hint}` }] : [])], ...text.split("\n").map((t) => [{ text: t }])], W)], min),
    ]);
  const conMapa = Boolean(croquisPng) && r.croquis_lat != null && r.croquis_lng != null;
  const mapaCelda = conMapa
    ? new TableCell({
        width: { size: W, type: WidthType.DXA },
        margins: { top: 60, bottom: 40, left: 80, right: 80 },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new ImageRun({
                type: "png",
                data: croquisPng as Buffer,
                transformation: { width: CROQUIS_DOCX_ANCHO, height: CROQUIS_DOCX_ANCHO / 2 },
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: `${ATRIBUCION_OSM} · `, font: FONT, size: 14, color: "666666" }),
              new ExternalHyperlink({
                link: enlaceGoogleMaps(r.croquis_lat as number, r.croquis_lng as number),
                children: [new TextRun({ text: "Ver en Google Maps", font: FONT, size: 14, color: "1F4E9E", underline: {} })],
              }),
            ],
          }),
        ],
      })
    : null;
  const croquis = table([W], [
    conMapa ? new TableRow({ cantSplit: true, children: [mapaCelda as TableCell] }) : tr([c([[{ text: "" }]], W)], 1900),
    tr([c([kv("Descripción breve", r.croquis_descripcion)], W)], 300),
  ]);

  // ---- Autorización de salida, consentimiento y firmas
  const autorizacion = new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 120 },
    children: runs([
      { text: "Autorización de salida: ", bold: true },
      chk(v.autorizaSalida === 1),
      { text: " SI   " },
      chk(v.autorizaSalida === 0),
      { text: " NO   AUTORIZO que mi representado/a salga solo/a de la institución educativa al domicilio." },
    ]),
  });
  const consentimiento = new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 120 },
    children: runs([
      { text: "Yo, " },
      { text: f.authName || "______________________________", bold: true },
      { text: ", con C.C. " },
      { text: f.authDoc || "______________", bold: true },
      { text: ", representante del estudiante " },
      { text: student.full_name, bold: true },
      {
        text:
          ", doy mi consentimiento para que se efectúen con mi representado/a los procesos enmarcados en los ejes del Modelo de Gestión del DECE (Consejería, Promoción y prevención, Atención psicosocial e Inclusión socioeducativa) con la finalidad de mantener el bienestar psicoemocional y escolar del mismo.",
      },
    ]),
  });
  const half = W / 2;
  const firmas = table([half, half], [
    tr([c("Representante", half, { label: true, center: true }), c("Firma / nombre del estudiante", half, { label: true, center: true })]),
    tr(
      [
        c([kv("Nombre", f.authName), kv("C.C.", f.authDoc), [{ text: "" }], [{ text: "Firma:", bold: true }]], half),
        c([[{ text: "" }]], half),
      ],
      1000
    ),
  ]);

  const gap = () => new Paragraph({ spacing: { after: 60 } });
  const doc = new Document({
    creator: "SADEX",
    title: `Registro acumulativo general - ${student.full_name}`,
    styles: { default: { document: { run: { font: FONT, size: SIZE }, paragraph: { spacing: { line: 240, after: 0 } } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: TOP_MARGIN, bottom: 1080, left: 700, right: 700, header: 0, footer: 0 },
          },
        },
        headers: { default: pageHeader },
        footers: { default: pageFooter },
        children: [
          letterhead,
          titleBar,
          ...createStandardsParagraphs("ficha_estudiantil", { font: FONT, size: 15, afterLast: 100 }),
          gradesTable,
          bar("1.- Datos de identificación / información"),
          ident,
          bar("2.- Datos familiares"),
          familia,
          bar("3.- Estructura familiar y situación socioeconómica"),
          estructura,
          miembros,
          bar("3.1 Condiciones de vivienda"),
          vivienda,
          bar("3.2 Condiciones de salud del estudiante"),
          salud,
          bar("Anamnesis – parto, nacimiento, niñez, adolescencia"),
          anamnesis,
          bar("4.- Antecedentes académicos"),
          textBox("", r.antecedentes_academicos, 700, "(fecha de ingreso a la UE; procedencia; repetición de años; asignaturas)"),
          gap(),
          textBox("Observaciones:", r.observaciones, 600),
          bar("Croquis del lugar del domicilio"),
          croquis,
          autorizacion,
          consentimiento,
          gap(),
          firmas,
          new Paragraph({ spacing: { before: 120 }, children: runs([{ text: "Fecha: ", bold: true }]) }),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}
