import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import type { StudentRow } from "@/lib/types";
import { getFichaModel } from "@/lib/studentFichaTemplateStore";
import { contextoIARegistro, registroSugerencias } from "@/lib/registroSugerencias";
import { esBachilleratoTecnico } from "@/lib/registroAcumulativo";
import RegistroAcumulativoFields from "../../RegistroAcumulativoFields";
import { guardarRegistroAction } from "../../registroActions";

// Registro acumulativo general por sí solo (sin el resto de la ficha), para
// completarlo desde otras pantallas como Atención diaria.
export default async function RegistroAcumulativoPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { volver?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const student = db
    .prepare("SELECT * FROM students WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as StudentRow | undefined;
  if (!student) notFound();

  const volver = searchParams.volver && /^\/(atencion-diaria|estudiantes)(\/|\?|$)/.test(searchParams.volver) ? searchParams.volver : "";
  const usaRegistro = getFichaModel(institutionId) === "REGISTRO_ACUMULATIVO";
  const info = registroSugerencias(student.id, institutionId);
  const action = guardarRegistroAction.bind(null, student.id);

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Registro acumulativo: ${student.full_name}`}
        description={[student.course, student.parallel ? `paralelo ${student.parallel}` : ""].filter(Boolean).join(" — ")}
      />
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href={volver || `/estudiantes/${student.id}`} className="text-brand-700 underline">
          ← Volver{volver.startsWith("/atencion-diaria") ? " a Atención diaria" : ""}
        </Link>
        <Link href={`/estudiantes/${student.id}/imprimir`} className="text-brand-700 underline">
          Ver la ficha
        </Link>
        <Link href={`/estudiantes/${student.id}/editar`} className="text-brand-700 underline">
          Editar todos los datos del estudiante
        </Link>
      </div>
      {!usaRegistro && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Tu institución no usa el registro acumulativo como formato de ficha (Institución → Formatos). Puedes llenarlo igual;
          se mostrará cuando elijas ese formato.
        </p>
      )}
      <form action={action} className="card p-5 space-y-4">
        <input type="hidden" name="volver" value={volver} />
        <RegistroAcumulativoFields
          initialJson={student.registro_json}
          tecnico={esBachilleratoTecnico(student.course, student.bachillerato_specialty)}
          info={info}
          contextoIA={{ DETALLE: contextoIARegistro(info.detalle, student), GENERAL: contextoIARegistro(info.general, student) }}
          direccion={[student.address, student.neighborhood].filter(Boolean).join(", ")}
        />
        <div className="flex justify-end">
          <button type="submit" className="btn-primary">Guardar registro</button>
        </div>
      </form>
    </div>
  );
}
