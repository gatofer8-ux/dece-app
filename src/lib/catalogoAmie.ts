// Catálogo nacional de instituciones educativas (AMIE) y de distritos, tomado de la hoja
// "AMIE" de la Matriz de casos RPS 2026 del Ministerio de Educación. Solo datos públicos de
// las instituciones (nombre, ubicación, distrito); se carga una vez y se busca en memoria.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { codigoZona } from "./formatosDistrito";

export interface DistritoCatalogo {
  codigo: string;
  nombre: string;
  zona: string;
  provincia: string;
}

export interface InstitucionCatalogo {
  amie: string;
  nombre: string;
  distrito: string;
  distritoNombre: string;
  zona: string;
  zonaCodigo: string;
  provincia: string;
  canton: string;
  parroquia: string;
  direccion: string;
  sostenimiento: string;
}

type Crudo = {
  distritos: Record<string, [string, string, string]>;
  instituciones: [string, string, string, string, string, string, string][];
};

let cache: Crudo | null = null;
function datos(): Crudo {
  if (!cache) {
    const file = path.join(process.cwd(), "templates", "catalogos", "amie_ecuador.json.gz");
    cache = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf8")) as Crudo;
  }
  return cache;
}

/** Sin tildes, en minúsculas y con espacios simples, para buscar. */
export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function listaDistritos(): DistritoCatalogo[] {
  return Object.entries(datos().distritos)
    .map(([codigo, [nombre, zona, provincia]]) => ({ codigo, nombre, zona, provincia }))
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
}

export function distritoPorCodigo(codigo: string): DistritoCatalogo | null {
  const d = datos().distritos[(codigo || "").toUpperCase()];
  return d ? { codigo: codigo.toUpperCase(), nombre: d[0], zona: d[1], provincia: d[2] } : null;
}

function aInstitucion(r: Crudo["instituciones"][number]): InstitucionCatalogo {
  const d = datos().distritos[r[2]];
  return {
    amie: r[0],
    nombre: r[1],
    distrito: r[2],
    distritoNombre: d?.[0] || "",
    zona: d?.[1] || "",
    zonaCodigo: codigoZona(d?.[1]),
    provincia: d?.[2] || "",
    canton: r[3],
    parroquia: r[4],
    direccion: r[5],
    sostenimiento: r[6],
  };
}

let indiceCache: { nombre: string; todo: string }[] | null = null;
function indice() {
  if (!indiceCache) {
    const d = datos();
    indiceCache = d.instituciones.map((r) => {
      const dist = d.distritos[r[2]];
      const nombre = normalizar(r[1]);
      return { nombre, todo: `${nombre} ${normalizar(`${r[3]} ${r[4]} ${r[2]} ${dist?.[0] || ""} ${dist?.[2] || ""}`)}` };
    });
  }
  return indiceCache;
}

/**
 * Busca por código AMIE (exacto o el comienzo, p. ej. "18H003") o por palabras del nombre,
 * del cantón o del distrito ("santa rosa ambato"). Primero los AMIE exactos.
 */
export function buscarInstituciones(q: string, limite = 15): InstitucionCatalogo[] {
  const texto = (q || "").trim();
  if (texto.length < 2) return [];
  const lista = datos().instituciones;
  const amie = texto.toUpperCase().replace(/\s+/g, "");
  if (/^\d{2}[A-Z]\d{0,5}$/.test(amie)) {
    const exactos = lista.filter((r) => r[0] === amie);
    const prefijo = lista.filter((r) => r[0] !== amie && r[0].startsWith(amie));
    return [...exactos, ...prefijo].slice(0, limite).map(aInstitucion);
  }
  const palabras = normalizar(texto).split(" ").filter(Boolean);
  if (!palabras.length) return [];
  const frase = palabras.join(" ");
  // Todas las palabras deben aparecer (en el nombre, la ubicación o el distrito); se ordena
  // primero lo que coincide en el NOMBRE, para que "santa rosa ambato" muestre la U.E.
  // Santa Rosa antes que las demás escuelas de la parroquia Santa Rosa.
  const encontrados: { r: Crudo["instituciones"][number]; puntos: number }[] = [];
  const idx = indice();
  for (let i = 0; i < lista.length; i++) {
    const { nombre, todo } = idx[i];
    if (!palabras.every((p) => todo.includes(p))) continue;
    let puntos = palabras.filter((p) => nombre.includes(p)).length * 10;
    if (nombre.includes(frase)) puntos += 25;
    if (/^unidad educativa /.test(nombre)) puntos += 1;
    encontrados.push({ r: lista[i], puntos });
  }
  return encontrados
    .sort((x, y) => y.puntos - x.puntos || x.r[1].localeCompare(y.r[1]))
    .slice(0, limite)
    .map((e) => aInstitucion(e.r));
}

/** Institución exacta por código AMIE (o null si no está en el catálogo). */
export function institucionPorAmie(amie: string | null | undefined): InstitucionCatalogo | null {
  const codigo = (amie || "").toUpperCase().replace(/\s+/g, "");
  if (!codigo) return null;
  const r = datos().instituciones.find((x) => x[0] === codigo);
  return r ? aInstitucion(r) : null;
}
