"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import VoiceDictationButton from "@/components/VoiceDictationButton";
import {
  ASISTENTES,
  DIMENSIONES,
  EJES,
  ESTANDARES_ACTIVIDAD,
  PROYECTOS,
  ejeYDimension,
  estandarPorProyecto,
  totalEstudiantes,
  type Asistente,
  type InformeActividad,
  type Proyecto,
} from "@/lib/informeActividad";
import { STANDARD_PRINT_TEXT } from "@/lib/documentStandards";
import type { InformeComunidadValores } from "@/lib/informeActividadDefaults";
import { generarInformeComunidadIa } from "../informe-comunidad-actions";

const DESCRIPCION_ID = "informe-comunidad-descripcion";

export default function InformeComunidadForm({
  valores,
  action,
  cancelHref,
  editando = false,
}: {
  valores: InformeComunidadValores;
  action: (fd: FormData) => Promise<void>;
  cancelHref: string;
  editando?: boolean;
}) {
  const [inf, setInf] = useState<InformeActividad>(valores.informe);
  const [tema, setTema] = useState(valores.tema);
  const [elaborado, setElaborado] = useState(valores.elaborado);
  const [aprobado, setAprobado] = useState(valores.aprobado);
  const [estudiantesAMano, setEstudiantesAMano] = useState(editando);
  const [ia, setIa] = useState<{ cargando: boolean; msg?: { ok: boolean; texto: string } }>({ cargando: false });
  const guionRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof InformeActividad>(k: K, v: InformeActividad[K]) => setInf((x) => ({ ...x, [k]: v }));

  function setCursos(cursos: InformeActividad["cursos"]) {
    setInf((x) => ({
      ...x,
      cursos,
      asistentes: estudiantesAMano ? x.asistentes : { ...x.asistentes, estudiantes: totalEstudiantes(cursos) },
    }));
  }

  function elegirProyecto(p: Proyecto) {
    const estandar = estandarPorProyecto(p);
    setInf((x) => ({ ...x, proyecto: p, estandar, ...ejeYDimension(estandar) }));
  }

  async function generar() {
    const fd = new FormData();
    const file = guionRef.current?.files?.[0];
    if (file) fd.append("guion", file);
    fd.append("descripcion", inf.insumo);
    fd.append("tema", tema);
    fd.append("proyecto", inf.proyecto);
    fd.append("objetivo", inf.proyecto ? inf.objetivos[inf.proyecto] : "");
    fd.append(
      "cursos",
      inf.cursos
        .filter((c) => c.curso.trim())
        .map((c) => `${c.curso}${c.estudiantes != null ? `: ${c.estudiantes} estudiantes` : ""}`)
        .join("; ")
    );
    fd.append("fecha", inf.fecha);
    const yaHayTexto = [inf.contenidos, inf.acuerdos, inf.compromisos, inf.logros].some((t) => t.trim());
    if (yaHayTexto && !window.confirm("Se reemplazará el desarrollo, los acuerdos, los compromisos y los logros que ya están escritos. ¿Continuar?")) return;
    setIa({ cargando: true });
    try {
      const r = await generarInformeComunidadIa(fd);
      if (r.error || !r.borrador) {
        setIa({ cargando: false, msg: { ok: false, texto: r.error || "No se pudo generar el informe." } });
        return;
      }
      const b = r.borrador;
      setInf((x) => ({ ...x, contenidos: b.contenidos, acuerdos: b.acuerdos, compromisos: b.compromisos, logros: b.logros }));
      if (b.tema && !tema.trim()) setTema(b.tema);
      setIa({
        cargando: false,
        msg: {
          ok: true,
          texto: `Listo: se redactaron el desarrollo, los acuerdos, los compromisos y los logros${r.guion ? " a partir del guion" : ""}. Revísalos antes de guardar.`,
        },
      });
    } catch {
      setIa({ cargando: false, msg: { ok: false, texto: "No se pudo contactar a la IA. Intenta de nuevo." } });
    }
  }

  const radios = <T extends string>(name: string, opciones: readonly { value: T; label: string }[], valor: string, onChange: (v: T) => void) => (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {opciones.map((o) => (
        <label key={o.value} className="flex items-center gap-1.5 text-sm">
          <input type="radio" name={name} checked={valor === o.value} onChange={() => onChange(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  );

  return (
    <form action={action} className="space-y-6 max-w-4xl">
      <input type="hidden" name="informe_json" value={JSON.stringify(inf)} />

      {/* Insumos para la IA */}
      <section className="card p-5 space-y-3 border-violet-200 dark:border-violet-900 bg-violet-50/40 dark:bg-violet-950/20">
        <div>
          <h3 className="text-xs font-semibold text-violet-800 dark:text-violet-300 uppercase">Generar el informe con IA</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Sube el guion o la planificación del taller, describe (o dicta) lo que pasó, o las dos cosas. La IA redacta el desarrollo
            (contenidos y momentos), los acuerdos, los compromisos y los logros usando solo esa información. Llena antes el tema, los
            cursos y el proyecto para que el informe salga más completo.
          </p>
        </div>
        <div>
          <label className="label text-xs" htmlFor="guion">Guion del taller (opcional)</label>
          <input
            id="guion"
            ref={guionRef}
            type="file"
            accept=".docx,.pptx,.pdf,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain"
            className="text-xs w-full"
          />
          <p className="text-[11px] text-slate-400 mt-1">Word (.docx), PowerPoint (.pptx), PDF o texto. No se guarda: solo se lee para redactar.</p>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <label className="label text-xs" htmlFor={DESCRIPCION_ID}>Descripción de la actividad (opcional)</label>
            <VoiceDictationButton targetId={DESCRIPCION_ID} compact />
          </div>
          <textarea
            id={DESCRIPCION_ID}
            rows={5}
            maxLength={8000}
            className="textarea"
            value={inf.insumo}
            onChange={(e) => set("insumo", e.target.value)}
            placeholder="Ej.: Taller con terceros de bachillerato sobre relaciones sanas. Primero firmaron un contrato sin leerlo, luego leímos la letra pequeña… Participaron mucho; acordaron acudir al DECE ante situaciones de control."
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={generar} disabled={ia.cargando} className="btn-primary text-xs disabled:opacity-60">
            {ia.cargando ? "⏳ Redactando el informe..." : "✨ Generar el informe con IA"}
          </button>
          {ia.msg && <p className={`text-xs ${ia.msg.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600"}`}>{ia.msg.texto}</p>}
        </div>
      </section>

      {/* Datos generales */}
      <section className="card p-5 space-y-4">
        <div>
          <p className="text-xs text-slate-500">
            ACTIVIDADES - COMUNIDAD EDUCATIVA N° <span className="font-semibold text-slate-700 dark:text-slate-200">{valores.numero}</span>
            {!editando && " (se asigna al guardar)"}
          </p>
        </div>
        <div>
          <label className="label text-xs" htmlFor="tema">Tema</label>
          <input id="tema" name="tema" className="input" maxLength={400} value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ej.: Taller sobre enamoramiento adolescente “Términos y condiciones”" />
        </div>
        <div>
          <span className="label text-xs">Curso/paralelo y número de estudiantes</span>
          <div className="space-y-2">
            {inf.cursos.map((c, i) => (
              <div key={i} className="flex gap-2">
                <input
                  aria-label={`Curso y paralelo ${i + 1}`}
                  className="input flex-1"
                  value={c.curso}
                  maxLength={200}
                  placeholder="Ej.: Tercero BGU, paralelo “B”"
                  onChange={(e) => setCursos(inf.cursos.map((x, j) => (j === i ? { ...x, curso: e.target.value } : x)))}
                />
                <input
                  aria-label={`Número de estudiantes ${i + 1}`}
                  type="number"
                  min={0}
                  className="input w-28"
                  value={c.estudiantes ?? ""}
                  placeholder="N°"
                  onChange={(e) =>
                    setCursos(inf.cursos.map((x, j) => (j === i ? { ...x, estudiantes: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) } : x)))
                  }
                />
                <button
                  type="button"
                  className="text-xs text-rose-600 hover:underline disabled:opacity-40"
                  disabled={inf.cursos.length === 1}
                  onClick={() => setCursos(inf.cursos.filter((_, j) => j !== i))}
                >
                  quitar
                </button>
              </div>
            ))}
            <button type="button" className="text-xs text-brand-700 hover:underline" onClick={() => setCursos([...inf.cursos, { curso: "", estudiantes: null }])}>
              + Agregar curso
            </button>
          </div>
        </div>
        <div>
          <label className="label text-xs" htmlFor="fecha">Fecha</label>
          <input id="fecha" className="input" maxLength={200} value={inf.fecha} onChange={(e) => set("fecha", e.target.value)} placeholder="Ej.: 08 al 10 de diciembre de 2026" />
        </div>
      </section>

      {/* Proyecto, objetivo, eje y estándar */}
      <section className="card p-5 space-y-4">
        <div>
          <span className="label text-xs">Proyecto</span>
          {radios("proyecto", PROYECTOS, inf.proyecto, elegirProyecto)}
        </div>
        <details className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
          <summary className="text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
            Objetivos de los proyectos (Plan Estratégico del DECE) — se imprimen los cinco con la X en el elegido
          </summary>
          <div className="space-y-3 mt-3">
            {PROYECTOS.map((p) => (
              <div key={p.value}>
                <label className="label text-xs" htmlFor={`obj-${p.value}`}>{p.objetivoLabel}</label>
                <textarea
                  id={`obj-${p.value}`}
                  rows={3}
                  className="textarea text-xs"
                  maxLength={2000}
                  value={inf.objetivos[p.value]}
                  onChange={(e) => set("objetivos", { ...inf.objetivos, [p.value]: e.target.value })}
                />
              </div>
            ))}
            <p className="text-[11px] text-slate-400">Si los cambias, el próximo informe parte de estos textos.</p>
          </div>
        </details>
        <div>
          <span className="label text-xs">Ejes de acción</span>
          {radios("eje", EJES, inf.eje, (v) => set("eje", v))}
        </div>
        <div>
          <label className="label text-xs" htmlFor="estandar">Estándar</label>
          <select
            id="estandar"
            className="input"
            value={inf.estandar}
            onChange={(e) => setInf((x) => ({ ...x, estandar: e.target.value, ...ejeYDimension(e.target.value) }))}
          >
            {ESTANDARES_ACTIVIDAD.map((c) => (
              <option key={c} value={c}>
                {c}. {STANDARD_PRINT_TEXT[c].slice(0, 110)}
                {STANDARD_PRINT_TEXT[c].length > 110 ? "…" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="label text-xs">Estándar / dimensión</span>
          {radios("dimension", DIMENSIONES, inf.dimension, (v) => set("dimension", v))}
        </div>
      </section>

      {/* Participantes */}
      <section className="card p-5">
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Actividad dirigida a</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ASISTENTES.map((a) => (
            <div key={a.key}>
              <label className="label text-xs" htmlFor={`asis-${a.key}`}>{a.label}</label>
              <input
                id={`asis-${a.key}`}
                type="number"
                min={0}
                className="input"
                value={inf.asistentes[a.key]}
                onChange={(e) => {
                  if (a.key === "estudiantes") setEstudiantesAMano(true);
                  set("asistentes", { ...inf.asistentes, [a.key as Asistente]: Math.max(0, Number(e.target.value) || 0) });
                }}
              />
            </div>
          ))}
        </div>
        {!estudiantesAMano && <p className="text-[11px] text-slate-400 mt-2">El número de estudiantes se suma solo con los cursos.</p>}
      </section>

      {/* Desarrollo y logros */}
      <section className="card p-5 space-y-4">
        <div>
          <label className="label text-xs" htmlFor="introduccion">Desarrollo: párrafo inicial</label>
          <textarea id="introduccion" rows={4} className="textarea" maxLength={3000} value={inf.introduccion} onChange={(e) => set("introduccion", e.target.value)} />
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <label className="label text-xs" htmlFor="contenidos">Contenidos aplicados</label>
            <VoiceDictationButton targetId="contenidos" compact />
          </div>
          <textarea id="contenidos" rows={10} className="textarea" maxLength={12000} value={inf.contenidos} onChange={(e) => set("contenidos", e.target.value)} placeholder="Párrafo de qué se hizo. Cada momento en una línea que empiece con «- », por ejemplo: - Cierre: se socializó la disponibilidad del DECE." />
          <p className="text-[11px] text-slate-400 mt-1">Las líneas que empiezan con «- » salen como viñetas; lo que va antes de «:» sale en negrita.</p>
        </div>
        {(
          [
            ["acuerdos", "Acuerdos"],
            ["compromisos", "Compromisos"],
            ["logros", "Logros alcanzados"],
          ] as const
        ).map(([k, label]) => (
          <div key={k}>
            <div className="flex items-center justify-between gap-2">
              <label className="label text-xs" htmlFor={k}>{label} (uno por línea)</label>
              <VoiceDictationButton targetId={k} compact />
            </div>
            <textarea id={k} rows={4} className="textarea" maxLength={4000} value={inf[k]} onChange={(e) => set(k, e.target.value)} />
          </div>
        ))}
      </section>

      {/* Firmas */}
      <section className="card p-5">
        <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Firmas</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label text-xs" htmlFor="elaborado_nombre">Desarrollo del documento: nombre</label>
            <input id="elaborado_nombre" name="elaborado_nombre" className="input" value={elaborado.nombre} onChange={(e) => setElaborado({ ...elaborado, nombre: e.target.value })} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="elaborado_cargo">Cargo</label>
            <input id="elaborado_cargo" name="elaborado_cargo" className="input" value={elaborado.cargo} onChange={(e) => setElaborado({ ...elaborado, cargo: e.target.value })} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="revisado_nombre">Revisión del documento: nombre</label>
            <input id="revisado_nombre" className="input" value={inf.revisado_nombre} onChange={(e) => set("revisado_nombre", e.target.value)} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="revisado_cargo">Cargo</label>
            <input id="revisado_cargo" className="input" value={inf.revisado_cargo} onChange={(e) => set("revisado_cargo", e.target.value)} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="aprobado_nombre">Aprobación del documento: nombre</label>
            <input id="aprobado_nombre" name="aprobado_nombre" className="input" value={aprobado.nombre} onChange={(e) => setAprobado({ ...aprobado, nombre: e.target.value })} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="aprobado_cargo">Cargo</label>
            <input id="aprobado_cargo" name="aprobado_cargo" className="input" value={aprobado.cargo} onChange={(e) => setAprobado({ ...aprobado, cargo: e.target.value })} />
          </div>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <Link href={cancelHref} className="btn-secondary">Cancelar</Link>
        <button type="submit" className="btn-primary">{editando ? "Guardar cambios" : "Guardar informe"}</button>
      </div>
      {!editando && <p className="text-xs text-slate-400">Después de guardar podrás subir el registro fotográfico y descargar el Word.</p>}
    </form>
  );
}
