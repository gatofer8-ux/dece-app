"use client";

import { useState, useTransition } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { useToastOnChange } from "@/components/Toast";
import { guardarMatrizConfigAction, marcarFilasMatrizAction, type MatrizActionState } from "./actions";

/** Copia la fila (separada por tabuladores) para pegarla en la matriz del Drive. */
export function CopiarFila({ texto, compacto = false }: { texto: string; compacto?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const area = document.createElement("textarea");
      area.value = texto;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };
  return (
    <button
      type="button"
      onClick={copiar}
      className={compacto ? "text-xs font-semibold text-indigo-700 hover:underline" : "btn-secondary text-xs"}
      title="Copia la fila para pegarla en la matriz: cada dato cae en su columna"
    >
      {copiado ? "✓ Copiada" : "📋 Copiar fila"}
    </button>
  );
}

export function MarcarRegistrada({ ids, registrada, etiqueta }: { ids: string[]; registrada: boolean; etiqueta?: string }) {
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pendiente || ids.length === 0}
      onClick={() =>
        iniciar(async () => {
          await marcarFilasMatrizAction(ids, registrada);
          router.refresh();
        })
      }
      className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline disabled:opacity-50"
    >
      {pendiente ? "…" : etiqueta || (registrada ? "Marcar como anotada" : "Desmarcar")}
    </button>
  );
}

function Guardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary text-xs px-4 py-2 disabled:opacity-60">
      {pending ? "Guardando..." : "Guardar"}
    </button>
  );
}

export function MatrizConfigForm({ activa, enlace }: { activa: boolean; enlace: string }) {
  const [state, formAction] = useFormState<MatrizActionState, FormData>(guardarMatrizConfigAction, { error: null });
  useToastOnChange(state.error, "error");
  useToastOnChange(state.savedMessage, "success");
  return (
    <form action={formAction} className="card p-4 space-y-3">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="activa" defaultChecked={activa} className="mt-1" />
        <span>
          <span className="font-semibold">La institución lleva una matriz de numeración propia</span>
          <span className="block text-xs text-slate-500">
            Al emitir un número, SADEX le recuerda al profesional anotarlo y le da la fila lista para copiar. SADEX no escribe en la matriz.
          </span>
        </span>
      </label>
      <label className="block text-sm">
        <span className="font-semibold">Enlace de la matriz (opcional)</span>
        <input
          type="url"
          name="enlace"
          defaultValue={enlace}
          placeholder="https://docs.google.com/spreadsheets/…"
          className="input mt-1 w-full"
        />
        <span className="block text-xs text-slate-500">Se muestra como «Abrir matriz» para pegar la fila.</span>
      </label>
      <Guardar />
    </form>
  );
}
