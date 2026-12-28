"use client";

import { useState, useTransition } from "react";
import { sincronizarMatriz, cambiarBloqueoMatriz, type Resultado } from "./actions";

export default function AccionesMatriz({ matrixId, bloqueada, ultimaSync }: { matrixId: string; bloqueada: boolean; ultimaSync: string | null }) {
  const [msg, setMsg] = useState<Resultado>({});
  const [pendiente, start] = useTransition();
  const run = (fn: () => Promise<Resultado>) => start(async () => setMsg(await fn()));

  return (
    <div className="card p-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pendiente || bloqueada} onClick={() => run(() => sincronizarMatriz(matrixId))} className="btn-primary text-sm disabled:opacity-60">
          ↻ Actualizar desde expedientes
        </button>
        <a href={`/api/reportes/matriz-casos/export?matrix=${matrixId}`} className="btn-secondary text-sm">
          ⬇ Descargar Excel
        </a>
        <a href="/oficios/nueva?desde=matriz-casos" className="btn-secondary text-sm">
          📄 Generar oficio para la autoridad
        </a>
        <button
          type="button"
          disabled={pendiente}
          onClick={() => {
            if (bloqueada || confirm("¿Bloquear la matriz? No se podrá editar ni actualizar (ni desde SADEX ni desde los enlaces) hasta desbloquearla. La descarga sigue disponible."))
              run(() => cambiarBloqueoMatriz(matrixId, !bloqueada));
          }}
          className="btn-secondary text-sm"
        >
          {bloqueada ? "🔓 Desbloquear matriz" : "🔒 Bloquear matriz"}
        </button>
      </div>
      <p className="text-xs text-slate-500">
        {bloqueada ? "Matriz bloqueada: solo lectura y descarga. " : ""}
        «Actualizar» llena las filas con los expedientes vigentes en el año lectivo y no cambia las filas bloqueadas ni la clasificación que ya ajustó.
        {ultimaSync ? ` Última actualización: ${ultimaSync.replace("T", " ").slice(0, 16)} (UTC).` : " Aún no se ha actualizado desde los expedientes."}
      </p>
      {(msg.ok || msg.error) && <p className={`text-sm ${msg.error ? "text-red-700" : "text-emerald-700"}`}>{msg.error || msg.ok}</p>}
    </div>
  );
}
