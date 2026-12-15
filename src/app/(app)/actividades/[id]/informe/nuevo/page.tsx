import { notFound } from "next/navigation";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import type { ActivityRow } from "@/lib/types";
import { getActivityReportPrefill } from "@/lib/activityReportDefaults";
import ActivityReportForm from "../../../_report/ActivityReportForm";
import FormatoInformeSelector from "../../../_report/FormatoInformeSelector";
import InformeComunidadForm from "../../../_report/InformeComunidadForm";
import { prefillInformeComunidad } from "@/lib/informeActividadDefaults";
import { createInformeComunidad } from "../../../informe-comunidad-actions";

export default async function NuevoInformeTallerPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { formato?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const activity = db
    .prepare("SELECT * FROM activities WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as ActivityRow | undefined;
  if (!activity) notFound();

  const existing = db
    .prepare("SELECT id FROM activity_reports WHERE activity_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(params.id) as { id: string } | undefined;

  const comunidad = searchParams?.formato === "comunidad";
  const prefill = getActivityReportPrefill(params.id, session, institutionId);

  return (
    <div>
      <PageHeader
        title="Nuevo informe de taller"
        description={activity.title}
      />
      {existing && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Esta actividad ya tiene un informe.{" "}
          <a href={`/actividades/${params.id}/informe/${existing.id}/editar`} className="font-semibold underline">
            Editar el existente
          </a>{" "}
          o crear uno nuevo aquí abajo.
        </p>
      )}
      <FormatoInformeSelector base={`/actividades/${params.id}/informe/nuevo`} actual={comunidad ? "comunidad" : "taller"} />
      {comunidad ? (
        <InformeComunidadForm
          valores={prefillInformeComunidad(params.id, session, institutionId)}
          action={createInformeComunidad.bind(null, params.id)}
          cancelHref="/actividades"
        />
      ) : (
        <ActivityReportForm mode="create-from-activity" activityId={params.id} prefill={prefill} />
      )}
    </div>
  );
}
