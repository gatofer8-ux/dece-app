"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  marcarFilasMatrizAction,
  pendientesMatrizAction,
  type PendienteMatriz,
} from "@/app/(app)/institucion/numeracion/actions";
import { CopiarFila } from "@/app/(app)/institucion/numeracion/MatrizClient";

/**
 * Recordatorio para anotar en la matriz de numeración de la institución los números que el
 * profesional acaba de emitir en SADEX. Solo aparece si la institución activó la matriz.
 */
export default function MatrizNumeracionAviso() {
  const pathname = usePathname();
  const [datos, setDatos] = useState<{ enlace: string; total: number; filas: PendienteMatriz[] } | null>(null);
  const [pendiente, iniciar] = useTransition();

  const cargar = useCallback(() => {
    pendientesMatrizAction()
      .then((r) => setDatos(r.activa && r.total > 0 ? r : null))
      .catch(() => setDatos(null));
  }, []);

  useEffect(() => {
    cargar();
  }, [pathname, cargar]);

  if (!datos || pathname?.startsWith("/institucion/numeracion")) return null;

  const marcar = (id: string) =>
    iniciar(async () => {
      await marcarFilasMatrizAction([id], true);
      cargar();
    });

  return (
    <div className="no-print border-b border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900 px-4 md:px-6 py-2 text-xs text-amber-900 dark:text-amber-100">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">
          📒 {datos.total === 1 ? "Anota este número en la matriz de numeración:" : `Tienes ${datos.total} números por anotar en la matriz de numeración:`}
        </span>
        {datos.enlace && (
          <a href={datos.enlace} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            Abrir matriz ↗
          </a>
        )}
        <Link href="/institucion/numeracion" className="underline">
          Ver registro
        </Link>
      </div>
      <ul className="mt-1 space-y-1">
        {datos.filas.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono">{f.codigo}</span>
            <span className="text-amber-800/80 dark:text-amber-200/80">{f.detalle}</span>
            <CopiarFila texto={f.texto} compacto />
            <button
              type="button"
              disabled={pendiente}
              onClick={() => marcar(f.id)}
              className="font-semibold text-slate-700 dark:text-slate-200 hover:underline disabled:opacity-50"
            >
              Ya la anoté
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
