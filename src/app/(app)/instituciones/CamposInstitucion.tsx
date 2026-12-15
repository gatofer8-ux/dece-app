"use client";

import { useEffect, useRef, useState } from "react";
import { codigoDistrito, perfilDeDistrito } from "@/lib/formatosDistrito";
import type { DistritoCatalogo, InstitucionCatalogo } from "@/lib/catalogoAmie";

export interface ValoresInstitucion {
  name: string;
  amie_code: string;
  district: string;
  district_code: string;
  zona: string;
  circuit: string;
  address: string;
}

const etiquetaDistrito = (d: DistritoCatalogo) => `${d.codigo} ${d.nombre} – ${d.provincia}`;

/**
 * Datos de la institución con buscador en el catálogo oficial: al escribir el AMIE o el
 * nombre se ofrecen las instituciones del país y, al elegir una, se llenan el nombre, el
 * AMIE, el distrito, la zona y la dirección. El distrito se elige de la lista de todos los
 * distritos. Todo queda editable a mano por si el catálogo tiene algún error.
 */
export default function CamposInstitucion({
  distritos,
  inicial,
  compacto = false,
}: {
  distritos: DistritoCatalogo[];
  inicial: ValoresInstitucion;
  compacto?: boolean;
}) {
  const [v, setV] = useState<ValoresInstitucion>(inicial);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<InstitucionCatalogo[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const set = (k: keyof ValoresInstitucion, val: string) => setV((x) => ({ ...x, [k]: val }));

  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setRes([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await fetch(`/api/catalogo/instituciones?q=${encodeURIComponent(q.trim())}`);
        const j = (await r.json()) as { resultados: InstitucionCatalogo[] };
        setRes(j.resultados || []);
        setAbierto(true);
      } catch {
        setRes([]);
      } finally {
        setBuscando(false);
      }
    }, 250);
    return () => clearTimeout(timer.current);
  }, [q]);

  function elegir(i: InstitucionCatalogo) {
    setV((x) => ({
      ...x,
      name: i.nombre,
      amie_code: i.amie,
      district: i.distrito ? `${i.distrito} ${i.distritoNombre}` : x.district,
      district_code: i.distrito || x.district_code,
      zona: i.zona || x.zona,
      address: i.direccion || x.address,
    }));
    setAviso(`Datos tomados del catálogo: ${i.nombre} (${i.amie}). Revísalos y corrige lo que haga falta.`);
    setAbierto(false);
    setQ("");
  }

  function elegirDistrito(texto: string) {
    set("district", texto);
    const cod = codigoDistrito(texto);
    const d = cod ? distritos.find((x) => x.codigo === cod) : undefined;
    if (d) {
      setV((x) => ({ ...x, district: `${d.codigo} ${d.nombre}`, district_code: d.codigo, zona: x.zona || d.zona }));
    }
  }

  const cod = codigoDistrito(v.district, v.district_code);
  const enCatalogo = cod ? distritos.find((d) => d.codigo === cod) : undefined;
  const perfil = perfilDeDistrito(cod);
  const grid = compacto ? "grid grid-cols-2 gap-3" : "space-y-4";

  return (
    <div className="space-y-4">
      <div className="relative">
        <label className="label text-xs" htmlFor="buscar-amie">🔎 Buscar en el catálogo del Ministerio (código AMIE o nombre)</label>
        <input
          id="buscar-amie"
          className="input"
          value={q}
          autoComplete="off"
          placeholder="Ej.: 18H00313 o Santa Rosa Ambato"
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => res.length && setAbierto(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (res[0]) elegir(res[0]);
            }
            if (e.key === "Escape") setAbierto(false);
          }}
        />
        {buscando && <p className="text-[11px] text-slate-400 mt-1">Buscando…</p>}
        {abierto && q.trim().length >= 2 && !buscando && (
          <ul className="absolute z-20 mt-1 w-full max-h-72 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg">
            {res.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">Sin resultados. Puedes llenar los datos a mano.</li>}
            {res.map((i) => (
              <li key={i.amie}>
                <button
                  type="button"
                  onClick={() => elegir(i)}
                  className="w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800"
                >
                  <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                    {i.nombre} <span className="font-mono text-xs text-slate-500">· {i.amie}</span>
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {i.distrito} {i.distritoNombre} · {i.canton} / {i.parroquia} · {i.sostenimiento}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {aviso && <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">{aviso}</p>}
      </div>

      <div className={grid}>
        <div className={compacto ? "col-span-2" : ""}>
          <label className="label text-xs" htmlFor="inst-name">Nombre de la institución *</label>
          <input id="inst-name" name="name" required className="input" value={v.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div>
          <label className="label text-xs" htmlFor="inst-amie">Código AMIE</label>
          <input id="inst-amie" name="amie_code" className="input font-mono uppercase" value={v.amie_code} onChange={(e) => set("amie_code", e.target.value.toUpperCase())} />
        </div>
        <div>
          <label className="label text-xs" htmlFor="inst-district">Distrito (elige de la lista)</label>
          <input
            id="inst-district"
            name="district"
            list="lista-distritos-ec"
            className="input"
            autoComplete="off"
            value={v.district}
            placeholder="Escribe 18D02, Ambato o Tungurahua"
            onChange={(e) => elegirDistrito(e.target.value)}
          />
          <datalist id="lista-distritos-ec">
            {distritos.map((d) => (
              <option key={d.codigo} value={etiquetaDistrito(d)} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label text-xs" htmlFor="inst-district-code">Código de distrito</label>
          <input
            id="inst-district-code"
            name="district_code"
            className="input font-mono uppercase"
            value={v.district_code}
            placeholder="Ej. 18D02"
            onChange={(e) => {
              // Si el código está en el catálogo, el nombre del distrito se ajusta a ese código
              // para que nunca queden distintos: el código es el que decide los formatos.
              const codigo = e.target.value.toUpperCase();
              const d = distritos.find((x) => x.codigo === codigo.trim());
              setV((x) => ({ ...x, district_code: codigo, ...(d ? { district: `${d.codigo} ${d.nombre}` } : {}) }));
            }}
          />
        </div>
        <div>
          <label className="label text-xs" htmlFor="inst-zona">Coordinación Zonal</label>
          <input id="inst-zona" name="zona" className="input" placeholder="Ej. ZONA 3" value={v.zona} onChange={(e) => set("zona", e.target.value)} />
        </div>
        <div>
          <label className="label text-xs" htmlFor="inst-circuit">Circuito</label>
          <input id="inst-circuit" name="circuit" className="input" value={v.circuit} onChange={(e) => set("circuit", e.target.value)} />
        </div>
        <div className={compacto ? "col-span-2" : ""}>
          <label className="label text-xs" htmlFor="inst-address">Dirección</label>
          <input id="inst-address" name="address" className="input" value={v.address} onChange={(e) => set("address", e.target.value)} />
        </div>
      </div>

      <div
        className={`rounded-lg border px-3 py-2 text-xs ${
          perfil
            ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
            : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        }`}
      >
        {cod ? (
          <>
            Distrito <b>{cod}</b>
            {enCatalogo ? ` (${enCatalogo.nombre}, ${enCatalogo.provincia})` : " — no está en el catálogo; revisa el código"}.{" "}
            {perfil ? (
              <>Usará los formatos <b>{perfil.nombre}</b>.</>
            ) : (
              "Usará los formatos generales de SADEX."
            )}
          </>
        ) : (
          "Sin distrito: usará los formatos generales de SADEX."
        )}
      </div>
    </div>
  );
}
