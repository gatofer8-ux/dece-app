import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole, requireInstitutionId } from "@/lib/session";
import PrintButton from "@/components/PrintButton";
import { articuloEstudiante, leerContenido, membreteDe } from "@/lib/informeCasoTutor";
import InformeCasoHoja from "../../InformeCasoHoja";
import { cargarCaso, cargarInforme } from "../../cargar";

export default async function ImprimirInformeCasoPage({ params }: { params: { id: string; reportId: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const datos = cargarCaso(params.id, institutionId);
  if (!datos) notFound();
  const informe = cargarInforme(params.reportId, params.id, institutionId);
  if (!informe) notFound();
  const contenido = leerContenido(informe.content_json);

  return (
    <div className="max-w-4xl print:max-w-none mx-auto bg-white">
      <div className="no-print p-4 bg-slate-50 border-b border-slate-200 rounded-t-lg flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <Link href={`/casos/${params.id}`} className="text-xs text-brand-700 hover:underline">
            ← Volver al caso
          </Link>
          <p className="font-semibold">Informe de caso al docente tutor · {informe.report_number || "Sin número"}</p>
          <p className="text-xs text-slate-500">Página 1: informe. Página 2: acta de socialización para la firma de los docentes.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/casos/${params.id}/informe-caso/${params.reportId}/editar`} className="btn-secondary text-xs">
            ✏️ Editar
          </Link>
          <a href={`/api/casos/${params.id}/informe-caso/${params.reportId}/word`} className="btn-secondary text-xs">
            📥 Word
          </a>
          <PrintButton hideWordButton className="" />
        </div>
      </div>
      <div id="printable-content" className="p-8 print:p-0">
        <InformeCasoHoja
          c={contenido}
          membrete={membreteDe(datos.institution)}
          numero={informe.report_number || ""}
          articulo={articuloEstudiante(datos.student.gender)}
        />
      </div>
    </div>
  );
}
