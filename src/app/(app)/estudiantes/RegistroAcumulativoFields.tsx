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
import type { CampoSugerible, InfoExistente, ModoExpedientes, Sugerencia } from "@/lib/registroSugerencias";
import AIAssistButton from "@/components/AIAssistButton";
import dynamic from "next/dynamic";
import { buscarDireccionAction } from "./registroActions";

const LocationPicker = dynamic(() => import("@/components/LocationPicker"), { ssr: false });

const PARRAFOS = ["antecedentes_familiares", "antecedentes_medicos_familiares", "antecedentes_academicos", "observaciones", "croquis_descripcion"] as const;
type Parrafo = (typeof PARRAFOS)[number];

const AI_PURPOSE =
  "Registro acumulativo general del estudiante (ficha de datos informativos del DECE). Redacción breve, objetiva y descriptiva, sin juicios ni diagnósticos, con enfoque de derechos.";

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
  info,
  contextoIA,
  direccion = "",
}: {
  initialJson?: string | null;
  /** Información que SADEX ya tiene del estudiante, con detalle y como mención general. */
  info?: InfoExistente;
  /** La misma información, sin datos identificativos, para la ayuda de IA (según el modo). */
  contextoIA?: Record<ModoExpedientes, string>;
  /** Dirección guardada del estudiante, para buscarla en el mapa si el formulario no la tiene. */
  direccion?: string;
  /** El estudiante es de Bachillerato Técnico: la grilla dice "BT" en vez de "BGU". */
  tecnico?: boolean;
}) {
  const labels = gradeLabelsFor(tecnico);
  // Los párrafos vacíos se precargan con la información más reciente que ya existe en SADEX,
  // con detalle o como mención general de los expedientes, según elija el profesional.
  const sugerenciasDe = (modo: ModoExpedientes) => (modo === "DETALLE" ? info?.detalle : info?.general) || {};
  const precargar = (base: Registro, modo: ModoExpedientes, previos: Partial<Record<CampoSugerible, Sugerencia>>) => {
    const out = { ...base };
    const usados: Partial<Record<CampoSugerible, Sugerencia>> = {};
    for (const campo of ["antecedentes_familiares", "antecedentes_academicos", "observaciones"] as CampoSugerible[]) {
      // Solo se toca un campo vacío o que sigue con el texto precargado sin editar.
      const intacto = !out[campo].trim() || (previos[campo] && out[campo] === previos[campo]!.texto);
      if (!intacto) continue;
      const primera = sugerenciasDe(modo)[campo]?.[0];
      out[campo] = primera ? primera.texto : "";
      if (primera) usados[campo] = primera;
    }
    return { registro: out, usados };
  };
  const [inicial] = useState(() => {
    const base = parseRegistro(initialJson);
    return precargar(base, base.modo_expedientes, {});
  });
  const [r, setR] = useState<Registro>(inicial.registro);
  const [precargados, setPrecargados] = useState(inicial.usados);
  const sugerencias = sugerenciasDe(r.modo_expedientes);
  const hayExpedientes = Boolean(info && (Object.keys(info.detalle).length || Object.keys(info.general).length));
  const cambiarModo = (modo: ModoExpedientes) => {
    const { registro, usados } = precargar({ ...r, modo_expedientes: modo }, modo, precargados);
    setR(registro);
    setPrecargados(usados);
  };
  const ctxIA = contextoIA?.[r.modo_expedientes] || "";

  // Croquis: ubicación del domicilio en el mapa, buscada por la dirección o marcada a mano.
  const [mapaKey, setMapaKey] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const [mapaMsg, setMapaMsg] = useState<string | null>(null);
  // Dirección a buscar: editable; empieza con la dirección registrada del estudiante.
  const [consulta, setConsulta] = useState(direccion);
  const buscarEnMapa = async (el: HTMLElement) => {
    let texto = consulta.trim();
    if (!texto) {
      // Si el campo está vacío, se usa lo escrito en Dirección y Barrio del formulario del estudiante.
      const form = el.closest("form");
      const campo = (n: string) => ((form?.elements.namedItem(n) as HTMLInputElement | null)?.value || "").trim();
      texto = [campo("address"), campo("neighborhood")].filter(Boolean).join(", ");
      if (texto) setConsulta(texto);
    }
    if (!texto) {
      setMapaMsg("Escribe la dirección (calle, barrio, ciudad) o marca el punto a mano en el mapa.");
      return;
    }
    setBuscando(true);
    setMapaMsg(null);
    const res = await buscarDireccionAction(texto);
    setBuscando(false);
    if ("error" in res) {
      setMapaMsg(res.error);
      return;
    }
    setR((p) => ({ ...p, croquis_lat: res.lat, croquis_lng: res.lng }));
    setMapaKey((k) => k + 1);
    setMapaMsg(
      res.aproximado
        ? `Ubicación aproximada (no se encontró la dirección exacta): ${res.encontrado}. Mueve el marcador al domicilio.`
        : `Encontrado: ${res.encontrado}. Revisa el punto y arrástralo si hace falta.`
    );
  };

  // Párrafo largo: con ayuda de IA y, si hay, la información existente en SADEX para elegir.
  const parrafo = (k: Parrafo, label: string, rows = 3) => {
    const lista = sugerencias[k as CampoSugerible] || [];
    const pre = precargados[k as CampoSugerible];
    const fuente = pre && r[k] === pre.texto ? pre.fuente : undefined;
    return (
      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="label" htmlFor={`reg_${k}`}>{label}</label>
          <AIAssistButton
            targetId={`reg_${k}`}
            fieldLabel={label}
            documentType="REGISTRO_ACUMULATIVO_GENERAL"
            sectionPurpose={AI_PURPOSE}
            customContext={ctxIA ? `Información ya registrada en SADEX sobre el estudiante:\n${ctxIA}` : undefined}
            // Solo los otros párrafos del registro: no se envían nombre, cédula ni dirección del formulario.
            relatedFieldIds={PARRAFOS.filter((p) => p !== k).map((p) => `reg_${p}`)}
            compact
          />
        </div>
        <textarea id={`reg_${k}`} aria-label={label} className="textarea" rows={rows} {...text(k)} />
        {fuente && (
          <p className="mt-1 text-xs text-amber-700">
            Precargado de: {fuente}.{pre?.sensible ? " Viene de un expediente delicado: el representante firma este registro." : ""} Revísalo antes de guardar.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => {
                set(k, "");
                setPrecargados((p) => ({ ...p, [k]: undefined }));
              }}
            >
              Vaciar
            </button>
          </p>
        )}
        {lista.length > (fuente ? 1 : 0) && (
          <details className="mt-1 text-xs text-slate-600">
            <summary className="cursor-pointer">Información existente en SADEX ({lista.length})</summary>
            <ul className="mt-1 space-y-1">
              {lista.map((s, i) => (
                <li key={i} className="rounded border border-slate-200 p-2">
                  <div className="font-medium">
                    {s.fuente}
                    {s.sensible && <span className="ml-1 text-amber-700">· expediente delicado</span>}
                  </div>
                  <div className="whitespace-pre-line line-clamp-4">{s.texto}</div>
                  <button
                    type="button"
                    className="mt-1 underline text-indigo-700"
                    onClick={() => setR((p) => ({ ...p, [k]: p[k].trim() ? `${p[k].trim()}\n\n${s.texto}` : s.texto }))}
                  >
                    Añadir al campo
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    );
  };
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
      {hayExpedientes && (
        <fieldset className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
          <legend className="px-1 text-xs font-semibold text-amber-800">Información de los casos del DECE en este registro</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <label className="inline-flex items-center gap-1.5">
              <input type="radio" checked={r.modo_expedientes === "GENERAL"} onChange={() => cambiarModo("GENERAL")} />
              Mencionar de forma general
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="radio" checked={r.modo_expedientes === "DETALLE"} onChange={() => cambiarModo("DETALLE")} />
              Redactar el caso con detalle
            </label>
          </div>
          <p className="mt-1 text-xs text-amber-800">
            {r.modo_expedientes === "GENERAL"
              ? "Solo se indica que el estudiante recibe acompañamiento del DECE, sin el relato ni el tipo de caso."
              : "Se precarga lo redactado en entrevistas, informes y visitas. El representante firma este registro: revisa lo que quede escrito."}{" "}
            Los párrafos que ya editaste no se cambian.
          </p>
        </fieldset>
      )}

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
        <div className="md:col-span-2">{parrafo("antecedentes_familiares", "Descripción de la estructura familiar – antecedentes familiares")}</div>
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
        <div className="md:col-span-2">{parrafo("antecedentes_medicos_familiares", "Antecedentes médicos familiares", 2)}</div>
      </div>

      <h4 className="text-xs font-semibold uppercase text-slate-500">Antecedentes académicos, observaciones y croquis</h4>
      <div className="grid grid-cols-1 gap-4">
        {parrafo("antecedentes_academicos", "Antecedentes académicos (fecha de ingreso a la UE; procedencia; repetición de años; asignaturas)")}
        {parrafo("observaciones", "Observaciones", 2)}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="label !mb-0" htmlFor="croquis_buscar">Ubicación del domicilio para el croquis</label>
            <div className="flex gap-2">
              {r.croquis_lat != null && (
                <button
                  type="button"
                  className="text-xs text-rose-600 underline"
                  onClick={() => {
                    setR((p) => ({ ...p, croquis_lat: null, croquis_lng: null }));
                    setMapaKey((k) => k + 1);
                    setMapaMsg(null);
                  }}
                >
                  Quitar ubicación
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="croquis_buscar"
              className="input flex-1"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              onKeyDown={(e) => {
                // Enter busca en el mapa en vez de enviar el formulario.
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (!buscando) void buscarEnMapa(e.currentTarget);
                }
              }}
              placeholder="Ej.: Av. General Enríquez y Venezuela, Sangolquí"
              aria-label="Dirección a buscar en el mapa"
            />
            <button type="button" className="btn-secondary text-xs whitespace-nowrap" onClick={(e) => buscarEnMapa(e.currentTarget)} disabled={buscando}>
              {buscando ? "Buscando..." : "🔎 Buscar en el mapa"}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Escribe calle principal y secundaria, barrio y ciudad. Si no aparece exacta, se ubica el barrio o la ciudad y puedes mover el marcador.
          </p>
          {mapaMsg && <p className="text-xs text-slate-600">{mapaMsg}</p>}
          <LocationPicker
            key={mapaKey}
            latName="croquis_mapa_lat"
            lngName="croquis_mapa_lng"
            defaultLat={r.croquis_lat}
            defaultLng={r.croquis_lng}
            onChange={(lat, lng) => setR((p) => ({ ...p, croquis_lat: Math.round(lat * 1e6) / 1e6, croquis_lng: Math.round(lng * 1e6) / 1e6 }))}
          />
          {r.croquis_lat != null && r.croquis_lng != null && (
            <a
              className="text-xs underline text-indigo-700"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps/search/?api=1&query=${r.croquis_lat},${r.croquis_lng}`}
            >
              Ver este punto en Google Maps
            </a>
          )}
          <p className="text-xs text-slate-500">
            El mapa sale en el croquis de la ficha y del Word. La búsqueda envía solo la dirección (sin el nombre) al servicio de mapas de OpenStreetMap.
          </p>
        </div>
        {parrafo("croquis_descripcion", "Croquis del domicilio — descripción breve (el croquis se dibuja a mano en la hoja impresa)", 2)}
      </div>
    </details>
  );
}
