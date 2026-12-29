"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import AIAssistButton from "@/components/AIAssistButton";
import { nivelEducativo } from "@/lib/nivelEducativoRps";
import BuscarEstudiante from "./BuscarEstudiante";

export interface CeldaRps {
  clave: string;
  columna: string;
  etiqueta: string;
  seccion: string;
  tipo: "lista" | "texto" | "fecha" | "numero";
  opciones: string[];
  valor: string;
  /** Dato del propio estudiante: se corrige en su ficha. */
  deFicha: boolean;
  /** Viene del expediente (no de algo elegido antes en la matriz). */
  precargado: boolean;
}

/** Bloques del Excel, con sus títulos y colores (fila 2: título; fila 3: columnas). */
const BLOQUES: { seccion: string; titulo: string; color: string; claro: string; texto: string }[] = [
  { seccion: "ubicacion", titulo: "DATOS DE UBICACIÓN", color: "#F1A983", claro: "#FBE2D5", texto: "#0f172a" },
  { seccion: "registro", titulo: "DATOS QUIEN REGISTRA", color: "#61CBF3", claro: "#94DCF8", texto: "#0f172a" },
  { seccion: "riesgo", titulo: "RIESGO PSICOSOCIAL", color: "#9C5BCD", claro: "#D1B2E8", texto: "#ffffff" },
  { seccion: "victima", titulo: "DATOS DE LA PRESUNTA VÍCTIMA (PERSONA EN RIESGO PSICOSOCIAL)", color: "#104861", claro: "#83CCEB", texto: "#ffffff" },
  { seccion: "acompanamiento", titulo: "ACOMPAÑAMIENTO Y RESTITUCIÓN DE LA PRESUNTA VÍCTIMA (PERSONA EN RIESGO PSICOSOCIAL)", color: "#104861", claro: "#83CCEB", texto: "#ffffff" },
  { seccion: "infractora", titulo: "DATOS DE LA PRESUNTA PERSONA INFRACTORA (VIOLENCIAS NO ASOCIADAS A VIOLENCIA SEXUAL)", color: "#8ED973", claro: "#B5E6A2", texto: "#0f172a" },
  { seccion: "acompanamiento_infractora", titulo: "ACOMPAÑAMIENTO Y RESTITUCIÓN DE LA PRESUNTA PERSONA INFRACTORA (VIOLENCIAS NO ASOCIADAS A VIOLENCIA SEXUAL)", color: "#8ED973", claro: "#B5E6A2", texto: "#0f172a" },
  { seccion: "denuncia", titulo: "DENUNCIA", color: "#AEAEAE", claro: "#D0D0D0", texto: "#0f172a" },
  { seccion: "observaciones", titulo: "OBSERVACIONES Y/O NUDOS CRÍTICOS", color: "#BE5014", claro: "#F7C7AC", texto: "#ffffff" },
];
const CON_INFRACTOR = ["Violencia física", "Violencia psicológica", "Acoso escolar"];

const edad = (nacimiento: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nacimiento);
  if (!m) return "";
  const hoy = new Date();
  const a = hoy.getFullYear() - Number(m[1]) - ((hoy.getMonth() + 1) * 100 + hoy.getDate() < Number(m[2]) * 100 + Number(m[3]) ? 1 : 0);
  return a >= 0 ? String(a) : "";
};
const fecha = (iso: string) => iso.split("-").reverse().join("/");

function Celda({ columna, etiqueta, claro, className = "bg-[#ffffff]", children, para }: { columna: string; etiqueta: string; claro: string; className?: string; children: React.ReactNode; para?: string }) {
  return (
    <div className="flex flex-col border border-[#94a3b8] -ml-px -mt-px min-w-0">
      <label htmlFor={para} style={{ backgroundColor: claro }} className="flex-1 flex flex-col items-center justify-center text-center px-2 py-1.5 text-[11px] leading-tight font-semibold text-[#0f172a] border-b border-[#94a3b8]">
        <span className="text-[10px] font-normal text-[#334155]">{columna}</span>
        {etiqueta}
      </label>
      <div className={`min-h-[40px] flex items-center text-[#0f172a] ${className}`}>{children}</div>
    </div>
  );
}

function Guardar({ yaIncluido }: { yaIncluido: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary text-sm">
      {pending ? "Guardando..." : yaIncluido ? "Guardar cambios" : "Incluir en la matriz"}
    </button>
  );
}

