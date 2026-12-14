import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import StudentForm from "../../StudentForm";
import { updateStudent } from "../../actions";
import type { StudentRow } from "@/lib/types";
import { getFichaModel } from "@/lib/studentFichaTemplateStore";
import { contextoIARegistro, registroSugerencias } from "@/lib/registroSugerencias";

export default async function EditarEstudiantePage({ params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const student = db
    .prepare("SELECT * FROM students WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as StudentRow | undefined;
  if (!student) notFound();

  const action = updateStudent.bind(null, student.id);

  const usaRegistro = getFichaModel(institutionId) === "REGISTRO_ACUMULATIVO";
  const info = usaRegistro ? registroSugerencias(student.id, institutionId) : undefined;
  return (
    <div>
      <PageHeader title={`Editar: ${student.full_name}`} />
      <StudentForm
        student={student}
        action={action}
        registro={usaRegistro}
        info={info}
        contextoIA={
          info
            ? { DETALLE: contextoIARegistro(info.detalle, student), GENERAL: contextoIARegistro(info.general, student) }
            : undefined
        }
      />
    </div>
  );
}
