import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { currentSchoolYearText } from "@/lib/schoolYearText";
import type { InstitutionRow } from "@/lib/types";
import ProyectoForm from "../ProyectoForm";

export default async function NuevoProyectoEjePage({ searchParams }: { searchParams: { error?: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) redirect("/proyectos-eje");
  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined;
  const yo = db.prepare("SELECT name, job_title FROM users WHERE id = ?").get(session.user.id) as { name: string; job_title: string | null } | undefined;
  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader title="Nuevo proyecto por eje" description="Formato E.D1.C1.DE1. del Distrito 18D02." action={<Link href="/proyectos-eje" className="btn-secondary">← Proyectos</Link>} />
      {searchParams.error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">Indique el eje de acción y el nombre del proyecto.</div>}
      <ProyectoForm
        valores={{
          school_year_text: currentSchoolYearText(),
          elaborated_by_name: yo?.name || "",
          elaborated_by_role: yo?.job_title || "",
          approved_by_name: ie?.rector_name || "",
          approved_by_role: ie?.rector_role || "",
        }}
      />
    </div>
  );
}
