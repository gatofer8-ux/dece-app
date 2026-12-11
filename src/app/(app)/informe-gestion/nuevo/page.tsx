import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { getSignatureDefaults } from "@/lib/caseDocumentDefaults";
import { getInstitutionDeceTeam } from "@/lib/distributivo";
import { previewNextReportNumber } from "@/lib/reportNumbering";
import AnnualReportForm from "../AnnualReportForm";
import type { SchoolYearRow, InstitutionRow } from "@/lib/types";

export default async function NewAnnualReportPage() {
  const session = await getSession();
  if (!session || !session.user) {
    redirect("/login");
  }

  const institutionId = session.user.institution_id;
  if (!institutionId) {
    redirect("/informe-gestion");
  }

  const institution = db
    .prepare("SELECT * FROM institutions WHERE id = ?")
    .get(institutionId) as InstitutionRow | undefined;

  const schoolYears = db
    .prepare("SELECT * FROM school_years WHERE institution_id = ? ORDER BY is_active DESC, created_at DESC")
    .all(institutionId) as SchoolYearRow[];

  const activeYear = schoolYears.find((y) => y.is_active) || schoolYears[0];
  const sig = getSignatureDefaults(session, institutionId);
  const deceTeam = getInstitutionDeceTeam(institutionId);

  const preview = previewNextReportNumber({
    institutionId,
    userId: session.user.id,
    userName: sig.deceProfessional.fullName || session.user.name,
    schoolYearText: activeYear?.name,
    reportType: "GESTION_ANUAL",
  });

  return (
    <AnnualReportForm
      schoolYears={schoolYears}
      selectedYearId={activeYear?.id}
      defaultReportCode={preview.reportNumber}
      currentUserId={session.user.id}
      currentUserName={sig.deceProfessional.fullName || session.user.name || ""}
      currentUserEmail={session.user.email || undefined}
      currentUserRole={session.user.role}
      institutionName={institution?.name || "UNIDAD EDUCATIVA"}
      institutionDistrict={institution?.district || ""}
      deceTeam={deceTeam}
    />
  );
}
