import Link from "next/link";
import VoiceDictationButton from "@/components/VoiceDictationButton";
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
  reason: string;
}

const OPCIONES: { value: DecisionConsentimiento; label: string; ayuda: string }[] = [
  { value: "PENDIENTE", label: "Lo marca el representante al firmar", ayuda: "El Word sale con AUTORIZO ( ) NO AUTORIZO ( ) en blanco." },
  { value: "AUTORIZO", label: "AUTORIZO", ayuda: "El representante ya autorizó la atención." },
  { value: "NO_AUTORIZO", label: "NO AUTORIZO", ayuda: "El representante no autorizó la atención." },
];

export default function ConsentimientoForm({
  valores,
  profesional,
  action,
  cancelHref,
}: {
  valores: ConsentimientoValores;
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
      </div>

      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-600 dark:text-slate-300">
        <span className="font-medium">Profesional del DECE que brindará la atención:</span> {profesional.nombre || "—"}
        {" · "}Cédula: {profesional.cedula || "sin registrar (se deja en blanco)"}. Salen de tu perfil de usuario.
      </div>

      <div className="flex items-center gap-3">
        <Link href={cancelHref} className="btn-secondary">Cancelar</Link>
        <button type="submit" className="btn-primary">Guardar consentimiento</button>
      </div>
    </form>
  );
}
