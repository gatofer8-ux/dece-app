"use client";

/**
 * Matriz del informe bimensual editable con la forma del formato oficial: las cinco columnas
 * (Proceso, ¿Quiénes ejecutarán?, Personas, Fecha de inicio, Fecha de finalización) y una fila
 * por intervención, que se escribe directamente en la celda. El detalle (fuentes, estado,
 * observaciones) sigue en «Editar por apartados».
 */
import { useEffect, useRef, useState } from "react";
import {
  INTRO_ACOMPANAMIENTO_LEGAL,
  INSTANCIAS_LEGALES_HABITUALES,
  NO_APLICA,
  esNoAplica,
  ESTADOS_INTERVENCION,
  aIso,
  aDmy,
  filasDeProceso,
  intervencionVacia,
  leerBeneficiarios,
  personasDe,
  validarIntervencion,
  type Beneficiarios,
  PROCESO_PREVENCION,
  type CategoriaBeneficiario,
  CATEGORIAS_BENEFICIARIOS,
  type DatosBimensuales,
  type EstadoIntervencion,
  type IntervencionBimensual,
  type ProcesoBimensual,
} from "@/lib/bimonthlyModel";
import type { Refinado } from "@/lib/bimonthlyProposals";
import { refinarApartado } from "../bimensual-actions";

type Props = {
  caseId: string;
  datos: DatosBimensuales;
  rango: { desde: string; hasta: string } | null;
  actualizar: (procesoId: string, id: string, campo: Partial<IntervencionBimensual>) => void;
  agregar: (procesoId: string, i?: IntervencionBimensual) => void;
  quitar: (procesoId: string, id: string) => void;
  cambiar: (fn: (d: DatosBimensuales) => DatosBimensuales) => void;
  editarApartado: (procesoId: string) => void;
  agregarInstanciasHabituales: () => void;
};

const sinServicio = (e: EstadoIntervencion) => e === "NO_APLICA" || e === "SERVICIO_NO_RECIBIDO";
const esInstancia = (i: IntervencionBimensual) => !sinServicio(i.estado) && !/^dece\b/i.test(i.ejecutor.trim());
const celda = "p-1 border border-black align-top";
const campo = "w-full rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-slate-300 focus:border-sky-400 focus:bg-white focus:outline-none";

/** Categoría que se entiende cuando se escribe solo un número en «Personas». */
function categoriaPorDefecto(procesoId: string): keyof Beneficiarios {
  if (procesoId === "proc-3" || procesoId === "proc-6") return "representantes";
  return "estudiantes";
}

/** «35», «35 estudiantes y 2 docentes»… → beneficiarios por categoría. */
export function personasATexto(procesoId: string, texto: string): Beneficiarios {
  const b = leerBeneficiarios(texto);
  if (b.otros !== undefined && Object.keys(b).length === 1 && /^\s*\d+\s*$/.test(texto)) return { [categoriaPorDefecto(procesoId)]: b.otros };
  return b;
}


/**
 * Celda de fecha: se escribe «dd/mm/aaaa» (o «En proceso» si se permite) y se guarda al salir,
 * para que una fecha a medio escribir no se descarte; el botón 📅 abre el calendario.
 */
