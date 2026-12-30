// Consentimiento informado para la atención psicosocial (Guía del Modelo de Gestión
// del DECE, sección "La intervención"), con el formato institucional del Ministerio:
// datos informativos, AUTORIZO / NO AUTORIZO con el motivo y firmas.
import { W, SIDE, buildMineducDocx, cell, para, row, run, type MineducBase } from "./entrevistaPreguntasMineduc";
import { CLAUSULA_NO_AUTORIZO } from "./articulo21";

export type DecisionConsentimiento = "AUTORIZO" | "NO_AUTORIZO" | "PENDIENTE";

export const decisionConsentimiento = (v: unknown): DecisionConsentimiento =>
  v === "AUTORIZO" || v === "NO_AUTORIZO" ? v : "PENDIENTE";

export const DECISION_ETIQUETA: Record<DecisionConsentimiento, string> = {
  AUTORIZO: "Autoriza",
  NO_AUTORIZO: "No autoriza",
  PENDIENTE: "Por firmar",
};

export interface ConsentimientoDocData extends MineducBase {
  student: string;
  course: string;
  jornada: string;
  phone: string;
  date: string;
  representative: string;
  representativeDocument: string;
  decision: DecisionConsentimiento;
  reason: string;
  professional: string;
  professionalDocument: string;
}

// Columnas del formato (casi a la mitad, como el documento de la institución).
const C1 = 4300;
const C2 = W - C1;

const blank = (v: string, line: string) => (v.trim() ? v.trim() : line);

/** Párrafo justificado a 1,5 líneas, como el texto del consentimiento en el formato. */
function bodyPara(runs: string, jc: "both" | "left" = "both"): string {
  return (
    `<w:p><w:pPr><w:spacing w:before="120" w:after="120" w:line="360" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr>` +
    `${runs}</w:p>`
  );
}

export function buildConsentimientoBody(d: ConsentimientoDocData): string {
  const full = (content: string, o: { fill?: string; height?: number } = {}) =>
    row(o.height ?? 300, cell(content, { width: W, span: 2, fill: o.fill, vAlign: "center" }));
  const title = (t: string, fill?: string) => full(para(run(t, true), "center", true), { fill });
  const label = (l: string, v: string, bold = true) => para(run(l, bold) + run(v ? ` ${v}` : ""));

  const mark = (on: boolean) => (on ? "X" : " ");
  const texto =
    run("Yo, ") +
    run(blank(d.representative, "_______________________________________________"), Boolean(d.representative.trim())) +
    (d.representativeDocument.trim() ? run(", con cédula N° ") + run(d.representativeDocument.trim(), true) : "") +
    run(" en calidad de representante de el/la estudiante ") +
    run(blank(d.student, "_______________________________________________"), Boolean(d.student.trim())) +
    run(
      ", una vez que he conocido en qué consiste el proceso de atención psicosocial que ejecuta el personal del " +
        "Departamento de Consejería Estudiantil de la institución de educación, "
    ) +
    run(`AUTORIZO ( ${mark(d.decision === "AUTORIZO")} ) NO AUTORIZO ( ${mark(d.decision === "NO_AUTORIZO")} )`, true) +
    run(", que mi representado/a cuente con este servicio, en razón de que ") +
    // Sin motivo: dos renglones completos para escribirlo a mano.
    run(blank(d.reason, `\n${"_".repeat(72)}\n${"_".repeat(72)}`)) +
    run(d.reason.trim() && !/[.!?]$/.test(d.reason.trim()) ? "." : "");
  const conLineas = !d.representative.trim() || !d.student.trim() || !d.reason.trim();
  const aclaracion = run(
    "A su vez, declaro haber sido informado/a que el servicio de atención y acompañamiento psicosocial no consiste en " +
      "un proceso de evaluación y/o terapia psicológica y que en caso de requerirlo mi representado/a podría ser derivado " +
      "a un centro de atención externa a la institución educativa que brinde dicho servicio."
  );

  const rows = [
    title("CONSENTIMIENTO INFORMADO PARA LA ATENCIÓN PSICOSOCIAL", "D0CECE"),
    title("DATOS INFORMATIVOS GENERALES"),
    full(label("Nombre del/la estudiante:", d.student)),
    row(300, cell(label("Curso y paralelo:", d.course), { width: C1, vAlign: "center" }) + cell(label("Jornada:", d.jornada), { width: C2, vAlign: "center" })),
    row(300, cell(label("Teléfono de representante:", d.phone), { width: C1, vAlign: "center" }) + cell(label("Fecha:", d.date), { width: C2, vAlign: "center" })),
    title("Consentimiento informado"),
    // Con líneas para llenar a mano, el texto va alineado a la izquierda para que no se estire.
    row(3000, cell(bodyPara(texto, conLineas ? "left" : "both") + bodyPara(aclaracion) + bodyPara(run(CLAUSULA_NO_AUTORIZO)), { width: W, span: 2 })),
    title("Firmas"),
    row(
      1300,
      cell(para(run("Profesional del DECE que brindará la atención"), "center"), { width: C1 }) +
        cell(para(run("Padre/madre/representante legal"), "center"), { width: C2 })
    ),
    row(300, cell(label("Nombre:", d.professional, false), { width: C1, vAlign: "center" }) + cell(label("Nombre:", d.representative, false), { width: C2, vAlign: "center" })),
    row(
      300,
      cell(label("Número de Cédula:", d.professionalDocument, false), { width: C1, vAlign: "center" }) +
        cell(label("Número de Cédula:", d.representativeDocument, false), { width: C2, vAlign: "center" })
    ),
    full(
      `<w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:i/></w:rPr>` +
        `<w:t xml:space="preserve">*La información registrada en este documento es confidencial y de uso exclusivo del DECE.</w:t></w:r></w:p>`
    ),
  ];

  const borders = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(SIDE).join("")}</w:tblBorders>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${W}" w:type="dxa"/><w:tblInd w:w="-25" w:type="dxa"/>${borders}<w:tblLayout w:type="fixed"/>` +
    `<w:tblLook w:val="0400" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>` +
    `<w:tblGrid><w:gridCol w:w="${C1}"/><w:gridCol w:w="${C2}"/></w:tblGrid>${rows.join("")}</w:tbl>`
  );
}

export function generateConsentimientoDocx(d: ConsentimientoDocData): Buffer {
  return buildMineducDocx(d, buildConsentimientoBody(d));
}
