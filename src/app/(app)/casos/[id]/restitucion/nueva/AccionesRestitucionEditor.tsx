"use client";

import { useRef, useState } from "react";
import { ACCOMPANIMENT_ACTION_CATEGORIES, accompanimentActionLabel, procesosDelPlan, type AccompanimentActionEntry } from "@/lib/restitutionPlan";
import { aplicarPropuesta } from "@/lib/restitucionAcciones";
import { generarAccionesRestitucion } from "../ia-actions";

/**
 * Tabla «Acciones de acompañamiento y restitución» (ocho procesos), con «Generar estrategias con IA».
 * Lee del formulario la edad de la víctima, la violencia reportada, los factores de riesgo y el relato.
 */
export default function AccionesRestitucionEditor({ caseId, inicial }: { caseId: string; inicial: AccompanimentActionEntry[] }) {
  const [acciones, setAcciones] = useState<AccompanimentActionEntry[]>(() =>
    procesosDelPlan(inicial).map(
      (c) => inicial.find((a) => a.categoria === c.value) || { categoria: c.value, ejecutor: "", num_personas: "1", fecha_inicio: "", fecha_fin: "" }
    )
  );
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const raiz = useRef<HTMLDivElement>(null);

  const cambiar = (i: number, campo: keyof AccompanimentActionEntry, valor: string) =>
    setAcciones((prev) => prev.map((a, j) => (j === i ? { ...a, [campo]: valor } : a)));

  // Se guarda solo lo que queda en la tabla; al volver a agregar, regresa con lo que tenía.
  const [quitadas, setQuitadas] = useState<AccompanimentActionEntry[]>([]);
  const quitar = (a: AccompanimentActionEntry) => {
    setAcciones((p) => p.filter((x) => x.categoria !== a.categoria));
    setQuitadas((p) => [...p, a]);
  };
  const agregar = (categoria: string) => {
    const fila = quitadas.find((x) => x.categoria === categoria) || { categoria, ejecutor: "", num_personas: "1", fecha_inicio: "", fecha_fin: "" };
    setQuitadas((p) => p.filter((x) => x.categoria !== categoria));
    setAcciones((p) =>
      ACCOMPANIMENT_ACTION_CATEGORIES.flatMap((c) => (c.value === categoria ? [fila] : p.filter((x) => x.categoria === c.value)))
    );
  };
  const faltan = ACCOMPANIMENT_ACTION_CATEGORIES.filter((c) => !acciones.some((a) => a.categoria === c.value));

  const generar = async () => {
    const form = raiz.current?.closest("form");
    if (!form) return;
    const datos = new FormData(form);
    const uno = (k: string) => String(datos.get(k) || "").trim();
    const varios = (k: string) => datos.getAll(k).map(String);
    if (!varios("violence_types").length || !uno("report_narrative")) {
      setError("Marque primero el tipo de violencia y escriba el relato de los hechos: las estrategias se construyen a partir de ellos.");
      return;
    }
    if (acciones.some((a) => a.estrategias?.trim()) && !window.confirm("Se reemplazarán las estrategias escritas por las que proponga la IA. ¿Continuar?")) return;
    const generos = varios("victim_genero");
    const niveles = varios("victim_nivel_instruccion");
    const fechas = varios("legal_fecha_denuncia");
    const numeros = varios("legal_numero_denuncia");
    setGenerando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await generarAccionesRestitucion({
        caseId,
        fechaPlan: uno("elaboration_date"),
        victimas: varios("victim_edad").map((edad, i) => ({ edad, genero: generos[i] || "", nivel: niveles[i] || "" })),
        implicados: varios("perpetrator_nombre"),
        tipos: varios("violence_types"),
        modalidades: varios("violence_modality"),
        modalidadOtra: uno("violence_modality_other"),
        relacion: uno("perpetrator_relation"),
        factoresRiesgo: uno("risk_factors"),
        relato: uno("report_narrative"),
        instancias: varios("legal_instancia").filter((_, i) => fechas[i]?.trim() || numeros[i]?.trim()),
      });
      if (res.error || !res.acciones) setError(res.error || "No se pudieron generar las estrategias.");
      else {
        const propuesta = res.acciones;
        setAcciones((prev) => aplicarPropuesta(prev, propuesta));
        setAviso(`Propuesta lista. Revísela y ajústela antes de guardar.${res.aviso ? ` ${res.aviso}` : ""}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ocurrió un error al consultar la IA.");
    } finally {
      setGenerando(false);
    }
  };

  return (
    <div ref={raiz} className="border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <span>🤝</span> 2.- Acciones de Acompañamiento y Restitución (describir brevemente los puntos señalados)
          </h3>
          <p className="text-xs text-slate-500">
            La IA propone estrategias breves y acordes a la edad de la víctima, a partir de la violencia reportada, los factores de riesgo y el expediente.
          </p>
        </div>
        <button
          type="button"
          onClick={generar}
          disabled={generando}
          className="text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-2.5 py-1.5 rounded disabled:opacity-60"
        >
          {generando ? "Generando estrategias…" : "✨ Generar estrategias con IA"}
        </button>
      </div>
      {error && <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {aviso && <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{aviso}</p>}

      <div className="space-y-3">
        {acciones.map((a, i) => {
          return (
            <div key={a.categoria} className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  {i + 1}. {accompanimentActionLabel(a.categoria)}
                </p>
                {acciones.length > 1 && (
                  <button
                    type="button"
                    onClick={() => quitar(a)}
                    className="text-xs text-red-600 hover:text-red-800 hover:underline shrink-0"
                    aria-label={`Quitar ${accompanimentActionLabel(a.categoria)}`}
                  >
                    ✕ Quitar
                  </button>
                )}
              </div>
              <input type="hidden" name="accomp_categoria" value={a.categoria} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="block">
                  <span className="label text-[11px]">
                    ¿QUIÉNES EJECUTARÁN? <span className="text-slate-500 font-normal">(mencione la institución que brindará el servicio)</span>
                  </span>
                  <textarea name="accomp_ejecutor" value={a.ejecutor} onChange={(e) => cambiar(i, "ejecutor", e.target.value)} rows={4} placeholder="Ej. DECE / Directivos / Centro de Salud" className="textarea text-xs" />
                </label>
                <label className="block">
                  <span className="label text-[11px]">
                    ¿QUÉ ESTRATEGIAS SE IMPLEMENTARÁN? <span className="text-slate-500 font-normal">(una por línea, frases breves)</span>
                  </span>
                  <textarea name="accomp_estrategias" value={a.estrategias || ""} onChange={(e) => cambiar(i, "estrategias", e.target.value)} rows={4} placeholder="- Psicoeducación" className="textarea text-xs" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="block">
                  <span className="label text-[11px]">N.º DE PERSONAS QUE RECIBIRÁN EL ACOMPAÑAMIENTO</span>
                  <input name="accomp_num_personas" value={a.num_personas} onChange={(e) => cambiar(i, "num_personas", e.target.value)} placeholder="Ej. 1, Paralelo..." className="input text-xs" />
                </label>
                <label className="block">
                  <span className="label text-[11px]">FECHA DE INICIO</span>
                  <input name="accomp_fecha_inicio" value={a.fecha_inicio} onChange={(e) => cambiar(i, "fecha_inicio", e.target.value)} placeholder="Ej. Marzo 2026" className="input text-xs" />
                </label>
                <label className="block">
                  <span className="label text-[11px]">FECHA DE FINALIZACIÓN</span>
                  <input name="accomp_fecha_fin" value={a.fecha_fin} onChange={(e) => cambiar(i, "fecha_fin", e.target.value)} placeholder="Ej. Julio 2026" className="input text-xs" />
                </label>
              </div>
            </div>
          );
        })}
      </div>
      {faltan.length > 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 p-3 space-y-2">
          <p className="text-xs text-slate-500">Quitadas del plan: no salen en la impresión ni en el Word. Puede volver a agregarlas.</p>
          <div className="flex flex-wrap gap-2">
            {faltan.map((c) => (
              <button key={c.value} type="button" onClick={() => agregar(c.value)} className="text-xs px-2.5 py-1 rounded border border-slate-200 bg-white text-brand-700 hover:bg-slate-50">
                + {c.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
