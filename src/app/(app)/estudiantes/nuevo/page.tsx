import { requireRole, requireInstitutionId } from "@/lib/session";
import { getFichaModel } from "@/lib/studentFichaTemplateStore";
import { PageHeader } from "@/components/ui";
import StudentForm from "../StudentForm";
import ScanPDFButton from "@/components/ScanPDFButton";
import { createStudent } from "../actions";

export default async function NuevoEstudiantePage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  return (
    <div>
      <PageHeader title="Nuevo estudiante" description="Registra los datos básicos del estudiante y su representante." />
      <ScanPDFButton />
      <StudentForm action={createStudent} registro={getFichaModel(institutionId) === "REGISTRO_ACUMULATIVO"} />
    </div>
  );
}