function CampoFecha({ valor, onGuardar, enProceso = false }: { valor: string; onGuardar: (v: string) => void; enProceso?: boolean }) {
  const [v, setV] = useState(valor);
  const calendario = useRef<HTMLInputElement>(null);
  useEffect(() => setV(valor), [valor]);
  const valida = !v.trim() || !!aIso(v) || esNoAplica(v) || (enProceso && /^en proceso$/i.test(v.trim()));
  const guardar = (x: string) => {
    const t = enProceso && /^en proceso$/i.test(x.trim()) ? "En proceso" : esNoAplica(x) ? NO_APLICA : x.trim();
    if (t !== valor) onGuardar(t);
  };
  return (
    <div className="space-y-0.5">
      <div className="relative flex items-center">
        <input
          value={v}
          placeholder="dd/mm/aaaa"
          onChange={(e) => setV(e.target.value)}
          onBlur={() => guardar(v)}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className={`${campo} text-center pr-5 ${valida ? "" : "text-red-700"}`}
          title={valida ? "" : "Use dd/mm/aaaa o «NO APLICA»"}
        />
        <button
          type="button"
          className="absolute right-0 px-0.5 text-[11px] print:hidden"
          title="Elegir en el calendario"
          onClick={() => {
            const c = calendario.current;
            if (!c) return;
            c.value = aIso(v) || "";
            if (typeof c.showPicker === "function") c.showPicker();
            else c.focus();
          }}
        >
          📅
        </button>
        <input
          ref={calendario}
          type="date"
          tabIndex={-1}
          aria-hidden
          className="absolute right-0 bottom-0 h-0 w-0 opacity-0"
          onChange={(e) => {
            const d = aDmy(e.target.value);
            if (!d) return;
            setV(d);
            guardar(d);
          }}
        />
      </div>
      <div className="flex flex-wrap justify-center gap-x-1.5 print:hidden">
        {enProceso && !/^en proceso$/i.test(v.trim()) && (
          <button type="button" onClick={() => { setV("En proceso"); guardar("En proceso"); }} className="text-[10px] text-sky-700 underline">
            En proceso
          </button>
        )}
        {!esNoAplica(v) && (
          <button type="button" onClick={() => { setV(NO_APLICA); guardar(NO_APLICA); }} className="text-[10px] text-slate-600 underline" title="Escribe «NO APLICA» en esta celda">
            No aplica
          </button>
        )}
      </div>
    </div>
  );
}

/** Número de una categoría: se guarda al salir. */
function NumeroAlSalir({ valor, onGuardar, autoFocus }: { valor: number | undefined; onGuardar: (n: number | undefined) => void; autoFocus?: boolean }) {
  const [v, setV] = useState(valor === undefined ? "" : String(valor));
  useEffect(() => setV(valor === undefined ? "" : String(valor)), [valor]);
  const guardar = () => {
    const n = v.trim() === "" ? undefined : Math.max(0, Math.round(Number(v)));
    const final = n === undefined || !Number.isFinite(n) || n === 0 ? undefined : n;
    if (final !== valor) onGuardar(final);
  };
  return (
    <input
      inputMode="numeric"
      value={v}
      autoFocus={autoFocus}
      placeholder="N.°"
      onChange={(e) => setV(e.target.value.replace(/[^\d]/g, ""))}
      onBlur={guardar}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={`${campo.replace("w-full ", "")} w-10 shrink-0 text-center`}
    />
  );
}

/**
 * «Personas»: una cantidad por categoría (estudiantes, docentes, representantes legales…), las que
 * hagan falta en la misma actividad, o «NO APLICA».
 */
