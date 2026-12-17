"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { useToastOnChange } from "@/components/Toast";
import { setSeguimientoFormatAction, type FormatState } from "./actions";

const initial: FormatState = { error: null, ok: null };

function Guardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary text-xs disabled:opacity-60">
      {pending ? "Guardando..." : "Guardar formato"}
    </button>
  );
}

/** Formato de la ficha de seguimiento de casos (vista de impresión y Word). */
export default function FormatoSeguimientoForm({ modelo, lema }: { modelo: "SISTEMA" | "INSTITUCIONAL"; lema: string }) {
  const [state, action] = useFormState(setSeguimientoFormatAction, initial);
  useToastOnChange(state.error, "error");
  useToastOnChange(state.ok, "success");
  const [elegido, setElegido] = useState(modelo);

  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-sm font-semibold">Ficha de seguimiento de casos</h2>
      <form action={action} className="space-y-2 text-sm">
        <p className="text-xs text-slate-500">Formato con el que se imprime y descarga el seguimiento de la atención psicosocial de cada caso:</p>
        {[
          {
            v: "SISTEMA" as const,
            t: "Seguimiento de la atención psicosocial (SADEX)",
            d: "Hoja horizontal con la tabla de acciones, profesional y fecha. En el distrito 18D02 se usa su registro de sesión.",
          },
          {
            v: "INSTITUCIONAL" as const,
            t: "Ficha de seguimiento de caso de la institución",
            d: "Hoja vertical con datos informativos del estudiante y su representante, profesional DECE que lleva el caso y registro de seguimiento con el tipo de intervención marcado (individual, familiar, grupal, crisis u otras).",
          },
        ].map((o) => (
          <label key={o.v} className="flex items-start gap-2">
            <input type="radio" name="modelo" value={o.v} checked={elegido === o.v} onChange={() => setElegido(o.v)} className="mt-1" />
            <span>
              <span className="font-medium">{o.t}</span>
              <span className="block text-xs text-slate-500">{o.d}</span>
            </span>
          </label>
        ))}
        {elegido === "INSTITUCIONAL" && (
          <label className="block text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">Lema de la institución (opcional, va debajo del nombre)</span>
            <input name="lema" defaultValue={lema} maxLength={200} className="input mt-1 w-full text-sm" />
          </label>
        )}
        {elegido !== "INSTITUCIONAL" && <input type="hidden" name="lema" value={lema} />}
        <Guardar />
      </form>
    </section>
  );
}
