import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import type { CaseFileRow, StudentRow, InstitutionRow, SchoolYearRow } from "@/lib/types";
import { getStudentInitials } from "@/lib/bimonthlyReport";
import { getCaseDocumentDefaults } from "@/lib/caseDocumentDefaults";
import { currentSchoolYearText } from "@/lib/schoolYearText";
import { previewNextReportNumber } from "@/lib/reportNumbering";
import BimonthlyReportForm from "./BimonthlyReportForm";
import { resumenPeriodosBimensuales, periodoSugerido } from "@/lib/bimonthlyContext";
import { declaracionesDelInformeAnterior, serializarDatosBimensuales } from "@/lib/bimonthlyModel";
import { generoDe } from "@/lib/generoEstudiante";
import { esCasoVS } from "@/lib/bimonthlyEvidence";

export default async function NuevoInformeBimensualPage({ params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as CaseFileRow | undefined;
  if (!caseFile) notFound();
  if (!esCasoVS(caseFile.id, institutionId)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Seguimiento bimensual no disponible" description={`Caso ${caseFile.code}`} />
        <div className="card p-5 text-sm text-slate-700">
          El Seguimiento al Plan de Acompañamiento Institucional (informe bimensual) es exclusivo de expedientes de violencia sexual.
          Este expediente no está identificado como caso de violencia sexual (tipo de riesgo o ficha de reporte del hecho).
        </div>
      </div>
    );
  }
  const defaults = getCaseDocumentDefaults(caseFile.id, session, institutionId);

  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow;
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  const activeYear = db
    .prepare("SELECT * FROM school_years WHERE institution_id = ? AND is_active = 1")
    .get(institutionId) as SchoolYearRow | undefined;

  const schoolYearText = activeYear?.name || currentSchoolYearText();
  const preview = previewNextReportNumber({
    institutionId,
    schoolYearText,
    userId: session.user.id,
    reportType: "BIMENSUAL",
  });

  const initials = getStudentInitials(student.full_name);
  // Registros del caso por bimestre: el periodo por defecto es el último con registros.
  const resumen = resumenPeriodosBimensuales(caseFile.id, institutionId, schoolYearText);
  const periodoPorDefecto = periodoSugerido(resumen, new Date().toISOString());
  // Las declaraciones de que no hay acompañamiento del informe anterior se mantienen, con su fecha.
  const anterior = db
    .prepare("SELECT processes_data FROM bimonthly_reports WHERE case_file_id = ? AND institution_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .get(caseFile.id, institutionId) as { processes_data: string | null } | undefined;
  const arrastre = declaracionesDelInformeAnterior(anterior?.processes_data);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nuevo Informe Bimensual de Acompañamiento"
        description={`Seguimiento institucional a presunta víctima de violencia sexual (${initials} — Caso ${caseFile.code})`}
      />
      <BimonthlyReportForm
        caseId={caseFile.id}
        studentName={student.full_name}
        victimInitials={initials}
        institutionName={institution?.name || ""}
        amieCode={institution?.amie_code || ""}
        schoolYearText={schoolYearText}
        periodSummary={resumen}
        defaultPeriod={periodoPorDefecto}
        defaultReportNumber={preview.reportNumber}
        defaultResponsibleName={defaults?.deceProfessional.fullName || session.user.name || ""}
        genero={generoDe(student?.gender)}
        arrastre={arrastre ? { datos: serializarDatosBimensuales(arrastre.datos), total: arrastre.total } : undefined}
      />
    </div>
  );
}

