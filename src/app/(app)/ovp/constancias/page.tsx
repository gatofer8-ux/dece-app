import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { jornadaTexto, usaFormatos18d02 } from "@/lib/formatos18d02";
import { claveGrupo } from "@/lib/formatos18d02Actividades";
import { studentGradeLabel } from "@/lib/studentCourse";

/** Constancias de aplicación del proyecto OVP (formato E.D2.C1.DE6. del Distrito 18D02), por curso. */
export default async function ConstanciasOvpPage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  if (!usaFormatos18d02(institutionId)) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Constancias OVP" />
        <div className="card p-4 text-sm text-slate-600">
          La constancia de aplicación del proyecto OVP de Estándares de Calidad está configurada para las instituciones del Distrito 18D02.
        </div>
      </div>
    );
  }

  const gruposDb = db
    .prepare(
      `SELECT course, parallel, jornada, COUNT(*) AS n FROM students
       WHERE active = 1 AND institution_id = ? GROUP BY course, parallel, jornada`
    )
    .all(institutionId) as { course: string; parallel: string | null; jornada: string | null; n: number }[];
  const variasJornadas = new Set(gruposDb.map((g) => g.jornada || "")).size > 1;
  const grupos = gruposDb
    .map((g) => ({
      clave: claveGrupo(g),
      etiqueta: `${studentGradeLabel(g)}${variasJornadas && g.jornada ? ` (${jornadaTexto(g.jornada).toLowerCase()})` : ""}`,
      n: g.n,
      orden: [g.course, g.parallel, g.jornada].join(" "),
      decimo: /^\s*(10|d[eé]cimo)/i.test(g.course || ""),
    }))
    .sort((a, b) => Number(b.decimo) - Number(a.decimo) || a.orden.localeCompare(b.orden, "es", { numeric: true }));

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader
        title="Constancias de aplicación del proyecto OVP"
        description="Formato E.D2.C1.DE6. del Distrito 18D02: una constancia por estudiante, para la firma del representante legal y del estudiante."
        action={
          <Link href="/ovp/consolidado" className="btn-secondary">
            ← Consolidado OVP
          </Link>
        }
      />

      <form method="get" action="/api/ovp/constancia-18d02" className="card p-5 space-y-4">
        <div>
          <label className="label" htmlFor="grupo">Curso y paralelo</label>
          {grupos.length === 0 ? (
            <p className="text-sm text-slate-500">No hay estudiantes activos registrados.</p>
          ) : (
            <select id="grupo" name="grupo" required className="select">
              {grupos.map((g) => (
                <option key={g.clave} value={g.clave}>
                  {g.etiqueta} · {g.n} estudiante{g.n === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          )}
          <p className="text-xs text-slate-500 mt-1">
            Los décimos de EGB van primero: la constancia acompaña la elección de bachillerato. Sale una página por estudiante, con sus datos y los de su representante.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="fecha">Fecha de firma (opcional)</label>
          <input id="fecha" type="date" name="fecha" className="input max-w-xs" />
          <p className="text-xs text-slate-500 mt-1">Si la deja vacía, la constancia sale con la línea de la fecha para escribirla a mano.</p>
        </div>
        <button type="submit" className="btn-primary" disabled={grupos.length === 0}>
          📄 Descargar constancias (Word)
        </button>
        <p className="text-xs text-slate-500">
          La tabla de actividades es la del formato del distrito. Si en su institución se aplicaron otras herramientas, corríjala en Word antes de imprimir.
          Para un solo estudiante, use «Constancia OVP» en su informe del Consolidado OVP.
        </p>
      </form>

      <GuiaArchivoFisico documento="constancia_ovp" />
    </div>
  );
}
