// Informe "Actividades – Comunidad educativa" (formato institucional del DECE): datos del
// informe, valores por defecto y lectura/escritura del JSON que se guarda en
// activity_reports.community_json (report_format = 'COMUNIDAD'). Sin acceso a la base:
// se usa desde el servidor, el formulario y las pruebas.
import { STANDARD_PRINT_TEXT } from "./documentStandards";

export const PROYECTOS = [
  { value: "ENEIS", label: "Sexualidad/ENEIS", objetivoLabel: "Sexualidad ENEIS" },
  { value: "SOCIOEMOCIONAL", label: "Socioemocional", objetivoLabel: "Socioemocional" },
  { value: "VIOLENCIA", label: "Violencia", objetivoLabel: "Violencia" },
  { value: "DROGAS", label: "Drogas", objetivoLabel: "Drogas" },
  { value: "OVP", label: "OVP", objetivoLabel: "OVP" },
] as const;
export type Proyecto = (typeof PROYECTOS)[number]["value"];

export const EJES = [
  { value: "CONSEJERIA", label: "Consejería" },
  { value: "PROMOCION_PREVENCION", label: "Promoción y prevención" },
  { value: "ATENCION_PSICOSOCIAL", label: "Atención Psicosocial" },
  { value: "INCLUSION", label: "Inclusión Socioeducativa" },
] as const;
export type Eje = (typeof EJES)[number]["value"];

export const DIMENSIONES = [
  { value: "GESTION", label: "Gestión" },
  { value: "ACOMPANAMIENTO", label: "Acompañamiento y seguimiento psicosocial" },
  { value: "PROTECCION", label: "Protección integral" },
  { value: "CONVIVENCIA", label: "Convivencia" },
] as const;
export type Dimension = (typeof DIMENSIONES)[number]["value"];

export const ASISTENTES = [
  { key: "estudiantes", label: "N° Estudiantes" },
  { key: "representantes", label: "N° representantes" },
  { key: "docentes", label: "N° Docentes" },
  { key: "dece", label: "N° Profesionales DECE" },
  { key: "autoridades", label: "N° Autoridades de la I.E." },
  { key: "administrativo", label: "N° Personal administrativo" },
  { key: "externo", label: "N° Personal externo" },
] as const;
export type Asistente = (typeof ASISTENTES)[number]["key"];

/** Estándares que suele evidenciar una actividad con la comunidad educativa. */
export const ESTANDARES_ACTIVIDAD = ["E.D2.C2.DE9", "E.D2.C1.DE7", "E.D2.C1.DE6", "E.D2.C2.DE8", "E.D1.C2.DE4", "E.D4.C1.DE14"] as const;

export interface CursoParticipante {
  curso: string;
  estudiantes: number | null;
}

export interface InformeActividad {
  estandar: string;
  fecha: string;
  cursos: CursoParticipante[];
  proyecto: Proyecto | "";
  objetivos: Record<Proyecto, string>;
  eje: Eje | "";
  dimension: Dimension | "";
  asistentes: Record<Asistente, number>;
  introduccion: string;
  contenidos: string;
  acuerdos: string;
  compromisos: string;
  logros: string;
  revisado_nombre: string;
  revisado_cargo: string;
  /** Descripción o dictado que se usó para generar el informe (no se imprime). */
  insumo: string;
}

/** Párrafo inicial del desarrollo, tal como aparece en el formato de la institución. */
export const INTRODUCCION_POR_DEFECTO =
  "El servicio que brinda el Departamento de Consejería Estudiantil es de importancia y relevancia para el desarrollo integral de la población estudiantil y la transformación de las instituciones educativas como espacios seguros y libres de violencia u otros riesgos psicosociales, con la participación y corresponsabilidad de todos los miembros de la comunidad educativa (Modelo de gestión del Departamento de Consejería Estudiantil, 2023).";

/**
 * Objetivos de los proyectos del Plan Estratégico, tomados del formato de la institución.
 * Son editables: cada informe guarda los suyos y el siguiente parte de los del último informe.
 */
