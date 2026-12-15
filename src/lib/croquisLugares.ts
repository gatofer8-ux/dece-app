// Búsqueda de lugares para ubicar el domicilio en el croquis.
//  - Photon (komoot, datos de OpenStreetMap): tolera direcciones largas o
//    incompletas y devuelve varios lugares cercanos para elegir.
//  - Si no hay resultados, Nominatim con direcciones cada vez más generales
//    (buscarDireccion en croquisMapa.ts).
//  - También acepta coordenadas o un enlace de Google Maps pegado.
//  - Nombre del punto marcado (geocodificación inversa de Nominatim).
// Solo se envía el texto de la dirección o las coordenadas, nunca el nombre del estudiante.
import { buscarDireccion, coordenadasValidas } from "./croquisMapa";

const USER_AGENT = "SADEX-DECE/1.0 (registro acumulativo; https://dece-app-production.up.railway.app)";
/** Rectángulo de Ecuador continental e insular (oeste, sur, este, norte). */
const BBOX_ECUADOR = "-92.1,-5.1,-75.1,1.7";

export interface Lugar {
  lat: number;
  lng: number;
  /** Nombre corto: el lugar o la calle. */
  nombre: string;
  /** Calle, barrio, ciudad, provincia. */
  detalle: string;
}

function unir(partes: (string | undefined | null)[]): string {
  const vistos = new Set<string>();
  return partes
    .map((p) => (p || "").trim())
    .filter((p) => p && !vistos.has(p.toLowerCase()) && vistos.add(p.toLowerCase()))
    .join(", ");
}

// ---------------------------------------------------------------- coordenadas y enlaces
/** Hosts de enlaces cortos de Google Maps que se pueden seguir (nada más, para no abrir otras direcciones). */
const HOSTS_CORTOS = new Set(["maps.app.goo.gl", "goo.gl"]);

/**
 * Coordenadas escritas o pegadas: "-0.3288, -78.4483", o un enlace de Google Maps
 * con "@lat,lng", "!3dlat!4dlng", "?q=lat,lng" o "/search/lat,lng".
 */
export function coordenadasDeTexto(texto: string): { lat: number; lng: number } | null {
  const t = decodeURIComponent(texto.trim()).replace(/\+/g, " ");
  const patrones = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // posición exacta del lugar en enlaces largos
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /\/search\/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /^(-?\d{1,2}\.\d{3,})\s*[,;\s]\s*(-?\d{1,3}\.\d{3,})$/,
  ];
  for (const re of patrones) {
    const m = re.exec(t);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (coordenadasValidas(lat, lng)) return { lat, lng };
    }
  }
  return null;
}

/** Sigue un enlace corto de Google Maps (maps.app.goo.gl) hasta el enlace largo, sin descargar la página. */
async function resolverEnlaceCorto(texto: string): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !HOSTS_CORTOS.has(url.hostname)) return null;
  let actual = url.toString();
  for (let i = 0; i < 4; i++) {
    const res = await fetch(actual, { redirect: "manual", headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(6000) });
    const loc = res.headers.get("location");
    if (!loc) return actual;
    actual = new URL(loc, actual).toString();
    if (coordenadasDeTexto(actual)) return actual;
  }
  return actual;
}

// ---------------------------------------------------------------- Photon
interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

function lugarDePhoton(f: PhotonFeature): Lugar | null {
  const [lng, lat] = f.geometry?.coordinates || [];
  if (!coordenadasValidas(lat, lng)) return null;
  const p = f.properties || {};
  const calle = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ""}` : "";
  const nombre = p.name || calle || p.district || p.city || "";
  if (!nombre) return null;
  return {
    lat,
    lng,
    nombre,
    detalle: unir([p.name ? calle : "", p.district, p.locality, p.city || p.county, p.state]),
  };
}

async function photon(q: string, limit = 6): Promise<Lugar[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&bbox=${BBOX_ECUADOR}`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(7000) });
  if (!res.ok) return [];
  const data = (await res.json()) as { features?: PhotonFeature[] };
  return (data.features || []).map(lugarDePhoton).filter((l): l is Lugar => Boolean(l));
}

/**
 * Versiones más simples de una dirección escrita a mano: sin numeración de
 * casa/lote/manzana y, en intersecciones ("Bolívar y Sucre"), solo la calle principal.
 */
