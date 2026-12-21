// Búsqueda de lugares para ubicar el domicilio en el croquis.
//  - Photon (komoot, datos de OpenStreetMap): tolera direcciones largas o
//    incompletas y devuelve varios lugares cercanos para elegir.
//  - Si no hay resultados, Nominatim con direcciones cada vez más generales
//    (buscarDireccion en croquisMapa.ts).
//  - Intersecciones ("Bolívar y Sucre"): Nominatim da los tramos de las dos calles en la zona donde
//    Photon las sitúa y aquí se calcula el punto donde se cruzan (la esquina real).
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
function quitarNumeracion(texto: string): string {
  return texto
    // "Lote 26", "Mz. B3", "Casa 12A", "Km 5", "N° 45", "#12": solo si llevan un número, para no borrar nombres como "Nogales".
    .replace(/\b(lote|casa|mz|manzana|villa|dpto|departamento|piso|km)\.?\s*[\w-]*\d[\w-]*/gi, " ")
    .replace(/(\bn[°º]|\bnro\.?|\bno\.|#)\s*[\w-]+/gi, " ")
    .replace(/\b[A-Z]{1,2}\d+[-‐]\d+\b/gi, " ") // numeración tipo "Oe3-45" o "N24-151"
    .replace(/\s{2,}/g, " ")
    .replace(/\s+,/g, ",")
    .trim();
}

export function simplificarDireccion(texto: string): string[] {
  const sinNumeros = quitarNumeracion(texto);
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

// ---------------------------------------------------------------- intersecciones
export interface Interseccion {
  calle1: string;
  calle2: string;
  /** Barrio, ciudad… (el resto de la dirección, separado por comas). */
  resto: string;
}

/**
 * Separa una intersección escrita a mano: "Bolívar y Sucre", "Av. Amazonas e Islandia",
 * "Calle A esquina B", "Calle A entre B y C" (se usa A y B). Null si no hay dos calles.
 */
export function separarInterseccion(texto: string): Interseccion | null {
  const partes = quitarNumeracion(texto).split(",").map((p) => p.trim()).filter(Boolean);
  const i = partes.findIndex((p) => /\s(y|e|entre|esquina|esq\.?|&)\s/i.test(` ${p} `));
  if (i < 0) return null;
  const m = partes[i].match(/^(.+?)\s+(?:entre|esquina(?:\s+con)?|esq\.?|y|e|&)\s+(.+?)(?:\s+(?:y|e)\s+.+)?$/i);
  if (!m) return null;
  const calle1 = m[1].trim();
  const calle2 = m[2].trim();
  if (nucleoCalle(calle1).length < 3 || nucleoCalle(calle2).length < 3) return null;
  return { calle1, calle2, resto: partes.filter((_, j) => j !== i).join(", ") };
}

/** Nombre de la calle sin el tipo de vía ni signos ("Av. 10 de Agosto" → "10 de Agosto"). */
export function nucleoCalle(calle: string): string {
  return calle
    .replace(/^\s*(calle|avenida|av\.?|avda\.?|pasaje|psje\.?|pje\.?|v[ií]a|callej[oó]n|transversal|diagonal)\s+/i, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
/** Nominatim admite como máximo una petición por segundo. */
const PAUSA_NOMINATIM_MS = process.env.VITEST ? 0 : 1100;
let ultimaNominatim = 0;
async function turnoNominatim() {
  const espera = ultimaNominatim + PAUSA_NOMINATIM_MS - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  ultimaNominatim = Date.now();
}

type Punto = [number, number]; // [lng, lat]
/** Recuadro [oeste, norte, este, sur] en grados. */
type Recuadro = [number, number, number, number];

/** Formas de escribir la calle que se prueban: como se escribió, el nombre solo, «Avenida …», «Calle …». */
export function variantesCalle(calle: string): string[] {
  const nucleo = nucleoCalle(calle);
  const tipo = /^\s*(av\.?|avda\.?|avenida)\s/i.test(calle) ? "Avenida" : /^\s*calle\s/i.test(calle) ? "Calle" : /^\s*(pasaje|psje\.?|pje\.?)\s/i.test(calle) ? "Pasaje" : "";
  return [...new Set([nucleo, tipo ? `${tipo} ${nucleo}` : "", `Avenida ${nucleo}`, `Calle ${nucleo}`].filter(Boolean))].slice(0, 3);
}

/** Tramos de una calle dentro del recuadro (OpenStreetMap vía Nominatim), o [] si no se encuentran. */
async function tramosDeCalle(calle: string, caja: Recuadro): Promise<Punto[][]> {
  for (const v of variantesCalle(calle)) {
    await turnoNominatim();
    const res = await fetch(`${NOMINATIM}?format=jsonv2&polygon_geojson=1&limit=40&dedupe=0&bounded=1&viewbox=${caja.join(",")}&q=${encodeURIComponent(v)}`, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "es" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) continue;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) continue;
    const tramos: Punto[][] = [];
    for (const r of data as { category?: string; geojson?: { type?: string; coordinates?: unknown } }[]) {
      if (r.category !== "highway" || !r.geojson) continue;
      if (r.geojson.type === "LineString") tramos.push(r.geojson.coordinates as Punto[]);
      else if (r.geojson.type === "MultiLineString") tramos.push(...(r.geojson.coordinates as Punto[][]));
    }
    if (tramos.length) return tramos;
  }
  return [];
}

/** Punto donde se cortan dos segmentos (incluidos sus extremos), o null. */
function cruceSegmentos(p1: Punto, p2: Punto, q1: Punto, q2: Punto): Punto | null {
  const d = (p2[0] - p1[0]) * (q2[1] - q1[1]) - (p2[1] - p1[1]) * (q2[0] - q1[0]);
  if (Math.abs(d) < 1e-14) return null;
  const t = ((q1[0] - p1[0]) * (q2[1] - q1[1]) - (q1[1] - p1[1]) * (q2[0] - q1[0])) / d;
  const u = ((q1[0] - p1[0]) * (p2[1] - p1[1]) - (q1[1] - p1[1]) * (p2[0] - p1[0])) / d;
  const e = 1e-9;
  return t >= -e && t <= 1 + e && u >= -e && u <= 1 + e ? [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])] : null;
}

/** Puntos donde se cruzan dos calles (cada una, una lista de tramos). Agrupa los de una misma esquina. */
export function crucesDeCalles(a: Punto[][], b: Punto[][]): { lat: number; lng: number }[] {
  const limites = (l: Punto[]) => l.reduce((c, [x, y]) => [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
  const out: { lat: number; lng: number }[] = [];
  for (const la of a) {
    const ca = limites(la);
    for (const lb of b) {
      const cb = limites(lb);
      if (ca[0] > cb[2] || cb[0] > ca[2] || ca[1] > cb[3] || cb[1] > ca[3]) continue;
      for (let i = 1; i < la.length; i++)
        for (let j = 1; j < lb.length; j++) {
          const c = cruceSegmentos(la[i - 1], la[i], lb[j - 1], lb[j]);
          if (!c || !coordenadasValidas(c[1], c[0])) continue;
          // Una esquina puede tener varios cruces (calzadas dobles): se agrupan los que están a menos de ~60 m.
          if (!out.some((o) => Math.abs(o.lat - c[1]) < 0.0006 && Math.abs(o.lng - c[0]) < 0.0006)) out.push({ lat: c[1], lng: c[0] });
        }
    }
  }
  return out;
}

/** Recuadro que cubre los puntos dados con un margen, sin pasar de ~7 km de lado. */
export function recuadroDe(puntos: { lat: number; lng: number }[], margen = 0.015, maximo = 0.065): Recuadro {
  const lats = puntos.map((p) => p.lat);
  const lngs = puntos.map((p) => p.lng);
  const cLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const cLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const mLat = Math.min((Math.max(...lats) - Math.min(...lats)) / 2 + margen, maximo / 2);
  const mLng = Math.min((Math.max(...lngs) - Math.min(...lngs)) / 2 + margen, maximo / 2);
  return [cLng - mLng, cLat + mLat, cLng + mLng, cLat - mLat];
}

/** Esquina de una intersección escrita a mano, o [] si no se encuentra. */
export async function buscarInterseccion(texto: string): Promise<Lugar[]> {
  const inter = separarInterseccion(texto);
  if (!inter) return [];
  try {
    // Zona: donde Photon sitúa cada calle en la ciudad escrita.
    const zona = (c: string) => [c, inter.resto].filter(Boolean).join(", ");
    const referencias = [
      ...priorizarPorCiudad(texto, await photon(zona(inter.calle1), 1)),
      ...priorizarPorCiudad(texto, await photon(zona(inter.calle2), 1)),
    ];
    if (referencias.length === 0) return [];
    const caja = recuadroDe(referencias);
    const a = await tramosDeCalle(inter.calle1, caja);
    if (a.length === 0) return [];
    const b = await tramosDeCalle(inter.calle2, caja);
    const centro = { lat: (caja[1] + caja[3]) / 2, lng: (caja[0] + caja[2]) / 2 };
    return crucesDeCalles(a, b)
      .sort((x, y) => (x.lat - centro.lat) ** 2 + (x.lng - centro.lng) ** 2 - ((y.lat - centro.lat) ** 2 + (y.lng - centro.lng) ** 2))
      .slice(0, 3)
      .map((p) => ({ ...p, nombre: `Esquina ${inter.calle1} y ${inter.calle2}`, detalle: inter.resto || "Intersección de las dos calles" }));
  } catch {
    return [];
  }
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

    // 2) Intersección de dos calles: la esquina real, no un punto cualquiera de la primera calle.
    const esquina = await buscarInterseccion(q);
    if (esquina.length) return { lugares: esquina, aproximado: false };

    // 3) Photon con la dirección tal cual y luego simplificada.
    const exactos = priorizarPorCiudad(q, await photon(q));
    if (exactos.length >= 2) return { lugares: sinRepetidos(exactos, 6), aproximado: false };
    let todos = [...exactos];
    for (const v of simplificarDireccion(q)) {
      todos = todos.concat(await photon(v));
      if (todos.length >= 4) break;
    }
    if (todos.length) return { lugares: sinRepetidos(priorizarPorCiudad(q, todos), 6), aproximado: exactos.length === 0 };

    // 4) Nominatim, de lo más preciso a lo más general.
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
