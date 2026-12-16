import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader, EmptyState, formatDate } from "@/components/ui";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import type { DeceProjectRow } from "@/lib/formatos18d02Proyectos";

export default async function ProyectosEjePage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Proyectos por eje" />
        <div className="card p-4 text-sm text-slate-600">El formato «Proyecto por cada eje» de Estándares de Calidad está configurado para las instituciones del Distrito 18D02.</div>
      </div>
    );
  }
  const proyectos = db
    .prepare("SELECT * FROM dece_projects WHERE institution_id = ? ORDER BY COALESCE(school_year_text, '') DESC, axis ASC, title ASC")
    .all(institutionId) as DeceProjectRow[];
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        title="Proyectos por eje"
        description="Formato E.D1.C1.DE1. del Distrito 18D02: un proyecto por cada eje de acción del DECE."
        action={<Link href="/proyectos-eje/nuevo" className="btn-primary">+ Nuevo proyecto</Link>}
      />
      {proyectos.length === 0 ? (
        <EmptyState title="Sin proyectos" description="Registre el proyecto de cada eje de acción para descargarlo en el formato del distrito." />
      ) : (
        <div className="card divide-y">
          {proyectos.map((p) => (
            <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">{p.axis}{p.school_year_text ? ` · ${p.school_year_text}` : ""}</div>
                <Link href={`/proyectos-eje/${p.id}`} className="font-semibold text-slate-900 hover:underline">{p.title}</Link>
                <div className="text-xs text-slate-500">Actualizado: {formatDate(p.updated_at)}</div>
              </div>
              <a href={`/api/proyectos-eje/${p.id}/export-word`} className="btn-secondary text-xs">📄 Word (E.D1.C1.DE1.)</a>
            </div>
          ))}
        </div>
      )}
      <GuiaArchivoFisico documento="proyecto_eje" />
    </div>
  );
}
