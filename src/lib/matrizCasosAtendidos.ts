// Matriz de casos atendidos por el DECE (Registro de Casos de Riesgo Psicosocial, estándar
// E.D1.C1.DE2: «Actualiza mensualmente el Registro de Casos de Riesgo Psicosocial de acuerdo con
// los casos presentados en la institución educativa»). Formato calcado de la matriz institucional
// (Hoja1 + LISTAS): N°, estudiante, curso, paralelo, jornada, CASOS, DETALLE, OBSERVACIÓN y
// profesional DECE responsable; filas agrupadas por profesional, con un color por profesional.
// Lógica pura (sin base de datos) para poder probarla.
import type { RiskType } from "./types";
import { noEsVictima } from "./studentRole";

export const ESTANDAR_MATRIZ = {
  codigo: "E.D1.C1.DE2",
  nombre: "Registro de Riesgo Psicosocial",
  descripcion:
    "Actualiza mensualmente el Registro de Casos de Riesgo Psicosocial de acuerdo con los casos presentados en la institución educativa.",
};

export type TipoCaso = "VULNERABILIDAD" | "PSICOSOCIAL" | "NEE";
export const TIPOS_CASO: TipoCaso[] = ["VULNERABILIDAD", "PSICOSOCIAL", "NEE"];
export const ETIQUETA_TIPO: Record<TipoCaso, string> = {
  VULNERABILIDAD: "Situaciones de vulnerabilidad",
  PSICOSOCIAL: "Riesgo psicosocial",
  NEE: "NEE no asociadas a la discapacidad",
};

/** Listas de la hoja LISTAS del formato (espacios normalizados). */
export const DETALLES: Record<TipoCaso, string[]> = {
  VULNERABILIDAD: [
    "A. MOVILIDAD HUMANA",
    "B. SOBREVIVIENTES O VÍCTIMAS DE VIOLENCIA SEXUAL, FÍSICA, PSICOLÓGICA Y NEGLIGENCIA O SUS HIJOS",
    "C. EXPLOTACIÓN LABORAL Y ECONÓMICA",
    "D. TRATA Y TRÁFICO DE PERSONAS",
    "E. TRABAJO INFANTIL",
    "F. MENDICIDAD",
    "G. INDOCUMENTACIÓN",
    "H. ADOLESCENTES CON MEDIDAS SOCIOEDUCATIVAS PRIVATIVAS Y NO PRIVATIVAS DE LIBERTAD",
    "I. PERSONAS PRIVADAS DE LIBERTAD",
    "J. SER HIJOS DE PERSONAS EN MOVILIDAD HUMANA CON NECESIDAD DE PROTECCIÓN",
    "K. SER HIJOS DE PERSONAS PRIVADAS DE LIBERTAD",
    "L. SER MENORES DE EDAD EN EMBARAZO, MATERNIDAD O PATERNIDAD",
    "M. NIÑOS, NIÑAS, ADOLESCENTES Y PERSONAS JÓVENES Y ADULTAS CON CONSUMO PROBLEMÁTICO DE ALCOHOL Y OTRAS DROGAS",
    "N. DISCAPACIDAD",
    "O. ENFERMEDADES CATASTRÓFICAS, TERMINALES O DE ALTA COMPLEJIDAD",
    "P. REZAGO EDUCATIVO",
  ],
  PSICOSOCIAL: [
    "DIFICULTADES COMPORTAMENTALES",
    "DIFICULTADES EMOCIONALES",
    "DIFICULTADES ACADÉMICAS",
    "IDEACIÓN AUTOLÍTICA",
    "INTENTO SUICIDA",
    "SUICIDIO",
    "MENDICIDAD O TRABAJO INFANTIL",
    "DESERCIÓN ESCOLAR",
    "DESAPARICIONES",
    "DIFICULTADES FAMILIARES",
    "CONDICIÓN MÉDICA",
  ],
  NEE: [
    "DIFICULTADES ESPECÍFICAS DE APRENDIZAJE",
    "SITUACIONES DE VULNERABILIDAD",
    "DOTACIÓN SUPERIOR O ALTAS CAPACIDADES INTELECTUALES",
  ],
};

