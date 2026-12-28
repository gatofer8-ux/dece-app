"use client";

// Vista y edición de la matriz de casos atendidos, agrupada por profesional (como el formato:
// un color por profesional). La usan SADEX (/reportes/matriz-casos) y el enlace externo (/mc/[code]).
import { useMemo, useState, useTransition } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { DETALLES, JORNADAS, PARALELOS, TIPOS_CASO, ETIQUETA_TIPO, agruparPorProfesional, esTipoCaso, type FilaMatriz } from "@/lib/matrizCasosAtendidos";

export type Resultado = { ok?: string; error?: string };

export interface FilaVista extends FilaMatriz {
  id: string;
  source: "SADEX" | "EXTERNO" | "MANUAL";
  locked: number;
  /** El usuario puede editar o quitar esta fila. */
  editable: boolean;
}

/** Colores de grupo (mismos tonos que el Excel). */
const COLORES = ["#FCE4D6", "#DDEBF7", "#F8CBAD", "#E2EFDA", "#FFF2CC", "#EDEDED", "#D9E1F2", "#E4DFEC"];
const ORIGEN: Record<FilaVista["source"], string> = { SADEX: "Expediente SADEX", EXTERNO: "Enlace externo", MANUAL: "Registro manual" };

export default function MatrizCasosEditor({
  filas,
  cursos,
  profesionales,
  matrizBloqueada,
  puedeAgregar,
  profesionalFijo,
  guardar,
  quitar,
  bloquear,
}: {
  filas: FilaVista[];
  cursos: string[];
  profesionales: string[];
  matrizBloqueada: boolean;
  puedeAgregar: boolean;
  /** Enlace externo: el profesional de las filas nuevas es quien tiene el enlace. */
  profesionalFijo?: string;
  guardar: (filaId: string | null, prev: Resultado, fd: FormData) => Promise<Resultado>;
  quitar?: (filaId: string) => Promise<Resultado>;
  bloquear?: (filaId: string, bloquear: boolean) => Promise<Resultado>;
}) {
  const grupos = useMemo(() => agruparPorProfesional(filas), [filas]);
  const [filtro, setFiltro] = useState<string>("TODOS");
  const [editando, setEditando] = useState<string | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [mensaje, setMensaje] = useState<Resultado>({});
  const [pendiente, start] = useTransition();
  const visibles = filtro === "TODOS" ? grupos : grupos.filter((g) => g.profesional === filtro);
  const colorDe = new Map(grupos.map((g, i) => [g.profesional, COLORES[i % COLORES.length]]));

  const ejecutar = (fn: () => Promise<Resultado>) =>
    start(async () => {
      setMensaje(await fn());
    });

  let n = 0;
  const numeroDe = new Map<string, number>();
  for (const g of grupos) for (const f of g.filas) numeroDe.set(f.id, ++n);

  return (
    <div className="space-y-4">
      {(mensaje.ok || mensaje.error) && (
        <div className={`rounded-lg border px-3 py-2 text-sm ${mensaje.error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
          {mensaje.error || mensaje.ok}
        </div>
      )}

      {/* Filtro por profesional */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar por profesional">
        <button type="button" onClick={() => setFiltro("TODOS")} className={`rounded-full border px-3 py-1 text-xs font-medium ${filtro === "TODOS" ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-700"}`}>
          Todos ({filas.length})
        </button>
        {grupos.map((g) => (
          <button
            key={g.profesional}
            type="button"
            onClick={() => setFiltro(g.profesional)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${filtro === g.profesional ? "ring-2 ring-slate-800" : ""}`}
            style={{ backgroundColor: colorDe.get(g.profesional) }}
          >
            {g.profesional} ({g.filas.length})
          </button>
        ))}
      </div>

      {puedeAgregar && !matrizBloqueada && (
        <div>
          {agregando ? (
            <FormFila
              titulo="Agregar caso"
              cursos={cursos}
              profesionales={profesionales}
              profesionalFijo={profesionalFijo}
              accion={guardar.bind(null, null)}
              onListo={(r) => {
                setMensaje(r);
                if (r.ok) setAgregando(false);
              }}
              onCancelar={() => setAgregando(false)}
            />
          ) : (
            <button type="button" className="btn-primary text-sm" onClick={() => setAgregando(true)}>
              + Agregar caso
            </button>
          )}
        </div>
      )}

      {visibles.length === 0 && <p className="text-sm text-slate-500">La matriz aún no tiene casos registrados.</p>}

      {visibles.map((g) => (
        <section key={g.profesional} className="rounded-lg border overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm font-semibold text-slate-800" style={{ backgroundColor: colorDe.get(g.profesional) }}>
            <span>{g.profesional}</span>
            <span className="text-xs font-normal">
              {g.filas.length} caso(s) · Vulnerabilidad {g.porTipo.VULNERABILIDAD} · Psicosocial {g.porTipo.PSICOSOCIAL} · NEE {g.porTipo.NEE}
              {g.porTipo.SIN_TIPO ? ` · Sin clasificar ${g.porTipo.SIN_TIPO}` : ""}
            </span>
          </header>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  {["N°", "Estudiante", "Curso", "Par.", "Jornada", "Casos", "Detalle", "Observación", ""].map((h) => (
                    <th key={h} className="px-2 py-1.5 text-left font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(g.filas as FilaVista[]).map((f) =>
                  editando === f.id ? (
                    <tr key={f.id}>
                      <td colSpan={9} className="p-2 bg-slate-50">
                        <FormFila
                          titulo="Editar caso"
                          fila={f}
                          cursos={cursos}
                          profesionales={profesionales}
                          profesionalFijo={f.source === "EXTERNO" ? profesionalFijo : undefined}
                          accion={guardar.bind(null, f.id)}
                          onListo={(r) => {
                            setMensaje(r);
                            if (r.ok) setEditando(null);
                          }}
                          onCancelar={() => setEditando(null)}
                        />
                      </td>
                    </tr>
                  ) : (
                    <tr key={f.id} className="border-t align-top">
                      <td className="px-2 py-1.5 tabular-nums">{numeroDe.get(f.id)}</td>
                      <td className="px-2 py-1.5 font-medium">
                        {f.student_name}
                        <div className="text-[10px] font-normal text-slate-500">
                          {ORIGEN[f.source]}
                          {f.locked ? " · 🔒 bloqueada" : ""}
                        </div>
                      </td>
                      <td className="px-2 py-1.5">{f.course || <Falta />}</td>
                      <td className="px-2 py-1.5">{f.parallel || <Falta />}</td>
                      <td className="px-2 py-1.5">{f.jornada || <Falta />}</td>
                      <td className="px-2 py-1.5">{f.caso || <Falta />}</td>
                      <td className="px-2 py-1.5 max-w-[16rem]">{f.detalle || <Falta />}</td>
                      <td className="px-2 py-1.5 max-w-[16rem]">{f.observacion}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap text-right space-x-2">
                        {f.editable && !f.locked && !matrizBloqueada && (
                          <button type="button" className="text-blue-700 hover:underline" onClick={() => setEditando(f.id)}>
                            Editar
                          </button>
                        )}
                        {bloquear && !matrizBloqueada && (
                          <button type="button" disabled={pendiente} className="text-slate-700 hover:underline" onClick={() => ejecutar(() => bloquear(f.id, !f.locked))}>
                            {f.locked ? "Desbloquear" : "Bloquear"}
                          </button>
                        )}
                        {quitar && f.editable && !f.locked && !matrizBloqueada && (
                          <button
                            type="button"
                            disabled={pendiente}
                            className="text-red-700 hover:underline"
                            onClick={() => {
                              if (confirm(`¿Quitar a ${f.student_name} de la matriz?${f.source === "SADEX" ? " El expediente no se modifica; el caso queda fuera de la matriz y puede restaurarlo." : ""}`))
                                ejecutar(() => quitar(f.id));
                            }}
                          >
                            Quitar
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

function Falta() {
  return <span className="text-amber-700">Falta</span>;
}

function Enviar({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary text-sm disabled:opacity-60">
      {pending ? "Guardando…" : texto}
    </button>
  );
}

function FormFila({
  titulo,
  fila,
  cursos,
  profesionales,
  profesionalFijo,
  accion,
  onListo,
  onCancelar,
}: {
  titulo: string;
  fila?: FilaVista;
  cursos: string[];
  profesionales: string[];
  profesionalFijo?: string;
  accion: (prev: Resultado, fd: FormData) => Promise<Resultado>;
  onListo: (r: Resultado) => void;
  onCancelar: () => void;
}) {
  const [caso, setCaso] = useState<string>(fila?.caso || "");
  const [estado, formAction] = useFormState(async (prev: Resultado, fd: FormData) => {
    const r = await accion(prev, fd);
    onListo(r);
    return r;
  }, {} as Resultado);
  const detalles = esTipoCaso(caso) ? DETALLES[caso] : [];
  const listaCursos = `cursos-${fila?.id || "nuevo"}`;
  const listaProf = `prof-${fila?.id || "nuevo"}`;

  return (
    <form action={formAction} className="rounded-lg border bg-white p-3 space-y-3">
      <p className="text-sm font-semibold text-slate-800">{titulo}</p>
      {estado.error && <p className="text-xs text-red-700">{estado.error}</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <label className="sm:col-span-2 space-y-1">
          <span className="font-medium">Nombres y apellidos del estudiante</span>
          <input name="student_name" required defaultValue={fila?.student_name || ""} className="input w-full" />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Curso</span>
          <input name="course" list={listaCursos} defaultValue={fila?.course || ""} className="input w-full" />
          <datalist id={listaCursos}>
            {cursos.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="space-y-1">
          <span className="font-medium">Paralelo</span>
          <input name="parallel" list="paralelos-mc" defaultValue={fila?.parallel || ""} className="input w-full" />
          <datalist id="paralelos-mc">
            {PARALELOS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label className="space-y-1">
          <span className="font-medium">Jornada</span>
          <select name="jornada" defaultValue={fila?.jornada || ""} className="input w-full">
            <option value="">—</option>
            {JORNADAS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-medium">Casos</span>
          <select name="caso" value={caso} onChange={(e) => setCaso(e.target.value)} className="input w-full">
            <option value="">—</option>
            {TIPOS_CASO.map((t) => (
              <option key={t} value={t}>
                {t} · {ETIQUETA_TIPO[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-2 space-y-1">
          <span className="font-medium">Detalle</span>
          <select name="detalle" defaultValue={fila?.detalle || ""} key={caso} className="input w-full" disabled={!detalles.length}>
            <option value="">{detalles.length ? "—" : "Elija primero el tipo de caso"}</option>
            {detalles.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-2 lg:col-span-3 space-y-1">
          <span className="font-medium">Observación</span>
          <input name="observacion" defaultValue={fila?.observacion || ""} maxLength={600} className="input w-full" placeholder="Breve, sin detalles que identifiquen a terceros" />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Profesional DECE responsable</span>
          {profesionalFijo ? (
            <input name="profesional" value={profesionalFijo} readOnly className="input w-full bg-slate-100" />
          ) : (
            <>
              <input name="profesional" list={listaProf} defaultValue={fila?.profesional || ""} className="input w-full" />
              <datalist id={listaProf}>
                {profesionales.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </>
          )}
        </label>
      </div>
      <div className="flex gap-2">
        <Enviar texto="Guardar" />
        <button type="button" className="btn-secondary text-sm" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
