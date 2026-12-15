"use client";

// Ubicación del domicilio para el croquis del registro acumulativo:
// buscar la dirección (con sugerencias mientras se escribe y varios resultados
// para elegir), pegar un enlace de Google Maps o coordenadas, o marcar a mano.
// Debajo del mapa se muestra el nombre de la calle y el barrio del punto marcado.
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Lugar } from "@/lib/croquisLugares";
import { buscarLugaresAction, nombreDelPuntoAction, sugerirLugaresAction } from "./registroActions";

const LocationPicker = dynamic(() => import("@/components/LocationPicker"), { ssr: false });

const redondear = (n: number) => Math.round(n * 1e6) / 1e6;

export default function CroquisUbicacion({
  direccion,
  lat,
  lng,
  onChange,
}: {
  direccion: string;
  lat: number | null;
  lng: number | null;
  onChange: (lat: number | null, lng: number | null) => void;
}) {
  const [consulta, setConsulta] = useState(direccion);
  const [escrito, setEscrito] = useState(false); // solo se sugieren lugares si la persona escribió
  const [sugerencias, setSugerencias] = useState<Lugar[]>([]);
  const [resultados, setResultados] = useState<Lugar[]>([]);
  const [elegido, setElegido] = useState<number | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [mapaKey, setMapaKey] = useState(0);
  const [lugarPunto, setLugarPunto] = useState<string | null>(null);
  const pedido = useRef(0);

  // Sugerencias mientras se escribe (con pausa, para no consultar en cada tecla).
  useEffect(() => {
    if (!escrito) return;
    const q = consulta.trim();
    if (q.length < 4 || /^https?:\/\//i.test(q)) {
      setSugerencias([]);
      return;
    }
    const n = ++pedido.current;
    const t = setTimeout(async () => {
      const lista = await sugerirLugaresAction(q);
      if (n === pedido.current) setSugerencias(lista);
    }, 700);
    return () => clearTimeout(t);
  }, [consulta, escrito]);

  // Nombre de la calle y el barrio del punto marcado.
  useEffect(() => {
    if (lat == null || lng == null) {
      setLugarPunto(null);
      return;
    }
    let vigente = true;
    const t = setTimeout(async () => {
      const nombre = await nombreDelPuntoAction(lat, lng);
      if (vigente) setLugarPunto(nombre);
    }, 1200);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [lat, lng]);

  const irA = (l: Lugar) => {
    onChange(redondear(l.lat), redondear(l.lng));
    setMapaKey((k) => k + 1);
  };

  const elegirSugerencia = (l: Lugar) => {
    setConsulta(l.detalle ? `${l.nombre}, ${l.detalle}` : l.nombre);
    setEscrito(false);
    setSugerencias([]);
    setResultados([]);
    setElegido(null);
    irA(l);
    setMsg("Punto ubicado. Si la casa está en otro sitio de la calle, arrastra el marcador.");
  };

  const buscar = async (el: HTMLElement) => {
    let texto = consulta.trim();
    if (!texto) {
      // Campo vacío: se usa lo escrito en Dirección y Barrio del formulario del estudiante.
      const form = el.closest("form");
      const campo = (n: string) => ((form?.elements.namedItem(n) as HTMLInputElement | null)?.value || "").trim();
      texto = [campo("address"), campo("neighborhood")].filter(Boolean).join(", ");
      if (texto) setConsulta(texto);
    }
    if (!texto) {
      setMsg("Escribe la dirección (calle principal y secundaria, barrio, ciudad) o marca el punto a mano en el mapa.");
      return;
    }
    pedido.current++;
    setSugerencias([]);
    setEscrito(false);
    setBuscando(true);
    setMsg(null);
    const res = await buscarLugaresAction(texto);
    setBuscando(false);
    if (!res.lugares.length) {
      setResultados([]);
      setElegido(null);
      setMsg(
        "No se encontró esa dirección. Prueba solo con la calle principal y la ciudad (ej.: «Av. Amazonas, Quito»), el barrio, un lugar conocido cercano (escuela, parque, iglesia) o pega el enlace de Google Maps."
      );
      return;
    }
    setResultados(res.exacto ? [] : res.lugares);
    setElegido(0);
    irA(res.lugares[0]);
    setMsg(
      res.exacto
        ? "Punto tomado del enlace o de las coordenadas."
        : res.aproximado
          ? "No se encontró la dirección exacta: se marcó el lugar más parecido. Elige otro de la lista o arrastra el marcador hasta la casa."
          : res.lugares.length > 1
            ? "Se marcó el primer resultado. Si no es el correcto, elige otro de la lista o arrastra el marcador."
            : "Punto ubicado. Revisa y arrastra el marcador si hace falta."
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="label !mb-0" htmlFor="croquis_buscar">
          Ubicación del domicilio para el croquis
        </label>
        {lat != null && (
          <button
            type="button"
            className="text-xs text-rose-600 underline"
            onClick={() => {
              onChange(null, null);
              setMapaKey((k) => k + 1);
              setMsg(null);
              setResultados([]);
              setElegido(null);
            }}
          >
            Quitar ubicación
          </button>
        )}
      </div>

      <div className="relative">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="croquis_buscar"
            className="input flex-1"
            value={consulta}
            autoComplete="off"
            onChange={(e) => {
              setConsulta(e.target.value);
              setEscrito(true);
            }}
            onKeyDown={(e) => {
              // Enter busca en el mapa en vez de enviar el formulario.
              if (e.key === "Enter") {
                e.preventDefault();
                if (!buscando) void buscar(e.currentTarget);
              } else if (e.key === "Escape") {
                setSugerencias([]);
              }
            }}
            onBlur={() => setTimeout(() => setSugerencias([]), 200)}
            placeholder="Ej.: Av. General Enríquez y Venezuela, Sangolquí"
            aria-label="Dirección a buscar en el mapa"
          />
          <button
            type="button"
            className="btn-secondary text-xs whitespace-nowrap"
            onClick={(e) => buscar(e.currentTarget)}
            disabled={buscando}
          >
            {buscando ? "Buscando..." : "🔎 Buscar en el mapa"}
          </button>
        </div>
        {sugerencias.length > 0 && (
          <ul
            className="absolute z-[1200] mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
            role="listbox"
            aria-label="Lugares sugeridos"
          >
            {sugerencias.map((l, i) => (
              <li key={`${l.lat},${l.lng},${i}`}>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-indigo-50 dark:hover:bg-slate-800"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => elegirSugerencia(l)}
                >
                  <span className="font-medium">{l.nombre}</span>
                  {l.detalle && <span className="block text-xs text-slate-500">{l.detalle}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Escribe la calle principal y la ciudad y elige una de las sugerencias. Si conoces un lugar cercano (escuela, parque,
        tienda), búscalo y arrastra el marcador a la casa. También puedes pegar un enlace de Google Maps o coordenadas.
      </p>

      {msg && <p className="text-xs text-slate-700 dark:text-slate-300">{msg}</p>}

      {resultados.length > 1 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700">
          <p className="px-3 pt-2 text-xs font-semibold text-slate-600">Resultados (toca uno para marcarlo):</p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {resultados.map((l, i) => (
              <li key={`${l.lat},${l.lng},${i}`}>
                <button
                  type="button"
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-indigo-50 dark:hover:bg-slate-800 ${
                    elegido === i ? "bg-indigo-50 dark:bg-slate-800" : ""
                  }`}
                  onClick={() => {
                    setElegido(i);
                    irA(l);
                  }}
                >
                  <span className="font-medium">
                    {elegido === i ? "📍 " : ""}
                    {l.nombre}
                  </span>
                  {l.detalle && <span className="block text-xs text-slate-500">{l.detalle}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <LocationPicker
        key={mapaKey}
        latName="croquis_mapa_lat"
        lngName="croquis_mapa_lng"
        defaultLat={lat}
        defaultLng={lng}
        onChange={(la, ln) => {
          if (redondear(la) !== lat || redondear(ln) !== lng) onChange(redondear(la), redondear(ln));
        }}
      />

      {lat != null && lng != null && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="text-slate-700 dark:text-slate-300">
            📍 Punto marcado: <strong>{lugarPunto || `${lat}, ${lng}`}</strong>
          </span>
          <a
            className="underline text-indigo-700"
            target="_blank"
            rel="noreferrer"
            href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
          >
            Ver este punto en Google Maps
          </a>
        </div>
      )}
      <p className="text-xs text-slate-500">
        El mapa sale en el croquis de la ficha y del Word. La búsqueda envía solo la dirección o el punto (sin el nombre del
        estudiante) al servicio de mapas de OpenStreetMap.
      </p>
    </div>
  );
}
