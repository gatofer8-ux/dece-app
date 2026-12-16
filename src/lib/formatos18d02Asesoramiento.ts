/**
 * Ficha de asesoramientos a autoridades / instancias (E.D4.C1.DE14.) del
 * Distrito 18D02, a partir del acta de asesoramiento a la autoridad de SADEX.
 */
import type { AuthorityAdvisoryActRow } from "./types";
import { parseJsonArray, type ParticipantEntry } from "./authorityAdvisory";
import { repartirRenglones } from "./formatos18d02Atencion";
import { horaTexto } from "./formatos18d02Actividades";

const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Renglones del formato: 36 en la primera hoja y 17 en la segunda; el texto que sobre va completo en el último. */
export const RENGLONES_DE14 = [36, 17] as const;
export const ANCHO_RENGLON_DE14 = 92;
export const FILAS_COMPROMISOS_DE14 = 7;
export const FILAS_FIRMAS_DE14 = 6;

const rellenar = <T extends object>(lista: T[], total: number): (T | Record<string, never>)[] =>
  lista.length >= total ? lista : [...lista, ...Array.from({ length: total - lista.length }, () => ({}))];

/** Palabras del nombre sin tildes ni títulos («Dr.», «Mgs.», «Psic.»…). */
const palabras = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .split(/\s+/)
    .filter((p) => p && !/^(dr|dra|mgs|mg|msc|psic|ps|lic|ing|abg|sr|sra|srta|tsl|econ|phd)$/.test(p));

/** Misma persona: todas las palabras del nombre más corto (al menos dos) están en el otro. */
export function mismaPersona(a: string, b: string): boolean {
  const [x, y] = [palabras(a), palabras(b)].sort((p, q) => p.length - q.length);
  if (!x.length) return false;
  if (x.length === 1) return x.join(" ") === y.join(" ");
  return x.every((p) => y.includes(p));
}

/** Texto del «Resumen de lo tratado»: antecedentes, alcance del asesoramiento y conclusión del acta. */
export function resumenAsesoramiento(act: Pick<AuthorityAdvisoryActRow, "background" | "advisory_scope" | "conclusion">): string {
  const bloques: string[] = [];
  const antecedentes = parseJsonArray<string>(act.background).map(s).filter(Boolean);
  const alcance = parseJsonArray<string>(act.advisory_scope).map(s).filter(Boolean);
  if (antecedentes.length) bloques.push(`Antecedentes: ${antecedentes.join(" ")}`);
  if (alcance.length) bloques.push(`Asesoramiento brindado: ${alcance.join(" ")}`);
  if (s(act.conclusion)) bloques.push(`Conclusión: ${s(act.conclusion)}`);
  return bloques.join("\n");
}

export function datosAsesoramiento18d02(d: { act: AuthorityAdvisoryActRow; numero: number; ciudad: string }) {
  const a = d.act;
  const f = s(a.act_date).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const participantes = parseJsonArray<ParticipantEntry>(a.participants).filter((p) => s(p?.nombre));

  const renglones = repartirRenglones(resumenAsesoramiento(a), RENGLONES_DE14[0] + RENGLONES_DE14[1], ANCHO_RENGLON_DE14).map((t) => ({ t }));

  // Firmas: participantes, profesional DECE y autoridad (sin repetir a nadie).
  const firmas: { nombre: string; cargo: string }[] = [];
  const agregar = (nombre: unknown, cargo: unknown) => {
    const n = s(nombre);
    if (!n) return;
    const ya = firmas.find((x) => mismaPersona(x.nombre, n));
    if (!ya) firmas.push({ nombre: n, cargo: s(cargo) });
    else if (palabras(n).length > palabras(ya.nombre).length) ya.nombre = n; // se queda el nombre completo
  };
  for (const p of participantes) agregar(p.nombre, p.cargo);
  agregar(a.dece_professional_name, "Profesional DECE");
  agregar(a.authority_name, a.authority_role);

  return {
    numero: String(Math.max(1, d.numero)).padStart(3, "0"),
    ciudad: s(d.ciudad),
    mes: f ? MESES[Number(f[2]) - 1] : "",
    dia: f ? String(Number(f[3])) : "",
    anio: f ? f[1] : "",
    tema: s(a.topic),
    hora_inicio: horaTexto(a.act_time),
    hora_fin: horaTexto(a.end_time),
    lugar: s(a.act_place),
    personas: participantes.map((p) => [s(p.nombre), s(p.cargo)].filter(Boolean).join(" — ")).join("\n"),
    renglones: renglones.slice(0, RENGLONES_DE14[0]),
    renglones2: renglones.slice(RENGLONES_DE14[0]),
    compromisos: rellenar(
      parseJsonArray<string>(a.measures)
        .map(s)
        .filter(Boolean)
        .map((texto) => ({ texto, responsable: "", fecha: "" })),
      FILAS_COMPROMISOS_DE14
    ),
    firmas: rellenar(firmas, FILAS_FIRMAS_DE14),
  };
}