export const PARALELOS = ["A", "B", "C"];
export const JORNADAS = ["MATUTINA", "VESPERTINA"];

export const normalizar = (s: string | null | undefined) => String(s ?? "").replace(/\s+/g, " ").trim();
const mayus = (s: string | null | undefined) => normalizar(s).toUpperCase();

export function esTipoCaso(v: unknown): v is TipoCaso {
  return typeof v === "string" && (TIPOS_CASO as string[]).includes(v);
}

/** Detalle válido para el tipo (o "" si no corresponde a la lista). */
export function detalleValido(tipo: string, detalle: string): string {
  if (!esTipoCaso(tipo)) return "";
  const d = mayus(detalle);
  return DETALLES[tipo].find((x) => x === d) || "";
}

/**
 * Clasificación sugerida a partir del tipo de riesgo del expediente de SADEX. Es editable;
 * lo que no tiene equivalente claro queda sin detalle para elegirlo en la lista.
 */
export function clasificacionDesdeRiesgo(riesgo: RiskType | string, rol?: string | null): { caso: TipoCaso | ""; detalle: string } {
  // «Sobrevivientes o víctimas de violencia» no corresponde a quien habría ejercido la violencia o la presenció.
  if (noEsVictima(rol)) return { caso: "PSICOSOCIAL", detalle: rol === "PRESUNTA_AGRESORA" ? "DIFICULTADES COMPORTAMENTALES" : "" };
  const [B, L, M] = [DETALLES.VULNERABILIDAD[1], DETALLES.VULNERABILIDAD[11], DETALLES.VULNERABILIDAD[12]];
  switch (riesgo) {
    case "VIOLENCIA_INTRAFAMILIAR":
    case "VIOLENCIA_SEXUAL":
    case "VIOLENCIA_ESCOLAR_BULLYING":
      return { caso: "VULNERABILIDAD", detalle: B };
    case "VULNERACION_DERECHOS":
      return { caso: "VULNERABILIDAD", detalle: "" };
    case "EMBARAZO_ADOLESCENTE":
      return { caso: "VULNERABILIDAD", detalle: L };
    case "CONSUMO_SUSTANCIAS":
      return { caso: "VULNERABILIDAD", detalle: M };
    case "SALUD_MENTAL":
      return { caso: "PSICOSOCIAL", detalle: "DIFICULTADES EMOCIONALES" };
    case "CONFLICTO_FAMILIAR":
      return { caso: "PSICOSOCIAL", detalle: "DIFICULTADES FAMILIARES" };
    case "DIFICULTAD_APRENDIZAJE":
      return { caso: "NEE", detalle: "DIFICULTADES ESPECÍFICAS DE APRENDIZAJE" };
    case "CONECTIVIDAD_ACCESO_EDUCATIVO":
      return { caso: "PSICOSOCIAL", detalle: "" };
    default:
      return { caso: "", detalle: "" };
  }
}

export interface FilaMatriz {
  id?: string;
  source?: "SADEX" | "EXTERNO" | "MANUAL";
  student_name: string;
  course: string | null;
  parallel: string | null;
  jornada: string | null;
  caso: string | null;
  detalle: string | null;
  observacion: string | null;
  profesional: string | null;
  locked?: number;
  access_id?: string | null;
  case_file_id?: string | null;
}

