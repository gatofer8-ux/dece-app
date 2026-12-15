import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { decisionConsentimiento } from "@/lib/consentimientoPsicosocial";
import type { CaseFileRow } from "@/lib/types";
import { updateConsentimiento } from "../../actions";
import ConsentimientoForm from "../../ConsentimientoForm";
import { profesionalConsentimiento } from "@/lib/consentimientoProfesional";
import { usaFormatos18d02 } from "@/lib/formatos18d02";

export default async function EditarConsentimientoPage({ params }: { params: { id: string; consentId: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as CaseFileRow | undefined;
  if (!caseFile) notFound();
  const row = db
    .prepare("SELECT * FROM psychosocial_consents WHERE id = ? AND case_file_id = ? AND institution_id = ?")
    .get(params.consentId, caseFile.id, institutionId) as Record<string, string | null> | undefined;
  if (!row) notFound();
  const v = (k: string) => row[k] || "";

  return (
    <div className="space-y-4">
      <PageHeader title="Editar consentimiento informado" description={`${v("student_name")} — ${caseFile.code}`} />
      <ConsentimientoForm
        valores={{
          consent_date: v("consent_date"),
          student_name: v("student_name"),
          course: v("course"),
          jornada: v("jornada"),
          representative_name: v("representative_name"),
          representative_document: v("representative_document"),
          representative_phone: v("representative_phone"),
          decision: decisionConsentimiento(row.decision),
          decision_circulos: decisionConsentimiento(row.decision_circulos),
          decision_imagen: decisionConsentimiento(row.decision_imagen),
          reason: v("reason"),
        }}
        formato18d02={usaFormatos18d02(institutionId)}
        profesional={profesionalConsentimiento(row.professional_id, session.user.name || "")}
        action={updateConsentimiento.bind(null, caseFile.id, params.consentId)}
        cancelHref={`/casos/${caseFile.id}`}
      />
    </div>
  );
}