export default function MatrizRpsForm(props: {
  caseId: string;
  studentId: string;
  mes: string;
  yaIncluido: boolean;
  sexual: boolean;
  agresora: boolean;
  institucion: { amie: string; nombre: string };
  celdas: CeldaRps[];
  distrito: { tramite: string; ingreso: string };
  action: (formData: FormData) => Promise<void>;
}) {
  const { celdas, agresora, sexual, mes } = props;
  const router = useRouter();
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(celdas.map((c) => [c.clave, c.valor])));
  const [tocado, setTocado] = useState(false);
  /** Valores traídos de la ficha del otro estudiante, para marcarlos como precargados. */
  const [deOtraFicha, setDeOtraFicha] = useState<Record<string, string>>({});
  const cambiar = (clave: string, valor: string) => {
    setTocado(true);
    setV((p) => ({ ...p, [clave]: valor }));
  };

  /** Columnas que no corresponden a este caso según lo ya elegido: quedan en gris y no se cuentan. */
  const noAplica = (c: CeldaRps): string => {
    if ((c.seccion === "infractora" || c.seccion === "acompanamiento_infractora") && !agresora && !CON_INFRACTOR.includes(v.case_type)) return "Solo en violencia física, psicológica y acoso escolar";
    if (c.clave === "nacionalidad_indigena" && v.student_ethnicity && v.student_ethnicity !== "Indígena") return "Solo si la etnia es Indígena";
    if (c.clave === "student_disability_type" && v.student_has_disability === "No") return "No tiene discapacidad";
    return "";
  };
  const contables = celdas.filter((c) => c.clave !== "observations" && !noAplica(c));
  const llenas = contables.filter((c) => v[c.clave]).length;

  const campo = (c: CeldaRps, claro: string) => {
    const id = `rps-${c.clave}`;
    const motivo = noAplica(c);
    if (motivo) return <Celda key={c.clave} columna={c.columna} etiqueta={c.etiqueta} claro={claro} className="bg-[#e2e8f0]"><span className="px-2 text-[11px] text-[#334155]">{motivo}</span></Celda>;
    if (c.deFicha) {
      return (
        <Celda key={c.clave} columna={c.columna} etiqueta={c.etiqueta} claro={claro} className={c.valor ? "bg-[#ffffff]" : "bg-[#fef3c7]"}>
          <span className="px-2 py-1 text-xs">
            {c.valor ? (c.tipo === "fecha" ? fecha(c.valor) : c.valor) : "Falta en su ficha"}{" "}
            <Link href={`/estudiantes/${props.studentId}`} className="text-[11px] text-[#1d4ed8] underline whitespace-nowrap">{c.valor ? "ver ficha" : "completar"}</Link>
          </span>
        </Celda>
      );
    }
    const valor = v[c.clave];
    const comun = {
      id,
      name: c.clave,
      value: valor,
      required: c.clave === "case_type",
      title: valor,
      className: "w-full min-w-0 h-full min-h-[40px] bg-transparent [color-scheme:light] px-2 text-xs text-[#0f172a] outline-none focus:ring-2 focus:ring-inset focus:ring-brand-500",
    };
    return (
      <Celda key={c.clave} columna={c.columna} etiqueta={c.etiqueta + (c.clave === "case_type" ? " *" : "")} claro={claro} para={id} className={valor ? "bg-[#ffffff]" : "bg-[#fef3c7]"}>
        {c.tipo === "lista" ? (
          <select {...comun} onChange={(e) => cambiar(c.clave, e.target.value)}>
            <option value="">Elegir...</option>
            {c.opciones.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : (
          <input {...comun} type={c.tipo === "fecha" ? "date" : c.tipo === "numero" ? "number" : "text"} min={c.tipo === "numero" ? 0 : undefined} max={c.tipo === "numero" ? 120 : undefined} onChange={(e) => cambiar(c.clave, e.target.value)} />
        )}
        {((c.precargado && valor === c.valor) || (!!valor && deOtraFicha[c.clave] === valor)) && <span className="pr-1.5 text-[#15803d] text-xs" title="Precargado de lo registrado en SADEX" aria-label="Precargado de lo registrado en SADEX">✓</span>}
      </Celda>
    );
  };

  const gris = (columna: string, etiqueta: string, claro: string, texto: string) => (
    <Celda key={columna} columna={columna} etiqueta={etiqueta} claro={claro} className="bg-[#e2e8f0]"><span className="px-2 text-xs text-[#334155]">{texto}</span></Celda>
  );

  const bloques = BLOQUES.map((b) => {
    const suyas = celdas.filter((c) => c.seccion === b.seccion);
    let contenido: React.ReactNode;
    if (b.seccion === "ubicacion") {
      contenido = [
        gris("B – F", "ZONA, PROVINCIA, CANTÓN, PARROQUIA Y DISTRITO", b.claro, "No llenar"),
        <Celda key="G" columna="G" etiqueta="CÓDIGO AMIE" claro={b.claro} className={props.institucion.amie ? "bg-[#ffffff]" : "bg-[#fef3c7]"}><span className="px-2 text-xs">{props.institucion.amie || "Falta en Configuración"}</span></Celda>,
        <Celda key="H" columna="H" etiqueta="NOMBRE INSTITUCIÓN EDUCATIVA" claro={b.claro}><span className="px-2 text-xs">{props.institucion.nombre}</span></Celda>,
        gris("I – N", "SOSTENIMIENTO, TIPO, ÁREA, JURISDICCIÓN, MODALIDAD Y JORNADA", b.claro, "No llenar"),
      ];
    } else {
      contenido = suyas.flatMap((c) => {
        const x = [campo(c, b.claro)];
        if (c.columna === "W") x.push(gris("X", "EDAD", b.claro, edad(v[c.clave]) ? `${edad(v[c.clave])} (se calcula)` : "Se calcula"));
        if (c.columna === "Z") x.push(gris("AA", "NIVEL EDUCATIVO", b.claro, nivelEducativo(v[c.clave]) || "Se calcula"));
        if (c.columna === "AH") x.push(gris("AI", "VERIFICABLE (Acompañamiento y/o Restitución)", b.claro, "No llenar"));
        if (c.columna === "AS") x.push(gris("AT", "VERIFICABLE (Acompañamiento y/o Restitución)", b.claro, "No llenar"));
        return x;
      });
    }
    return (
      <section key={b.seccion} className="mb-4 rounded-sm overflow-hidden bg-[#ffffff] border border-[#94a3b8]">
        <h2 style={{ backgroundColor: b.color, color: b.texto }} className="px-3 py-1.5 text-center text-xs font-bold">{b.titulo}</h2>
        {b.seccion === (agresora ? "victima" : "infractora") && suyas.some((c) => !noAplica(c)) && (
          <BuscarEstudiante
            caseId={props.caseId}
            persona={agresora ? "La presunta víctima" : "La presunta persona infractora"}
            onElegir={(e) => {
              setTocado(true);
              setDeOtraFicha(e.valores);
              setV((p) => ({ ...p, ...e.valores }));
            }}
          />
        )}
        {b.seccion === "observaciones" ? (
          <div className="bg-[#ffffff]">
            <div style={{ backgroundColor: b.claro }} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 border-y border-[#94a3b8]">
              <label htmlFor="rps-observations" className="text-[11px] font-semibold text-[#0f172a]"><span className="font-normal text-[#334155]">BC</span> {suyas[0].etiqueta}</label>
              <AIAssistButton targetId="rps-observations" caseId={props.caseId} fieldLabel="Observaciones en matriz de riesgo" />
            </div>
            <textarea id="rps-observations" name="observations" rows={3} defaultValue={suyas[0].valor} onChange={() => setTocado(true)} className="block w-full bg-[#ffffff] [color-scheme:light] px-2 py-1.5 text-xs text-[#0f172a] outline-none focus:ring-2 focus:ring-inset focus:ring-brand-500" />
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] pl-px pt-px">{contenido}</div>
        )}
      </section>
    );
  });

  return (
    <form action={props.action}>
      <div className="card p-4 mb-4 flex flex-wrap items-end justify-between gap-4">
        <label className="text-xs text-slate-600">
          Mes de reporte *
          <input
            type="month"
            name="report_month"
            required
            defaultValue={mes}
            className="input text-sm mt-1"
            onChange={(e) => {
              const m = e.target.value;
              if (!/^20\d{2}-\d{2}$/.test(m) || m === mes) return;
              if (tocado && !window.confirm("Hay cambios sin guardar. ¿Cambiar de mes y descartarlos?")) e.target.value = mes;
              else router.push(`/casos/${props.caseId}/matriz-rps?mes=${m}`);
            }}
          />
        </label>
        {!sexual && (
          <div className="text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800" aria-live="polite">{llenas} de {contables.length} columnas llenas</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1">
              <span><span className="text-green-700">✓</span> Precargado del expediente: revísalo</span>
              <span><span className="inline-block w-3 h-3 align-middle border border-[#94a3b8] bg-[#fef3c7]" /> Por completar</span>
              <span><span className="inline-block w-3 h-3 align-middle border border-[#94a3b8] bg-[#e2e8f0]" /> No se llena</span>
            </p>
          </div>
        )}
        <Guardar yaIncluido={props.yaIncluido} />
      </div>

      {agresora && !sexual && (
        <p role="note" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Este estudiante está registrado como presunta persona agresora: sus datos van en el bloque verde. Completa los de la presunta víctima: si estudia en la institución, búscala en su bloque.
        </p>
      )}
      {sexual ? (
        <p role="note" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          El formato RPS-EIS no incluye violencia sexual, así que este caso no sale en ese Excel. Se reporta en la matriz de tipologías; aquí puedes guardar los datos que ella usa.
        </p>
      ) : (
        bloques
      )}

      <details open={sexual} className="card p-4 mb-4">
        <summary className="text-sm text-brand-700 cursor-pointer">Datos para otras matrices del distrito</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <label className="block text-xs text-slate-600">N° trámite en distrito<input name="district_case_number" defaultValue={props.distrito.tramite} className="input text-sm mt-1" /></label>
          <label className="block text-xs text-slate-600">Fecha de ingreso en distrito<input type="date" name="district_intake_date" defaultValue={props.distrito.ingreso} className="input text-sm mt-1" /></label>
        </div>
      </details>
      <div className="flex justify-end"><Guardar yaIncluido={props.yaIncluido} /></div>
    </form>
  );
}
