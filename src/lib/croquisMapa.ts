// Croquis del domicilio para el registro acumulativo: una imagen de mapa
// (teselas de OpenStreetMap) centrada en la ubicación marcada, con un marcador,
// y la búsqueda de coordenadas a partir de la dirección (Nominatim, de
// OpenStreetMap). Solo se usa en el servidor.
//
// Uso de los servicios de OpenStreetMap: peticiones bajo demanda (al descargar
// o ver la ficha, o al pulsar "Buscar"), con identificación de la aplicación y
// caché en memoria; la atribución "© colaboradores de OpenStreetMap" se muestra
// junto al mapa.
import { Jimp } from "jimp";

const TILE = 256;
export const CROQUIS_ZOOM = 17;
export const CROQUIS_ANCHO = 640;
export const CROQUIS_ALTO = 320;
const USER_AGENT = "SADEX-DECE/1.0 (registro acumulativo; https://dece-app-production.up.railway.app)";
export const ATRIBUCION_OSM = "Mapa © colaboradores de OpenStreetMap";

export function coordenadasValidas(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" && typeof lng === "number" &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 85 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
  );
}

/** Enlace para abrir el punto en Google Maps (no requiere clave). */
export function enlaceGoogleMaps(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** Posición en píxeles "globales" del mapa web (Web Mercator) para un zoom dado. */
export function pixelGlobal(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom * TILE;
  const rad = (lat * Math.PI) / 180;
  return {
    x: ((lng + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  };
}

const cache = new Map<string, Buffer>();
const CACHE_MAX = 100;

async function tesela(z: number, x: number, y: number): Promise<Buffer> {
  const res = await fetch(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`tesela ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function circulo(img: InstanceType<typeof Jimp>, cx: number, cy: number, r: number, color: number) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) img.setPixelColor(color, x, y);
    }
  }
}

/**
 * PNG del croquis (640×320) centrado en el punto, con marcador rojo.
 * Devuelve null si no se pudo obtener el mapa (sin conexión, servicio caído):
 * el recuadro queda en blanco para dibujarlo a mano.
 */
export async function croquisPng(lat: number, lng: number, zoom = CROQUIS_ZOOM): Promise<Buffer | null> {
  if (!coordenadasValidas(lat, lng)) return null;
  const key = `${lat.toFixed(5)},${lng.toFixed(5)},${zoom}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const p = pixelGlobal(lat, lng, zoom);
    const left = Math.round(p.x - CROQUIS_ANCHO / 2);
    const top = Math.round(p.y - CROQUIS_ALTO / 2);
    const out = new Jimp({ width: CROQUIS_ANCHO, height: CROQUIS_ALTO, color: 0xf2efe9ff });
    const max = 2 ** zoom;
    const pedidos: Promise<void>[] = [];
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + CROQUIS_ALTO - 1) / TILE); ty++) {
      for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + CROQUIS_ANCHO - 1) / TILE); tx++) {
        if (ty < 0 || ty >= max) continue;
        const wx = ((tx % max) + max) % max;
        pedidos.push(
          tesela(zoom, wx, ty).then(async (buf) => {
            const t = await Jimp.read(buf);
            out.composite(t, tx * TILE - left, ty * TILE - top);
          })
        );
      }
    }
    await Promise.all(pedidos);
    // Marcador: borde blanco, círculo rojo y punto blanco al centro.
    const cx = CROQUIS_ANCHO / 2;
    const cy = CROQUIS_ALTO / 2;
    circulo(out, cx, cy, 11, 0xffffffff);
    circulo(out, cx, cy, 9, 0xd32f2fff);
    circulo(out, cx, cy, 3, 0xffffffff);
    const png = Buffer.from(await out.getBuffer("image/png"));
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(key, png);
    return png;
  } catch {
    return null;
  }
}

/**
 * Búsquedas de la más precisa a la más general: la dirección completa y luego
 * quitando la primera parte (calle, lote...) hasta quedar en barrio o ciudad.
 * "Barrio X, Calle A y B, Quito" → ["Barrio X, Calle A y B, Quito", "Calle A y B, Quito", "Quito"].
 */
export function variantesDireccion(direccion: string, max = 4): string[] {
  const partes = direccion.split(",").map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < partes.length && out.length < max; i++) {
    const q = partes.slice(i).join(", ");
    if (q.length >= 4 && !out.includes(q)) out.push(q);
  }
  return out;
}

const GENERICAS = new Set([
  "CALLE", "BARRIO", "AVENIDA", "LOTE", "CASA", "SECTOR", "PASAJE", "URBANIZACION", "CONJUNTO", "MANZANA",
  "VILLA", "CIUDADELA", "ENTRE", "FRENTE", "JUNTO", "CERCA", "DETRAS", "TRANSVERSAL", "PRINCIPAL", "SECUNDARIA",
  "SANTA", "SANTO", "SAN", "DEL", "LAS", "LOS",
]);
function palabras(t: string): string[] {
  return t
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Z]+/)
    .filter((w) => w.length >= 4 && !GENERICAS.has(w));
}

/**
 * El resultado es plausible si todas las palabras propias de cada parte de la
 * búsqueda (separada por comas) aparecen en él: así "San Antonio de Pichincha" no
 * se confunde con cualquier calle llamada "Quito".
 */
export function resultadoCoincide(consulta: string, encontrado: string): boolean {
  const en = new Set(palabras(encontrado));
  return consulta
    .split(",")
    .map((p) => palabras(p))
    .filter((ws) => ws.length > 0)
    .every((ws) => ws.every((w) => en.has(w)));
}

async function nominatim(q: string): Promise<{ lat: number; lng: number; encontrado: string } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=ec&accept-language=es&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const data = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  for (const d of data) {
    const lat = Number(d.lat);
    const lng = Number(d.lon);
    if (coordenadasValidas(lat, lng) && resultadoCoincide(q, d.display_name)) return { lat, lng, encontrado: d.display_name };
  }
  return null;
}

/**
 * Coordenadas de una dirección en Ecuador (Nominatim). Solo se envía el texto
 * de la dirección, nunca el nombre del estudiante. Si la dirección completa no
 * aparece, prueba con partes más generales y lo indica con `aproximado`.
 * Respeta el límite de una consulta por segundo del servicio.
 */
export async function buscarDireccion(
  direccion: string
): Promise<{ lat: number; lng: number; encontrado: string; aproximado: boolean } | null> {
  const variantes = variantesDireccion(direccion.trim().slice(0, 300));
  try {
    for (let i = 0; i < variantes.length; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 1100));
      const hit = await nominatim(variantes[i]);
      if (hit) return { ...hit, aproximado: i > 0 };
    }
  } catch {
    /* servicio no disponible */
  }
  return null;
}