export function simplificarDireccion(texto: string): string[] {
  const sinNumeros = texto
    // "Lote 26", "Mz. B3", "Casa 12A", "Km 5", "N° 45", "#12": solo si llevan un número, para no borrar nombres como "Nogales".
    .replace(/\b(lote|casa|mz|manzana|villa|dpto|departamento|piso|km)\.?\s*[\w-]*\d[\w-]*/gi, " ")
    .replace(/(\bn[°º]|\bnro\.?|\bno\.|#)\s*[\w-]+/gi, " ")
    .replace(/\b[A-Z]{1,2}\d+[-‐]\d+\b/gi, " ") // numeración tipo "Oe3-45" o "N24-151"
    .replace(/\s{2,}/g, " ")
    .replace(/\s+,/g, ",")
    .trim();
  const principal = sinNumeros
    .split(",")
    .map((p) => p.replace(/\s+(y|e|entre)\s+.*$/i, "").trim())
    .filter(Boolean)
    .join(", ");
  return [...new Set([sinNumeros, principal])].filter((v) => v && v !== texto.trim());
}

function normal(t: string): string {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
}

/**
 * Prioriza los lugares que están en la ciudad o barrio escritos al final de la
 * dirección ("..., Riobamba"): si alguno coincide, se descartan los de otros lugares.
 */
export function priorizarPorCiudad(texto: string, lugares: Lugar[]): Lugar[] {
  const partes = texto.split(",").map((p) => normal(p).trim()).filter((p) => p.length >= 3);
  if (partes.length < 2) return lugares;
  const ciudad = partes[partes.length - 1];
  const enCiudad = lugares.filter((l) => normal(l.detalle).includes(ciudad));
  return enCiudad.length ? enCiudad : lugares;
}

function sinRepetidos(lista: Lugar[], max: number): Lugar[] {
  const out: Lugar[] = [];
  for (const l of lista) {
    // Dos resultados a menos de ~30 m con el mismo nombre son el mismo lugar.
    if (out.some((o) => o.nombre === l.nombre && Math.abs(o.lat - l.lat) < 0.0003 && Math.abs(o.lng - l.lng) < 0.0003)) continue;
    out.push(l);
    if (out.length >= max) break;
  }
  return out;
}

export interface ResultadoBusqueda {
  lugares: Lugar[];
  /** No se encontró la dirección tal cual: los lugares son de la calle principal, el barrio o la ciudad. */
  aproximado: boolean;
  /** Se pegaron coordenadas o un enlace de Google Maps. */
  exacto?: boolean;
}

/** Búsqueda completa (al pulsar Enter o "Buscar en el mapa"). */
export async function buscarLugares(texto: string): Promise<ResultadoBusqueda> {
  const q = texto.trim().slice(0, 300);
  if (q.length < 3) return { lugares: [], aproximado: false };
  try {
    // 1) Coordenadas o enlace de Google Maps.
    const directo = coordenadasDeTexto(q) || coordenadasDeTexto((await resolverEnlaceCorto(q)) || "");
    if (directo) {
      return { lugares: [{ ...directo, nombre: "Punto de Google Maps / coordenadas", detalle: `${directo.lat}, ${directo.lng}` }], aproximado: false, exacto: true };
    }
    if (/^https?:\/\//i.test(q)) return { lugares: [], aproximado: false };

    // 2) Photon con la dirección tal cual y luego simplificada.
    const exactos = priorizarPorCiudad(q, await photon(q));
    if (exactos.length >= 2) return { lugares: sinRepetidos(exactos, 6), aproximado: false };
    let todos = [...exactos];
    for (const v of simplificarDireccion(q)) {
      todos = todos.concat(await photon(v));
      if (todos.length >= 4) break;
    }
    if (todos.length) return { lugares: sinRepetidos(priorizarPorCiudad(q, todos), 6), aproximado: exactos.length === 0 };

    // 3) Nominatim, de lo más preciso a lo más general.
    const n = await buscarDireccion(q);
    if (n) return { lugares: [{ lat: n.lat, lng: n.lng, nombre: n.encontrado.split(",")[0], detalle: n.encontrado }], aproximado: n.aproximado };
  } catch {
    /* servicios no disponibles */
  }
  return { lugares: [], aproximado: false };
}

/** Sugerencias mientras se escribe (solo Photon, rápida). */
export async function sugerirLugares(texto: string): Promise<Lugar[]> {
  const q = texto.trim().slice(0, 200);
  if (q.length < 4 || coordenadasDeTexto(q) || /^https?:\/\//i.test(q)) return [];
  try {
    return sinRepetidos(priorizarPorCiudad(q, await photon(q, 6)), 6);
  } catch {
    return [];
  }
}

/** Nombre aproximado del punto marcado (calle, barrio, ciudad). */
export async function nombreDelPunto(lat: number, lng: number): Promise<string | null> {
  if (!coordenadasValidas(lat, lng)) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=es&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const d = (await res.json()) as { name?: string; address?: Record<string, string>; display_name?: string };
    const a = d.address || {};
    const txt = unir([
      d.name,
      a.road ? `${a.road}${a.house_number ? ` ${a.house_number}` : ""}` : "",
      a.neighbourhood || a.quarter || a.suburb,
      a.village || a.town || a.city || a.county,
      a.state,
    ]);
    return txt || d.display_name || null;
  } catch {
    return null;
  }
}
