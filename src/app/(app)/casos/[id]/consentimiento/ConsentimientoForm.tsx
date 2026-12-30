import Link from "next/link";
import VoiceDictationButton from "@/components/VoiceDictationButton";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import type { DecisionConsentimiento } from "@/lib/consentimientoPsicosocial";

export interface ConsentimientoValores {
  consent_date: string;
  student_name: string;
  course: string;
  jornada: string;
  representative_name: string;
  representative_document: string;
  representative_phone: string;
  decision: DecisionConsentimiento;
  /** Formato 18D02: autorización de círculos restaurativos y de uso de material fotográfico/grabado. */
  decision_circulos?: DecisionConsentimiento;
  decision_imagen?: DecisionConsentimiento;
  reason: string;
}

/** Las tres autorizaciones del formato de Estándares de Calidad del Distrito 18D02, en su orden. */
const AUTORIZACIONES_18D02: { name: "decision" | "decision_circulos" | "decision_imagen"; titulo: string; texto: string }[] = [
  { name: "decision", titulo: "1. Atención psicosocial", texto: "Que el/la estudiante cuente con el servicio de atención psicosocial del DECE." },
  { name: "decision_circulos", titulo: "2. Círculos restaurativos", texto: "Aplicación de círculos restaurativos como herramienta preventiva y restaurativa a lo largo del año lectivo." },
  { name: "decision_imagen", titulo: "3. Material fotográfico y grabado", texto: "Uso del material fotográfico y grabado de actividades de promoción y prevención, sin dañar la imagen ni la dignidad del/la menor." },
];
const OPCIONES_CORTAS: { value: DecisionConsentimiento; label: string }[] = [
  { value: "PENDIENTE", label: "Lo marca al firmar" },
  { value: "AUTORIZO", label: "AUTORIZO" },
  { value: "NO_AUTORIZO", label: "NO AUTORIZO" },
];

const AYUDA_NO_AUTORIZO =
  "Debe firmar el acta de compromiso e informar cada mes del acompañamiento psicológico externo. Si no lo hace, se elabora el reporte de hecho de violencia y se activa la ruta por negligencia (Art. 21, Acuerdo MINEDEC-MINEDEC-2026-00044-A).";

const OPCIONES: { value: DecisionConsentimiento; label: string; ayuda: string }[] = [
  { value: "PENDIENTE", label: "Lo marca el representante al firmar", ayuda: "El Word sale con AUTORIZO ( ) NO AUTORIZO ( ) en blanco." },
  { value: "AUTORIZO", label: "AUTORIZO", ayuda: "El representante ya autorizó la atención." },
  { value: "NO_AUTORIZO", label: "NO AUTORIZO", ayuda: AYUDA_NO_AUTORIZO },
];

export default function ConsentimientoForm({
  valores,
  profesional,
  action,
  cancelHref,
  formato18d02 = false,
}: {
  valores: ConsentimientoValores;
  /** La institución es del distrito 18D02: formato con tres autorizaciones y sin "en razón de que". */
  formato18d02?: boolean;
  profesional: { nombre: string; cedula: string };
  action: (fd: FormData) => Promise<void>;
  cancelHref: string;
}) {
  return (
    <form action={action} className="card p-6 space-y-6 max-w-3xl">
      <div>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Datos informativos generales</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="label text-xs" htmlFor="student_name">Nombre del/la estudiante</label>
            <input id="student_name" name="student_name" defaultValue={valores.student_name} className="input" maxLength={200} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="course">Curso y paralelo</label>
            <input id="course" name="course" defaultValue={valores.course} className="input" maxLength={200} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="jornada">Jornada</label>
            <input id="jornada" name="jornada" defaultValue={valores.jornada} className="input" maxLength={40} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="representative_phone">Teléfono de representante</label>
            <input id="representative_phone" name="representative_phone" defaultValue={valores.representative_phone} className="input" maxLength={40} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="consent_date">Fecha</label>
            <input id="consent_date" type="date" name="consent_date" defaultValue={valores.consent_date} className="input" />
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Consentimiento informado</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label text-xs" htmlFor="representative_name">Padre/madre/representante legal</label>
            <input id="representative_name" name="representative_name" defaultValue={valores.representative_name} className="input" maxLength={200} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="representative_document">Número de cédula del representante</label>
            <input id="representative_document" name="representative_document" defaultValue={valores.representative_document} className="input" maxLength={30} />
          </div>
        </div>
        {formato18d02 ? (
          <div className="mt-4 space-y-3">
            <p className="text-[11px] text-slate-500">
              Formato del Distrito 18D02: el representante marca AUTORIZO o NO AUTORIZO en cada punto. Si aún no firma, deja
              «Lo marca al firmar» y el Word sale con los paréntesis en blanco.
            </p>
            {AUTORIZACIONES_18D02.map((a) => (
              <fieldset key={a.name} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-200">{a.titulo}</legend>
                <p className="text-[11px] text-slate-500 mb-2">{a.texto}</p>
                <div className="flex flex-wrap gap-4">
                  {OPCIONES_CORTAS.map((o) => (
                    <label key={o.value} className="flex items-center gap-1.5 text-sm">
                      <input type="radio" name={a.name} value={o.value} defaultChecked={(valores[a.name] ?? "PENDIENTE") === o.value} />
                      {o.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <p className="text-[11px] text-slate-500"><strong>Si NO AUTORIZA la atención psicosocial:</strong> {AYUDA_NO_AUTORIZO}</p>
            <input type="hidden" name="reason" value={valores.reason} />
          </div>
        ) : (
        <>
        <fieldset className="mt-4 space-y-2">
          <legend className="label text-xs">¿Autoriza la atención psicosocial?</legend>
          {OPCIONES.map((o) => (
            <label key={o.value} className="flex items-start gap-2 text-sm">
              <input type="radio" name="decision" value={o.value} defaultChecked={valores.decision === o.value} className="mt-1" />
              <span>
                <span className="font-medium">{o.label}</span>
                <span className="block text-[11px] text-slate-500">{o.ayuda}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <label className="label text-xs" htmlFor="consent-reason">En razón de que… (opcional)</label>
            <VoiceDictationButton targetId="consent-reason" compact />
          </div>
          <textarea
            id="consent-reason"
            name="reason"
            rows={3}
            maxLength={1500}
            defaultValue={valores.reason}
            className="textarea"
            placeholder="Si lo dejas vacío, el Word sale con la línea para que el representante lo escriba a mano."
          />
        </div>
        </>
        )}
      </div>

      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-600 dark:text-slate-300">
        <span className="font-medium">Profesional del DECE que brindará la atención:</span> {profesional.nombre || "—"}
        {" · "}Cédula: {profesional.cedula || "sin registrar (se deja en blanco)"}. Salen de tu perfil de usuario.
      </div>

      <GuiaArchivoFisico documento="consentimiento_psicosocial" />

      <div className="flex items-center gap-3">
        <Link href={cancelHref} className="btn-secondary">Cancelar</Link>
        <button type="submit" className="btn-primary">Guardar consentimiento</button>
      </div>
    </form>
  );
}