export function objetivosPorDefecto(institucion: string): Record<Proyecto, string> {
  const ie = institucion.trim() || "la institución educativa";
  return {
    ENEIS: `Fortalecer la educación integral en sexualidad con afectividad en la comunidad educativa de la ${ie}, mediante acciones de promoción de derechos, sensibilización, prevención y acompañamiento psicosocial, articuladas con los actores educativos e interinstitucionales y adaptados a las necesidades y etapas de desarrollo de los estudiantes.`,
    SOCIOEMOCIONAL:
      "Promover el bienestar socioemocional y la convivencia armónica en la comunidad educativa a través de acciones de contención emocional, prevención del suicidio, respeto a la diversidad y fortalecimiento de la corresponsabilidad familiar, mediante estrategias de acompañamiento integral y prácticas restaurativas.",
    VIOLENCIA:
      "Implementar actividades de prevención primaria y psicoeducación a los miembros de la comunidad educativa con la finalidad de generar factores de protección ante cualquier tipo violencia, así como la atención oportuna ante situaciones de violencia cometidas o detectadas en el ámbito educativo.",
    DROGAS:
      "Prevenir el uso, consumo, promoción y comercialización de alcohol, tabaco y otras drogas en la comunidad educativa, a través de procesos formativos, participativos y de sensibilización que fortalezcan la toma de decisiones responsables y el proyecto de vida de los estudiantes.",
    OVP: "Fortalecer el proceso de OVP en los estudiantes de la institución educativa, promoviendo el autoconocimiento, la exploración de intereses y la toma de decisiones responsables, brindando a los estudiantes las herramientas, información y competencias necesarias para la construcción de un proyecto de vida.",
  };
}

const ceroAsistentes = (): Record<Asistente, number> =>
  Object.fromEntries(ASISTENTES.map((a) => [a.key, 0])) as Record<Asistente, number>;

export function informeVacio(institucion: string): InformeActividad {
  return {
    estandar: "E.D2.C2.DE9",
    fecha: "",
    cursos: [{ curso: "", estudiantes: null }],
    proyecto: "",
    objetivos: objetivosPorDefecto(institucion),
    eje: "PROMOCION_PREVENCION",
    dimension: "ACOMPANAMIENTO",
    asistentes: ceroAsistentes(),
    introduccion: INTRODUCCION_POR_DEFECTO,
    contenidos: "",
    acuerdos: "",
    compromisos: "",
    logros: "",
    revisado_nombre: "",
    revisado_cargo: "Coordinador/a DECE",
    insumo: "",
  };
}

const texto = (v: unknown, max = 8000) => (typeof v === "string" ? v.slice(0, max) : "");
const entero = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 100000) : null;
};
const enLista = <T extends string>(v: unknown, lista: readonly { value: T }[]): T | "" =>
  lista.some((o) => o.value === v) ? (v as T) : "";

/** Lee el JSON guardado (tolerante: lo que falte o venga mal toma el valor por defecto). */
export function parseInforme(raw: unknown, institucion: string): InformeActividad {
  const base = informeVacio(institucion);
  let o: any = raw;
  if (typeof raw === "string") {
    try {
      o = JSON.parse(raw);
    } catch {
      o = null;
    }
  }
  if (!o || typeof o !== "object") return base;
  const cursos = Array.isArray(o.cursos)
    ? o.cursos
        .slice(0, 40)
        .map((c: any) => ({ curso: texto(c?.curso, 200), estudiantes: entero(c?.estudiantes) }))
        .filter((c: CursoParticipante) => c.curso.trim() || c.estudiantes !== null)
    : [];
  const objetivos = { ...base.objetivos };
  for (const p of PROYECTOS) if (typeof o.objetivos?.[p.value] === "string") objetivos[p.value] = texto(o.objetivos[p.value], 2000);
  const asistentes = ceroAsistentes();
  for (const a of ASISTENTES) asistentes[a.key] = entero(o.asistentes?.[a.key]) ?? 0;
  return {
    estandar: typeof o.estandar === "string" && STANDARD_PRINT_TEXT[o.estandar] ? o.estandar : base.estandar,
    fecha: texto(o.fecha, 200),
    cursos: cursos.length ? cursos : base.cursos,
    proyecto: enLista(o.proyecto, PROYECTOS),
    objetivos,
    eje: enLista(o.eje, EJES),
    dimension: enLista(o.dimension, DIMENSIONES),
    asistentes,
    introduccion: typeof o.introduccion === "string" ? texto(o.introduccion, 3000) : base.introduccion,
    contenidos: texto(o.contenidos, 12000),
    acuerdos: texto(o.acuerdos, 4000),
    compromisos: texto(o.compromisos, 4000),
    logros: texto(o.logros, 4000),
    revisado_nombre: texto(o.revisado_nombre, 200),
    revisado_cargo: texto(o.revisado_cargo, 200),
    insumo: texto(o.insumo, 8000),
  };
}

