import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { saveHomeVisit } from "../actions";
import Link from "next/link";
import dynamic from "next/dynamic";
import SearchableStudentSelect from "@/components/SearchableStudentSelect";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { TIPOS_INTERVENCION, parseCompromisos, type GrupoCompromiso } from "@/lib/formatos18d02Proteccion";

const LocationPicker = dynamic(() => import("@/components/LocationPicker"), { ssr: false });

export default async function HomeVisitFormPage({ params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const isNew = params.id === "nueva";

  let visit: any = null;
  if (!isNew) {
    visit = db.prepare("SELECT * FROM home_visits WHERE id = ? AND institution_id = ?").get(params.id, institutionId);
    if (!visit) {
      return <div>Visita no encontrada.</div>;
    }
  }

  // Fetch students for the dropdown
  const formato18d02 = usaFormatos18d02(institutionId);
  const compromisos = parseCompromisos(visit?.commitments_json);
  const tipos: string[] = (() => {
    try {
      return JSON.parse(visit?.intervention_types || "[]");
    } catch {
      return [];
    }
  })();
  const hm = (min: number | null | undefined) =>
    min == null ? { h: "", m: "" } : { h: String(Math.floor(min / 60)), m: String(min % 60) };
  const traslado = hm(visit?.travel_minutes);
  const duracion = hm(visit?.duration_minutes);
  const campo = "w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500";
  const etiqueta = "block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1";
  const GRUPOS: { g: GrupoCompromiso; titulo: string }[] = [
    { g: "prof", titulo: "C. Compromisos del profesional DECE" },
    { g: "est", titulo: "D. Compromisos del o la estudiante" },
    { g: "rep", titulo: "E. Compromisos del o la representante legal" },
  ];
  const ACCIONES = [
    { k: "diag", done: "diag_done", summary: "diag_summary", label: "Diagnóstico situacional" },
    { k: "rep", done: "rep_interview_done", summary: "rep_interview_summary", label: "Entrevista a representante" },
    { k: "est", done: "student_interview_done", summary: "student_interview_summary", label: "Entrevista a estudiante" },
  ];

  const students = db.prepare(
    "SELECT id, full_name, course, parallel FROM students WHERE institution_id = ?"
  ).all(institutionId) as any[];

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader
        title={isNew ? "Programar Visita Domiciliaria" : "Detalles de Visita"}
        description="Completa los datos para registrar la visita al domicilio del estudiante."
      />

      <form action={saveHomeVisit} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs p-6 space-y-6">
        <input type="hidden" name="id" value={params.id} />

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Estudiante
            </label>
            {isNew ? (
              <SearchableStudentSelect students={students} defaultValue={visit?.student_id} />
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-sm font-medium">
                {students.find(s => s.id === visit.student_id)?.full_name || visit.student_id}
              </div>
            )}
            {!isNew && <input type="hidden" name="student_id" value={visit.student_id} />}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Fecha de Visita
              </label>
              <input
                type="datetime-local"
                name="visit_date"
                defaultValue={visit ? visit.visit_date.slice(0, 16) : ""}
                required
                className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Estado
              </label>
              <select
                name="status"
                defaultValue={visit?.status || "PROGRAMADA"}
                required
                className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500"
              >
                <option value="PROGRAMADA">Programada</option>
                <option value="REALIZADA">Realizada</option>
                <option value="SUSPENDIDA">Suspendida</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Dirección
            </label>
            <textarea
              name="address"
              defaultValue={visit?.address || ""}
              required
              rows={2}
              className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500"
              placeholder="Dirección exacta del domicilio..."
            />
          </div>

          <LocationPicker defaultLat={visit?.latitude} defaultLng={visit?.longitude} />

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Condiciones de Vivienda (opcional)
            </label>
            <textarea
              name="housing_conditions"
              defaultValue={visit?.housing_conditions || ""}
              rows={3}
              className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500"
              placeholder="Descripción de la infraestructura, servicios básicos, hacinamiento..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Dinámica Familiar (opcional)
            </label>
            <textarea
              name="family_dynamics"
              defaultValue={visit?.family_dynamics || ""}
              rows={3}
              className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500"
              placeholder="Observaciones sobre la interacción, rutinas, clima familiar..."
            />
          </div>
        </div>


        <fieldset className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5">
          <legend className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Ficha de acompañamiento psicosocial extramural
          </legend>
          <p className="text-xs text-slate-500">
            Campos de la ficha del Ministerio (E.D3.C1.DE12.). Lo que quede vacío sale en blanco en el Word para completarlo a mano.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <span className={etiqueta}>Tiempo de movilización</span>
              <div className="flex items-center gap-2 text-sm">
                <input type="number" min={0} name="travel_h" defaultValue={traslado.h} className={campo} aria-label="Horas de movilización" /> horas
                <input type="number" min={0} max={59} name="travel_m" defaultValue={traslado.m} className={campo} aria-label="Minutos de movilización" /> minutos
              </div>
            </div>
            <div>
              <span className={etiqueta}>Duración del acompañamiento</span>
              <div className="flex items-center gap-2 text-sm">
                <input type="number" min={0} name="duration_h" defaultValue={duracion.h} className={campo} aria-label="Horas de duración" /> horas
                <input type="number" min={0} max={59} name="duration_m" defaultValue={duracion.m} className={campo} aria-label="Minutos de duración" /> minutos
              </div>
            </div>
          </div>

          <div>
            <label className={etiqueta} htmlFor="professionals">Profesionales de la educación que realizan el acompañamiento</label>
            <textarea id="professionals" name="professionals" rows={2} defaultValue={visit?.professionals || ""} className={campo} placeholder="Un nombre por línea" />
          </div>
          <div>
            <label className={etiqueta} htmlFor="reason">Motivo del acompañamiento</label>
            <textarea id="reason" name="reason" rows={3} defaultValue={visit?.reason || ""} className={campo} />
          </div>

          <div className="space-y-3">
            <span className={etiqueta}>B. Acciones de la atención psicosocial</span>
            {ACCIONES.map((a) => (
              <div key={a.k} className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-start">
                <div>
                  <div className="text-sm font-medium">{a.label}</div>
                  <select name={a.done} defaultValue={visit?.[a.done] || ""} className={campo + " mt-1"} aria-label={`¿Se realizó: ${a.label}?`}>
                    <option value="">Sin registrar</option>
                    <option value="SI">Sí se realizó</option>
                    <option value="NO">No se realizó</option>
                  </select>
                </div>
                <textarea name={a.summary} rows={2} defaultValue={visit?.[a.summary] || ""} className={campo} placeholder="Resumen / observaciones" aria-label={`Resumen: ${a.label}`} />
              </div>
            ))}
          </div>

          <div>
            <span className={etiqueta}>Tipo de intervención realizada</span>
            <div className="flex flex-wrap gap-4 text-sm">
              {TIPOS_INTERVENCION.map((t) => (
                <label key={t.value} className="inline-flex items-center gap-2">
                  <input type="checkbox" name="intervention_types" value={t.value} defaultChecked={tipos.includes(t.value)} />
                  {t.label}
                </label>
              ))}
            </div>
          </div>

          {GRUPOS.map(({ g, titulo }) => (
            <div key={g} className="space-y-2">
              <span className={etiqueta}>{titulo}</span>
              {[1, 2, 3].map((n) => (
                <div key={n} className="grid grid-cols-1 md:grid-cols-[1fr_180px] gap-2">
                  <input name={`c_${g}_${n}`} defaultValue={compromisos[g][n - 1]?.compromiso || ""} className={campo} placeholder={`${n}. Compromiso`} aria-label={`${titulo}: compromiso ${n}`} />
                  <input name={`c_${g}_${n}_plazo`} defaultValue={compromisos[g][n - 1]?.plazo || ""} className={campo} placeholder="Fecha / plazo" aria-label={`${titulo}: plazo ${n}`} />
                </div>
              ))}
            </div>
          ))}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={etiqueta} htmlFor="observed_behaviors">Conductas observadas durante el acompañamiento</label>
              <textarea id="observed_behaviors" name="observed_behaviors" rows={3} defaultValue={visit?.observed_behaviors || ""} className={campo} />
            </div>
            <div>
              <label className={etiqueta} htmlFor="identified_alerts">Alertas identificadas durante el acompañamiento</label>
              <textarea id="identified_alerts" name="identified_alerts" rows={3} defaultValue={visit?.identified_alerts || ""} className={campo} />
            </div>
          </div>
          <div>
            <label className={etiqueta} htmlFor="observations">Observaciones</label>
            <textarea id="observations" name="observations" rows={3} defaultValue={visit?.observations || ""} className={campo} />
            <p className="text-xs text-slate-500 mt-1">En el Word, las condiciones de vivienda y la dinámica familiar se agregan aquí con su rótulo (el formato no tiene casilla propia).</p>
          </div>
        </fieldset>

        <GuiaArchivoFisico documento="acompanamiento_extramural" />

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          {!isNew && formato18d02 && (
            <a
              href={`/api/extramural/visitas/${params.id}/export-word`}
              className="btn-secondary mr-auto"
              title="Ficha para el Acompañamiento psicosocial extramural, formato del Distrito 18D02"
            >
              📄 Ficha extramural (Word)
            </a>
          )}
          <Link href="/extramural/visitas" className="btn-secondary">
            Cancelar
          </Link>
          <button type="submit" className="btn-primary">
            {isNew ? "Programar" : "Guardar Cambios"}
          </button>
        </div>
      </form>
    </div>
  );
}
