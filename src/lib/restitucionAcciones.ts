// «Acciones de acompañamiento y restitución» con ayuda de IA: reglas puras (sin base de datos).
// La IA propone solo las estrategias; ejecutores, personas y fechas salen de lo registrado.
import { esAccionFueraDeCompetencia, noPermitidaSinAutorizacion, sinFrecuenciasExigentes } from "./carePlanAcciones";
import {
  ACCOMPANIMENT_ACTION_CATEGORIES,
  DEFAULT_ACCOMPANIMENT_ACTIONS,
  type AccompanimentActionEntry,
} from "./restitutionPlan";

/** Primer número de un texto de edad («14 años» → 14); null si no hay o no es de un estudiante. */
export function edadNumero(edad: string | null | undefined): number | null {
  const m = /\d{1,3}/.exec(edad || "");
  const n = m ? Number(m[0]) : NaN;
  return n >= 3 && n <= 25 ? n : null;
}

/** Qué estrategias son realizables con una persona de esa edad (orientación para la IA). */
export function orientacionPorEdad(edad: number | null): string {
  if (edad === null)
    return "Edad no registrada: guíate por el nivel de instrucción y usa estrategias sencillas que sirvan en cualquier edad.";
  if (edad <= 5)
    return `${edad} años (inicial o preparatoria): juego, cuentos, dibujo, títeres y canciones; reconocer emociones básicas y reglas simples de autocuidado; la mayor parte del trabajo se hace con la familia y el docente. NO: charlas, proyecto de vida, reflexión escrita ni compromisos del niño o la niña.`;
  if (edad <= 8)
    return `${edad} años (básica elemental): juego, dibujo y cuentos para expresar emociones; nombrar lo que siente, pedir ayuda a un adulto de confianza, normas de convivencia y autocuidado. NO: proyecto de vida, conceptos abstractos ni textos largos.`;
  if (edad <= 11)
    return `${edad} años (básica media): actividades lúdicas y gráficas, reconocimiento y manejo de emociones, autoestima, habilidades sociales, hábitos de estudio, límites y autocuidado, a quién pedir ayuda. NO: proyecto de vida ni orientación vocacional formal (sí hablar de sus intereses y fortalezas).`;
  if (edad <= 14)
    return `${edad} años (básica superior): diálogo, dinámicas y ejercicios breves; expresión y contención emocional, autoestima, comunicación asertiva, presión de grupo, uso seguro de redes, organización del estudio; primeras metas personales e inicio del proyecto de vida.`;
  return `${edad} años (bachillerato o edad equivalente): diálogo reflexivo, toma de decisiones, regulación emocional, relaciones sanas, comunicación asertiva, redes de apoyo, proyecto de vida y orientación vocacional.`;
}

/** Estrategias del formato institucional de las que parte la IA, según la edad de la víctima. */
export function catalogoEstrategias(edad: number | null): Record<string, string[]> {
  const victima =
    edad !== null && edad <= 8
      ? ["Psicoeducación a través del juego y cuentos", "Dibujo y juego para expresar emociones", "Reconocimiento de emociones básicas", "Autocuidado e identificación de adultos de confianza", "Contención emocional", "Derivación externa en seguimiento"]
      : edad !== null && edad <= 11
        ? ["Psicoeducación con actividades lúdicas", "Abordaje sobre áreas de desenvolvimiento", "Reconocimiento y manejo de emociones", "Fortalecimiento de autoestima y habilidades sociales", "Contención y descarga emocional", "Autocuidado y límites", "Derivación externa en seguimiento"]
        : ["Psicoeducación", "Abordaje sobre áreas de desenvolvimiento", "Derivación externa en seguimiento", "Fortalecimiento de habilidades sociales, expresión y contención emocional", "Descarga emocional", "Fortalecimiento de autoestima", "Prevención de la violencia y límites personales", ...(edad === null ? [] : ["Proyecto de vida"])];
  return {
    PSICOLOGICO_VICTIMA: victima,
    PSICOLOGICO_FAMILIA: ["Psicoeducación", "Concientización de la importancia del derecho a la educación", "Concientización sobre la corresponsabilidad en el cuidado", "Herramientas para mejorar la comunicación", "Pautas de crianza positiva", "Orientación sobre la ruta de protección y redes de apoyo"],
    PSICOLOGICO_COMUNIDAD: ["Talleres de prevención de violencia", "Actividades de empatía y buen trato en el aula", "Difusión de material educomunicacional", "Difusión de líneas y redes de apoyo"],
    PEDAGOGICO_VICTIMA: ["Observaciones áulicas", "Ajustes razonables", "Asistencia a juntas de curso", "Trabajo multidisciplinario con docentes", "Seguimiento de asistencia y rendimiento", "Flexibilidad en la entrega de tareas pendientes"],
    PREVENTIVAS_COMUNIDAD: ["Abordaje de problemáticas psicosociales", "Educando en Familia", "Proyecto OVP", "Difusión de material educomunicacional", "Socialización de rutas y protocolos de actuación"],
  };
}

