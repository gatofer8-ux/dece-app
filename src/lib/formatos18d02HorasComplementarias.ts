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
  /* Cumplimiento (informe de verificables del distrito). */
  /** Hora de almuerzo, p. ej. «13H00 - 13H30». */
  almuerzo?: string;
  /** Tiempo de ejecución en minutos, como lo escribe el formato («120»). */
  tiempo?: string;
  /** Observaciones del cumplimiento de verificables. */
  observacion?: string;
  /** Anexos que sustentan el día (descripción); se numeran en el informe. */
  anexos?: string[];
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
export const MAX_ANEXOS_DIA = 3;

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
        almuerzo: s(d.almuerzo),
        tiempo: s(d.tiempo),
        observacion: s(d.observacion),
        anexos: (Array.isArray(d.anexos) ? d.anexos : []).map(s).filter(Boolean),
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

/* ─────────────── Informe de verificables (cumplimiento de las horas) ─────────────── */

/** Minutos de una franja «13H30 - 15H30» (también «13:30-15:30»); null si no se puede leer. */
export function minutosDeFranja(franja: string | null | undefined): number | null {
  const m = s(franja).match(/^(\d{1,2})\s*[hH:]\s*(\d{2})\s*[-–a]+\s*(\d{1,2})\s*[hH:]\s*(\d{2})$/);
  if (!m) return null;
  const [h1, m1, h2, m2] = m.slice(1).map(Number);
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return null;
  const min = h2 * 60 + m2 - (h1 * 60 + m1);
  return min > 0 ? min : null;
}

/** «01 de septiembre, 2026», como escribe la fecha el informe de verificables. */
export function fechaVerificables(iso: string): string {
  const d = fechaUTC(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")} de ${MESES[d.getUTCMonth()]}, ${d.getUTCFullYear()}`;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dmy = (iso: string) => iso.split("-").reverse().join("/");

export interface DatosVerificables {
  circuito?: string | null;
  /** Ciudad de la institución (cantón), para «AMBATO, 07 de septiembre del 2026». */
  ciudad?: string | null;
  profesional: { nombre: string; cargo?: string | null };
  /** Semana del mes (1, 2, …); sin semana, el informe es del mes completo. */
  semana?: number | null;
  /** Fecha de entrega AAAA-MM-DD. */
  entrega: string;
}

/** Datos para la plantilla «verificables_horas» (informe del cumplimiento de la planificación). */
export function datosVerificables18d02(plan: HorasComplementariasRow, datos: DatosVerificables) {
  const dias = new Map(parseDiasHoras(plan.days_json).map((d) => [d.fecha, d]));
  const todas = semanasDelMes(plan.month);
  const elegidas = datos.semana ? todas.map((sem, i) => ({ sem, n: i + 1 })).filter((x) => x.n === datos.semana) : todas.map((sem, i) => ({ sem, n: i + 1 }));

  const anexos: { titulo: string; fecha: string }[] = [];
  const semanas = elegidas.map(({ sem, n }) => ({
    titulo: `SEMANA ${n}`,
    dias: sem.map((fecha) => {
      const d = dias.get(fecha);
      const c = columnasDia(d, fecha, plan);
      for (const a of d?.anexos || []) anexos.push({ titulo: `Anexo ${anexos.length + 1}: ${a}`, fecha: dmy(fecha) });
      return {
        dia: c.A,
        fecha: fechaVerificables(fecha),
        almuerzo: s(d?.almuerzo),
        complementarias: c.E,
        funcion: c.F,
        accion: c.G,
        verificable: c.H,
        lugar: c.I,
        tiempo: s(d?.tiempo),
        observaciones: s(d?.observacion),
      };
    }),
  }));

  const fechasPeriodo = elegidas.flatMap((x) => x.sem);
  const periodo =
    datos.semana && fechasPeriodo.length
      ? `Del ${fechasPeriodo[0].slice(8)} al ${fechasPeriodo[fechasPeriodo.length - 1].slice(8)} de ${mesLargo(plan.month)}`
      : periodoTexto(plan.month);

  const conCargo = (nombre: string | null | undefined, cargo: string | null | undefined) => [s(nombre), s(cargo)].filter(Boolean).join("\n");
  let lugarFecha = "";
  if (ISO.test(datos.entrega)) {
    const d = fechaUTC(datos.entrega);
    const fecha = `${String(d.getUTCDate()).padStart(2, "0")} de ${MESES[d.getUTCMonth()]} del ${d.getUTCFullYear()}`;
    lugarFecha = s(datos.ciudad) ? `${s(datos.ciudad).toUpperCase()}, ${fecha}` : fecha;
  }

  return {
    distrito_circuito: `Distrito 18D02${s(datos.circuito) ? ` / ${s(datos.circuito)}` : ""}`,
    periodo,
    dece: `${s(datos.profesional.nombre)}${s(datos.profesional.cargo) ? ` — ${s(datos.profesional.cargo)}` : ""}`,
    semanas,
    firma_dece: conCargo(datos.profesional.nombre, datos.profesional.cargo),
    firma_aprobado: conCargo(plan.approved_by_name, plan.approved_by_role),
    firma_recibido: conCargo(plan.received_by_name, plan.received_by_role),
    lugar_fecha_entrega: lugarFecha,
    hayAnexos: anexos.length > 0,
    anexos,
  };
}
