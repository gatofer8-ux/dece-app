import { db } from "@/lib/db";
import type { CaseFileRow, InstitutionRow, StudentRow } from "@/lib/types";
import type { InformeCasoRow } from "@/lib/informeCasoTutor";

/** Caso, estudiante e institución, siempre dentro de la institución de la sesión. */
export function cargarCaso(caseId: string, institutionId: string) {
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as CaseFileRow | undefined;
  if (!caseFile) return null;
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow;
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  return { caseFile, student, institution };
}

export function cargarInforme(reportId: string, caseId: string, institutionId: string) {
  return db
    .prepare("SELECT * FROM case_tutor_reports WHERE id = ? AND case_file_id = ? AND institution_id = ?")
    .get(reportId, caseId, institutionId) as InformeCasoRow | undefined;
}
