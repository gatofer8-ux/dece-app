"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ACTIVITY_AXIS_LABELS, PREVENTION_THEME_OPTIONS, type ActivityAxis } from "@/lib/types";
import { revisarFila, type FilaRevisada } from "@/lib/actividadesImportacionReglas";
import { leerExcelActividadesAction, leerDocumentoActividadAction, guardarActividadesCargadasAction } from "./actions";

type Origen = "EXCEL" | "DOCUMENTO";

/** dd/mm/aaaa para mostrar y editar (el servidor acepta ambos formatos). */
const aVista = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : iso);

export default function CargaActividadesClient() {
  const [origen, setOrigen] = useState<Origen | null>(null);
  const [filas, setFilas] = useState<FilaRevisada[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [documento, setDocumento] = useState<File | null>(null);
  const [pendiente, iniciar] = useTransition();

  function leer(tipo: Origen, file: File | null) {
    if (!file) return;
    setError(null);
    setMensaje(null);
    const fd = new FormData();
    fd.append("archivo", file);
    iniciar(async () => {
      const r = tipo === "EXCEL" ? await leerExcelActividadesAction(fd) : await leerDocumentoActividadAction(fd);
      if (!r.ok) {
        setError(r.error);
        setFilas([]);
        return;
      }
      setOrigen(tipo);
      setDocumento(tipo === "DOCUMENTO" ? file : null);
      setFilas(r.filas.map((f) => ({ ...f, fecha: aVista(f.fecha) })));
      setAvisos(r.avisos);
    });
  }

  function cambiar(i: number, campo: keyof FilaRevisada, valor: string) {
    setFilas((fs) =>
      fs.map((f, j) => {
        if (j !== i) return f;
        const nueva = { ...f, [campo]: valor };
        const r = revisarFila(nueva, f.filaOrigen);
        // La repetición se comprobó contra la base al leer; si cambia la fecha o el tema, la vuelve a comprobar el servidor al guardar.
        const duplicada = f.duplicada && campo !== "fecha" && campo !== "titulo";
        return {
          ...nueva,
          participantes: f.participantes,
          errores: r.errores,
          advertencias: duplicada ? [...r.advertencias, "Ya existe una actividad con la misma fecha y tema: no se guardará."] : r.advertencias,
          duplicada,
          ...(campo === "participantes" ? { participantes: (valor === "" ? null : valor) as unknown as number | null } : {}),
        };
      })
    );
  }

  function quitar(i: number) {
    setFilas((fs) => fs.filter((_, j) => j !== i));
  }

  function guardar() {
    if (!origen) return;
    setError(null);
    const fd = new FormData();
    fd.append("origen", origen);
    fd.append("filas", JSON.stringify(filas));
    if (documento) fd.append("archivo", documento);
    iniciar(async () => {
      const r = await guardarActividadesCargadasAction(fd);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setMensaje(
        `Se guardaron ${r.guardadas} actividad(es).` + (r.omitidas ? ` ${r.omitidas} no se guardaron por errores o por estar repetidas.` : "")
      );
      setFilas([]);
      setAvisos([]);
      setOrigen(null);
      setDocumento(null);
    });
  }

  const listas = filas.filter((f) => f.errores.length === 0 && !f.duplicada).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 space-y-3">
          <h2 className="font-semibold text-slate-800">Varias actividades: plantilla Excel</h2>
          <ol className="list-decimal pl-5 text-sm text-slate-600 space-y-1">
            <li>Descargue la plantilla y compártala con el equipo.</li>
            <li>Una fila por actividad ya realizada (fecha, tema, eje, cursos, participantes, responsable…).</li>
            <li>Súbala aquí: verá una vista previa antes de guardar.</li>
          </ol>
          <a href="/api/actividades/plantilla" className="btn-secondary inline-block">
            Descargar plantilla
          </a>
          <label className="block">
            <span className="label">Subir plantilla llena (.xlsx)</span>
            <input
              type="file"
              accept=".xlsx"
              className="input"
              disabled={pendiente}
              onChange={(e) => {
                leer("EXCEL", e.target.files?.[0] || null);
                e.target.value = "";
              }}
            />
          </label>
        </section>

        <section className="card p-5 space-y-3">
          <h2 className="font-semibold text-slate-800">Una actividad: su informe</h2>
          <p className="text-sm text-slate-600">
            Suba el informe de la actividad en Word, PDF o foto. SADEX lee el documento y completa los datos para que usted los
            revise. El documento queda guardado como respaldo de la actividad.
          </p>
          <label className="block">
            <span className="label">Subir informe (.docx, .pdf, .jpg, .png)</span>
            <input
              type="file"
              accept=".docx,.pdf,.jpg,.jpeg,.png"
              className="input"
              disabled={pendiente}
              onChange={(e) => {
                leer("DOCUMENTO", e.target.files?.[0] || null);
                e.target.value = "";
              }}
            />
          </label>
        </section>
      </div>

      {pendiente && <p className="text-sm text-slate-500">Procesando…</p>}
      {error && <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {mensaje && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {mensaje}{" "}
          <Link href="/actividades" className="font-semibold underline">
            Ver actividades
          </Link>
        </div>
      )}

      {filas.length > 0 && (
        <section className="card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-800">
              Vista previa — {filas.length} actividad(es), {listas} lista(s) para guardar
            </h2>
            <button type="button" className="btn-primary" disabled={pendiente || listas === 0} onClick={guardar}>
              Guardar {listas} actividad(es)
            </button>
          </div>
          {avisos.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-amber-700">
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-slate-500">
            Puede corregir cualquier dato aquí. Las filas con errores o repetidas no se guardan. Si el responsable tiene cuenta en
            SADEX con el mismo nombre, la actividad queda a su nombre.
          </p>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="p-1">Fila</th>
                  <th className="p-1">Fecha</th>
                  <th className="p-1">Tema / actividad</th>
                  <th className="p-1">Eje</th>
                  <th className="p-1">Temática</th>
                  <th className="p-1">Cursos</th>
                  <th className="p-1">Población</th>
                  <th className="p-1">Part.</th>
                  <th className="p-1">Responsable</th>
                  <th className="p-1">Descripción</th>
                  <th className="p-1">Evidencias</th>
                  <th className="p-1" />
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => {
                  const mal = f.errores.length > 0;
                  return (
                    <tr key={i} className={`align-top border-t ${mal ? "bg-red-50" : f.duplicada ? "bg-amber-50" : ""}`}>
                      <td className="p-1 text-slate-400">{f.filaOrigen || "—"}</td>
                      <td className="p-1">
                        <input className="input !py-1 w-28" value={f.fecha} onChange={(e) => cambiar(i, "fecha", e.target.value)} placeholder="dd/mm/aaaa" />
                      </td>
                      <td className="p-1">
                        <input className="input !py-1 w-56" value={f.titulo} onChange={(e) => cambiar(i, "titulo", e.target.value)} />
                        {(f.errores.length > 0 || f.advertencias.length > 0) && (
                          <ul className="mt-1 space-y-0.5">
                            {f.errores.map((m) => (
                              <li key={m} className="text-red-700">✕ {m}</li>
                            ))}
                            {f.advertencias.map((m) => (
                              <li key={m} className="text-amber-700">! {m}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="p-1">
                        <select className="select !py-1 w-40" value={f.eje} onChange={(e) => cambiar(i, "eje", e.target.value as ActivityAxis)}>
                          {Object.entries(ACTIVITY_AXIS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1">
                        <select className="select !py-1 w-48" value={f.tematica} onChange={(e) => cambiar(i, "tematica", e.target.value)}>
                          <option value="">—</option>
                          {PREVENTION_THEME_OPTIONS.map((t) => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1">
                        <input className="input !py-1 w-28" value={f.cursos} onChange={(e) => cambiar(i, "cursos", e.target.value)} />
                      </td>
                      <td className="p-1">
                        <input className="input !py-1 w-32" value={f.poblacion} onChange={(e) => cambiar(i, "poblacion", e.target.value)} />
                      </td>
                      <td className="p-1">
                        <input
                          className="input !py-1 w-16"
                          inputMode="numeric"
                          value={f.participantes ?? ""}
                          onChange={(e) => cambiar(i, "participantes", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <input className="input !py-1 w-40" value={f.responsable} onChange={(e) => cambiar(i, "responsable", e.target.value)} />
                      </td>
                      <td className="p-1">
                        <textarea className="input !py-1 w-64" rows={2} value={f.descripcion} onChange={(e) => cambiar(i, "descripcion", e.target.value)} />
                      </td>
                      <td className="p-1">
                        <input className="input !py-1 w-40" value={f.evidencias} onChange={(e) => cambiar(i, "evidencias", e.target.value)} />
                      </td>
                      <td className="p-1">
                        <button type="button" className="text-red-600 hover:underline" onClick={() => quitar(i)}>
                          Quitar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Al corregir un dato, la validación se vuelve a hacer al guardar: si algo sigue mal, SADEX lo indicará y no guardará esa fila.
          </p>
        </section>
      )}
    </div>
  );
}
