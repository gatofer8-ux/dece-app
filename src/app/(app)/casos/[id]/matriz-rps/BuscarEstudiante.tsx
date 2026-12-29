"use client";

import { useEffect, useState } from "react";
import type { EstudianteRps } from "@/lib/matrizRpsEis";
import { buscarEstudianteParaMatriz } from "./actions";

/** Buscador opcional: al elegir, llena las celdas del bloque con la ficha del estudiante. */
export default function BuscarEstudiante({ caseId, persona, onElegir }: { caseId: string; persona: string; onElegir: (e: EstudianteRps) => void }) {
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<EstudianteRps[] | null>(null);
  const [estado, setEstado] = useState("");
  const buscable = texto.replace(/\s/g, "").length >= 3;

  useEffect(() => {
    setLista(null);
    if (!buscable) return;
    let vigente = true;
    const t = setTimeout(async () => {
      try {
        const r = await buscarEstudianteParaMatriz(caseId, texto);
        if (vigente) setLista(r);
      } catch {
        if (vigente) setEstado("No se pudo buscar. Revisa tu conexión e inténtalo de nuevo.");
      }
    }, 300);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [texto, buscable, caseId]);

  return (
    <div className="px-3 py-2 border-b border-[#94a3b8] text-xs text-[#0f172a]">
      <label htmlFor="rps-buscar" className="font-semibold">¿{persona} es estudiante de esta institución?</label>
      <input
        id="rps-buscar"
        type="search"
        autoComplete="off"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setEstado("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault(); // no enviar la matriz al buscar
        }}
        placeholder="Busca por nombre o cédula (al menos 3 letras) y se llenan sus datos"
        className="mt-1 block w-full rounded border border-[#94a3b8] bg-[#ffffff] [color-scheme:light] px-2 py-2 text-xs text-[#0f172a] outline-none focus:ring-2 focus:ring-brand-500"
      />
      {buscable && !estado && (
        <div className="mt-1 rounded border border-[#94a3b8] divide-y divide-[#e2e8f0]">
          {lista === null && <p className="px-2 py-2 text-[#334155]">Buscando...</p>}
          {lista?.length === 0 && <p className="px-2 py-2 text-[#334155]">No hay estudiantes activos con ese nombre o cédula. Puedes escribir los datos a mano.</p>}
          {lista?.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => {
                onElegir(e);
                setTexto("");
                setEstado(`✓ Se llenaron los datos de ${e.nombre}. Revísalos antes de guardar.`);
              }}
              className="block w-full px-2 py-2 text-left hover:bg-[#e2e8f0] focus:bg-[#e2e8f0] outline-none"
            >
              <span className="font-medium">{e.nombre}</span> <span className="text-[#334155]">{e.curso}</span>
            </button>
          ))}
        </div>
      )}
      <p role="status" className="mt-1 text-[#334155] empty:hidden">{estado}</p>
    </div>
  );
}
