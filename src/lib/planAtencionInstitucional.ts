/**
 * «Plan de atención psicosocial y seguimiento» en el formato propio de la institución: una sola
 * tabla con los datos informativos, el diagnóstico, las acciones y la firma. Se activa por
 * institución en «Formatos de documentos» y se usa en la vista de impresión y en la descarga Word.
 * Toma los mismos datos que el plan general: no cambia el formulario.
 */
import { db } from "./db";
import { INTERVENTION_TYPE_OPTIONS, parseCarePlanActions, parseStringList, type CarePlanAction } from "./carePlan";
import { currentSchoolYearText } from "./schoolYearText";
import { fechaDmy } from "./seguimientoInstitucional";
import { studentGradeOnly } from "./studentCourse";
import type { CaseCarePlanRow, InstitutionRow, StudentRow, UserRow } from "./types";

export const DOC_TYPE_PLAN_ATENCION = "PLAN_ATENCION_INSTITUCIONAL";

export function planAtencionInstitucionalActivo(institutionId: string | null | undefined): boolean {
  if (!institutionId) return false;
  const row = db
    .prepare("SELECT structure_json FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?")
    .get(institutionId, DOC_TYPE_PLAN_ATENCION) as { structure_json: string | null } | undefined;
  try {
    return JSON.parse(row?.structure_json || "{}")?.activo === true;
  } catch {
    return false;
  }
}

export function setPlanAtencionInstitucionalActivo(institutionId: string, userId: string, activo: boolean) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, structure_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET structure_json = excluded.structure_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE_PLAN_ATENCION, JSON.stringify({ activo }), userId);
}

export interface DatosPlanInstitucional {
  membrete: { nombre: string; anioLectivo: string; sello: string | null };
  estudiante: string;
  curso: string;
  jornada: string;
  tutor: string;
  fecha: string;
  diagnostico: string;
  /** «Individual ( X )», «Familiar (   )»… en el orden del formato. */
  tipos: string[];
  acciones: CarePlanAction[];
  profesional: string;
  /** Firma digital registrada en el plan (imagen en data URL), si la hay. */
  firma: string | null;
}

/** El formato escribe el grado como «3ro de Bachillerato…», no «3.° de…». */
const ORDINALES = ["", "1ro", "2do", "3ro", "4to", "5to", "6to", "7mo", "8vo", "9no", "10mo"];
const gradoDelFormato = (grado: string) => grado.replace(/^(\d+)\.°/, (todo, n) => ORDINALES[Number(n)] || todo);

/** Textos fijos del formato, compartidos por el Word y la vista de impresión. */
export const TEXTOS_PLAN = {
  titulo: "PLAN DE ATENCIÓN PSICOSOCIAL Y SEGUIMIENTO",
  datos: "DATOS INFORMATIVOS GENERALES",
  acciones: "Acciones para implementar para la atención psicosocial",
  columnas: ["Acciones para implementar", "Profesional que ejecutará la acción", "Tiempo en que se ejecutará la acción", "Observaciones"],
  firma: "Firma profesional del Departamento de Consejería Estudiantil que elabora el plan",
  confidencial: "*La información registrada en este documento es confidencial y de uso exclusivo del DECE.",
} as const;

/** Anchos de la cuadrícula del formato (twips). */
export const COLUMNAS_PLAN = [2363, 1034, 709, 709, 1276, 3402];

function firmaDigital(json: string | null | undefined): string | null {
  try {
    const f = JSON.parse(json || "[]")?.[0];
    return f?.tipo === "digital" && typeof f.firma_data_url === "string" ? f.firma_data_url : null;
  } catch {
    return null;
  }
}

export function armarDatosPlan(opts: {
  plan: CaseCarePlanRow;
  student: StudentRow;
  institution: InstitutionRow | null | undefined;
  professional: Pick<UserRow, "name" | "title_prefix"> | null | undefined;
}): DatosPlanInstitucional {
  const { plan, student, institution, professional } = opts;
  const marcados = parseStringList(plan.intervention_types);
  const paralelo = (student.parallel || "").trim();
  const fecha = /^\d{4}-\d{2}-\d{2}/.exec(plan.plan_date || "")?.[0];
  return {
    membrete: {
      nombre: (institution?.name || "").trim().replace(/"([^"]*)"/g, "“$1”"),
      anioLectivo: currentSchoolYearText(undefined, fecha ? new Date(`${fecha}T12:00:00`) : undefined),
      sello: institution?.seal_image || null,
    },
    estudiante: (student.full_name || "").trim(),
    curso: [gradoDelFormato(studentGradeOnly(student)), paralelo ? `paralelo “${paralelo}”` : ""].filter(Boolean).join(", "),
    jornada: (plan.jornada || student.jornada || "").trim(),
    tutor: (plan.tutor_name || "").trim(),
    fecha: fechaDmy(plan.plan_date),
    diagnostico: (plan.diagnosis_summary || "").trim(),
    tipos: INTERVENTION_TYPE_OPTIONS.map((o) => `${o.label} ( ${marcados.includes(o.value) ? "X" : " "} )`),
    acciones: parseCarePlanActions(plan.actions),
    profesional: [professional?.title_prefix, professional?.name].map((x) => (x || "").trim()).filter(Boolean).join(" "),
    firma: firmaDigital(plan.signatures_json),
  };
}
