import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader, EmptyState, formatDate } from "@/components/ui";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { mesLargo, type HorasComplementariasRow } from "@/lib/formatos18d02HorasComplementarias";

export default async function HorasComplementariasPage() {
  const session = await requireRole(["ADMIN", "DECE", "AUTORIDAD"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Horas complementarias" />
        <div className="card p-4 text-sm text-slate-600">La «Planificación de horas complementarias» está configurada con el formato de las instituciones del Distrito 18D02.</div>
      </div>
    );
  }
  const planes = db
    .prepare(
      `SELECT h.*, u.name AS user_name FROM dece_complementary_hours h LEFT JOIN users u ON u.id = h.user_id
       WHERE h.institution_id = ? ORDER BY h.month DESC, u.name ASC`
    )
    .all(institutionId) as (HorasComplementariasRow & { user_name: string | null })[];
  const puedeCrear = ["ADMIN", "DECE"].includes(session.user.role);
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        title="Horas complementarias"
        description="Planificación mensual de la jornada complementaria de cada profesional DECE, en el formato del Distrito 18D02."
        action={puedeCrear ? <Link href="/horas-complementarias/nueva" className="btn-primary">+ Nueva planificación</Link> : undefined}
      />
      {planes.length === 0 ? (
        <EmptyState title="Sin planificaciones" description="Cada profesional registra su planificación del mes y la descarga en el Excel del distrito para firmas." />
      ) : (
        <div className="card divide-y">
          {planes.map((p) => {
            const editable = session.user.role === "ADMIN" || p.user_id === session.user.id;
            return (
              <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase text-slate-500">{mesLargo(p.month)}</div>
                  {editable ? (
                    <Link href={`/horas-complementarias/${p.id}`} className="font-semibold text-slate-900 hover:underline">{p.user_name || "Profesional"}</Link>
                  ) : (
                    <span className="font-semibold text-slate-900">{p.user_name || "Profesional"}</span>
                  )}
                  <div className="text-xs text-slate-500">Actualizado: {formatDate(p.updated_at)}</div>
                </div>
                <a href={`/api/horas-complementarias/${p.id}/export`} className="btn-secondary text-xs">📊 Excel del distrito</a>
              </div>
            );
          })}
        </div>
      )}
      <GuiaArchivoFisico documento="horas_complementarias" />
    </div>
  );
}
