"use client";

import { useFormState, useFormStatus } from "react-dom";
import { useToastOnChange } from "@/components/Toast";
import { setDerivacionInstitucionalAction, type FormatState } from "./actions";

const initial: FormatState = { error: null, ok: null };

function Guardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary text-xs disabled:opacity-60">
      {pending ? "Guardando..." : "Guardar"}
    </button>
  );
}

/** Activa la ficha de derivación con el formato de la institución. */
export default function FormatoDerivacionForm({ activo }: { activo: boolean }) {
  const [state, action] = useFormState(setDerivacionInstitucionalAction, initial);
  useToastOnChange(state.error, "error");
  useToastOnChange(state.ok, "success");
  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-sm font-semibold">Ficha de derivación</h2>
      <form action={action} className="space-y-2 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" name="activo" defaultChecked={activo} className="mt-1" />
          <span>
            <span className="font-medium">Usar la ficha de derivación de la institución</span>
            <span className="block text-xs text-slate-500">
              Hoja vertical con membrete institucional: número de informe y tipo de derivación, datos institucionales, casillas de derivación
              interna y externa, datos personales del estudiante, motivo de referencia (situación actual, antecedentes, acciones desarrolladas,
              tipo de atención y observaciones) y firmas «elaborada, autorizada y recibida por». Se usa en la vista de impresión y en la descarga
              Word; el formulario de la derivación no cambia. Si no se marca, se usa la ficha general.
            </span>
          </span>
        </label>
        <Guardar />
      </form>
    </section>
  );
}