/** Orden de los cursos: Inicial I, Inicial II, 1.º a 10.º EGB y luego Bachillerato (1.º a 3.º). */
export function ordenCurso(curso: string | null | undefined): number {
  const c = mayus(curso);
  if (!c) return 9999;
  if (/INICIAL\s*(I{2}|2)\b/.test(c)) return 2;
  if (/INICIAL/.test(c)) return 1;
  if (/PREPARATORIA/.test(c)) return 3;
  const n = Number(/(\d{1,2})/.exec(c)?.[1] || "0");
  const bach = /BGU|BACHILLER|CONTABILIDAD|INFORM[AÁ]TICA|T[EÉ]CNICO|CIENCIAS|PROGRAMACI/.test(c);
  if (bach) return 200 + n * 10;
  if (n) return 10 + n * 10;
  return 5000;
}

const SIN_PROFESIONAL = "SIN PROFESIONAL ASIGNADO";

/** Filas ordenadas como el formato: por profesional y, dentro, por curso y paralelo. */
export function ordenarFilas<T extends FilaMatriz>(filas: T[]): T[] {
  return [...filas].sort((a, b) => {
    const pa = mayus(a.profesional) || "\uffff";
    const pb = mayus(b.profesional) || "\uffff";
    if (pa !== pb) return pa.localeCompare(pb, "es");
    const ca = ordenCurso(a.course) - ordenCurso(b.course);
    if (ca) return ca;
    const cc = mayus(a.course).localeCompare(mayus(b.course), "es");
    if (cc) return cc;
    const pp = mayus(a.parallel).localeCompare(mayus(b.parallel), "es");
    if (pp) return pp;
    return mayus(a.student_name).localeCompare(mayus(b.student_name), "es");
  });
}

export interface GrupoProfesional<T> {
  profesional: string;
  filas: T[];
  porTipo: Record<TipoCaso | "SIN_TIPO", number>;
}

/** Agrupa por profesional (para ver la matriz «por profesional»). */
export function agruparPorProfesional<T extends FilaMatriz>(filas: T[]): GrupoProfesional<T>[] {
  const grupos = new Map<string, GrupoProfesional<T>>();
  for (const f of ordenarFilas(filas)) {
    const p = mayus(f.profesional) || SIN_PROFESIONAL;
    if (!grupos.has(p)) grupos.set(p, { profesional: p, filas: [], porTipo: { VULNERABILIDAD: 0, PSICOSOCIAL: 0, NEE: 0, SIN_TIPO: 0 } });
    const g = grupos.get(p)!;
    g.filas.push(f);
    g.porTipo[esTipoCaso(f.caso) ? f.caso : "SIN_TIPO"]++;
  }
  return [...grupos.values()];
}

export function resumen(filas: FilaMatriz[]) {
  const porTipo: Record<TipoCaso | "SIN_TIPO", number> = { VULNERABILIDAD: 0, PSICOSOCIAL: 0, NEE: 0, SIN_TIPO: 0 };
  const porDetalle = new Map<string, number>();
  for (const f of filas) {
    porTipo[esTipoCaso(f.caso) ? f.caso : "SIN_TIPO"]++;
    const d = normalizar(f.detalle);
    if (d) porDetalle.set(`${f.caso || ""}|${d}`, (porDetalle.get(`${f.caso || ""}|${d}`) || 0) + 1);
  }
  return { total: filas.length, porTipo, porDetalle };
}

/** Filas incompletas: el formato exige todas las columnas (avisos para el profesional). */
export function filasIncompletas(filas: FilaMatriz[]): { fila: FilaMatriz; faltan: string[] }[] {
  const out: { fila: FilaMatriz; faltan: string[] }[] = [];
  for (const f of filas) {
    const faltan: string[] = [];
    if (!normalizar(f.course)) faltan.push("curso");
    if (!normalizar(f.parallel)) faltan.push("paralelo");
    if (!normalizar(f.jornada)) faltan.push("jornada");
    if (!esTipoCaso(f.caso)) faltan.push("casos");
    else if (!detalleValido(f.caso, f.detalle || "")) faltan.push("detalle");
    if (!normalizar(f.profesional)) faltan.push("profesional");
    if (faltan.length) out.push({ fila: f, faltan });
  }
  return out;
}

const aDmy = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

