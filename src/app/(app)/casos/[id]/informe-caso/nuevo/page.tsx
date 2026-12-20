import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { previewNextReportNumber } from "@/lib/reportNumbering";
import { contenidoInicial, informeCasoActivo, REPORT_TYPE_INFORME_CASO } from "@/lib/informeCasoTutor";
import InformeCasoForm from "../InformeCasoForm";
import { crearInformeCaso } from "../actions";
import { cargarCaso } from "../cargar";

export default async function NuevoInformeCasoPage({ params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const datos = cargarCaso(params.id, institutionId);
  if (!datos) notFound();
  if (!informeCasoActivo(institutionId)) {
    return (
      <div className="max-w-2xl space-y-4">
        <PageHeader title="Informe de caso al docente tutor" />
        <p className="card p-5 text-sm">
          Este formato no está activado en tu institución. Puede activarse en{" "}
          <Link href="/institucion/formatos" className="text-brand-700 underline">
            Formatos de documentos
          </Link>
          .
        </p>
      </div>
    );
  }
  const anio = db.prepare("SELECT name FROM school_years WHERE institution_id = ? AND is_active = 1").get(institutionId) as
    | { name: string }
    | undefined;
  const { reportNumber } = previewNextReportNumber({
    institutionId,
    userId: session.user.id,
    userName: session.user.name,
    schoolYearText: anio?.name || null,
    reportType: REPORT_TYPE_INFORME_CASO,
  });
  const contenido = contenidoInicial({ ...datos, usuarioActualId: session.user.id });
  return (
    <div className="max-w-4xl space-y-5">
      <Link href={`/casos/${params.id}`} className="text-xs text-brand-700 hover:underline">
        ← Volver al caso
      </Link>
      <PageHeader
        title="Nuevo informe de caso al docente tutor"
        description="Para los docentes del curso, antes de solicitar al docente tutor una junta extraordinaria. Incluye el acta de socialización."
      />
      <InformeCasoForm
        contenido={contenido}
        action={crearInformeCaso.bind(null, params.id)}
        boton="Guardar y ver el informe"
        numero={`${reportNumber} (se asigna al guardar)`}
      />
    </div>
  );
}