export const totalEstudiantes = (cursos: CursoParticipante[]) => cursos.reduce((n, c) => n + (c.estudiantes || 0), 0);
export const totalAsistentes = (a: Record<Asistente, number>) => ASISTENTES.reduce((n, x) => n + (a[x.key] || 0), 0);

/** Viñeta: líneas que empiezan con "-", "•", "*" o "–". */
const VINETA = /^\s*[-•*–]\s+/;

/** Separa un texto en párrafos y viñetas (una por línea con guion). */
export function bloques(t: string): { tipo: "parrafo" | "vineta" | "subtitulo"; texto: string }[] {
  return (t || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim())
    .map((l) => {
      if (VINETA.test(l)) return { tipo: "vineta" as const, texto: l.replace(VINETA, "").trim() };
      // "Contenidos aplicados:" o "Acuerdos" solos en la línea → subtítulo en negrita.
      if (/^[^.!?]{2,60}:$/.test(l.trim())) return { tipo: "subtitulo" as const, texto: l.trim() };
      return { tipo: "parrafo" as const, texto: l.trim() };
    });
}

/** Una lista (acuerdos, compromisos, logros): una idea por línea, con o sin guion. */
export function lista(t: string): string[] {
  return (t || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(VINETA, "").trim())
    .filter(Boolean);
}

/** Estándar por defecto según el proyecto (OVP evidencia el DE6). */
export function estandarPorProyecto(p: Proyecto | ""): string {
  return p === "OVP" ? "E.D2.C1.DE6" : "E.D2.C2.DE9";
}

/** Eje y dimensión que corresponden al código del estándar (E.D2.C1 → Consejería, etc.). */
export function ejeYDimension(estandar: string): { eje: Eje; dimension: Dimension } {
  const m = estandar.match(/^E\.D(\d)\.C(\d)/);
  const d = m ? Number(m[1]) : 2;
  const c = m ? Number(m[2]) : 2;
  const dimension: Dimension = d === 1 ? "GESTION" : d === 3 ? "PROTECCION" : d === 4 ? "CONVIVENCIA" : "ACOMPANAMIENTO";
  const eje: Eje = d === 3 ? "ATENCION_PSICOSOCIAL" : d === 2 && c === 1 ? "CONSEJERIA" : d === 2 && c === 3 ? "INCLUSION" : "PROMOCION_PREVENCION";
  return { eje, dimension };
}

/** Eje y temática de la actividad que se registra junto con el informe. */
export function actividadDelInforme(inf: InformeActividad): { axis: "PROMOCION" | "PREVENCION" | "CONVIVENCIA"; theme: string | null } {
  const axis = inf.estandar === "E.D4.C1.DE14" ? "CONVIVENCIA" : inf.estandar === "E.D2.C1.DE7" || inf.proyecto === "OVP" ? "PROMOCION" : "PREVENCION";
  const theme = inf.proyecto && inf.proyecto !== "OVP" ? inf.proyecto : null;
  return { axis, theme };
}

