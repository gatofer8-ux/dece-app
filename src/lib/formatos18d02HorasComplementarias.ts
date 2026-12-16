/**
 * «Planificación horas complementarias profesionales DECE» del Distrito 18D02: una planificación
 * mensual por profesional (semana a semana, día hábil por día hábil), escrita sobre el Excel del distrito.
 */
import PizZip from "pizzip";
import fs from "fs";
import path from "path";
import { db } from "./db";
import { llenarHoja, reemplazarFilas, ajustarTexto, altoParaTexto, anchoRango, generarXlsx, rutaHoja, type FilaNueva } from "./xlsxRelleno";

export interface AccionHora {
  funcion: string;
  accion: string;
  verificable: string;
}

export interface DiaHoras {
  /** AAAA-MM-DD */
  fecha: string;
  ingreso?: string;
  salida?: string;
  /** Franja de horas complementarias, p. ej. «13H30 - 15H30»; vacía si ese día no hay. */
  complementaria?: string;
  lugar?: string;
  /** Día de jornada presencial sin horas complementarias (se escribe como en el ejemplo del formato). */
  presencial?: boolean;
  acciones: AccionHora[];
}

export interface HorasComplementariasRow {
  id: string;
  institution_id: string;
  user_id: string;
  month: string;
  default_entry: string | null;
  default_exit: string | null;
  default_complementary: string | null;
  days_json: string;
  reviewed_by_name: string | null;
  reviewed_by_role: string | null;
  approved_by_name: string | null;
  approved_by_role: string | null;
  received_by_name: string | null;
  received_by_role: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export const MAX_ACCIONES_DIA = 3;

/** Profesionales DECE activos de la institución. */
export function profesionalesDece(institutionId: string) {
  return db
    .prepare("SELECT id, name, job_title FROM users WHERE institution_id = ? AND role = 'DECE' AND active = 1 AND deleted_at IS NULL ORDER BY name")
    .all(institutionId) as { id: string; name: string; job_title: string | null }[];
}

/** Lugares que usa el propio formato del distrito. */
export const LUGARES_HORAS = ["Institución educativa", "Fuera de la institución educativa"] as const;

/** Funciones que aparecen en el ejemplo del formato (se pueden escribir otras). */
export const FUNCIONES_SUGERIDAS = ["Formación permanente pedagógica y psicosocial.", "Articulación territorial."] as const;

/** Así llena el formato del distrito un día sin horas complementarias. */
export const JORNADA_PRESENCIAL = {
  funcion: "Cumplimiento de jornada laboral institucional presencial.",
  accion: "Cumplimiento de jornada laboral institucional presencial.",
  verificable: "Registro biométrico",
  lugar: "Institución educativa",
} as const;

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export const MES_VALIDO = /^(\d{4})-(0[1-9]|1[0-2])$/;

function fechaUTC(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

/** Días hábiles (lunes a viernes) del mes «AAAA-MM». */
export function diasHabilesDelMes(mes: string): string[] {
  const m = MES_VALIDO.exec(mes);
  if (!m) return [];
  const anio = Number(m[1]);
  const mi = Number(m[2]) - 1;
  const fin = new Date(Date.UTC(anio, mi + 1, 0)).getUTCDate();
  const out: string[] = [];
  for (let d = 1; d <= fin; d++) {
    const dia = new Date(Date.UTC(anio, mi, d)).getUTCDay();
    if (dia >= 1 && dia <= 5) out.push(`${mes}-${String(d).padStart(2, "0")}`);
  }
  return out;
}

/** Días hábiles agrupados por semana (lunes a viernes); un mes tiene como máximo 5. */
export function semanasDelMes(mes: string): string[][] {
  const semanas: string[][] = [];
  let actual: string[] = [];
  for (const f of diasHabilesDelMes(mes)) {
    if (actual.length && fechaUTC(f).getUTCDay() === 1) {
      semanas.push(actual);
      actual = [];
    }
    actual.push(f);
  }
  if (actual.length) semanas.push(actual);
  return semanas;
}

export const nombreDia = (iso: string) => DIAS[fechaUTC(iso).getUTCDay()];

/** «14 de septiembre de 2026» */
export function fechaLarga(iso: string): string {
  const d = fechaUTC(iso);
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

/** «septiembre de 2026» */
export function mesLargo(mes: string): string {
  const m = MES_VALIDO.exec(mes);
  return m ? `${MESES[Number(m[2]) - 1]} de ${m[1]}` : mes;
}

/** «Del 01 al 30 de septiembre de 2026» */
export function periodoTexto(mes: string): string {
  const dias = diasHabilesDelMes(mes);
  const m = MES_VALIDO.exec(mes);
  if (!m || !dias.length) return "";
  const fin = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return `Del 01 al ${fin} de ${mesLargo(mes)}`;
}

export function parseDiasHoras(raw: string | null | undefined): DiaHoras[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter((d) => d && typeof d.fecha === "string")
      .map((d) => ({
        fecha: d.fecha,
        ingreso: s(d.ingreso),
        salida: s(d.salida),
        complementaria: s(d.complementaria),
        lugar: s(d.lugar),
        presencial: Boolean(d.presencial),
        acciones: (Array.isArray(d.acciones) ? d.acciones : [])
          .map((a: Partial<AccionHora>) => ({ funcion: s(a?.funcion), accion: s(a?.accion), verificable: s(a?.verificable) }))
          .filter((a: AccionHora) => a.funcion || a.accion || a.verificable),
      }));
  } catch {
    return [];
  }
}

/** Texto de cada columna del formato para un día. */
export function columnasDia(dia: DiaHoras | undefined, fecha: string, plan: Pick<HorasComplementariasRow, "default_entry" | "default_exit" | "default_complementary">) {
  const base = {
    A: nombreDia(fecha),
    B: fechaLarga(fecha),
    C: s(dia?.ingreso) || s(plan.default_entry),
    D: s(dia?.salida) || s(plan.default_exit),
  };
  if (dia?.presencial) {
    return { ...base, E: "-", F: JORNADA_PRESENCIAL.funcion, G: JORNADA_PRESENCIAL.accion, H: JORNADA_PRESENCIAL.verificable, I: s(dia.lugar) || JORNADA_PRESENCIAL.lugar };
  }
  const acciones = dia?.acciones || [];
  const unir = (k: keyof AccionHora) => (acciones.length > 1 ? acciones.map((a) => a[k] || "—") : acciones.map((a) => a[k])).filter(Boolean).join("\n\n");
  return {
    ...base,
    E: s(dia?.complementaria) || (acciones.length ? s(plan.default_complementary) : ""),
    F: unir("funcion"),
    G: unir("accion"),
    H: unir("verificable"),
    I: s(dia?.lugar),
  };
}

export interface DatosHoras {
  institucion: string;
  circuito?: string | null;
  profesional: { nombre: string; cargo?: string | null };
}

const PLANTILLA = path.join(process.cwd(), "templates", "estandares-18d02", "horas_complementarias.xlsx");
const ENCABEZADOS = { A: "DÍA", B: "FECHA", C: "HORA DE INGRESO", D: "HORA DE SALIDA", E: "HORA COMPLEMENTARIA ", F: "FUNCIÓN DEL MODELO DE GESTIÓN DECE", G: "ACCIÓN A REALIZAR (Horas Complementarias)", H: "VERIFICABLE ", I: "LUGAR" };
/** Filas del formato original: semana 1 (7), su encabezado (8), un día (9), el bloque de semanas (7–40), firmas (46–47). */
const F = { semana1: 7, semana: 14, encabezado: 8, dia: 9, desde: 7, hasta: 40, nombres: 46, cargos: 47 };

export function generarHorasComplementarias18d02(plan: HorasComplementariasRow, datos: DatosHoras): Buffer {
  const zip = new PizZip(fs.readFileSync(PLANTILLA));
  const H = "PLANIFICACIÓN";
  const dias = new Map(parseDiasHoras(plan.days_json).map((d) => [d.fecha, d]));

  llenarHoja(zip, H, 1, [{ A: s(datos.institucion).toUpperCase() }]);
  llenarHoja(zip, H, 2, [{ A: `DISTRITO / CIRCUITO: Distrito 18D02${s(datos.circuito) ? ` / ${s(datos.circuito)}` : ""}` }]);
  llenarHoja(zip, H, 5, [{ A: `PERÍODO DE EJECUCIÓN: ${periodoTexto(plan.month)}` }]);
  llenarHoja(zip, H, 6, [{ A: `PROFESIONAL DECE: ${s(datos.profesional.nombre)}${s(datos.profesional.cargo) ? ` — ${s(datos.profesional.cargo)}` : ""}` }]);

  // Firmas (se escriben antes de mover las filas; quedan bajo sus líneas).
  const firma = (nombre: string | null, cargo: string | null, col: "E" | "G" | "I") => {
    if (s(nombre)) llenarHoja(zip, H, F.nombres, [{ [col]: s(nombre) }]);
    if (s(cargo)) llenarHoja(zip, H, F.cargos, [{ [col]: s(cargo) }]);
  };
  firma(plan.reviewed_by_name, plan.reviewed_by_role, "E");
  firma(plan.approved_by_name, plan.approved_by_role, "G");
  firma(plan.received_by_name, plan.received_by_role, "I");

  const ancho = { F: anchoRango(zip, H, "F"), G: anchoRango(zip, H, "G"), H: anchoRango(zip, H, "H"), I: anchoRango(zip, H, "I"), E: anchoRango(zip, H, "E") };
  const nuevas: FilaNueva[] = [];
  const filasDia: number[] = [];
  semanasDelMes(plan.month).forEach((semana, i) => {
    nuevas.push({ modelo: i === 0 ? F.semana1 : F.semana, valores: { A: `SEMANA ${i + 1}` }, combinar: ["A:I"] });
    nuevas.push({ modelo: F.encabezado, valores: ENCABEZADOS, alto: 42.75 });
    for (const fecha of semana) {
      const v = columnasDia(dias.get(fecha), fecha, plan);
      const alto = Math.max(30, altoParaTexto(v.F, ancho.F), altoParaTexto(v.G, ancho.G), altoParaTexto(v.H, ancho.H), altoParaTexto(v.I, ancho.I), altoParaTexto(v.E, ancho.E));
      filasDia.push(F.desde + nuevas.length);
      nuevas.push({ modelo: F.dia, valores: v, alto });
    }
  });
  reemplazarFilas(zip, H, F.desde, F.hasta, nuevas);
  ajustarTexto(zip, H, filasDia.flatMap((r) => ["E", "F", "G", "H", "I"].map((c) => `${c}${r}`)));

  // Lista de «LUGAR» con los valores del formato, en las filas de días.
  if (filasDia.length) {
    const ruta = rutaHoja(zip, H);
    const sqref = filasDia.map((r) => `I${r}`).join(" ");
    const lista = `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${sqref}"><formula1>"${LUGARES_HORAS.join(",")}"</formula1></dataValidation></dataValidations>`;
    zip.file(ruta, zip.file(ruta)!.asText().replace(/<pageMargins /, lista + "<pageMargins "));
  }
  const delta = nuevas.length - (F.hasta - F.desde + 1);
  let wb = zip.file("xl/workbook.xml")!.asText();
  wb = wb.replace(/(_xlnm\.Print_Area"[^>]*>[^<]*\$I\$)(\d+)/, (m, a, n) => `${a}${Number(n) + delta}`);
  zip.file("xl/workbook.xml", wb);
  return generarXlsx(zip);
}
