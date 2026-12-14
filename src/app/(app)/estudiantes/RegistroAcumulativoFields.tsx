"use client";

// Campos del "Registro acumulativo general" que la ficha de SADEX no tenía.
// Se envían juntos en un campo oculto (registro_json); ver src/lib/registroAcumulativo.ts.
import { useState } from "react";
import {
  ESTADO_CIVIL_OPTIONS,
  ESTRUCTURA_OPTIONS,
  GRADE_KEYS,
  gradeLabelsFor,
  PADRES_SITUACION_OPTIONS,
  PARTO_OPTIONS,
  SERVICIOS_OPTIONS,
  VIVIENDA_TENENCIA_OPTIONS,
  VIVIENDA_TIPO_OPTIONS,
  parseRegistro,
  type FamiliarRegistro,
  type GradeKey,
  type Registro,
} from "@/lib/registroAcumulativo";

type Opt = { value: string; label: string };

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "md:col-span-2" : ""}>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

export default function RegistroAcumulativoFields({
  initialJson,
  tecnico = false,
}: {
  initialJson?: string | null;
  /** El estudiante es de Bachillerato Técnico: la grilla dice "BT" en vez de "BGU". */
  tecnico?: boolean;
}) {
  const labels = gradeLabelsFor(tecnico);
  const [r, setR] = useState<Registro>(() => parseRegistro(initialJson));
  const set = <K extends keyof Registro>(k: K, v: Registro[K]) => setR((p) => ({ ...p, [k]: v }));
  const text = (k: keyof Registro) => ({
    value: (r[k] as string) || "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never),
  });

  const multi = (k: "padres_situacion" | "vivienda_tipo" | "servicios", list: Opt[]) => (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {list.map((o) => (
        <label key={o.value} className="inline-flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={r[k].includes(o.value)}
            onChange={(e) => set(k, e.target.checked ? [...r[k], o.value] : r[k].filter((x) => x !== o.value))}
          />
          {o.label}
        </label>
      ))}
    </div>
  );
  const one = (k: "estructura" | "vivienda_tenencia" | "parto", list: Opt[]) => (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {list.map((o) => (
        <label key={o.value} className="inline-flex items-center gap-1.5">
          <input type="radio" checked={r[k] === o.value} onChange={() => set(k, o.value)} />
          {o.label}
        </label>
      ))}
      {r[k] && (
        <button type="button" className="text-xs text-slate-500 underline" onClick={() => set(k, "")}>
          quitar
        </button>
      )}
    </div>
  );
  const yesNo = (k: "tratamiento" | "medicamentos" | "complicaciones") => (
    <select className="input" value={r[k]} onChange={(e) => set(k, e.target.value as Registro[typeof k])}>
      <option value="">—</option>
      <option value="SI">Sí</option>
      <option value="NO">No</option>
    </select>
  );
  const persona = (k: "madre" | "padre" | "representante", title: string) => (
    <>
      <Field label={`Edad — ${title}`}>
        <input className="input" value={r[k].edad} onChange={(e) => set(k, { ...r[k], edad: e.target.value })} />
      </Field>
      <Field label={`Estado civil — ${title}`}>
        <select className="input" value={r[k].estado_civil} onChange={(e) => set(k, { ...r[k], estado_civil: e.target.value })}>
          <option value="">—</option>
          {ESTADO_CIVIL_OPTIONS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </Field>
    </>
  );

  const setGrado = (k: GradeKey, patch: Partial<{ paralelo: string; jornada: "M" | "V" | ""; anio: string }>) =>
    setR((p) => ({
      ...p,
      grados: { ...p.grados, [k]: { paralelo: "", jornada: "", anio: "", ...p.grados[k], ...patch } },
    }));
  const setFamiliar = (i: number, patch: Partial<FamiliarRegistro>) =>
    set("familiares", r.familiares.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const emptyFam: FamiliarRegistro = { nombre: "", parentesco: "", estado_civil: "", edad: "", instruccion: "", ocupacion: "", lugar: "" };

  return (
    <details className="rounded-lg border border-slate-200 p-4 space-y-4" open>
      <summary className="cursor-pointer text-sm font-semibold text-slate-700">
        Registro acumulativo general (formato de la institución)
      </summary>
      <input type="hidden" name="registro_json" value={JSON.stringify(r)} />
      <p className="text-xs text-slate-500">
        Datos del registro acumulativo que no están en el resto de la ficha. El grado actual se toma del curso del estudiante;
        aquí puedes anotar los años anteriores.
      </p>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Grados cursados</h4>
      <div className="overflow-x-auto">
        <table className="text-xs">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="pr-2">Grado</th>
              <th className="pr-2">Paralelo</th>
              <th className="pr-2">Jornada</th>
              <th>Año lectivo</th>
            </tr>
          </thead>
          <tbody>
            {GRADE_KEYS.map((k) => (
              <tr key={k}>
                <td className="pr-2 py-0.5 whitespace-nowrap">{labels[k]}</td>
                <td className="pr-2">
                  <input className="input !py-1 w-16" value={r.grados[k]?.paralelo || ""} onChange={(e) => setGrado(k, { paralelo: e.target.value })} />
                </td>
                <td className="pr-2">
                  <select className="input !py-1" value={r.grados[k]?.jornada || ""} onChange={(e) => setGrado(k, { jornada: e.target.value as "M" | "V" | "" })}>
                    <option value="">—</option>
                    <option value="M">Matutina</option>
                    <option value="V">Vespertina</option>
                  </select>
                </td>
                <td>
                  <input className="input !py-1 w-28" placeholder="2025-2026" value={r.grados[k]?.anio || ""} onChange={(e) => setGrado(k, { anio: e.target.value })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Identificación</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Porcentaje de discapacidad"><input className="input" {...text("disc_porcentaje")} /></Field>
        <Field label="Adaptación curricular (A.C.)"><input className="input" {...text("disc_ac")} /></Field>
        <Field label="Cambios de domicilio" wide><input className="input" {...text("cambios_domicilio")} /></Field>
        <Field label="Teléfonos (si está vacío se usa el del representante)" wide><input className="input" {...text("telefonos")} /></Field>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Datos familiares</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {persona("madre", "madre")}
        {persona("padre", "padre")}
        {persona("representante", "representante (si no es el padre ni la madre)")}
        <Field label="Nombres y números adicionales de referencia (hermanos, tíos, vecinos)" wide>
          <input className="input" {...text("referencias_adicionales")} />
        </Field>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Estructura familiar y situación socioeconómica</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Padres" wide>{multi("padres_situacion", PADRES_SITUACION_OPTIONS)}</Field>
        <Field label="Estructura familiar" wide>{one("estructura", ESTRUCTURA_OPTIONS)}</Field>
        <Field label="Descripción de la estructura familiar – antecedentes familiares" wide>
          <textarea className="textarea" rows={2} {...text("antecedentes_familiares")} />
        </Field>
        <Field label="Hermanos"><input className="input" {...text("hermanos")} /></Field>
        <Field label="Lugar que ocupa"><input className="input" {...text("lugar_que_ocupa")} /></Field>
      </div>
      <div className="space-y-2">
        <p className="label">Familiares con quienes vive</p>
        {r.familiares.map((f, i) => (
          <div key={i} className="grid grid-cols-2 md:grid-cols-8 gap-2 items-end">
            {(
              [
                ["nombre", "Nombre"],
                ["parentesco", "Parentesco"],
                ["estado_civil", "Estado civil"],
                ["edad", "Edad"],
                ["instruccion", "Instrucción"],
                ["ocupacion", "Profesión / ocupación"],
                ["lugar", "Lugar / empresa"],
              ] as [keyof FamiliarRegistro, string][]
            ).map(([k, l]) => (
              <div key={k}>
                <label className="text-[11px] text-slate-500">{l}</label>
                <input className="input !py-1" value={f[k]} onChange={(e) => setFamiliar(i, { [k]: e.target.value })} />
              </div>
            ))}
            <button type="button" className="text-xs text-rose-600 underline pb-2" onClick={() => set("familiares", r.familiares.filter((_, j) => j !== i))}>
              Quitar
            </button>
          </div>
        ))}
        <button type="button" className="btn-secondary text-xs" onClick={() => set("familiares", [...r.familiares, { ...emptyFam }])}>
          + Agregar familiar
        </button>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Condiciones de vivienda</h4>
      <div className="grid grid-cols-1 gap-3">
        <Field label="Tenencia">{one("vivienda_tenencia", VIVIENDA_TENENCIA_OPTIONS)}</Field>
        <Field label="Tipo">{multi("vivienda_tipo", VIVIENDA_TIPO_OPTIONS)}</Field>
        <Field label="Servicios">{multi("servicios", SERVICIOS_OPTIONS)}</Field>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Salud (además de enfermedad y alergias)</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="¿Recibe tratamientos médicos?">{yesNo("tratamiento")}</Field>
        <Field label="¿Cuál tratamiento?"><input className="input" {...text("tratamiento_cual")} /></Field>
        <Field label="¿Utiliza medicamentos?">{yesNo("medicamentos")}</Field>
        <Field label="¿Cuáles medicamentos?"><input className="input" {...text("medicamentos_cual")} /></Field>
        <Field label="Dónde recibe atención" wide><input className="input" {...text("atencion_lugar")} /></Field>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Anamnesis – parto, nacimiento, niñez, adolescencia</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Embarazo" wide><input className="input" {...text("embarazo")} /></Field>
        <Field label="Parto">{one("parto", PARTO_OPTIONS)}</Field>
        <Field label="¿Complicaciones?">{yesNo("complicaciones")}</Field>
        <Field label="Especificar complicaciones" wide><input className="input" {...text("complicaciones_detalle")} /></Field>
        <Field label="Gatear"><input className="input" {...text("gatear")} /></Field>
        <Field label="Caminar"><input className="input" {...text("caminar")} /></Field>
        <Field label="Control de esfínteres – urinal"><input className="input" {...text("esfinter_urinal")} /></Field>
        <Field label="Control de esfínteres – anal"><input className="input" {...text("esfinter_anal")} /></Field>
        <Field label="Destete"><input className="input" {...text("destete")} /></Field>
        <Field label="Balbuceo"><input className="input" {...text("balbuceo")} /></Field>
        <Field label="Primeras palabras"><input className="input" {...text("primeras_palabras")} /></Field>
        <Field label="Primeras oraciones"><input className="input" {...text("primeras_oraciones")} /></Field>
        <Field label="Antecedentes médicos familiares" wide>
          <textarea className="textarea" rows={2} {...text("antecedentes_medicos_familiares")} />
        </Field>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Antecedentes académicos, observaciones y croquis</h4>
      <div className="grid grid-cols-1 gap-4">
        <Field label="Antecedentes académicos (fecha de ingreso a la UE; procedencia; repetición de años; asignaturas)">
          <textarea className="textarea" rows={3} {...text("antecedentes_academicos")} />
        </Field>
        <Field label="Observaciones">
          <textarea className="textarea" rows={2} {...text("observaciones")} />
        </Field>
        <Field label="Croquis del domicilio — descripción breve (el croquis se dibuja a mano en la hoja impresa)">
          <textarea className="textarea" rows={2} {...text("croquis_descripcion")} />
        </Field>
      </div>
    </details>
  );
}
