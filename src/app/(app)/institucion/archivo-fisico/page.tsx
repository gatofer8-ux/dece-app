import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { currentSchoolYearSpaced } from "@/lib/schoolYearText";
import { CARPETAS, CODIGOS_A_CORREGIR, ESTANDARES, GUIA_DOCUMENTOS, NIVELES_LOGRO, SUBCARPETAS, rotulos } from "@/lib/guiaArchivoFisico";
import PrintButton from "@/components/PrintButton";

/**
 * Tutorial para armar el archivo físico del DECE según los Estándares de
 * Calidad, con la mirada de un auditor educativo.
 */
export default async function ArchivoFisicoPage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const inst = db.prepare("SELECT name FROM institutions WHERE id = ?").get(institutionId) as { name: string } | undefined;
  const anio = currentSchoolYearSpaced();
  const dims = (Object.keys(CARPETAS) as (keyof typeof CARPETAS)[]).map((d) => ({
    clave: d,
    nombre: CARPETAS[d],
    componentes: Object.keys(SUBCARPETAS)
      .filter((k) => k.startsWith(`${d}.`))
      .map((k) => ({ clave: k, nombre: SUBCARPETAS[k], estandares: ESTANDARES.filter((e) => e.componente === k) })),
  }));
  const docs = Object.values(GUIA_DOCUMENTOS);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link href="/institucion/formatos" className="text-xs text-brand-700 hover:underline">← Formatos de documentos</Link>
        <PrintButton fileNamePrefix="Guia_archivo_fisico_DECE" className="" />
      </div>
      <PageHeader
        title="Guía de archivo físico del DECE"
        description="Cómo armar, rotular y ordenar las carpetas de evidencias según los Estándares de Calidad, revisado con criterio de auditor educativo."
      />

      <div className="card p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1">
        <p>
          <strong>Fuentes:</strong> Matriz de documentación requerida por estándar (Estándares e Indicadores de Calidad Educativa –
          Profesionales del DECE, Mineduc 2025) y la estructura de carpetas «Estándares de Calidad» usada en el Distrito 18D02.
        </p>
        <p>
          Lo marcado como <span className="rounded bg-amber-100 dark:bg-amber-900/40 px-1">recomendación</span> es buena práctica
          de archivo, no una norma: ajústelo si su institución o distrito ya dispuso otra forma.
        </p>
        <p>{NIVELES_LOGRO}</p>
      </div>

      <section className="card p-5 space-y-3 text-sm">
        <h2 className="font-bold text-slate-900 dark:text-slate-100">Paso 1 · Prepare los archivadores</h2>
        <ol className="list-decimal pl-5 space-y-2">
          <li>
            Un archivador por dimensión, en este orden: {dims.map((d) => d.nombre).join(" · ")}. Así coincide con la estructura de
            carpetas del distrito. <span className="text-amber-700 text-xs">(recomendación: archivador A4 de palanca, lomo ancho)</span>
          </li>
          <li>
            Dentro de cada archivador, un separador por componente y, detrás, un separador por estándar con su código. Los separadores
            van en el orden de la Matriz (DE1 a DE14).
          </li>
          <li>
            La primera hoja detrás de cada estándar es una <strong>carátula-índice</strong>: código, enunciado y la lista de evidencias
            de la Matriz con una columna para anotar fecha y ubicación de cada una.{" "}
            <span className="text-amber-700 text-xs">(recomendación)</span>
          </li>
          <li>
            Los expedientes de los estudiantes (documentos de un caso) van en carpetas individuales dentro de un archivador
            confidencial bajo llave. En la carpeta del estándar se anota la evidencia en el índice con el código del caso, sin
            nombres a la vista. <span className="text-amber-700 text-xs">(recomendación; los formatos de casos traen la leyenda de confidencialidad del DECE)</span>
          </li>
        </ol>
      </section>

      <section className="card p-5 space-y-3 text-sm">
        <h2 className="font-bold text-slate-900 dark:text-slate-100">Paso 2 · Rotule (membrete del lomo y de los separadores)</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Lomo del archivador (ejemplo D3)</p>
            <div className="border-2 border-slate-400 rounded px-3 py-4 text-center font-semibold space-y-1 bg-white dark:bg-slate-900">
              {rotulos("E.D3.C1.DE11.", inst?.name || "", anio).lomo.map((l) => (
                <div key={l} className="text-xs">{l}</div>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-amber-700">(recomendación: letra grande y legible, mismo modelo en los 4 archivadores)</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Pestaña del separador del estándar</p>
            <div className="border border-slate-400 rounded px-3 py-3 text-xs bg-white dark:bg-slate-900">
              {rotulos("E.D3.C1.DE11.", inst?.name || "", anio).separador}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              El código va igual que en la Matriz (con «D» de dimensión y «C» de componente), por ejemplo E.D3.C1.DE11.
            </p>
          </div>
        </div>
      </section>

      <section className="card p-5 space-y-3 text-sm">
        <h2 className="font-bold text-slate-900 dark:text-slate-100">Paso 3 · Ordene y conserve</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Detrás de cada separador, orden cronológico: lo más antiguo primero. <span className="text-amber-700 text-xs">(recomendación)</span></li>
          <li>Folie (numere) las hojas al cerrar cada mes o cada caso. <span className="text-amber-700 text-xs">(recomendación)</span></li>
          <li>
            Registro de casos (E.D1.C1.DE2): la Matriz pide matrices <strong>mensuales</strong> con copia a Rectorado; nivel 4,
            actualización semanal. Guarde cada mes con la constancia de entrega.
          </li>
          <li>En SADEX, anote la ubicación física de cada documento en «Ubicación en archivo físico» para encontrarlo rápido.</li>
        </ul>
      </section>

      <section className="card p-5 space-y-2 text-sm border-amber-300">
        <h2 className="font-bold text-slate-900 dark:text-slate-100">Observación de auditoría · códigos de los archivos del distrito</h2>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Estos archivos de la estructura del distrito tienen un código que no coincide con la Matriz. Al rotular separadores e
          índices, use el código de la Matriz para que el auditor encuentre la evidencia donde la busca.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-1 pr-2">Archivo del distrito</th>
                <th className="py-1 pr-2">Carpeta</th>
                <th className="py-1">Código según la Matriz</th>
              </tr>
            </thead>
            <tbody>
              {CODIGOS_A_CORREGIR.map((d) => (
                <tr key={d.archivo} className="border-t border-slate-100 dark:border-slate-800 align-top">
                  <td className="py-1 pr-2 font-mono text-red-700 dark:text-red-400">{d.archivo}</td>
                  <td className="py-1 pr-2">{d.carpeta}</td>
                  <td className="py-1 font-mono text-emerald-700 dark:text-emerald-400">{d.matriz}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-bold text-slate-900 dark:text-slate-100">Paso 4 · Qué va en cada carpeta (evidencias de la Matriz)</h2>
        {dims.map((d) => (
          <div key={d.clave} className="card p-5 space-y-3 break-inside-avoid">
            <h3 className="font-semibold text-brand-800 dark:text-brand-300">📁 {d.nombre}</h3>
            {d.componentes.map((c) => (
              <div key={c.clave} className="pl-3 border-l-2 border-slate-200 dark:border-slate-700 space-y-2">
                <h4 className="text-sm font-semibold">📂 {c.nombre}{d.clave === "D4" ? " (en el distrito, sin subcarpeta: va directo en la dimensión)" : ""}</h4>
                {c.estandares.map((e) => (
                  <div key={e.codigo} className="rounded-lg bg-slate-50 dark:bg-slate-800/40 p-3 text-xs space-y-1">
                    <p>
                      <span className="font-mono font-bold">{e.codigo}</span> {e.enunciado}
                    </p>
                    <ul className="list-disc pl-5">
                      {e.evidencias.map((ev) => (
                        <li key={ev}>{ev}</li>
                      ))}
                    </ul>
                    {e.nivel && <p className="font-medium">{e.nivel}</p>}
                    {docs.filter((g) => g.estandar === e.codigo).length > 0 && (
                      <p className="text-slate-500">
                        Formatos de SADEX que se archivan aquí:{" "}
                        {docs.filter((g) => g.estandar === e.codigo).map((g) => g.titulo).join(" · ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
