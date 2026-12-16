import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import {
  FUNCIONES_SUGERIDAS,
  JORNADA_PRESENCIAL,
  LUGARES_HORAS,
  MAX_ACCIONES_DIA,
  MAX_ANEXOS_DIA,
  fechaLarga,
  minutosDeFranja,
  mesLargo,
  nombreDia,
  parseDiasHoras,
  semanasDelMes,
  type HorasComplementariasRow,
} from "@/lib/formatos18d02HorasComplementarias";
import { guardarHorasComplementarias, eliminarHorasComplementarias } from "../actions";

export default async function HorasComplementariasDetallePage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { guardado?: string; existente?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) redirect("/horas-complementarias");
  const plan = db
    .prepare(
      `SELECT h.*, u.name AS user_name FROM dece_complementary_hours h LEFT JOIN users u ON u.id = h.user_id
       WHERE h.id = ? AND h.institution_id = ?`
    )
    .get(params.id, institutionId) as (HorasComplementariasRow & { user_name: string | null }) | undefined;
  if (!plan) notFound();
  if (session.user.role !== "ADMIN" && plan.user_id !== session.user.id) redirect("/horas-complementarias");

  const dias = new Map(parseDiasHoras(plan.days_json).map((d) => [d.fecha, d]));
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" });
  let indice = 0;
  const campo = (name: string, etiqueta: string, valor: string | null | undefined, extra: { placeholder?: string; list?: string; className?: string } = {}) => (
    <div className={extra.className}>
      <label className="label" htmlFor={name}>{etiqueta}</label>
      <input id={name} name={name} defaultValue={valor || ""} placeholder={extra.placeholder} list={extra.list} className="input" />
    </div>
  );

  return (
    <div className="max-w-6xl space-y-5">
      <PageHeader
        title={`Horas complementarias · ${mesLargo(plan.month)}`}
        description={plan.user_name || undefined}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/horas-complementarias" className="btn-secondary">← Volver</Link>
            <a href={`/api/horas-complementarias/${plan.id}/export`} className="btn-primary">📊 Descargar Excel del distrito</a>
          </div>
        }
      />
      {searchParams.guardado && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">Planificación guardada.</div>}
      {searchParams.existente && <div className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm text-sky-900">Ya existía una planificación de este profesional para ese mes: se abrió para editarla.</div>}

      <form action={guardarHorasComplementarias} className="space-y-5">
        <input type="hidden" name="id" value={plan.id} />
        <datalist id="funciones-dece">
          {FUNCIONES_SUGERIDAS.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>

        <section className="card p-5 space-y-3">
          <h2 className="font-semibold text-slate-800">Jornada habitual</h2>
          <p className="text-xs text-slate-500">Se usa en los días donde no escriba otra hora. Escríbala como en el formato: «7H00», «15H30», «13H30 - 15H30».</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {campo("default_entry", "Hora de ingreso", plan.default_entry)}
            {campo("default_exit", "Hora de salida", plan.default_exit)}
            {campo("default_complementary", "Horas complementarias", plan.default_complementary)}
          </div>
        </section>

        {semanasDelMes(plan.month).map((semana, s) => (
          <section key={s} className="card p-5 space-y-4">
            <h2 className="font-semibold text-slate-800">Semana {s + 1}</h2>
            {semana.map((fecha) => {
              const i = indice++;
              const d = dias.get(fecha);
              const p = `d${i}_`;
              const acciones = d?.acciones || [];
              const resumen = d?.presencial ? "Jornada presencial" : acciones.length ? acciones.map((a) => a.accion || a.funcion).filter(Boolean).join(" · ") : "Sin planificar";
              const conCumplimiento = Boolean(d?.tiempo || d?.observacion || d?.anexos?.length);
              const minutos = minutosDeFranja(d?.complementaria || plan.default_complementary);
              const anexos = d?.anexos || [];
              return (
                <details key={fecha} open={Boolean(d)} className="rounded-lg border border-slate-200 p-3 [&[open]>summary]:mb-3">
                  <summary className="cursor-pointer select-none text-sm">
                    <span className="font-semibold text-slate-700">{nombreDia(fecha)} · {fechaLarga(fecha)}</span>
                    <span className="ml-2 text-xs text-slate-500">{resumen.slice(0, 90)}</span>
                    {conCumplimiento && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">cumplimiento registrado</span>}
                  </summary>
                  <div className="space-y-3">
                  <input type="hidden" name={`${p}fecha`} value={fecha} />
                  <div className="grid gap-3 sm:grid-cols-4">
                    {campo(`${p}ingreso`, "Ingreso", d?.ingreso, { placeholder: plan.default_entry || "" })}
                    {campo(`${p}salida`, "Salida", d?.salida, { placeholder: plan.default_exit || "" })}
                    {campo(`${p}comp`, "Horas complementarias", d?.complementaria, { placeholder: plan.default_complementary || "" })}
                    <div>
                      <label className="label" htmlFor={`${p}lugar`}>Lugar</label>
                      <select id={`${p}lugar`} name={`${p}lugar`} defaultValue={d?.lugar || ""} className="input">
                        <option value="">—</option>
                        {LUGARES_HORAS.map((l) => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <label className="flex items-start gap-2 text-sm text-slate-700">
                    <input type="checkbox" name={`${p}presencial`} value="1" defaultChecked={Boolean(d?.presencial)} className="mt-1" />
                    <span>
                      Solo jornada presencial (sin horas complementarias). En el Excel se escribe como en el ejemplo del formato: «{JORNADA_PRESENCIAL.accion}», verificable «{JORNADA_PRESENCIAL.verificable}».
                    </span>
                  </label>
                  <div className="space-y-2">
                    {Array.from({ length: MAX_ACCIONES_DIA }, (_, j) => {
                      const a = acciones[j];
                      return (
                        <div key={j} className="grid gap-2 sm:grid-cols-3">
                          {campo(`${p}a${j}_funcion`, `Función del Modelo DECE${j ? ` (${j + 1})` : ""}`, a?.funcion, { list: "funciones-dece" })}
                          {campo(`${p}a${j}_accion`, `Acción a realizar${j ? ` (${j + 1})` : ""}`, a?.accion)}
                          {campo(`${p}a${j}_verificable`, `Verificable${j ? ` (${j + 1})` : ""}`, a?.verificable)}
                        </div>
                      );
                    })}
                  </div>
                  <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-slate-600">Cumplimiento: informe de verificables (llénelo después de ejecutar el día)</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {campo(`${p}almuerzo`, "Hora de almuerzo", d?.almuerzo, { placeholder: "p. ej. 13H00 - 13H30" })}
                      <div>
                        <label className="label" htmlFor={`${p}tiempo`}>Tiempo de ejecución (minutos)</label>
                        <input
                          id={`${p}tiempo`}
                          name={`${p}tiempo`}
                          defaultValue={d?.tiempo || ""}
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          placeholder={minutos ? `planificado: ${minutos}` : ""}
                          className="input"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor={`${p}obs`}>Observaciones del cumplimiento de verificables</label>
                      <textarea id={`${p}obs`} name={`${p}obs`} defaultValue={d?.observacion || ""} rows={2} className="input" placeholder="Dónde reposan los verificables o qué se hizo si no se cumplió lo planificado." />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {Array.from({ length: MAX_ANEXOS_DIA }, (_, j) => (
                        <div key={j}>{campo(`${p}anexo${j}`, `Anexo ${j + 1} (descripción)`, anexos[j], { placeholder: j ? "" : "p. ej. Oficio entregado al distrito" })}</div>
                      ))}
                    </div>
                  </div>
                  </div>
                </details>
              );
            })}
          </section>
        ))}

        <section className="card p-5 space-y-3">
          <h2 className="font-semibold text-slate-800">Firmas del formato</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              {campo("reviewed_by_name", "Revisado por (nombre)", plan.reviewed_by_name)}
              {campo("reviewed_by_role", "Cargo", plan.reviewed_by_role)}
            </div>
            <div className="space-y-2">
              {campo("approved_by_name", "Aprobado por (nombre)", plan.approved_by_name)}
              {campo("approved_by_role", "Cargo", plan.approved_by_role)}
            </div>
            <div className="space-y-2">
              {campo("received_by_name", "Recibido por (nombre)", plan.received_by_name)}
              {campo("received_by_role", "Cargo", plan.received_by_role)}
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button type="submit" className="btn-primary">Guardar planificación</button>
        </div>
      </form>

      <section className="card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">Informe de verificables (Word del distrito)</h2>
        <p className="text-xs text-slate-500">
          Reporta lo ejecutado: toma las acciones planificadas de cada día y lo registrado en «Cumplimiento» (tiempo, observaciones y anexos). Guarde la planificación antes de descargar.
        </p>
        <form action={`/api/horas-complementarias/${plan.id}/verificables`} method="get" className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="semana">Período</label>
            <select id="semana" name="semana" defaultValue="" className="input">
              <option value="">Mes completo</option>
              {semanasDelMes(plan.month).map((sem, i) => (
                <option key={i} value={i + 1}>
                  Semana {i + 1} ({sem[0].slice(8)} al {sem[sem.length - 1].slice(8)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="entrega">Fecha de entrega</label>
            <input id="entrega" name="entrega" type="date" defaultValue={hoy} className="input" />
          </div>
          <button type="submit" className="btn-primary">📄 Descargar informe de verificables</button>
        </form>
      </section>

      <GuiaArchivoFisico documento="horas_complementarias" />
      <GuiaArchivoFisico documento="verificables_horas" />

      <details className="card p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-red-700">Eliminar esta planificación</summary>
        <form action={eliminarHorasComplementarias} className="mt-3 flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={plan.id} />
          <span className="text-slate-600">Se borra la planificación de {mesLargo(plan.month)}; no se puede deshacer.</span>
          <button type="submit" className="rounded-md bg-red-600 px-3 py-1.5 text-white hover:bg-red-700">Eliminar</button>
        </form>
      </details>
    </div>
  );
}