/** Procesos legal y médico: dependen de instancias externas, así que no los redacta la IA. */
export function estrategiasFijas(instancias: string[]): Record<string, string> {
  return {
    LEGAL: [
      ...(instancias.length ? [] : ["- Notificación a las instancias de protección, según la ruta que corresponda."]),
      "- Seguimiento del proceso en las instancias legales.",
      "- Seguimiento del estado actual del caso.",
    ].join("\n"),
    MEDICO_VICTIMA: "- Asesoramiento.\n- Psicoeducación.\n- Derivación externa.",
    MEDICO_FAMILIA: "- Asesoramiento.\n- Psicoeducación.\n- Derivación externa.",
  };
}

const DECE = "DECE";
const SALUD = "Ministerio de Salud Pública o instancias externas (en caso de ser requerido)";

export interface DatosEjecutores {
  /** Instancias de «Acompañamiento legal» con fecha o número registrados en el formulario. */
  instancias: string[];
  provincia?: string;
  canton?: string;
  distrito?: string;
  /** Entidad de salud a la que ya se derivó, si consta. */
  salud?: string;
}

/** «¿Quiénes ejecutarán?» de cada proceso, en líneas con guion como en el formato. */
export function ejecutoresPorCategoria(d: DatosEjecutores): Record<string, string> {
  const lista = (...x: string[]) => x.map((t) => `- ${t}`).join("\n");
  const requerido = (valor: string) => (d.instancias.includes(valor) ? "" : " (en caso de ser requerido)");
  const legal = [
    `Fiscalía${d.provincia ? ` Provincial de ${d.provincia}` : ""}${d.canton ? ` – ${d.canton}` : ""}${requerido("FISCALIA")}`,
    `Distrito Educativo${d.distrito ? ` ${d.distrito}` : ""} – Asesoría Jurídica${requerido("DISTRITO_EDUCATIVO")}`,
    `Junta Cantonal de Protección de Derechos${d.canton ? ` de ${d.canton}` : ""}${requerido("JUNTA_CANTONAL")}`,
    ...(d.instancias.includes("DINAPEN") ? ["DINAPEN"] : []),
  ];
  const salud = d.salud || SALUD;
  return {
    LEGAL: lista(...legal),
    PSICOLOGICO_VICTIMA: lista(DECE, salud),
    PSICOLOGICO_FAMILIA: lista(DECE, SALUD),
    PSICOLOGICO_COMUNIDAD: lista(DECE, "Docentes tutores"),
    MEDICO_VICTIMA: lista(salud),
    MEDICO_FAMILIA: lista(SALUD),
    PEDAGOGICO_VICTIMA: lista("Docentes de aula", "Docente tutor/a", "Autoridad institucional", DECE),
    PREVENTIVAS_COMUNIDAD: lista(DECE, "Docentes de aula", "Docente tutor/a", "Autoridad institucional"),
  };
}

/** Sin autorización del representante: lo único que corresponde en los procesos psicológicos (Art. 21). */
export const ESTRATEGIAS_SIN_AUTORIZACION: Record<string, string> = {
  PSICOLOGICO_VICTIMA:
    "- Derivación a atención psicológica externa.\n- Seguimiento institucional con el docente tutor.\n- Contención emocional solo en situación de riesgo o de crisis.",
  PSICOLOGICO_FAMILIA:
    "- Información sobre la importancia de la atención y los servicios externos.\n- Acta de compromiso con el representante.\n- Verificación del informe mensual del acompañamiento externo.",
};

// En violencia no se enfrenta ni se concilia a la víctima con la presunta persona agresora, ni se le hace repetir el relato.
const NO_PERMITIDA_EN_VIOLENCIA =
  /\b(mediaci[oó]n|careos?|conciliaci[oó]n|confrontaci[oó]n|reconciliaci[oó]n|c[ií]rculos? restaurativos?|encuentros? (con|entre)|repetir el relato|relato de los hechos)\b/i;
const SOLO_DESDE_12 = /\b(proyectos? de vida|orientaci[oó]n vocacional|OVP)\b/i;
// Lo que la IA tiende a suponer y no consta, o que el DECE no puede cumplir con sus medios.
const NO_ALCANZABLE = /\b(lesi[oó]n(es)?|terap[eé]utic[oa]s?|campañas?|capacitaci[oó]n|programas? de|evaluaci[oó]n (m[eé]dica|psicol[oó]gica|cl[ií]nica)|chequeos?|visitas? domiciliarias?|sesiones)\b/i;
const PROCESO_PSICOLOGICO = /^PSICOLOGICO_/;
const MAX_LINEAS = 5;

export interface OpcionesLectura {
  /** Edades de las víctimas registradas. */
  edades: (number | null)[];
  /** Instancias legales ya registradas. */
  instancias?: string[];
  /** El representante de la víctima no autorizó la atención psicosocial. */
  sinAutorizacion?: boolean;
}

