import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import type { DeceProjectRow } from "@/lib/formatos18d02Proyectos";
import ProyectoForm from "../ProyectoForm";

export default async function ProyectoEjePage({ params, searchParams }: { params: { id: string }; searchParams: { guardado?: string; error?: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) redirect("/proyectos-eje");
  const p = db.prepare("SELECT * FROM dece_projects WHERE id = ? AND institution_id = ?").get(params.id, institutionId) as DeceProjectRow | undefined;
  if (!p) notFound();
  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader
        title={p.title}
        description={`Proyecto del eje ${p.axis} — formato E.D1.C1.DE1. del Distrito 18D02`}
        action={
          <div className="flex gap-2">
            <Link href="/proyectos-eje" className="btn-secondary">← Proyectos</Link>
            <a href={`/api/proyectos-eje/${p.id}/export-word`} className="btn-primary">📄 Descargar Word</a>
          </div>
        }
      />
      {searchParams.guardado && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">Proyecto guardado.</div>}
      {searchParams.error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">Indique el eje de acción y el nombre del proyecto.</div>}
      <ProyectoForm valores={p} />
      <GuiaArchivoFisico documento="proyecto_eje" />
    </div>
  );
}
