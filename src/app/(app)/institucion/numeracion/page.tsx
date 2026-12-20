import Link from "next/link";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { filasMatriz, getMatrizConfig, textoFila, type FilaMatriz } from "@/lib/matrizNumeracion";
import { anioActivoMatriz } from "./actions";
import { CopiarFila, MarcarRegistrada, MatrizConfigForm } from "./MatrizClient";

export const dynamic = "force-dynamic";

export default async function NumeracionMatrizPage({ searchParams }: { searchParams: { anio?: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const config = getMatrizConfig(institutionId);
  const anio = /^\d{4}\/\d{4}$/.test(searchParams.anio || "") ? (searchParams.anio as string) : await anioActivoMatriz(institutionId);
  const filas = filasMatriz(institutionId, { anio });

  const porSigla = new Map<string, FilaMatriz[]>();
  for (const f of filas) porSigla.set(f.sigla, [...(porSigla.get(f.sigla) || []), f]);
  const pendientes = filas.filter((f) => !f.registrada);

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Registro de numeración"
        description={`Números de informe emitidos en SADEX en el año lectivo ${anio}, con la fila lista para la matriz de numeración de la institución.`}
        action={
          <Link href="/institucion" className="btn-secondary text-xs">
            ← Mi institución
          </Link>
        }
      />

      <MatrizConfigForm activa={config.activa} enlace={config.enlace} />

      <section className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <span className="font-semibold">{filas.length}</span> números emitidos ·{" "}
          <span className={pendientes.length ? "font-semibold text-amber-700" : "text-emerald-700"}>
            {pendientes.length} sin anotar en la matriz
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {config.enlace && (
            <a href={config.enlace} target="_blank" rel="noopener noreferrer" className="btn-secondary text-xs">
              ↗ Abrir matriz
            </a>
          )}
          <a href={`/api/institucion/numeracion/export?anio=${encodeURIComponent(anio)}`} className="btn-primary text-xs">
            ⬇ Descargar Excel (formato de la matriz)
          </a>
        </div>
      </section>

      {filas.length === 0 && <p className="text-sm text-slate-500">Aún no hay números emitidos en SADEX para este año lectivo.</p>}

      {Array.from(porSigla.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([sigla, lista]) => (
          <section key={sigla} className="card p-0 overflow-hidden">
            <h2 className="px-4 py-2 text-sm font-semibold bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700">
              Sigla {sigla} <span className="font-normal text-slate-500">· {lista.length}</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Código</th>
                    <th className="px-3 py-2">Fecha</th>
                    <th className="px-3 py-2">{lista.every((f) => f.esActividad) ? "Tema" : "Nombres y apellidos"}</th>
                    <th className="px-3 py-2">Asunto</th>
                    <th className="px-3 py-2">Profesional</th>
                    <th className="px-3 py-2">Matriz</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((f) => (
                    <tr key={f.id} className="border-t border-slate-100 dark:border-slate-800 align-top">
                      <td className="px-3 py-2 font-mono whitespace-nowrap">{f.codigo}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{f.fecha}</td>
                      <td className="px-3 py-2">{f.nombres || "—"}</td>
                      <td className="px-3 py-2">{f.asunto}</td>
                      <td className="px-3 py-2">{f.profesional || "—"}</td>
                      <td className="px-3 py-2 whitespace-nowrap space-x-3">
                        <CopiarFila texto={textoFila(f)} compacto />
                        {f.registrada ? (
                          <>
                            <span className="text-emerald-700 font-semibold">✓ Anotada</span>
                            <MarcarRegistrada ids={[f.id]} registrada={false} />
                          </>
                        ) : (
                          <MarcarRegistrada ids={[f.id]} registrada />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
    </div>
  );
}
