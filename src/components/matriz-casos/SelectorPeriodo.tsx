"use client";

import { usePathname, useRouter } from "next/navigation";
import { etiquetaMes } from "@/lib/matrizCasosAtendidos";

/** Periodo de la matriz: todo el año lectivo o los casos gestionados en un mes. */
export default function SelectorPeriodo({ meses, mes }: { meses: string[]; mes: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-medium text-slate-700">Periodo:</span>
      <select
        className="input w-auto"
        value={mes || ""}
        onChange={(e) => router.push(e.target.value ? `${pathname}?mes=${e.target.value}` : pathname)}
      >
        <option value="">Todo el año lectivo</option>
        {meses.map((m) => (
          <option key={m} value={m}>
            {etiquetaMes(m).replace(/^./, (c) => c.toUpperCase())}
          </option>
        ))}
      </select>
    </label>
  );
}
