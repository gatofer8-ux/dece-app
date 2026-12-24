"use client";

import { useRef, useState } from "react";
import type { CarePlanAction } from "@/lib/carePlan";
import { generarAccionesPlanAtencion } from "./plan-ia-actions";

const vacia = (profesional = ""): CarePlanAction => ({ accion: "", profesional, tiempo: "", observaciones: "" });
const tieneContenido = (a: CarePlanAction) => !!(a.accion.trim() || a.observaciones.trim());

/**
 * Tabla «Acciones para implementar» del plan de atención, con «Generar acciones con IA».
 * Lee del formulario el diagnóstico, los tipos de intervención y la fecha del plan.
 */
export default function AccionesPlanEditor({
  caseId,
  inicial,
  profesionalPorDefecto = "",
}: {
  caseId: string;
  inicial?: CarePlanAction[];
  profesionalPorDefecto?: string;
}) {
  const [acciones, setAcciones] = useState<CarePlanAction[]>(
    inicial && inicial.length > 0 ? inicial : [vacia(profesionalPorDefecto), vacia(profesionalPorDefecto), vacia(profesionalPorDefecto)]
  );
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const raiz = useRef<HTMLDivElement>(null);

  const cambiar = (i: number, campo: keyof CarePlanAction, valor: string) =>
    setAcciones((prev) => prev.map((a, j) => (j === i ? { ...a, [campo]: valor } : a)));

  const generar = async () => {
    const form = raiz.current?.closest("form");
    if (!form) return;
    const datos = new FormData(form);
    const diagnostico = String(datos.get("diagnosis_summary") || "").trim();
    if (!diagnostico) {
      setError("Escriba primero el «Resumen del diagnóstico situacional»: las acciones se construyen a partir de las necesidades que describe.");
      return;
    }
    if (acciones.some(tieneContenido) && !window.confirm("Se reemplazarán las acciones escritas por las que proponga la IA. ¿Continuar?")) return;
    setGenerando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await generarAccionesPlanAtencion({
        caseId,
        diagnostico,
        tiposIntervencion: datos.getAll("intervention_types").map(String),
        fechaPlan: String(datos.get("plan_date") || ""),
      });
      if (res.error || !res.acciones) setError(res.error || "No se pudieron generar las acciones.");
      else {
        setAcciones(res.acciones);
        setAviso(`Se propusieron ${res.acciones.length} acciones. Revíselas y ajústelas antes de guardar.${res.aviso ? ` ${res.aviso}` : ""}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ocurrió un error al consultar la IA.");
    } finally {
      setGenerando(false);
    }
  };

  return (
    <div ref={raiz}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 className="text-xs font-semibold text-slate-500 uppercase">Acciones para implementar</h3>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={generar}
            disabled={generando}
            className="text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-2.5 py-1 rounded disabled:opacity-60"
            title="Propone acciones a partir del diagnóstico situacional y de lo registrado en el expediente"
          >
            {generando ? "Generando acciones…" : "✨ Generar acciones con IA"}
          </button>
          <button type="button" onClick={() => setAcciones((p) => [...p, vacia(profesionalPorDefecto)])} className="text-xs text-brand-700 hover:underline">
            + Agregar acción
          </button>
        </div>
      </div>
      {error && <p className="mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {aviso && <p className="mb-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{aviso}</p>}
      <div className="space-y-3">
        {acciones.map((a, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-4 gap-2 border border-slate-200 rounded-lg p-3 relative">
            {acciones.length > 1 && (
              <button
                type="button"
                onClick={() => setAcciones((p) => p.filter((_, j) => j !== i))}
                className="absolute -top-2 -right-2 bg-red-100 text-red-600 rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-200"
                title="Eliminar acción"
                aria-label={`Eliminar acción ${i + 1}`}
              >
                ✕
              </button>
            )}
            <input name="accion" value={a.accion} onChange={(e) => cambiar(i, "accion", e.target.value)} placeholder="Acción a implementar" className="input sm:col-span-2" />
            <input name="accion_profesional" value={a.profesional} onChange={(e) => cambiar(i, "profesional", e.target.value)} placeholder="Profesional que ejecutará" className="input" />
            <input name="accion_tiempo" value={a.tiempo} onChange={(e) => cambiar(i, "tiempo", e.target.value)} placeholder="Tiempo (p. ej. Noviembre 2026 - Junio 2027)" className="input" />
            <textarea name="accion_observaciones" value={a.observaciones} onChange={(e) => cambiar(i, "observaciones", e.target.value)} placeholder="Observaciones" rows={2} className="textarea sm:col-span-4" />
          </div>
        ))}
      </div>
    </div>
  );
}