function CampoPersonas({
  procesoId,
  beneficiarios,
  noAplica,
  onGuardar,
}: {
  procesoId: string;
  beneficiarios: Beneficiarios;
  noAplica?: boolean;
  onGuardar: (c: { beneficiarios: Beneficiarios; personasNoAplica?: boolean }) => void;
}) {
  const [extra, setExtra] = useState<CategoriaBeneficiario | null>(null);
  const todas = Object.keys(CATEGORIAS_BENEFICIARIOS) as CategoriaBeneficiario[];
  const presentes = todas.filter((k) => (beneficiarios[k] || 0) > 0);
  const base = presentes.length ? presentes : [categoriaPorDefecto(procesoId)];
  const visibles = extra && !base.includes(extra) ? [...base, extra] : base;
  const libres = todas.filter((k) => !visibles.includes(k));
  if (noAplica)
    return (
      <div className="space-y-0.5">
        <p className="font-medium">{NO_APLICA}</p>
        <button type="button" onClick={() => onGuardar({ beneficiarios: {}, personasNoAplica: false })} className="text-[10px] text-sky-700 underline print:hidden">
          Poner cantidad
        </button>
      </div>
    );
  return (
    <div className="space-y-0.5">
      {visibles.map((k) => (
        <div key={k} className="flex flex-wrap items-center justify-center gap-x-0.5">
          <NumeroAlSalir
            valor={beneficiarios[k]}
            autoFocus={k === extra}
            onGuardar={(n) => {
              const b = { ...beneficiarios };
              if (n === undefined) delete b[k];
              else b[k] = n;
              if (k === extra) setExtra(null);
              onGuardar({ beneficiarios: b, personasNoAplica: false });
            }}
          />
          <span className="min-w-0 text-[10px] leading-tight text-center [overflow-wrap:anywhere]">{CATEGORIAS_BENEFICIARIOS[k][(beneficiarios[k] || 0) === 1 ? 0 : 1]}</span>
        </div>
      ))}
      <div className="flex flex-wrap justify-center gap-x-1.5 print:hidden">
        {libres.length > 0 && (
          <select
            value=""
            onChange={(e) => e.target.value && setExtra(e.target.value as CategoriaBeneficiario)}
            className="w-full max-w-full rounded border border-slate-300 bg-white text-[10px] px-0.5"
            title="Añadir otra categoría de personas a la misma actividad"
          >
            <option value="">+ Categoría</option>
            {libres.map((k) => (
              <option key={k} value={k}>
                {CATEGORIAS_BENEFICIARIOS[k][1]}
              </option>
            ))}
          </select>
        )}
        <button type="button" onClick={() => onGuardar({ beneficiarios: {}, personasNoAplica: true })} className="text-[10px] text-slate-600 underline" title="Escribe «NO APLICA» en esta celda">
          No aplica
        </button>
      </div>
    </div>
  );
}

/** Texto que crece con su contenido. */
function TextoCelda({ valor, onCambio, placeholder }: { valor: string; onCambio: (v: string) => void; placeholder?: string }) {
  return (
    <textarea
      value={valor}
      placeholder={placeholder}
      onChange={(e) => onCambio(e.target.value)}
      rows={Math.max(2, Math.ceil(valor.length / 34) + (valor.match(/\n/g)?.length || 0))}
      className={`${campo} resize-none leading-snug`}
    />
  );
}

function Herramientas({ i, procesoId, rango, onQuitar, onRevisar, onDetalle }: { i: IntervencionBimensual; procesoId: string; rango: Props["rango"]; onQuitar: () => void; onRevisar: () => void; onDetalle: () => void }) {
  const avisos = validarIntervencion(i, rango, procesoId);
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] print:hidden">
      {!i.revisada && (
        <button type="button" onClick={onRevisar} className="rounded bg-amber-100 px-1 text-amber-800 hover:bg-amber-200" title="Marcar como revisada">
          ✓ Revisar
        </button>
      )}
      {avisos.length > 0 && (
        <span className="rounded bg-red-50 px-1 text-red-700" title={avisos.join("\n")}>
          ⚠ {avisos.length}
        </span>
      )}
      <button type="button" onClick={onDetalle} className="text-sky-700 underline" title="Fuentes, estado y observaciones">
        Detalle
      </button>
      <button type="button" onClick={onQuitar} className="text-red-700 underline" title="Quita la fila del informe; el registro de origen no se elimina">
        Quitar
      </button>
    </div>
  );
}

