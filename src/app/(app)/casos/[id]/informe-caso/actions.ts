"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { assignNextReportNumber } from "@/lib/reportNumbering";
import { currentSchoolYearSpaced } from "@/lib/schoolYearText";
import { contenidoDesdeFormulario, informeCasoActivo, REPORT_TYPE_INFORME_CASO } from "@/lib/informeCasoTutor";

function casoDeLaInstitucion(caseId: string, institutionId: string) {
  const caso = db.prepare("SELECT id, student_id FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as
    | { id: string; student_id: string }
    | undefined;
  if (!caso) throw new Error("Caso no encontrado.");
  return caso;
}

export async function crearInformeCaso(caseId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caso = casoDeLaInstitucion(caseId, institutionId);
  if (!informeCasoActivo(institutionId)) throw new Error("El informe de caso al docente tutor no está activado en «Formatos de documentos».");
  const contenido = contenidoDesdeFormulario(formData);
  const fecha = contenido.fecha || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());
  const id = randomUUID();
  const activo = db.prepare("SELECT name FROM school_years WHERE institution_id = ? AND is_active = 1").get(institutionId) as
    | { name: string }
    | undefined;
  const anioLectivo = activo?.name || currentSchoolYearSpaced();

  db.transaction(() => {
    const { reportNumber } = assignNextReportNumber({
      institutionId,
      userId: session.user.id,
      userName: session.user.name,
      schoolYearText: anioLectivo,
      reportType: REPORT_TYPE_INFORME_CASO,
      recordId: id,
      caseFileId: caso.id,
      studentId: caso.student_id,
    });
    db.prepare(
      "INSERT INTO case_tutor_reports (id, institution_id, case_file_id, report_number, report_date, content_json, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, institutionId, caso.id, reportNumber, fecha, JSON.stringify({ ...contenido, fecha }), session.user.id);
  })();

  logAudit({ userId: session.user.id, action: "CREAR", entityType: "CaseTutorReport", entityId: id, institutionId });
  revalidatePath(`/casos/${caseId}`);
  redirect(`/casos/${caseId}/informe-caso/${id}/imprimir`);
}

export async function actualizarInformeCaso(caseId: string, reportId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  casoDeLaInstitucion(caseId, institutionId);
  const contenido = contenidoDesdeFormulario(formData);
  const r = db
    .prepare(
      "UPDATE case_tutor_reports SET content_json = ?, report_date = COALESCE(NULLIF(?, ''), report_date), updated_at = datetime('now') WHERE id = ? AND case_file_id = ? AND institution_id = ?"
    )
    .run(JSON.stringify(contenido), contenido.fecha, reportId, caseId, institutionId);
  if (r.changes === 0) throw new Error("Informe no encontrado.");
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "CaseTutorReport", entityId: reportId, institutionId });
  revalidatePath(`/casos/${caseId}`);
  redirect(`/casos/${caseId}/informe-caso/${reportId}/imprimir`);
}

export async function borrarInformeCaso(caseId: string, reportId: string) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  db.prepare("DELETE FROM case_tutor_reports WHERE id = ? AND case_file_id = ? AND institution_id = ?").run(reportId, caseId, institutionId);
  logAudit({ userId: session.user.id, action: "ELIMINAR", entityType: "CaseTutorReport", entityId: reportId, institutionId });
  revalidatePath(`/casos/${caseId}`);
}
