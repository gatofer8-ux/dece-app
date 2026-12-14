"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import { useToastOnChange } from "@/components/Toast";
import { removeFichaTemplateAction, setFichaModelAction, uploadFichaTemplateAction, type FormatState } from "./actions";

const initial: FormatState = { error: null, ok: null };

function Btn({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary text-xs disabled:opacity-60">
      {pending ? "Guardando..." : children}
    </button>
  );
}

/** Plantilla Word propia de la ficha del estudiante (formato de la institución). */
export default function FormatoFichaForm({
  templateName,
  markers,
  model,
}: {
  templateName: string | null;
  markers: { group: string; markers: string[] }[];
  model: "SISTEMA" | "REGISTRO_ACUMULATIVO" | "PLANTILLA";
}) {
  const [modelState, modelAction] = useFormState(setFichaModelAction, initial);
  useToastOnChange(modelState.error, "error");
  useToastOnChange(modelState.ok, "success");
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [state, action] = useFormState(uploadFichaTemplateAction, initial);
  useToastOnChange(state.error, "error");
  useToastOnChange(state.ok, "success");

  const remove = () => {
    if (!confirm("¿Quitar el formato propio de la ficha? Se volverá a usar la ficha del sistema.")) return;
    startTransition(async () => {
      await removeFichaTemplateAction();
      router.refresh();
    });
  };

  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-sm font-semibold">Ficha del estudiante</h2>
      <form action={modelAction} className="space-y-2 text-sm">
        <p className="text-xs text-slate-500">Formato con el que se ven, imprimen y descargan las fichas de los estudiantes:</p>
        {[
          { v: "SISTEMA", t: "Ficha personal del estudiante (SADEX)", d: "Una hoja, con el membrete del Ministerio." },
          {
            v: "REGISTRO_ACUMULATIVO",
            t: "Registro acumulativo general",
            d: "Ficha de datos informativos con grados cursados, estructura familiar, vivienda, anamnesis y croquis, con el membrete del Ministerio. Agrega sus campos al formulario del estudiante.",
          },
          ...(templateName ? [{ v: "PLANTILLA", t: `Plantilla Word propia (${templateName})`, d: "Solo en Word; la vista previa muestra la ficha del sistema." }] : []),
        ].map((o) => (
          <label key={o.v} className="flex items-start gap-2">
            <input type="radio" name="modelo" value={o.v} defaultChecked={model === o.v} className="mt-1" />
            <span>
              <span className="font-medium">{o.t}</span>
              <span className="block text-xs text-slate-500">{o.d}</span>
            </span>
          </label>
        ))}
        <Btn>Guardar formato</Btn>
      </form>
      <h3 className="text-sm font-semibold pt-2">Plantilla Word propia (opcional)</h3>
      <p className="text-xs text-slate-500">
        Si tu institución tiene su propia ficha o registro acumulativo, súbelo en Word con los marcadores de SADEX y el botón
        «Descargar en Word» de cada estudiante lo llenará con sus datos. Lo que SADEX no registra queda en blanco para
        completarlo a mano. El estándar de calidad (E.D1.C1.DE1) se agrega siempre: con{" "}
        <code>{"{{estandar_codigo}}"}</code> y <code>{"{{estandar_texto}}"}</code> eliges dónde, o va al inicio del documento.
      </p>
      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-300">Marcadores disponibles</summary>
        <ul className="mt-2 space-y-1 list-disc pl-5">
          {markers.map((g) => (
            <li key={g.group}>
              <span className="font-medium">{g.group}:</span>{" "}
              {g.markers.map((m, i) => (
                <span key={m}>
                  {i > 0 && ", "}
                  <code>{`{{${m}}}`}</code>
                </span>
              ))}
            </li>
          ))}
          <li>
            Para dejar puntos cuando no hay dato: <code>{"{{madre_cedula|………………}}"}</code>.
          </li>
        </ul>
      </details>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {templateName ? (
          <>
            <span className="text-emerald-700 dark:text-emerald-300 font-medium">✓ Formato activo: {templateName}</span>
            <a href="/api/institucion/formatos/ficha/plantilla" className="text-brand-700 underline">Descargar</a>
            <button type="button" onClick={remove} className="text-rose-600 underline">Quitar</button>
          </>
        ) : (
          <span className="text-slate-500">Se usa la ficha del sistema.</span>
        )}
      </div>
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input type="file" name="template" accept=".docx" required className="text-xs" />
        <Btn>⬆️ Subir formato</Btn>
      </form>
    </section>
  );
}