/** Texto del oficio de entrega de la matriz a la autoridad institucional (sin datos de estudiantes). */
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-12" válido (o null). */
export function mesValido(mes: string | null | undefined): string | null {
  const m = String(mes || "").trim();
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null;
}

/** "2026-12" → "diciembre de 2026". */
export function etiquetaMes(mes: string): string {
  const [a, m] = mes.split("-");
  return `${MESES[Number(m) - 1]} de ${a}`;
}

/** Meses del año lectivo hasta el mes actual (el más reciente primero), para el filtro. */
export function mesesDelAnio(inicio: string | null, fin: string | null, hoy = new Date().toISOString().slice(0, 10)): string[] {
  if (!inicio) return [];
  const tope = (fin && fin < hoy ? fin : hoy).slice(0, 7);
  const out: string[] = [];
  let [a, m] = inicio.slice(0, 7).split("-").map(Number);
  while (`${a}-${String(m).padStart(2, "0")}` <= tope && out.length < 24) {
    out.push(`${a}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      a++;
    }
  }
  return out.reverse();
}

export function textoOficioMatriz(opts: {
  institucion: string;
  anioLectivo: string;
  fechaCorte: string;
  filas: FilaMatriz[];
  /** Solo el profesional que firma (enlace externo) o toda la matriz. */
  alcance?: string;
  /** "2026-12": solo los casos gestionados en ese mes; sin valor, todo el año lectivo. */
  mes?: string | null;
}): { asunto: string; cuerpo: string } {
  const periodo = opts.mes ? `casos gestionados en ${etiquetaMes(opts.mes)}, año lectivo ${opts.anioLectivo}` : `año lectivo ${opts.anioLectivo}`;
  const r = resumen(opts.filas);
  const grupos = agruparPorProfesional(opts.filas);
  const lineasProf = grupos.map(
    (g) =>
      `${g.profesional}: ${g.filas.length} caso(s) (${g.porTipo.VULNERABILIDAD} de vulnerabilidad, ${g.porTipo.PSICOSOCIAL} de riesgo psicosocial, ${g.porTipo.NEE} de NEE no asociadas a la discapacidad${g.porTipo.SIN_TIPO ? `, ${g.porTipo.SIN_TIPO} sin clasificar` : ""}).`
  );
  const asunto = `Entrega del Registro de Casos de Riesgo Psicosocial atendidos por el DECE, ${periodo}, actualizado al ${aDmy(opts.fechaCorte)}`;
  const cuerpo = [
    `En cumplimiento del estándar de calidad ${ESTANDAR_MATRIZ.codigo} «${ESTANDAR_MATRIZ.nombre}» del Departamento de Consejería Estudiantil, que establece que el DECE «${ESTANDAR_MATRIZ.descripcion.replace(/\.$/, "")}», remito a usted la matriz de casos atendidos por el DECE de ${opts.institucion}${opts.alcance ? ` (${opts.alcance})` : ""}, correspondiente ${opts.mes ? "a los" : "al"} ${periodo} y actualizada al ${aDmy(opts.fechaCorte)}.`,
    `La matriz registra un total de ${r.total} caso(s): ${r.porTipo.VULNERABILIDAD} en situaciones de vulnerabilidad, ${r.porTipo.PSICOSOCIAL} de riesgo psicosocial y ${r.porTipo.NEE} de necesidades educativas especiales no asociadas a la discapacidad${r.porTipo.SIN_TIPO ? `; ${r.porTipo.SIN_TIPO} caso(s) aún sin clasificar` : ""}.`,
    `Distribución por profesional DECE responsable:`,
    ...lineasProf,
    `La matriz se adjunta en formato digital. Su contenido es confidencial y de uso exclusivo del Departamento de Consejería Estudiantil y de la autoridad institucional, para el seguimiento de los casos y la toma de decisiones institucionales.`,
  ].join("\n");
  return { asunto, cuerpo };
}