/** "14 de diciembre de 2026" a partir de AAAA-MM-DD. */
export function fechaLarga(iso: string): string {
  const m = (iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  return `${m[3]} de ${meses[Number(m[2]) - 1]} de ${m[1]}`;
}

/* ---------------- IA ---------------- */

export interface BorradorIa {
  tema?: string;
  contenidos: string;
  acuerdos: string;
  compromisos: string;
  logros: string;
}

export const MAX_GUION = 30000;

export function promptInforme(d: {
  tema: string;
  proyecto: string;
  objetivo: string;
  cursos: string;
  fecha: string;
  guion: string;
  descripcion: string;
}): string {
  return `Eres un profesional del Departamento de Consejería Estudiantil (DECE) del Ministerio de Educación del Ecuador. Redacta las secciones de un informe de actividad con la comunidad educativa (formato institucional "ACTIVIDADES - COMUNIDAD EDUCATIVA"), a partir de los insumos que te da el profesional.

DATOS DE LA ACTIVIDAD
- Tema: ${d.tema || "(no indicado: propón uno breve a partir del guion o la descripción)"}
- Proyecto del Plan Estratégico: ${d.proyecto || "(no indicado)"}
- Objetivo del proyecto: ${d.objetivo || "(no indicado)"}
- Participantes: ${d.cursos || "(no indicado)"}
- Fecha: ${d.fecha || "(no indicada)"}

${d.guion ? `GUION O PLANIFICACIÓN DEL TALLER\n"""\n${d.guion}\n"""\n` : ""}${d.descripcion ? `DESCRIPCIÓN DEL PROFESIONAL (lo que pasó en la actividad)\n"""\n${d.descripcion}\n"""\n` : ""}
INSTRUCCIONES
1. "contenidos": empieza con un párrafo (4 a 6 oraciones) que diga qué taller o actividad se desarrolló, con quién, su propósito y la metodología, y termine en "Durante el encuentro se desarrollaron los siguientes momentos:". Luego, una línea por cada momento o actividad del guion, empezando con "- " y con el formato "Nombre del momento: qué se hizo." en pretérito y tercera persona ("Se entregó…", "Se promovió…"). Incluye el cierre.
2. "acuerdos", "compromisos" y "logros": de 3 a 5 líneas cada uno, una idea por línea, sin guiones ni numeración. Los acuerdos y compromisos son de los participantes; los logros, lo que se alcanzó con la actividad.
3. Usa SOLO lo que dicen el guion y la descripción. No inventes cifras, nombres, citas, frases textuales de estudiantes, normas ni resultados que no se desprendan de los insumos. Si la descripción contradice el guion, manda la descripción (es lo que realmente ocurrió).
4. Lenguaje técnico, formal y claro del DECE de Ecuador; ortografía correcta; sin introducciones ni comentarios.
5. Responde SOLO con un objeto JSON válido: {"tema": "...", "contenidos": "...", "acuerdos": "...", "compromisos": "...", "logros": "..."}. Usa \\n para separar líneas dentro de cada texto. "tema" solo si no se indicó.`;
}

/** Interpreta la respuesta de la IA (JSON, a veces envuelto en ```json). */
export function parseBorrador(raw: string): BorradorIa | null {
  const t = (raw || "").replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "");
  const ini = t.indexOf("{");
  const fin = t.lastIndexOf("}");
  if (ini < 0 || fin <= ini) return null;
  try {
    const o = JSON.parse(t.slice(ini, fin + 1));
    const s = (v: unknown) => (typeof v === "string" ? v.trim() : Array.isArray(v) ? v.filter((x) => typeof x === "string").join("\n") : "");
    const b: BorradorIa = { contenidos: s(o.contenidos), acuerdos: s(o.acuerdos), compromisos: s(o.compromisos), logros: s(o.logros) };
    if (s(o.tema)) b.tema = s(o.tema).replace(/^["“]|["”]$/g, "");
    return b.contenidos || b.acuerdos || b.logros ? b : null;
  } catch {
    return null;
  }
}
