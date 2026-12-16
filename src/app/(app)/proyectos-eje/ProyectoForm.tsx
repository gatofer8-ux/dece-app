import { saveProyectoEje } from "./actions";
import { EJES_SUGERIDOS, FILAS_CRONOGRAMA_FORMATO, MAX_FILAS_CRONOGRAMA, parseCronograma, type DeceProjectRow } from "@/lib/formatos18d02Proyectos";

type Valores = Partial<DeceProjectRow>;

/** Formulario del «Proyecto por cada eje» (formato E.D1.C1.DE1. del Distrito 18D02). */
export default function ProyectoForm({ valores }: { valores: Valores }) {
  const cronograma = parseCronograma(valores.schedule_json);
  const totalFilas = Math.min(MAX_FILAS_CRONOGRAMA, Math.max(FILAS_CRONOGRAMA_FORMATO, cronograma.length + 2));
  const area = (name: keyof DeceProjectRow, etiqueta: string, ayuda: string, rows = 4) => (
    <div>
      <label className="label" htmlFor={name}>{etiqueta}</label>
      <textarea id={name} name={name} rows={rows} defaultValue={(valores[name] as string) || ""} className="input" />
      <p className="text-xs text-slate-500 mt-1">{ayuda}</p>
    </div>
  );
  return (
    <form action={saveProyectoEje} className="space-y-5">
      {valores.id && <input type="hidden" name="id" value={valores.id} />}
      <section className="card p-5 space-y-4">
        <h2 className="font-semibold text-slate-800">Datos del proyecto</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="axis">Eje de acción *</label>
            <input id="axis" name="axis" required list="ejes-18d02" defaultValue={valores.axis || ""} className="input" />
            <datalist id="ejes-18d02">
              {EJES_SUGERIDOS.map((e) => (
                <option key={e} value={e} />
              ))}
            </datalist>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="title">Nombre del proyecto *</label>
            <input id="title" name="title" required defaultValue={valores.title || ""} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="school_year_text">Año lectivo</label>
            <input id="school_year_text" name="school_year_text" defaultValue={valores.school_year_text || ""} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="topic">1. Tema (problemática a abordar)</label>
            <input id="topic" name="topic" defaultValue={valores.topic || ""} className="input" />
          </div>
        </div>
        {area("diagnosis", "2. Diagnóstico de la problemática", "Con datos verificables (p. ej., casos registrados el año anterior por tipo). Cada línea es un párrafo.", 5)}
        {area("delimitation", "3. Delimitación de la problemática", "Población objetivo: una línea por grupo (autoridades, docentes, estudiantes, familias…).")}
        {area("objective_general", "4.1 Objetivo general", "Un objetivo general.", 2)}
        {area("objectives_specific", "4.1.1 Objetivos específicos", "El formato pide por lo menos tres: uno por línea.")}
        {area("planning", "5. Planificación de la propuesta", "Cómo se articulan las actividades del proyecto.")}
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">6. Cronograma de actividades</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-600">
                <th className="p-1">Actividades</th>
                <th className="p-1">Recursos</th>
                <th className="p-1">Responsables</th>
                <th className="p-1">Tiempo</th>
                <th className="p-1">Indicador de gestión</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: totalFilas }, (_, i) => {
                const f = cronograma[i];
                return (
                  <tr key={i} className="align-top">
                    {(["actividad", "recursos", "responsables", "tiempo", "indicador"] as const).map((c) => (
                      <td key={c} className="p-1">
                        <textarea name={`cr_${i}_${c}`} rows={2} defaultValue={f?.[c] || ""} className="input min-w-[8rem]" aria-label={`${c} ${i + 1}`} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">Las filas vacías no se guardan; el Word completa la tabla hasta las 7 filas del formato. Para más filas, guarde y vuelva a abrir.</p>
      </section>

      <section className="card p-5 space-y-4">
        {area("expected_results", "7. Resultados esperados", "Uno por línea, con cifras cuando se pueda (p. ej., número de estudiantes o docentes).")}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="elaborated_by_name">Elaborado y revisado por</label>
            <input id="elaborated_by_name" name="elaborated_by_name" defaultValue={valores.elaborated_by_name || ""} className="input" />
            <input name="elaborated_by_role" aria-label="Cargo de quien elabora" placeholder="Cargo (p. ej., Coordinador/a DECE)" defaultValue={valores.elaborated_by_role || ""} className="input mt-2" />
          </div>
          <div>
            <label className="label" htmlFor="approved_by_name">Aprobado por</label>
            <input id="approved_by_name" name="approved_by_name" defaultValue={valores.approved_by_name || ""} className="input" />
            <input name="approved_by_role" aria-label="Cargo de quien aprueba" placeholder="Cargo (p. ej., Rector/a)" defaultValue={valores.approved_by_role || ""} className="input mt-2" />
          </div>
        </div>
      </section>

      <button type="submit" className="btn-primary">Guardar proyecto</button>
    </form>
  );
}
