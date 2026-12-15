import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader, formatDate } from "@/components/ui";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import {
  FILAS_AGENDA_FORMATO,
  FILAS_REGISTRO_FORMATO,
  MAX_FILAS_AGENDA,
  TIPOS_ACTIVIDAD_18D02,
  claveGrupo,
  parseAgenda,
  sugerirTipo18d02,
  tipoActividad18d02,
} from "@/lib/formatos18d02Actividades";
import { studentGradeLabel } from "@/lib/studentCourse";
import { jornadaTexto } from "@/lib/formatos18d02";
import { saveActivity18d02 } from "../../actions";
import type { ActivityRow } from "@/lib/types";

export default async function FormatosActividadPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { guardado?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const activity = db.prepare("SELECT * FROM activities WHERE id = ? AND institution_id = ?").get(params.id, institutionId) as
    | ActivityRow
    | undefined;
  if (!activity) notFound();

  if (!usaFormatos18d02(institutionId)) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Formatos del distrito" description={activity.title} />
        <div className="card p-4 text-sm text-slate-600">
          Las agendas y los registros de asistencia de Estándares de Calidad están configurados para las instituciones del Distrito 18D02.
        </div>
      </div>
    );
  }

  const tipoGuardado = tipoActividad18d02(activity.standard_18d02);
  const tipoInicial = tipoGuardado?.valor ?? sugerirTipo18d02(activity);
  const agenda = parseAgenda(activity.agenda_json);
  const totalFilas = Math.min(MAX_FILAS_AGENDA, Math.max(FILAS_AGENDA_FORMATO, agenda.length + 2));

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
    }))
    .sort((a, b) => a.orden.localeCompare(b.orden, "es", { numeric: true }));

  const campo = "input";
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        title="Agenda y registros de asistencia"
        description={`${activity.title} · ${formatDate(activity.date)} — formatos de Estándares de Calidad del Distrito 18D02`}
        action={
          <Link href="/actividades" className="btn-secondary">
            ← Actividades
          </Link>
        }
      />

      {searchParams.guardado && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">Datos de la agenda guardados.</div>
      )}

      <form action={saveActivity18d02} className="card p-5 space-y-4">
        <input type="hidden" name="id" value={activity.id} />
        <h2 className="font-semibold text-slate-800">1. Datos de la actividad para los formatos</h2>
        <div>
          <label className="label" htmlFor="standard_18d02">¿A qué estándar aporta esta actividad?</label>
          <select id="standard_18d02" name="standard_18d02" defaultValue={tipoInicial} className="select">
            {TIPOS_ACTIVIDAD_18D02.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.estandar} {t.titulo}
              </option>
            ))}
          </select>
          {!tipoGuardado && (
            <p className="text-xs text-amber-700 mt-1">Propuesta según el eje de la actividad: revísela y guarde para habilitar las descargas.</p>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="start_time">Hora de inicio</label>
            <input id="start_time" type="time" name="start_time" defaultValue={activity.start_time || ""} className={campo} />
          </div>
          <div>
            <label className="label" htmlFor="place">Lugar</label>
            <input id="place" name="place" defaultValue={activity.place || ""} placeholder="Ej. Auditorio, aula de 10.º A" className={campo} />
          </div>
        </div>
        <p className="text-xs text-slate-500">
          El taller (temática), «dirigido a» y la fecha salen de la actividad: {activity.title}
          {activity.target_audience ? ` · ${activity.target_audience}` : ""}
          {activity.courses ? ` · ${activity.courses}` : ""}.
        </p>

        <div>
          <span className="label">Agenda de trabajo (solo para las agendas)</span>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="p-1 w-32">Tiempo</th>
                  <th className="p-1">Actividades</th>
                  <th className="p-1">Recursos</th>
                  <th className="p-1">Responsables</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: totalFilas }, (_, i) => (
                  <tr key={i}>
                    {(["tiempo", "actividades", "recursos", "responsables"] as const).map((k) => (
                      <td key={k} className="p-1 align-top">
                        <textarea
                          name={`ag_${i}_${k}`}
                          rows={k === "actividades" ? 2 : 1}
                          defaultValue={agenda[i]?.[k] || ""}
                          placeholder={k === "tiempo" ? "08h30 – 08h45" : ""}
                          aria-label={`Fila ${i + 1}: ${k}`}
                          className="textarea text-sm"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Las filas vacías no se guardan; el Word completa la tabla hasta las {FILAS_AGENDA_FORMATO} filas del formato. Para más filas, guarde y vuelva a abrir.
          </p>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn-primary">Guardar</button>
        </div>
      </form>

      <section className="card p-5 space-y-4">
        <h2 className="font-semibold text-slate-800">2. Descargar los formatos</h2>
        {!tipoGuardado ? (
          <p className="text-sm text-slate-600">Guarde primero el estándar de la actividad (paso 1).</p>
        ) : (
          <>
            {tipoGuardado.agenda ? (
              <a href={`/api/actividades/${activity.id}/formato-18d02?doc=agenda`} className="btn-secondary inline-flex">
                📄 Agenda ({tipoGuardado.estandar})
              </a>
            ) : (
              <p className="text-xs text-slate-500">El distrito no tiene formato de agenda para este estándar; use el registro de asistencia.</p>
            )}

            {tipoGuardado.registros.map((r) => (
              <form
                key={r.plantilla}
                method="get"
                action={`/api/actividades/${activity.id}/formato-18d02`}
                className="rounded-lg border border-slate-200 p-4 space-y-3"
              >
                <input type="hidden" name="doc" value={r.plantilla} />
                <div className="font-medium text-sm text-slate-800">{r.titulo}</div>
                {r.quienes === "docentes" ? (
                  <p className="text-xs text-slate-500">SADEX no tiene el listado de docentes: el registro sale con filas numeradas para que cada docente escriba y firme.</p>
                ) : grupos.length === 0 ? (
                  <p className="text-xs text-slate-500">No hay estudiantes activos registrados: el registro sale con filas en blanco.</p>
                ) : (
                  <details>
                    <summary className="cursor-pointer text-sm text-brand-700">
                      Precargar {r.quienes === "familias" ? "estudiantes y representantes" : "estudiantes"} de los cursos que asisten (opcional)
                    </summary>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-1 mt-2 max-h-64 overflow-y-auto text-sm">
                      {grupos.map((g) => (
                        <label key={g.clave} className="inline-flex items-center gap-2">
                          <input type="checkbox" name="grupos" value={g.clave} />
                          <span>
                            {g.etiqueta} <span className="text-xs text-slate-400">({g.n})</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </details>
                )}
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="label text-xs" htmlFor={`blancos-${r.plantilla}`}>Filas en blanco adicionales</label>
                    <input
                      id={`blancos-${r.plantilla}`}
                      type="number"
                      name="blancos"
                      min={0}
                      max={200}
                      placeholder={`${FILAS_REGISTRO_FORMATO} si no precarga`}
                      className="input w-44"
                    />
                  </div>
                  <button type="submit" className="btn-secondary">📄 Descargar registro</button>
                </div>
              </form>
            ))}
          </>
        )}
        <p className="text-xs text-slate-500">
          El registro de asistencia se imprime y lo firma cada asistente: es la evidencia que revisa el auditor. Guarde el escaneado junto a la actividad.
        </p>
      </section>

      {tipoGuardado && <GuiaArchivoFisico documento={tipoGuardado.guia} />}
    </div>
  );
}
