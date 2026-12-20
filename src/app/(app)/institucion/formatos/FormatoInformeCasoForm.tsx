"use client";

import { useFormState, useFormStatus } from "react-dom";
import { useToastOnChange } from "@/components/Toast";
import { setInformeCasoActivoAction, type FormatState } from "./actions";

const initial: FormatState = { error: null, ok: null };

function Guardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary text-xs disabled:opacity-60">
      {pending ? "Guardando..." : "Guardar"}
    </button>
  );
}

/** Activa el «Informe de caso» al docente tutor con su acta de socialización. */
export default function FormatoInformeCasoForm({ activo }: { activo: boolean }) {
  const [state, action] = useFormState(setInformeCasoActivoAction, initial);
  useToastOnChange(state.error, "error");
  useToastOnChange(state.ok, "success");
  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-sm font-semibold">Informe de caso al docente tutor</h2>
      <form action={action} className="space-y-2 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" name="activo" defaultChecked={activo} className="mt-1" />
          <span>
            <span className="font-medium">Usar el informe de caso para el docente tutor</span>
            <span className="block text-xs text-slate-500">
              Informe a los docentes del curso en casos de vulnerabilidad, antes de solicitar al tutor una junta extraordinaria: datos de la
              estudiante, síntesis de la información, conclusiones, recomendaciones, firmas de responsabilidad y acta de socialización que
              firman los docentes. Se agrega a cada caso, con numeración propia (sigla IC por defecto).
            </span>
          </span>
        </label>
        <Guardar />
      </form>
    </section>
  );
}