export default function FormatoEditable(props: Props) {
  const { datos } = props;
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-slate-500">
        Escriba directamente en las celdas: así saldrá la matriz en el informe. «Detalle» abre las fuentes, el estado y las observaciones de la fila.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed text-xs border-collapse border border-black">
          <colgroup>
            <col className="w-[17%]" />
            <col className="w-[38%]" />
            <col className="w-[15%]" />
            <col className="w-[15%]" />
            <col className="w-[15%]" />
          </colgroup>
          <thead>
            <tr className="bg-[#d9d9d9] text-center align-middle text-[10px] leading-tight [&>th]:break-words">
              <th className="p-1.5 border border-black">PROCESO IMPLEMENTADO</th>
              <th className="p-1.5 border border-black">
                ¿QUIÉNES EJECUTARÁN? <span className="font-normal">(institución que brindará el servicio)</span>
              </th>
              <th className="p-1.5 border border-black">
                PERSONAS QUE RECIBIRÁN EL ACOMPAÑAMIENTO <span className="font-normal">(N.° de personas que recibirán el servicio)</span>
              </th>
              <th className="p-1.5 border border-black">
                FECHA DE INICIO DEL ACOMPAÑAMIENTO <span className="font-normal">(fecha de inicio del servicio)</span>
              </th>
              <th className="p-1.5 border border-black">
                FECHA DE FINALIZACIÓN DEL ACOMPAÑAMIENTO <span className="font-normal">(fecha de finalización del servicio)</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {datos.procesos.map((p) => (
              <Proceso key={p.id} p={p} {...props} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** «✨ Refinar con IA»: reescribe las filas del apartado en el estilo corto, para aceptar o descartar. */
function PanelRefinar({ caseId, p, actualizar, onCerrar }: { caseId: string; p: ProcesoBimensual; actualizar: Props["actualizar"]; onCerrar: () => void }) {
  const [instruccion, setInstruccion] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<(Refinado & { elegida: boolean })[] | null>(null);
  const filas = p.intervenciones.filter((i) => i.descripcion.trim() && !(p.id === "proc-1" && esInstancia(i)));
  const refinar = async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await refinarApartado(caseId, p.id, filas.map((i) => ({ id: i.id, ejecutor: i.ejecutor, descripcion: i.descripcion })), instruccion.trim() || undefined);
      setRes(r.refinadas.map((x) => ({ ...x, elegida: !!x.propuesta })));
      if (r.error) setError(r.error);
    } catch {
      setError("La IA no respondió. El texto se conserva como está.");
    } finally {
      setCargando(false);
    }
  };
  const aplicar = () => {
    for (const x of res || []) if (x.elegida && x.propuesta) actualizar(p.id, x.id, { descripcion: x.propuesta });
    onCerrar();
  };
  return (
    <tr className="print:hidden">
      <td colSpan={5} className="border border-black bg-violet-50/60 p-2 text-xs space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <b className="text-violet-800">✨ Refinar con IA · {p.nombre}</b>
          <span className="text-[11px] text-slate-600">Estilo corto del ejemplo de llenado; no añade datos. Revise antes de aplicar.</span>
        </div>
        {filas.length === 0 ? (
          <p className="text-slate-600">Este apartado no tiene texto que refinar.</p>
        ) : (
          <div className="flex flex-wrap gap-2 items-center">
            <input
              value={instruccion}
              onChange={(e) => setInstruccion(e.target.value)}
              placeholder="Qué mejorar (opcional): p. ej. «más breve», «empezar por quien refiere»"
              className="input text-xs flex-1 min-w-[14rem]"
            />
            <button type="button" onClick={refinar} disabled={cargando} className="text-xs rounded px-2.5 py-1 font-medium border border-violet-300 bg-white text-violet-700 hover:bg-violet-100 disabled:opacity-60">
              {cargando ? "Refinando…" : res ? "Volver a refinar" : "Refinar"}
            </button>
          </div>
        )}
        {error && <p className="text-red-700">{error}</p>}
        {res && (
          <ul className="space-y-1">
            {res.map((x) => (
              <li key={x.id} className="rounded border border-violet-200 bg-white p-1.5">
                <p className="text-slate-500 line-through decoration-slate-300">{x.original}</p>
                {x.propuesta ? (
                  <label className="flex items-start gap-1.5">
                    <input type="checkbox" checked={x.elegida} onChange={(e) => setRes((r) => r!.map((y) => (y.id === x.id ? { ...y, elegida: e.target.checked } : y)))} className="mt-0.5" />
                    <span className="text-slate-900">{x.propuesta}</span>
                  </label>
                ) : (
                  <p className="text-[11px] text-amber-700">Se conserva: {x.motivo}</p>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          {res && res.some((x) => x.propuesta) && (
            <button type="button" onClick={aplicar} className="btn-primary text-xs px-2.5 py-1">
              Aplicar seleccionadas
            </button>
          )}
          <button type="button" onClick={onCerrar} className="btn-secondary text-xs px-2.5 py-1">
            {res ? "Descartar" : "Cerrar"}
          </button>
        </div>
      </td>
    </tr>
  );
}

function Proceso(props: Props & { p: ProcesoBimensual }) {
  const [refinando, setRefinando] = useState(false);
  return (
    <>
      <ProcesoFilas {...props} onRefinar={() => setRefinando((v) => !v)} />
      {refinando && <PanelRefinar caseId={props.caseId} p={props.p} actualizar={props.actualizar} onCerrar={() => setRefinando(false)} />}
    </>
  );
}

function ProcesoFilas({ p, rango, actualizar, agregar, quitar, cambiar, editarApartado, agregarInstanciasHabituales, onRefinar }: Props & { p: ProcesoBimensual; onRefinar: () => void }) {
  const validas = p.intervenciones;
  const instancias = p.id === "proc-1" ? validas.filter(esInstancia) : [];
  const resto = p.id === "proc-1" ? validas.filter((i) => !esInstancia(i)) : validas;
  const filas = (instancias.length > 0 ? 1 : 0) + resto.length || 1;
  const nueva = () => agregar(p.id, intervencionVacia({ estado: "PENDIENTE_VERIFICACION", revisada: true }));

  const cabecera = (
    <td rowSpan={filas} className="p-1.5 border border-black align-middle font-medium bg-white">
      {p.nombre}
      <div className="mt-1 flex flex-col items-start gap-0.5 text-[10px] font-normal print:hidden">
        <button type="button" onClick={nueva} className="text-sky-700 underline">
          + Agregar fila
        </button>
        {p.id === "proc-1" && (
          <button type="button" onClick={agregarInstanciasHabituales} className="text-sky-700 underline" title={INSTANCIAS_LEGALES_HABITUALES.join(", ")}>
            + Instancias habituales
          </button>
        )}
        {p.intervenciones.some((i) => i.descripcion.trim() && !(p.id === "proc-1" && esInstancia(i))) && (
          <button type="button" onClick={onRefinar} className="text-violet-700 underline" title="Reescribe el texto de este apartado en el estilo corto del ejemplo">
            ✨ Refinar con IA
          </button>
        )}
      </div>
    </td>
  );

  // Apartado sin filas: estado del apartado y nota, o agregar la primera fila.
  if (validas.length === 0) {
    const vacio = !p.estado && !p.nota;
    return (
      <tr className={vacio ? "bg-red-50" : ""}>
        {cabecera}
        <td className={celda} colSpan={1}>
          {vacio && <p className="px-1 text-red-700">[COMPLETAR] Sin registros de este proceso en el periodo.</p>}
          <select
            className="select text-[11px] w-full mt-0.5"
            value={p.estado || ""}
            onChange={(e) => cambiar((d) => ({ ...d, procesos: d.procesos.map((x) => (x.id === p.id ? { ...x, estado: (e.target.value || undefined) as EstadoIntervencion | undefined } : x)) }))}
          >
            <option value="">Sin información registrada</option>
            <option value="NO_APLICA">{ESTADOS_INTERVENCION.NO_APLICA}</option>
            <option value="SERVICIO_NO_RECIBIDO">{ESTADOS_INTERVENCION.SERVICIO_NO_RECIBIDO}</option>
            <option value="PENDIENTE_VERIFICACION">{ESTADOS_INTERVENCION.PENDIENTE_VERIFICACION}</option>
          </select>
          <TextoCelda
            valor={p.nota || ""}
            placeholder="Motivo o nota (sale en el informe)"
            onCambio={(v) => cambiar((d) => ({ ...d, procesos: d.procesos.map((x) => (x.id === p.id ? { ...x, nota: v } : x)) }))}
          />
        </td>
        {(() => {
          const f = filasDeProceso(p)[0];
          if (p.estado)
            return (
              <>
                <td className={`${celda} text-center`}>{f.personas || "—"}</td>
                <td className={`${celda} text-center`}>{f.inicio || "—"}</td>
                <td className={`${celda} text-center`}>{f.fin || "—"}</td>
              </>
            );
          // Escribir aquí crea la primera fila del apartado con ese dato.
          const crear = (c: Partial<IntervencionBimensual>) => agregar(p.id, intervencionVacia({ revisada: true, ...c }));
          return (
            <>
              <td className={`${celda} text-center`}>
                <CampoPersonas procesoId={p.id} beneficiarios={{}} onGuardar={(c) => (c.personasNoAplica || Object.keys(c.beneficiarios).length > 0) && crear(c.personasNoAplica ? { personasNoAplica: true } : { beneficiarios: c.beneficiarios })} />
              </td>
              <td className={`${celda} text-center`}>
                <CampoFecha valor="" onGuardar={(v) => v && crear({ inicio: v })} />
              </td>
              <td className={`${celda} text-center`}>
                <CampoFecha valor="" enProceso onGuardar={(v) => v && crear({ fin: v, estado: v === "En proceso" ? "EN_PROCESO" : "PENDIENTE_VERIFICACION" })} />
              </td>
            </>
          );
        })()}
      </tr>
    );
  }

  const filasHtml: JSX.Element[] = [];

  // Acompañamiento legal: una fila con la frase y una viñeta por instancia; personas y fechas comunes.
  if (instancias.length > 0) {
    const f = filasDeProceso({ ...p, intervenciones: instancias })[0];
    const aTodas = (c: Partial<IntervencionBimensual>) => instancias.forEach((i) => actualizar(p.id, i.id, c));
    filasHtml.push(
      <tr key="instancias" className={instancias.some((i) => !i.revisada) ? "bg-amber-50/60" : ""}>
        {cabecera}
        <td className={celda}>
          <p className="px-1 pb-0.5">{INTRO_ACOMPANAMIENTO_LEGAL}</p>
          <ul className="space-y-0.5">
            {instancias.map((i) => (
              <li key={i.id} className="flex items-start gap-1">
                <span>•</span>
                <textarea
                  value={i.ejecutor}
                  onChange={(e) => actualizar(p.id, i.id, { ejecutor: e.target.value })}
                  rows={Math.max(1, Math.ceil(i.ejecutor.length / 30))}
                  className={`${campo} resize-none leading-snug`}
                  placeholder="Instancia"
                />
                <button type="button" onClick={() => quitar(p.id, i.id)} className="text-red-700 text-[11px] print:hidden" title="Quitar esta instancia">
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2 pt-0.5 text-[10px] print:hidden">
            <button type="button" onClick={() => agregar(p.id, intervencionVacia({ ejecutor: "", inicio: f.inicio, fin: f.fin, estado: "EN_PROCESO", beneficiarios: instancias[0].beneficiarios, revisada: true }))} className="text-sky-700 underline">
              + Instancia
            </button>
            {instancias.some((i) => !i.revisada) && (
              <button type="button" onClick={() => aTodas({ revisada: true })} className="rounded bg-amber-100 px-1 text-amber-800">
                ✓ Revisar
              </button>
            )}
            <button type="button" onClick={() => editarApartado(p.id)} className="text-sky-700 underline">
              Detalle
            </button>
          </div>
        </td>
        <td className={`${celda} text-center`}>
          <CampoPersonas
            procesoId={p.id}
            beneficiarios={instancias.find((i) => Object.keys(i.beneficiarios).length > 0)?.beneficiarios || {}}
            noAplica={instancias.some((i) => i.personasNoAplica)}
            onGuardar={(c) => aTodas({ personasNoAplica: c.personasNoAplica || undefined, beneficiarios: c.beneficiarios })}
          />
        </td>
        <td className={`${celda} text-center`}>
          <CampoFecha valor={f.inicio} onGuardar={(v) => aTodas({ inicio: v })} />
        </td>
        <td className={`${celda} text-center`}>
          <CampoFecha
            valor={f.fin}
            enProceso
            onGuardar={(v) => aTodas({ fin: v, estado: v === "En proceso" ? "EN_PROCESO" : instancias[0].estado === "EN_PROCESO" ? "ATENCION_CONFIRMADA" : instancias[0].estado })}
          />
        </td>
      </tr>
    );
  }

  // «Acciones preventivas»: un solo recuadro, sin líneas entre acciones (como en el ejemplo de llenado).
  const unRecuadro = p.id === PROCESO_PREVENCION && resto.length > 1;
  resto.forEach((i, n) => {
    const primera = filasHtml.length === 0;
    const sinLinea = !unRecuadro ? "" : n === 0 ? " !border-b-0" : n === resto.length - 1 ? " !border-t-0" : " !border-y-0";
    const declaracion = sinServicio(i.estado);
    filasHtml.push(
      <tr key={i.id} className={!i.revisada ? "bg-amber-50/60" : ""}>
        {primera && cabecera}
        <td className={celda + sinLinea}>
          {declaracion ? (
            <>
              <TextoCelda valor={i.descripcion} onCambio={(v) => actualizar(p.id, i.id, { descripcion: v })} placeholder="Representante legal refiere que…" />
              <input value={i.ejecutor} onChange={(e) => actualizar(p.id, i.id, { ejecutor: e.target.value })} className={`${campo} text-[10px] text-slate-500`} placeholder="Quién lo refiere (no se imprime)" />
            </>
          ) : (
            <>
              <div className="flex items-center gap-1">
                <span className="font-semibold">•</span>
                <input value={i.ejecutor} onChange={(e) => actualizar(p.id, i.id, { ejecutor: e.target.value })} className={`${campo} font-semibold`} placeholder="Institución o actor" />
              </div>
              <TextoCelda valor={i.descripcion} onCambio={(v) => actualizar(p.id, i.id, { descripcion: v })} placeholder="Qué se hizo o qué refiere" />
            </>
          )}
          <Herramientas
            i={i}
            procesoId={p.id}
            rango={rango}
            onQuitar={() => quitar(p.id, i.id)}
            onRevisar={() => actualizar(p.id, i.id, { revisada: true })}
            onDetalle={() => editarApartado(p.id)}
          />
        </td>
        <td className={`${celda} text-center${sinLinea}`}>
          {declaracion ? (
            <select
              className="w-full rounded border border-slate-300 bg-white px-0.5 py-0.5 text-[10px] text-center"
              value={i.estado}
              onChange={(e) => actualizar(p.id, i.id, { estado: e.target.value as EstadoIntervencion })}
              title="«1»: servicio no recibido según lo referido. «NO APLICA»: no aplica."
            >
              <option value="SERVICIO_NO_RECIBIDO">1</option>
              <option value="NO_APLICA">{NO_APLICA}</option>
            </select>
          ) : (
            <CampoPersonas
              procesoId={p.id}
              beneficiarios={i.beneficiarios}
              noAplica={i.personasNoAplica}
              onGuardar={(c) => actualizar(p.id, i.id, { personasNoAplica: c.personasNoAplica || undefined, beneficiarios: c.beneficiarios })}
            />
          )}
        </td>
        <td className={`${celda} text-center${sinLinea}`}>
          <CampoFecha valor={i.inicio} onGuardar={(v) => actualizar(p.id, i.id, declaracion && (!i.fin || i.fin === i.inicio) ? { inicio: v, fin: v } : { inicio: v })} />
        </td>
        <td className={`${celda} text-center${sinLinea}`}>
          <CampoFecha
            valor={i.fin || (declaracion ? i.inicio : "")}
            enProceso={!declaracion}
            onGuardar={(v) => actualizar(p.id, i.id, v === "En proceso" ? { fin: v, estado: "EN_PROCESO" } : { fin: v, estado: i.estado === "EN_PROCESO" ? "PENDIENTE_VERIFICACION" : i.estado })}
          />
        </td>
      </tr>
    );
  });

  return <>{filasHtml}</>;
}
