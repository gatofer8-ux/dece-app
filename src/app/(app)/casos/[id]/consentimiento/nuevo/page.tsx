import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { formatStudentCourseFull } from "@/lib/studentCourse";
import { studentFichaData } from "@/lib/studentFicha";
import type { CaseFileRow, StudentRow } from "@/lib/types";
import { createConsentimiento } from "../actions";
import ConsentimientoForm from "../ConsentimientoForm";
import { profesionalConsentimiento } from "@/lib/consentimientoProfesional";
import { usaFormatos18d02 } from "@/lib/formatos18d02";

export default async function NuevoConsentimientoPage({ params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as CaseFileRow | undefined;
  if (!caseFile) notFound();
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow;
  const f = studentFichaData(student);

  return (
    <div className="space-y-4">
      <PageHeader title="Consentimiento informado para la atención psicosocial" description={`${student.full_name} — ${caseFile.code}`} />
      <p className="text-xs text-slate-500">
        Formato de la Guía del Modelo de Gestión del DECE. Se firma con el padre, la madre o el representante legal antes de la
        intervención. El Word lleva el membrete de tu institución y el estándar E.D3.C1.DE12.
      </p>
      <ConsentimientoForm
        valores={{
          consent_date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" }),
          student_name: student.full_name,
          course: formatStudentCourseFull(student, { includeJornada: false }) || `${student.course} ${student.parallel || ""}`.trim(),
          jornada: f.jornada || "",
          representative_name: f.authName,
          representative_document: f.authDoc,
          representative_phone: f.authPhone,
          decision: "PENDIENTE",
          decision_circulos: "PENDIENTE",
          decision_imagen: "PENDIENTE",
          reason: "",
        }}
        formato18d02={usaFormatos18d02(institutionId)}
        profesional={profesionalConsentimiento(session.user.id, session.user.name || "")}
        action={createConsentimiento.bind(null, caseFile.id)}
        cancelHref={`/casos/${caseFile.id}`}
      />
    </div>
  );
}
