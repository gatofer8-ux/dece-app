import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { leerContenido } from "@/lib/informeCasoTutor";
import InformeCasoForm from "../../InformeCasoForm";
import { actualizarInformeCaso } from "../../actions";
import { cargarCaso, cargarInforme } from "../../cargar";

export default async function EditarInformeCasoPage({ params }: { params: { id: string; reportId: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!cargarCaso(params.id, institutionId)) notFound();
  const informe = cargarInforme(params.reportId, params.id, institutionId);
  if (!informe) notFound();
  return (
    <div className="max-w-4xl space-y-5">
      <Link href={`/casos/${params.id}/informe-caso/${params.reportId}/imprimir`} className="text-xs text-brand-700 hover:underline">
        ← Volver al informe
      </Link>
      <PageHeader title="Editar informe de caso al docente tutor" />
      <InformeCasoForm
        contenido={leerContenido(informe.content_json)}
        action={actualizarInformeCaso.bind(null, params.id, params.reportId)}
        boton="Guardar cambios"
        numero={informe.report_number || "Sin número"}
      />
    </div>
  );
}
