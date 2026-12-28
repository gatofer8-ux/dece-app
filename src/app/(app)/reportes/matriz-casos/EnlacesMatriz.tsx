"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormState } from "react-dom";
import { crearEnlace, cambiarEnlace, borrarEnlace, type Resultado } from "./actions";

interface Acceso {
  id: string;
  profesional: string;
  codigo: string;
  activo: boolean;
  vence: string | null;
  ultimoUso: string | null;
  usos: number;
}

export default function EnlacesMatriz({ matrixId, finAnio, accesos }: { matrixId: string; finAnio: string; accesos: Acceso[] }) {
  const [estado, formAction] = useFormState(crearEnlace.bind(null, matrixId), {} as Resultado);
  const [msg, setMsg] = useState<Resultado>({});
  const [pendiente, start] = useTransition();
  const run = (fn: () => Promise<Resultado>) => start(async () => setMsg(await fn()));
  // Se calcula en el navegador (evita diferencias entre servidor y cliente).
  const [origen, setOrigen] = useState("");
  useEffect(() => setOrigen(window.location.origin), []);

  return (
    <section className="card p-4 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-800">Profesionales del DECE sin cuenta en SADEX</h2>
        <p className="text-xs text-slate-600 mt-1">
          Cada profesional recibe un enlace con código para registrar y editar sus casos, ver la matriz por profesional, descargarla completa y generar su oficio.
          <strong> El enlace da acceso a la matriz completa con datos confidenciales de estudiantes:</strong> entréguelo solo al profesional, por un medio privado,
          y desactívelo cuando ya no lo necesite.
        </p>
      </div>

      <form action={formAction} className="flex flex-wrap items-end gap-2 text-sm">
        <label className="space-y-1">
          <span className="block text-xs font-medium">Profesional (como debe figurar en la matriz)</span>
          <input name="professional_name" required className="input w-72" placeholder="Ej.: PSC. CL. NOMBRE APELLIDO" />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium">Vence el</span>
          <input name="expires_at" type="date" defaultValue={finAnio} className="input" />
        </label>
        <button type="submit" className="btn-primary text-sm">
          Crear enlace
        </button>
      </form>
      {(estado.ok || estado.error || msg.ok || msg.error) && (
        <p className={`text-sm ${estado.error || msg.error ? "text-red-700" : "text-emerald-700"}`}>{msg.error || msg.ok || estado.error || estado.ok}</p>
      )}

      {accesos.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {["Profesional", "Enlace", "Estado", "Vence", "Último uso", ""].map((h) => (
                  <th key={h} className="px-2 py-1.5 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {accesos.map((a) => {
                const url = `${origen}/mc/${a.codigo}`;
                return (
                  <tr key={a.id} className="border-t">
                    <td className="px-2 py-1.5 font-medium">{a.profesional}</td>
                    <td className="px-2 py-1.5">
                      <code className="text-[11px]">{url}</code>
                      <button type="button" className="ml-2 text-blue-700 hover:underline" onClick={() => navigator.clipboard?.writeText(url)}>
                        Copiar
                      </button>
                    </td>
                    <td className="px-2 py-1.5">{a.activo ? "Activo" : "Desactivado"}</td>
                    <td className="px-2 py-1.5">{a.vence || "Sin vencimiento"}</td>
                    <td className="px-2 py-1.5">{a.ultimoUso ? `${a.ultimoUso.slice(0, 16)} (${a.usos})` : "Sin uso"}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap space-x-2 text-right">
                      <button type="button" disabled={pendiente} className="text-slate-700 hover:underline" onClick={() => run(() => cambiarEnlace(matrixId, a.id, !a.activo))}>
                        {a.activo ? "Desactivar" : "Activar"}
                      </button>
                      <button
                        type="button"
                        disabled={pendiente}
                        className="text-red-700 hover:underline"
                        onClick={() => confirm(`¿Eliminar el enlace de ${a.profesional}? Sus filas se conservan en la matriz.`) && run(() => borrarEnlace(matrixId, a.id))}
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