/** Lee {"estrategias":{"LEGAL":["…"],…}} y deja una lista con guiones por proceso, sin lo que no corresponde. */
export function leerEstrategias(texto: string, o: OpcionesLectura): Record<string, string> {
  const m = (texto || "").match(/\{[\s\S]*\}/);
  if (!m) return {};
  let crudo: unknown;
  try {
    crudo = JSON.parse(m[0]);
  } catch {
    return {};
  }
  const raiz = ((crudo as { estrategias?: unknown })?.estrategias ?? crudo) as Record<string, unknown>;
  const menorDe12 = o.edades.some((e) => e !== null && e < 12);
  const out: Record<string, string> = {};
  for (const { value } of ACCOMPANIMENT_ACTION_CATEGORIES) {
    const v = raiz?.[value];
    const lineas = (Array.isArray(v) ? v : String(v ?? "").split("\n"))
      .map((x) => sinFrecuenciasExigentes(String(x ?? "").replace(/\s+/g, " ").replace(/^\s*[-•*–]\s*/, "")).trim())
      .filter((l) => {
        if (!l || NO_PERMITIDA_EN_VIOLENCIA.test(l) || NO_ALCANZABLE.test(l)) return false;
        if (PROCESO_PSICOLOGICO.test(value) && esAccionFueraDeCompetencia(l)) return false;
        if (menorDe12 && value === "PSICOLOGICO_VICTIMA" && SOLO_DESDE_12.test(l)) return false;
        return !(o.sinAutorizacion && value === "PEDAGOGICO_VICTIMA" && noPermitidaSinAutorizacion(l));
      })
      .map((l) => `- ${l.charAt(0).toUpperCase()}${l.slice(1).replace(/[.;,]+$/, "")}.`);
    const unicas = [...new Set(lineas)].slice(0, MAX_LINEAS);
    if (unicas.length) out[value] = unicas.join("\n");
  }
  if (Object.keys(out).length === 0) return {};
  return { ...out, ...estrategiasFijas(o.instancias || []), ...(o.sinAutorizacion ? ESTRATEGIAS_SIN_AUTORIZACION : {}) };
}

const PERSONAS: Record<string, string> = {
  PSICOLOGICO_COMUNIDAD: "Estudiantes del paralelo",
  PREVENTIVAS_COMUNIDAD: "Comunidad educativa",
};

/** Propuesta para las ocho filas de la tabla. */
export function armarAcciones(d: {
  estrategias: Record<string, string>;
  ejecutores: Record<string, string>;
  numVictimas: number;
  inicio: string;
  fin: string;
}): AccompanimentActionEntry[] {
  return ACCOMPANIMENT_ACTION_CATEGORIES.filter((c) => d.estrategias[c.value]).map((c) => ({
    categoria: c.value,
    ejecutor: d.ejecutores[c.value] || "",
    estrategias: d.estrategias[c.value],
    num_personas: PERSONAS[c.value] || String(Math.max(1, d.numVictimas)),
    fecha_inicio: d.inicio,
    fecha_fin: d.fin,
  }));
}

/**
 * Pone la propuesta en la tabla: reemplaza las estrategias y completa los demás datos solo donde
 * están vacíos o con el texto inicial del formulario. Lo que escribió el profesional se conserva.
 */
export function aplicarPropuesta(actuales: AccompanimentActionEntry[], propuesta: AccompanimentActionEntry[]): AccompanimentActionEntry[] {
  return actuales.map((a) => {
    const p = propuesta.find((x) => x.categoria === a.categoria);
    if (!p) return a;
    const inicial = DEFAULT_ACCOMPANIMENT_ACTIONS.find((x) => x.categoria === a.categoria);
    const elegir = (campo: "ejecutor" | "num_personas" | "fecha_inicio" | "fecha_fin") => {
      const v = (a[campo] || "").trim();
      return !v || v === "No aplica" || v === inicial?.[campo] ? p[campo] : a[campo];
    };
    return {
      ...a,
      estrategias: p.estrategias,
      ejecutor: elegir("ejecutor"),
      num_personas: elegir("num_personas"),
      fecha_inicio: elegir("fecha_inicio"),
      fecha_fin: elegir("fecha_fin"),
    };
  });
}

/** Estilo de los factores de riesgo del formato: frases cortas por ámbito. */
export const REGLAS_FACTORES_RIESGO = [
  "Conserva estos cuatro títulos exactos, cada uno en su línea: «Factores de riesgo individual:», «Factores de riesgo familiar:», «Factores de riesgo escolar:», «Factores de riesgo comunitario:».",
  "Debajo de cada título, de 2 a 5 líneas que empiezan con «- ». Cada línea es una frase nominal breve (3 a 12 palabras), por ejemplo: «- Baja autoestima», «- Fallas en la comunicación intrafamiliar», «- Naturalización e invisibilización social de la violencia». Sin párrafos ni explicaciones.",
  "Incluye solo factores que consten en el expediente o se desprendan de él, acordes a la edad. Si de un ámbito no consta nada, escribe «- No consta información en el expediente».",
  "No culpabilices a la víctima, no emitas diagnósticos y no uses nombres.",
];
