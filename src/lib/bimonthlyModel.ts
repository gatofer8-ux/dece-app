/**
 * Modelo del «Seguimiento al Plan de Acompañamiento Institucional» (informe bimensual, casos VS).
 *
 * Cada uno de los 8 procesos del formato del Ministerio admite VARIAS intervenciones, cada una con
 * sus fechas, ejecutor, beneficiarios por categoría, estado y fuente documental. Se guarda en la
 * columna existente `bimonthly_reports.processes_data` (JSON), sin migración:
 *   - formato nuevo: { version: 2, procesos: [...], excluidas: [...], revisadas: [...] }
 *   - formato antiguo: arreglo de procesos con un único texto/fecha; se lee como una intervención.
 * Al guardar se rellenan también los campos antiguos de cada proceso (texto, personas, fechas) para
 * que los formatos 18D02, el informe de cierre y la vista de impresión antiguos sigan funcionando.
 *
 * Módulo puro (sin base de datos): lo usan el servidor y el formulario.
 */
import type { BimonthlyProcessItem } from "./types";

export const PROCESOS_BIMENSUALES: { id: string; nombre: string; ayuda: string }[] = [
  { id: "proc-1", nombre: "Acompañamiento legal", ayuda: "Fiscalía, Junta Cantonal de Protección de Derechos, unidades judiciales, medidas de protección, oficios y respuestas." },
  { id: "proc-2", nombre: "Acompañamiento psicológico a la o a las víctimas", ayuda: "Atención psicológica externa, acompañamiento psicosocial del DECE, entrevistas y derivaciones psicológicas dirigidas a la estudiante. No incluye talleres ni actividades colectivas, ni notas o lo que refieren docentes o la junta de curso (va en «Acompañamiento pedagógico»)." },
  { id: "proc-3", nombre: "Apoyo psicológico a familiares de la o las víctimas", ayuda: "Lo que el/la representante o los familiares refieren sobre su propia atención psicológica; orientación y contención individual a la familia; derivaciones para la familia. No incluye conversatorios, charlas ni talleres con varios representantes." },
  { id: "proc-4", nombre: "Apoyo psicológico a la comunidad educativa", ayuda: "Solo talleres o actividades de prevención y apoyo realizados EXCLUSIVAMENTE en el curso de la estudiante (su grado y paralelo). Las actividades de toda la institución o de varios cursos van en «Acciones preventivas»." },
  { id: "proc-5", nombre: "Acompañamiento médico a la o a las víctimas", ayuda: "Atenciones y controles médicos, derivaciones médicas y coordinación con establecimientos de salud." },
  { id: "proc-6", nombre: "Acompañamiento médico a familiares de la o las víctimas", ayuda: "Solo actuaciones médicas de familiares pertinentes al caso." },
  { id: "proc-7", nombre: "Acompañamiento pedagógico a la o a las víctimas", ayuda: "Docentes, tutor, juntas de curso, ajustes razonables, Vicerrectorado, Inspección, seguimiento académico." },
  { id: "proc-8", nombre: "Acciones preventivas a favor de la comunidad educativa", ayuda: "Talleres, campañas, minutos cívicos, ferias, EIS y socialización de rutas ejecutados por el DECE en el periodo para toda la institución o para cursos distintos del de la estudiante. Se agrupa por temática: una sola línea por tema con el total de participantes de todos los cursos donde se trabajó, incluido el de la estudiante si el mismo tema también se dio en otros cursos. Un tema trabajado solo en su curso va únicamente en «Apoyo psicológico a la comunidad educativa»; los registros individuales del expediente no van aquí. Solo actividades vinculadas a la prevención de la violencia y de la violencia sexual (EIS/ENEIS, relaciones sanas, derechos, autocuidado, rutas y protocolos, violencia de género, acoso); conmemoraciones o temas sin ese vínculo no van." },
];

/**
 * Directrices de llenado de cada apartado (columna «¿Quiénes ejecutarán?» y fechas), según el
 * ejemplo de llenado del «Seguimiento al Plan de Acompañamiento Institucional» (E.D3.C1.DE13).
 * Solo indican QUÉ escribir y POR QUÉ ACTORES; el formato del informe no cambia.
 */
export interface DirectrizLlenado {
  /** Actores o instancias que encabezan el texto («ejecutor» de cada intervención). */
  actores: string;
  /** Qué describir de cada actor. */
  describir: string;
  /** Qué fechas registrar en inicio y fin. */
  fechas: string;
}

const SALUD = "Instancia de salud (pública o privada) que brinda el servicio.";
const FECHAS_VICTIMA =
  "Las fechas en que la estudiante asiste, conforme al certificado o verificable (registro de asistencia o ficha de seguimiento del modelo de gestión).";
const FECHAS_REPRESENTANTE =
  "Las fechas en que el/la representante legal asistió al DECE, conforme al verificable (registro de asistencia o ficha de seguimiento del modelo de gestión).";

export const DIRECTRICES_LLENADO: Record<string, DirectrizLlenado> = {
  "proc-1": {
    actores: "Fiscalía, Junta Cantonal de Protección de Derechos, Junta Distrital de Resolución de Conflictos u otras instancias judiciales.",
    describir: "Las instancias que acompañan el proceso (una intervención por instancia). En el informe se listan con viñetas bajo «Se brinda el acompañamiento y seguimiento continuo desde las siguientes instancias:».",
    fechas:
      "Inicio: la fecha en que inicia el proceso o la de inicio del año lectivo. Fin: «En proceso»; en el último bimestre del año lectivo (mayo-junio en Sierra-Amazonía, enero-febrero en Costa-Galápagos), la fecha de fin del año lectivo.",
  },
  "proc-2": {
    actores: SALUD,
    describir: "Lo que la estudiante y/o su representante legal refieren (según la aprobación del consentimiento informado). Solo información psicológica: lo académico va en «Acompañamiento pedagógico».",
    fechas: FECHAS_VICTIMA,
  },
  "proc-3": { actores: SALUD, describir: "Lo que el/la representante legal refiere. Solo información psicológica: lo académico va en «Acompañamiento pedagógico».", fechas: FECHAS_REPRESENTANTE },
  "proc-4": {
    actores: "DECE (Atención psicosocial).",
    describir: "Las actividades a nivel MICRO (mismo paralelo o año de la estudiante) realizadas por el DECE.",
    fechas: "Las fechas de las actividades.",
  },
  "proc-5": { actores: SALUD, describir: "Lo que la estudiante y/o su representante legal refieren (según la aprobación del consentimiento informado).", fechas: FECHAS_VICTIMA },
  "proc-6": { actores: SALUD, describir: "Lo que el/la representante legal refiere.", fechas: FECHAS_REPRESENTANTE },
  "proc-7": {
    actores: "DECE, Docente, Vicerrector/a, DAI y Representante legal (uno por uno).",
    describir: "DECE: la acción que realizó. Docente, Vicerrector/a y DAI: lo que refiere cada uno. Representante legal: lo que refiere.",
    fechas: "Las fechas en que el DECE aborda al docente, al vicerrector/a y al DAI, y la fecha en que el/la representante legal se acercó al DECE.",
  },
  "proc-8": {
    actores: "DECE.",
    describir:
      "Las actividades a nivel MACRO (toda la comunidad educativa) realizadas por el DECE, agrupadas por temática: una línea por tema con el total de participantes de todos los cursos (incluido el de la estudiante si el tema también se trabajó en otros cursos), sin una entrada aparte solo para su curso.",
    fechas: "Las fechas de las actividades (de la primera a la última de cada temática).",
  },
};

/** Texto de la directriz de un apartado, para la pantalla y para la IA. */
export function textoDirectriz(id: string): string {
  const d = DIRECTRICES_LLENADO[id];
  return d ? `Actores: ${d.actores} Describir: ${d.describir} Fechas: ${d.fechas}` : "";
}

/**
 * Ejemplos de redacción por actor (estilo del ejemplo de llenado del Seguimiento bimensual).
 * Muestran la FORMA de escribir: la IA no debe copiar sus contenidos.
 */
export const EJEMPLOS_REDACCION_BIMENSUAL: { proceso: string; ejecutor: string; descripcion: string }[] = [
  { proceso: "proc-1", ejecutor: "Fiscalía", descripcion: "(Abre el apartado: «Se brinda el acompañamiento y seguimiento continuo desde las siguientes instancias:»; una viñeta por instancia.)" },
  { proceso: "proc-2", ejecutor: "Centro de Salud N.º X", descripcion: "La estudiante refiere que asiste de manera mensual a terapia psicológica en el centro de salud." },
  { proceso: "proc-2", ejecutor: "Representante legal", descripcion: "La madre refiere al DECE institucional que su hija no asiste a terapia psicológica." },
  { proceso: "proc-2", ejecutor: "Representante legal", descripcion: "No se cuenta con consentimiento informado por parte de los representantes legales." },
  { proceso: "proc-3", ejecutor: "Centro de Salud N.º X", descripcion: "El representante legal refiere que recibe psicoterapia familiar una vez al mes." },
  { proceso: "proc-3", ejecutor: "Representante legal", descripcion: "Representante legal refiere que no asiste a terapia psicológica, y que actualmente no considera necesitar dicha intervención." },
  { proceso: "proc-4", ejecutor: "DECE (Atención psicosocial)", descripcion: "Círculo restaurativo con el curso de la estudiante (grado y paralelo)." },
  { proceso: "proc-5", ejecutor: "Centro de Salud N.º X", descripcion: "La estudiante refiere que asiste a controles médicos en el centro de salud." },
  { proceso: "proc-5", ejecutor: "Representante legal", descripcion: "Madre refiere que su hija no recibe/no requiere acompañamiento médico." },
  { proceso: "proc-6", ejecutor: "Representante legal", descripcion: "Representante legal refiere que no recibe/no requiere acompañamiento médico." },
  { proceso: "proc-7", ejecutor: "DECE", descripcion: "Participación en la junta de curso en la que se socializa el acompañamiento psicosocial realizado con la estudiante." },
  { proceso: "proc-7", ejecutor: "Docente", descripcion: "El docente refiere no encontrar novedades en el ámbito académico de la estudiante." },
  { proceso: "proc-7", ejecutor: "Vicerrector/a", descripcion: "Refiere no encontrar novedades en el ámbito académico de la estudiante." },
  { proceso: "proc-7", ejecutor: "Representante legal", descripcion: "Refiere que su representada mantiene un buen rendimiento académico." },
  { proceso: "proc-8", ejecutor: "DECE", descripcion: "Taller de sensibilización sobre acoso escolar." },
  { proceso: "proc-8", ejecutor: "DECE", descripcion: "Taller «Relaciones sanas» en varios cursos de la institución." },
];

/** Ejemplos en texto para la IA. */
export function textoEjemplosRedaccion(): string {
  return EJEMPLOS_REDACCION_BIMENSUAL.map((e) => `- ${e.proceso} · ejecutor «${e.ejecutor}» · descripcion «${e.descripcion}»`).join("\n");
}

/** Apertura del acompañamiento legal cuando actúan instancias externas (ejemplo de llenado). */
export const INTRO_ACOMPANAMIENTO_LEGAL = "Se brinda el acompañamiento y seguimiento continuo desde las siguientes instancias:";

export const ESTADOS_INTERVENCION = {
  SIN_INFORMACION: "Sin información registrada",
  PENDIENTE_VERIFICACION: "Información pendiente de verificación",
  NO_APLICA: "No aplica (confirmado por el profesional)",
  SERVICIO_NO_RECIBIDO: "Servicio no recibido, según declaración documentada",
  DERIVACION_REALIZADA: "Derivación realizada",
  ATENCION_CONFIRMADA: "Atención confirmada",
  EN_PROCESO: "En proceso",
  FINALIZADO: "Finalizado",
} as const;
export type EstadoIntervencion = keyof typeof ESTADOS_INTERVENCION;

export const CATEGORIAS_BENEFICIARIOS = {
  estudiantes: ["estudiante", "estudiantes"],
  docentes: ["docente", "docentes"],
  representantes: ["representante legal", "representantes legales"],
  familiares: ["familiar", "familiares"],
  autoridades: ["autoridad", "autoridades"],
  administrativos: ["personal administrativo", "personal administrativo"],
  comunidad: ["miembro de la comunidad educativa", "miembros de la comunidad educativa"],
  otros: ["otra persona", "otras personas"],
} as const;
export type CategoriaBeneficiario = keyof typeof CATEGORIAS_BENEFICIARIOS;
export type Beneficiarios = Partial<Record<CategoriaBeneficiario, number>>;

export type OrigenIntervencion = "manual" | "automatica" | "ia" | "dictado" | "anterior";
export type TipoHecho = "confirmado" | "declaracion" | "planificado" | "pendiente";

export interface FuenteIntervencion {
  /** Identificador estable del registro de origen: «tabla:id». */
  ref: string;
  modulo: string;
  fecha: string; // YYYY-MM-DD
  enlace?: string;
  /** individual (expediente), curso (exclusiva del curso de la estudiante) o institucional. */
  alcance?: "individual" | "curso" | "institucional";
}

/** Apartado que solo admite actividades exclusivas del curso de la estudiante (o del expediente). */
export const PROCESO_CURSO = "proc-4";
/**
 * Apartados dirigidos a la víctima: el número de personas que reciben el acompañamiento es la
 * estudiante (1), como en el ejemplo de llenado, salvo que el servicio no se reciba.
 */
export const PROCESOS_VICTIMA = ["proc-1", "proc-2", "proc-5", "proc-7"];

/** Instancias que usualmente acompañan el proceso legal (directriz del apartado «Acompañamiento legal»). */
export const INSTANCIAS_LEGALES_HABITUALES = [
  "Fiscalía",
  "Junta Cantonal de Protección de Derechos",
  "Junta Distrital de Resolución de Conflictos",
  "Otras instancias judiciales",
];

/**
 * Fechas del «Acompañamiento legal»: inicio = inicio del año lectivo (o la fecha de detección del
 * caso, si es posterior); fin = «En proceso», salvo en el último bimestre del año lectivo, que lleva
 * la fecha de fin del año lectivo. Devuelve null en lo que no se puede determinar.
 */
export function fechasAcompanamientoLegal(o: {
  inicioAnio?: string | null;
  finAnio?: string | null;
  deteccion?: string | null;
  rango: { desde: string; hasta: string };
}): { inicio: string | null; fin: string } {
  const ini = aIso(o.inicioAnio || "");
  const det = aIso(o.deteccion || "");
  const inicioIso = ini && det && det > ini && det <= o.rango.hasta ? det : ini;
  const finIso = aIso(o.finAnio || "");
  // Último bimestre: el año lectivo termina dentro del periodo o hasta 45 días después.
  const ultimo = !!finIso && finIso >= o.rango.desde && Date.parse(finIso) - Date.parse(o.rango.hasta) <= 45 * 86400000;
  return { inicio: inicioIso ? aDmy(inicioIso) : null, fin: ultimo && finIso ? aDmy(finIso) : "En proceso" };
}

/** Apartado de las acciones preventivas institucionales (no exclusivas del curso). */
export const PROCESO_PREVENCION = "proc-8";
export const AVISO_ES_DEL_CURSO =
  "Es una actividad exclusiva del curso de la estudiante: corresponde a «Apoyo psicológico a la comunidad educativa».";
export const AVISO_NO_EXCLUSIVA =
  "Incluye una actividad institucional que no es exclusiva del curso de la estudiante: corresponde a «Acciones preventivas a favor de la comunidad educativa».";

export interface IntervencionBimensual {
  id: string;
  /** dd/mm/aaaa, «NO APLICA» o vacío. */
  inicio: string;
  /** dd/mm/aaaa, «En proceso», «NO APLICA» o vacío. */
  fin: string;
  estado: EstadoIntervencion;
  /** Institución o instancia ejecutora (DECE, Fiscalía, Centro de Salud…). */
  ejecutor: string;
  responsable: string;
  actores: string;
  /** Descripción técnica de la actuación (columna «¿Quiénes ejecutarán?»). */
  descripcion: string;
  resultado: string;
  observaciones: string;
  beneficiarios: Beneficiarios;
  /** La columna «Personas» dice «NO APLICA». */
  personasNoAplica?: boolean;
  /** Cómo se cuentan: personas únicas, participaciones, población convocada o asistencia efectiva. */
  tipoConteo?: "unicos" | "participaciones" | "convocados" | "asistentes";
  tipoHecho?: TipoHecho;
  fuentes: FuenteIntervencion[];
  origen: OrigenIntervencion;
  revisada: boolean;
  /** Breve justificación de la clasificación (IA o profesional). */
  justificacion?: string;
}

export interface ProcesoBimensual {
  id: string;
  nombre: string;
  /** Estado del apartado cuando no tiene intervenciones (p. ej. NO_APLICA confirmado). */
  estado?: EstadoIntervencion;
  nota?: string;
  intervenciones: IntervencionBimensual[];
}

export interface DatosBimensuales {
  version: 2;
  procesos: ProcesoBimensual[];
  /** Fuentes («tabla:id») que el profesional excluyó por no ser pertinentes. */
  excluidas: string[];
}

export const SIN_REGISTROS = "Sin registros documentales identificados para este periodo";

export function nuevoId(prefijo = "int"): string {
  const r = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefijo}-${r}`;
}

export function intervencionVacia(parcial: Partial<IntervencionBimensual> = {}): IntervencionBimensual {
  return {
    id: nuevoId(),
    inicio: "",
    fin: "",
    estado: "PENDIENTE_VERIFICACION",
    ejecutor: "",
    responsable: "",
    actores: "",
    descripcion: "",
    resultado: "",
    observaciones: "",
    beneficiarios: {},
    fuentes: [],
    origen: "manual",
    revisada: false,
    ...parcial,
  };
}

export function datosVacios(): DatosBimensuales {
  return { version: 2, procesos: PROCESOS_BIMENSUALES.map((p) => ({ id: p.id, nombre: p.nombre, intervenciones: [] })), excluidas: [] };
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})/;
const DMY = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

/** «2026-09-05» o «5/9/2026» → «05/09/2026». Otro texto se devuelve igual (recortado). */
export function aDmy(v: string | null | undefined): string {
  const t = String(v ?? "").trim();
  const iso = ISO.exec(t);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const dmy = DMY.exec(t);
  if (dmy) return `${dmy[1].padStart(2, "0")}/${dmy[2].padStart(2, "0")}/${dmy[3]}`;
  return t;
}

/** «05/09/2026» o «2026-09-05» → «2026-09-05»; null si no es una fecha completa válida. */
export function aIso(v: string | null | undefined): string | null {
  const t = String(v ?? "").trim();
  let y: number, m: number, d: number;
  const iso = ISO.exec(t);
  const dmy = DMY.exec(t);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy) [y, m, d] = [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])];
  else return null;
  const f = new Date(Date.UTC(y, m - 1, d));
  if (f.getUTCFullYear() !== y || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** «1 estudiante; 2 docentes». Vacío si no hay cantidades registradas (nunca se asume 1). */
export function textoBeneficiarios(b: Beneficiarios | undefined): string {
  if (!b) return "";
  return (Object.keys(CATEGORIAS_BENEFICIARIOS) as CategoriaBeneficiario[])
    .filter((k) => typeof b[k] === "number" && (b[k] as number) > 0)
    .map((k) => `${b[k]} ${CATEGORIAS_BENEFICIARIOS[k][(b[k] as number) === 1 ? 0 : 1]}`)
    .join("; ");
}

/** Lee «35 estudiantes y 2 docentes» → { estudiantes: 35, docentes: 2 }. Solo con número explícito. */
const REGLAS_CATEGORIA: [CategoriaBeneficiario, string][] = [
  ["estudiantes", "(?:estudiantes?|alumn[oa]s?|niñ[oa]s?|adolescentes?)"],
  ["docentes", "(?:docentes?|profesor(?:es|as?)?|maestr[oa]s?|tutor(?:es|as?)?)"],
  ["representantes", "(?:representantes?|padres? de familia|madres?)"],
  ["familiares", "familiares?"],
  ["autoridades", "autoridad(?:es)?"],
  ["administrativos", "(?:administrativos?|personal administrativo)"],
  ["comunidad", "(?:miembros? de la comunidad|personas de la comunidad)"],
];

/**
 * Todas las cantidades que un texto atribuye explícitamente a cada categoría («35 estudiantes»).
 * Un número suelto (una fecha, un código) no respalda ninguna cantidad.
 */
export function cantidadesEnTexto(texto: string | null | undefined): Partial<Record<CategoriaBeneficiario, Set<number>>> {
  const t = String(texto ?? "").toLowerCase();
  const out: Partial<Record<CategoriaBeneficiario, Set<number>>> = {};
  for (const [k, patron] of REGLAS_CATEGORIA) {
    const re = new RegExp(`(?:^|[^\\d/.-])(\\d{1,5})\\s+(?:[a-záéíóúñ]+\\s+){0,2}?${patron}`, "g");
    for (const m of Array.from(t.matchAll(re))) (out[k] ||= new Set()).add(Number(m[1]));
  }
  return out;
}

export function leerBeneficiarios(texto: string | null | undefined): Beneficiarios {
  const t = String(texto ?? "").toLowerCase();
  const out: Beneficiarios = {};
  const reglas: [CategoriaBeneficiario, RegExp][] = [
    ["estudiantes", /(\d+)\s*(?:estudiantes?|alumn[oa]s?|niñ[oa]s?|adolescentes?)/],
    ["docentes", /(\d+)\s*(?:docentes?|profesor(?:es|as?)?|maestr[oa]s?)/],
    ["representantes", /(\d+)\s*(?:representantes?|padres? de familia|madres?)/],
    ["familiares", /(\d+)\s*familiares?/],
    ["autoridades", /(\d+)\s*autoridad(?:es)?/],
    ["administrativos", /(\d+)\s*(?:administrativos?|personal administrativo)/],
  ];
  for (const [k, re] of reglas) {
    const m = re.exec(t);
    if (m) out[k] = Number(m[1]);
  }
  if (Object.keys(out).length === 0) {
    const solo = /^\s*(\d+)\s*$/.exec(t);
    if (solo) out.otros = Number(solo[1]);
  }
  return out;
}

const ESTADOS = new Set(Object.keys(ESTADOS_INTERVENCION));

function normalizarIntervencion(raw: unknown): IntervencionBimensual | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  const ben: Beneficiarios = {};
  if (o.beneficiarios && typeof o.beneficiarios === "object") {
    for (const k of Object.keys(CATEGORIAS_BENEFICIARIOS) as CategoriaBeneficiario[]) {
      const v = Number((o.beneficiarios as Record<string, unknown>)[k]);
      if (Number.isFinite(v) && v > 0) ben[k] = Math.round(v);
    }
  }
  const fuentes = Array.isArray(o.fuentes)
    ? (o.fuentes as unknown[])
        .filter((f): f is Record<string, unknown> => !!f && typeof f === "object" && typeof (f as { ref?: unknown }).ref === "string")
        .map((f) => ({ ref: String(f.ref), modulo: String(f.modulo || ""), fecha: String(f.fecha || ""), enlace: typeof f.enlace === "string" ? f.enlace : undefined }))
    : [];
  const estado = ESTADOS.has(str("estado")) ? (str("estado") as EstadoIntervencion) : "PENDIENTE_VERIFICACION";
  const origen = (["manual", "automatica", "ia", "dictado", "anterior"] as const).find((x) => x === o.origen) || "manual";
  return {
    id: str("id") || nuevoId(),
    inicio: conNoAplica(aDmy(str("inicio"))),
    fin: conNoAplica(aDmy(str("fin"))),
    estado,
    ejecutor: str("ejecutor"),
    responsable: str("responsable"),
    actores: str("actores"),
    descripcion: str("descripcion"),
    resultado: str("resultado"),
    observaciones: str("observaciones"),
    beneficiarios: ben,
    personasNoAplica: o.personasNoAplica === true || undefined,
    tipoConteo: (["unicos", "participaciones", "convocados", "asistentes"] as const).find((x) => x === o.tipoConteo),
    tipoHecho: (["confirmado", "declaracion", "planificado", "pendiente"] as const).find((x) => x === o.tipoHecho),
    fuentes,
    origen,
    revisada: o.revisada === true,
    justificacion: str("justificacion") || undefined,
  };
}

/** Un proceso guardado en el formato antiguo (un texto y una fecha) → una intervención «anterior». */
function desdeFormatoAntiguo(p: BimonthlyProcessItem): IntervencionBimensual[] {
  const texto = String(p.executed_by || "").trim();
  if (!texto) return [];
  return [
    intervencionVacia({
      id: `${p.id || "proc"}-anterior`,
      descripcion: texto,
      inicio: aDmy(p.start_date),
      fin: aDmy(p.end_date),
      beneficiarios: leerBeneficiarios(p.beneficiaries_count),
      origen: "anterior",
      estado: "PENDIENTE_VERIFICACION",
      observaciones: p.beneficiaries_count && Object.keys(leerBeneficiarios(p.beneficiaries_count)).length === 0 ? `Personas (texto original): ${p.beneficiaries_count}` : "",
    }),
  ];
}

/**
 * Lee `processes_data` en cualquiera de sus formatos. Nunca rellena con la redacción de ejemplo:
 * un informe sin datos devuelve los 8 procesos sin intervenciones.
 */
export function leerDatosBimensuales(json: string | null | undefined): DatosBimensuales {
  const base = datosVacios();
  let data: unknown;
  try {
    data = JSON.parse(json || "[]");
  } catch {
    return base;
  }
  let procesosRaw: unknown[] = [];
  let excluidas: string[] = [];
  let antiguo = false;
  if (Array.isArray(data)) {
    procesosRaw = data;
    antiguo = true;
  } else if (data && typeof data === "object" && Array.isArray((data as { procesos?: unknown }).procesos)) {
    procesosRaw = (data as { procesos: unknown[] }).procesos;
    const ex = (data as { excluidas?: unknown }).excluidas;
    excluidas = Array.isArray(ex) ? ex.filter((x): x is string => typeof x === "string") : [];
  }
  const procesos: ProcesoBimensual[] = [];
  procesosRaw.forEach((raw, idx) => {
    if (!raw || typeof raw !== "object") return;
    const o = raw as Record<string, unknown>;
    const def = PROCESOS_BIMENSUALES[idx];
    const rawId = typeof o.id === "string" || typeof o.id === "number" ? String(o.id) : "";
    const conocido = PROCESOS_BIMENSUALES.some((d) => d.id === rawId);
    // Formato antiguo: los 8 primeros procesos se ubican por posición; las filas añadidas («custom-…») van al final.
    const id = conocido ? rawId : antiguo && def && !rawId.startsWith("custom") ? def.id : rawId || `proc-extra-${idx}`;
    const nombre = String(o.nombre || o.process_name || def?.nombre || "Proceso");
    const intervenciones = Array.isArray(o.intervenciones)
      ? (o.intervenciones as unknown[]).map(normalizarIntervencion).filter((x): x is IntervencionBimensual => !!x)
      : antiguo || typeof o.executed_by === "string"
        ? desdeFormatoAntiguo(o as unknown as BimonthlyProcessItem)
        : [];
    const estado = typeof o.estado === "string" && ESTADOS.has(o.estado) ? (o.estado as EstadoIntervencion) : undefined;
    procesos.push({ id, nombre, estado, nota: typeof o.nota === "string" ? o.nota : undefined, intervenciones });
  });
  // Garantiza los 8 procesos del formato, en su orden, y conserva procesos adicionales al final.
  const porId = new Map(procesos.map((p) => [p.id, p]));
  const ordenados = PROCESOS_BIMENSUALES.map((d) => porId.get(d.id) || { id: d.id, nombre: d.nombre, intervenciones: [] });
  const extra = procesos.filter((p) => !PROCESOS_BIMENSUALES.some((d) => d.id === p.id));
  return { version: 2, procesos: [...ordenados, ...extra], excluidas };
}

/** Texto de una intervención para la columna «¿Quiénes ejecutarán?». */
export function textoIntervencion(i: IntervencionBimensual): string {
  const cabecera = [i.ejecutor, i.actores && i.actores !== i.ejecutor ? `(${i.actores})` : ""].filter(Boolean).join(" ");
  const partes = [
    cabecera ? `• ${cabecera}` : "",
    i.descripcion.trim(),
    i.resultado.trim() ? `Resultado: ${i.resultado.trim()}` : "",
    i.estado === "NO_APLICA" || i.estado === "SERVICIO_NO_RECIBIDO" ? ESTADOS_INTERVENCION[i.estado] : "",
  ].filter(Boolean);
  return partes.join("\n");
}

/** Fila(s) a exportar por proceso: una por intervención; sin intervenciones, una fila con el estado. */
export interface FilaExportacion {
  proceso: string;
  texto: string;
  personas: string;
  inicio: string;
  fin: string;
  /** Sigue en el mismo recuadro que la fila anterior (sin línea entre ambas). */
  continua?: boolean;
}

/** «NO APLICA», como lo escribe el ejemplo de llenado en texto, personas y fechas. */
export const NO_APLICA = "NO APLICA";
/** Apartado sin registros ni estado: se marca para completar en lugar de dejar la celda en blanco. */
export const APARTADO_POR_COMPLETAR = "[COMPLETAR] Sin registros de este proceso en el periodo.";
const sinServicio = (e: EstadoIntervencion | undefined) => e === "NO_APLICA" || e === "SERVICIO_NO_RECIBIDO";
/** «no aplica», «NO APLICA»… */
export const esNoAplica = (v: string | null | undefined) => /^\s*no\s+aplica\s*$/i.test(String(v ?? ""));
const conNoAplica = (v: string) => (esNoAplica(v) ? NO_APLICA : v);

const marcaNoAplica = (i: IntervencionBimensual) => !!i.personasNoAplica || esNoAplica(i.inicio) || esNoAplica(i.fin);

export function filasDeProceso(p: ProcesoBimensual, opciones: { marcarVacios?: boolean } = {}): FilaExportacion[] {
  const validas = p.intervenciones.filter((i) => i.descripcion.trim() || i.ejecutor.trim() || marcaNoAplica(i));
  if (validas.length === 0) {
    if (sinServicio(p.estado))
      return [{ proceso: p.nombre, texto: NO_APLICA + (p.nota ? `\n${p.nota}` : ""), personas: NO_APLICA, inicio: NO_APLICA, fin: NO_APLICA }];
    const texto = p.estado ? ESTADOS_INTERVENCION[p.estado] + (p.nota ? `\n${p.nota}` : "") : p.nota || (opciones.marcarVacios ? APARTADO_POR_COMPLETAR : "");
    return [{ proceso: p.nombre, texto, personas: "", inicio: "", fin: "" }];
  }
  // Acompañamiento legal: una sola fila, como en el formato: la frase del ejemplo de llenado y una
  // viñeta por instancia; la estudiante (1); desde el inicio más antiguo; «En proceso» si alguna sigue.
  if (p.id === "proc-1") {
    const esInstancia = (i: IntervencionBimensual) => !sinServicio(i.estado) && !!i.ejecutor.trim() && !/^dece\b/i.test(i.ejecutor.trim());
    const conServicio = validas.filter(esInstancia);
    if (conServicio.length > 0) {
      const instancias = conServicio.map((i) => i.ejecutor.trim()).filter((x, n, a) => a.findIndex((y) => sinTildes(y).toLowerCase() === sinTildes(x).toLowerCase()) === n);
      const inicios = conServicio.map((i) => aIso(i.inicio)).filter((x): x is string => !!x).sort();
      const enProceso = conServicio.some((i) => !aIso(i.fin) && !esNoAplica(i.fin));
      const fines = conServicio.map((i) => aIso(i.fin)).filter((x): x is string => !!x).sort();
      const personas = conServicio.some((i) => i.personasNoAplica)
        ? NO_APLICA
        : personasDe(p.id, conServicio.find((i) => Object.keys(i.beneficiarios).length > 0)?.beneficiarios || {}) || "1";
      const unica: FilaExportacion = {
        proceso: p.nombre,
        texto: [INTRO_ACOMPANAMIENTO_LEGAL, ...instancias.map((x) => `• ${x}`)].join("\n"),
        personas,
        inicio: inicios[0] ? aDmy(inicios[0]) : conServicio.some((i) => esNoAplica(i.inicio)) ? NO_APLICA : "",
        fin: enProceso ? "En proceso" : fines.length ? aDmy(fines[fines.length - 1]) : conServicio.some((i) => esNoAplica(i.fin)) ? NO_APLICA : "En proceso",
      };
      // Lo que hace el propio DECE (oficios, coordinación) o lo no recibido sigue en filas aparte.
      return [unica, ...validas.filter((i) => !esInstancia(i)).map((i) => filaDe(p, i))];
    }
  }
  // Acciones preventivas: un solo recuadro, como en el ejemplo de llenado: «• Ejecutor» y una línea
  // «- actividad» por acción; personas una vez si coinciden (si no, una línea por acción) y una fecha
  // por acción en cada columna.
  if (p.id === PROCESO_PREVENCION) {
    const acciones = validas.filter((i) => !(sinServicio(i.estado) && i.descripcion.trim()));
    if (acciones.length > 1) return [...filasPreventivas(p, acciones), ...validas.filter((i) => !acciones.includes(i)).map((i) => filaDe(p, i))];
  }
  return validas.map((i) => filaDe(p, i));
}

/**
 * Acciones preventivas: una fila por acción, sin línea entre ellas (`continua`), para que sus
 * personas y fechas queden a la altura de su actividad. «• Ejecutor» encabeza su primera acción.
 */
function filasPreventivas(p: ProcesoBimensual, acciones: IntervencionBimensual[]): FilaExportacion[] {
  const grupos: { ejecutor: string; items: IntervencionBimensual[] }[] = [];
  for (const i of acciones) {
    const clave = sinTildes(i.ejecutor.trim()).toLowerCase();
    const g = grupos.find((x) => sinTildes(x.ejecutor).toLowerCase() === clave);
    if (g) g.items.push(i);
    else grupos.push({ ejecutor: i.ejecutor.trim(), items: [i] });
  }
  // «- actividad», sin repetir el guion o la viñeta que ya traiga el texto.
  const actividad = (i: IntervencionBimensual) =>
    `- ${(i.descripcion.trim() || i.actores.trim() || NO_APLICA).replace(/\s*\n\s*/g, " ").replace(/^(?:[-–—•*]\s*)+/, "")}`;
  return grupos.flatMap((g) =>
    g.items.map((i, n) => {
      // Bajo «• Ejecutor», los datos se bajan una línea para quedar frente a su actividad.
      const cabecera = n === 0 && !!g.ejecutor;
      const alinear = (v: string) => (cabecera && v ? `\n${v}` : v);
      return {
        proceso: p.nombre,
        texto: [cabecera ? `• ${g.ejecutor}` : "", actividad(i)].filter(Boolean).join("\n"),
        personas: alinear((i.personasNoAplica ? NO_APLICA : personasDe(p.id, i.beneficiarios)).split("; ").join("\n")),
        inicio: alinear(i.inicio),
        fin: alinear(i.fin || (i.estado === "EN_PROCESO" ? "En proceso" : i.inicio)),
        continua: true as boolean | undefined,
      };
    })
  ).map((f, n) => (n === 0 ? { ...f, continua: undefined } : f));
}

/**
 * «Personas» como en el formato: la estudiante sola en los apartados de la víctima, o el/la
 * representante solo/a en los de familiares, se escribe «1».
 */
export function personasDe(procesoId: string, b: Beneficiarios): string {
  const claves = Object.keys(b).filter((k) => (b as Record<string, number>)[k] > 0);
  if (PROCESOS_VICTIMA.includes(procesoId) && claves.length === 1 && b.estudiantes === 1) return "1";
  if ((procesoId === "proc-3" || procesoId === "proc-6") && claves.length === 1 && b.representantes === 1) return "1";
  return textoBeneficiarios(b);
}

function filaDe(p: ProcesoBimensual, i: IntervencionBimensual): FilaExportacion {
  // Declaración de que no hay acompañamiento: solo lo referido, con la fecha en que se refirió
  // (inicio = fin). «No aplica» → personas «NO APLICA»; servicio no recibido → 1 (quien lo refiere).
  if (sinServicio(i.estado) && i.descripcion.trim()) {
    const fecha = i.inicio || i.fin;
    return {
      proceso: p.nombre,
      texto: i.descripcion.trim(),
      personas: i.estado === "NO_APLICA" || i.personasNoAplica ? NO_APLICA : "1",
      inicio: fecha,
      fin: aIso(i.fin) || esNoAplica(i.fin) ? i.fin : fecha,
    };
  }
  return {
    proceso: p.nombre,
    texto: textoIntervencion(i) || (marcaNoAplica(i) ? NO_APLICA : ""),
    personas: sinServicio(i.estado) || i.personasNoAplica ? NO_APLICA : personasDe(p.id, i.beneficiarios),
    inicio: i.inicio,
    fin: i.fin || (i.estado === "EN_PROCESO" ? "En proceso" : ""),
  };
}

/**
 * Informe nuevo del mismo caso: se traen del informe anterior las declaraciones de que no hay
 * acompañamiento (no aplica / servicio no recibido) con la fecha en que se refirieron, para que
 * consten en los informes siguientes mientras no cambie la situación. Null si no hay ninguna.
 */
export function declaracionesDelInformeAnterior(processesData: string | null | undefined): { datos: DatosBimensuales; total: number } | null {
  if (!processesData) return null;
  const previo = leerDatosBimensuales(processesData);
  const d = datosVacios();
  let total = 0;
  for (const p of d.procesos) {
    const origen = previo.procesos.find((x) => x.id === p.id);
    for (const i of origen?.intervenciones || []) {
      if (!sinServicio(i.estado) || !i.descripcion.trim()) continue;
      p.intervenciones.push({ ...i, id: nuevoId(), origen: "anterior", fin: aIso(i.fin) ? i.fin : i.inicio, revisada: true });
      total++;
    }
  }
  return total > 0 ? { datos: d, total } : null;
}

/** Compatibilidad: procesos en el formato antiguo (un texto por proceso) para consumidores previos. */
export function aFormatoAntiguo(d: DatosBimensuales): (BimonthlyProcessItem & { intervenciones: IntervencionBimensual[] })[] {
  return d.procesos.map((p) => {
    const filas = filasDeProceso(p);
    const conFecha = (v: (f: FilaExportacion) => string) => filas.map(v).filter(Boolean);
    return {
      id: p.id,
      process_name: p.nombre,
      executed_by: filas.map((f) => (filas.length > 1 && f.inicio ? `${f.texto}\n(${f.inicio}${f.fin && f.fin !== f.inicio ? ` – ${f.fin}` : ""})` : f.texto)).filter(Boolean).join("\n\n"),
      beneficiaries_count: Array.from(new Set(conFecha((f) => f.personas.trim()))).join(" / "),
      start_date: conFecha((f) => f.inicio.trim())[0] || "",
      end_date: conFecha((f) => f.fin.trim()).slice(-1)[0] || "",
      intervenciones: p.intervenciones,
    };
  });
}

/** JSON a guardar: formato nuevo + campos antiguos por proceso (compatibilidad). */
export function serializarDatosBimensuales(d: DatosBimensuales): string {
  const antiguos = aFormatoAntiguo(d);
  return JSON.stringify({
    version: 2,
    excluidas: d.excluidas,
    procesos: d.procesos.map((p, i) => ({ ...antiguos[i], nombre: p.nombre, estado: p.estado, nota: p.nota, intervenciones: p.intervenciones })),
  });
}

/** Problemas deterministas de una intervención respecto del periodo del informe. */
export function validarIntervencion(i: IntervencionBimensual, rango: { desde: string; hasta: string } | null, procesoId?: string): string[] {
  const avisos: string[] = [];
  if (procesoId === PROCESO_CURSO && i.fuentes.some((f) => f.alcance === "institucional")) avisos.push(AVISO_NO_EXCLUSIVA);
  if (procesoId === PROCESO_PREVENCION && i.fuentes.length > 0 && i.fuentes.every((f) => f.alcance === "curso")) avisos.push(AVISO_ES_DEL_CURSO);
  const ini = aIso(i.inicio);
  const fin = aIso(i.fin);
  if (!i.descripcion.trim() && !i.ejecutor.trim()) avisos.push("Falta la descripción o el ejecutor.");
  if (i.inicio && !ini && !esNoAplica(i.inicio)) avisos.push("La fecha de inicio no es válida (use dd/mm/aaaa).");
  if (i.fin && !fin && !/^en proceso$/i.test(i.fin.trim()) && !esNoAplica(i.fin)) avisos.push("La fecha de finalización no es válida (dd/mm/aaaa o «En proceso»).");
  if (ini && fin && fin < ini) avisos.push("La fecha de finalización es anterior a la de inicio.");
  if (rango) {
    // Una actuación del periodo: debe ejecutarse dentro del bimestre. Los procesos iniciados antes
    // se aceptan solo si tienen una actuación documentada en el periodo (fuente con fecha del periodo).
    const fuenteEnPeriodo = i.fuentes.some((f) => f.fecha >= rango.desde && f.fecha <= rango.hasta);
    if (ini && ini > rango.hasta) avisos.push("La fecha de inicio es posterior al periodo del informe.");
    // El acompañamiento legal se registra desde el inicio del año lectivo (directriz): no se avisa.
    if (procesoId === "proc-1") {
      /* sin aviso */
    } else if (ini && ini < rango.desde && !fuenteEnPeriodo && i.origen !== "manual" && i.origen !== "anterior")
      avisos.push("Inició antes del periodo y no tiene una actuación documentada en el bimestre.");
    if (procesoId !== "proc-1" && i.origen === "anterior" && ini && ini < rango.desde)
      avisos.push("Viene del informe anterior y su fecha es de fuera del periodo: reemplácela con información del bimestre o quítela.");
    if (procesoId !== "proc-1" && ini && ini < rango.desde && (i.origen === "manual" || i.origen === "dictado") && !fuenteEnPeriodo)
      avisos.push("Inició antes del periodo: confirme que hubo actuación durante el bimestre.");
  }
  if (i.tipoHecho === "planificado" && (i.estado === "ATENCION_CONFIRMADA" || i.estado === "FINALIZADO"))
    avisos.push("Es una actividad planificada: no puede marcarse como ejecutada.");
  if (i.estado === "EN_PROCESO" && fin) avisos.push("Está «En proceso» pero tiene fecha de finalización.");
  return avisos;
}

/** Clave para detectar intervenciones duplicadas (mismo proceso, misma fuente o mismo texto y fecha). */
/** Actor normalizado para distinguir intervenciones de una misma fuente («Docente tutora» = «docente tutora»). */
const actorClave = (ejecutor: string) =>
  ejecutor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function claveDuplicado(procesoId: string, i: IntervencionBimensual): string {
  const refs = i.fuentes.map((f) => f.ref).sort().join(",");
  // Llenado por actores: una misma fuente puede dar una intervención por actor en el mismo apartado.
  if (refs) return `${procesoId}|${refs}|${actorClave(i.ejecutor)}`;
  return `${procesoId}|${aIso(i.inicio) || ""}|${actorClave(i.ejecutor)}|${i.descripcion.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120)}`;
}

/** Fuentes ya incorporadas al informe (para no proponerlas otra vez). */
export function fuentesIncorporadas(d: DatosBimensuales): Set<string> {
  const s = new Set<string>();
  for (const p of d.procesos) for (const i of p.intervenciones) for (const f of i.fuentes) s.add(f.ref);
  return s;
}

// ── Curso de la estudiante ───────────────────────────────────────────────────────────────────────
export interface CursoLeido {
  grado: number;
  nivel: "EGB" | "BGU" | null;
  paralelo: string | null;
}

const ORDINALES: Record<string, number> = {
  primer: 1, primero: 1, segundo: 2, tercer: 3, tercero: 3, cuarto: 4, quinto: 5,
  sexto: 6, septimo: 7, setimo: 7, octavo: 8, noveno: 9, decimo: 10,
};
const PALABRAS_CURSO = new Set([
  "egb", "bgu", "basica", "basico", "bachillerato", "general", "unificado", "educacion", "de", "del", "la", "el",
  "paralelo", "curso", "grado", "ano", "anio", "superior", "media", "elemental", "inicial", "preparatoria", "nivel",
]);
const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Interpreta un curso escrito a mano: «10.° EGB A», «8vo B», «Primero de Bachillerato C». */
export function leerCurso(texto: string | null | undefined, paralelo?: string | null): CursoLeido | null {
  const t = sinTildes(String(texto ?? ""));
  const tokens = t.split(/[^a-z0-9]+/).filter(Boolean);
  let grado: number | null = null;
  const resto: string[] = [];
  for (const tok of tokens) {
    const num = /^(\d{1,2})[a-z]{0,3}$/.exec(tok);
    if (num && grado === null && Number(num[1]) >= 1 && Number(num[1]) <= 10) {
      grado = Number(num[1]);
      continue;
    }
    if (num) {
      resto.push("#");
      continue;
    }
    if (ORDINALES[tok] !== undefined) {
      if (grado === null) grado = ORDINALES[tok];
      else resto.push("#");
      continue;
    }
    if (!PALABRAS_CURSO.has(tok)) resto.push(tok);
  }
  if (grado === null) return null;
  const nivel = /bgu|bachiller/.test(t) ? "BGU" : /egb|basic/.test(t) ? "EGB" : grado >= 4 ? "EGB" : null;
  const letras = resto.filter((x) => /^[a-z]$/.test(x));
  const p = String(paralelo ?? "").trim();
  return { grado, nivel, paralelo: p ? p.toUpperCase() : letras.length === 1 ? letras[0].toUpperCase() : null };
}

/**
 * ¿La actividad es EXCLUSIVA del curso de la estudiante? Solo si menciona un único curso, del mismo
 * grado y nivel, y del mismo paralelo. Varios cursos, rangos («de 8vo a 10mo»), «todos» o un grado
 * sin paralelo (todos sus paralelos) no son exclusivos.
 */
export function esCursoExclusivo(cursosActividad: string | null | undefined, cursoEstudiante: string | null | undefined, paraleloEstudiante?: string | null): boolean {
  const est = leerCurso(cursoEstudiante, paraleloEstudiante);
  if (!est || !est.nivel || !est.paralelo) return false;
  const texto = sinTildes(String(cursosActividad ?? "")).trim();
  if (!texto || /\b(todos|todas|toda|general|institucion|institucional|paralelos|cursos)\b/.test(texto)) return false;
  const segmentos = texto.split(/[,;/\n&+]|\s(?:y|e)\s/).map((x) => x.trim()).filter(Boolean);
  if (segmentos.length !== 1) return false;
  const act = leerCurso(segmentos[0]);
  if (!act || (segmentos[0].match(/\d{1,2}|primer|segund|tercer|cuart|quint|sext|septim|octav|noven|decim/g) || []).length > 1) return false;
  return act.grado === est.grado && act.nivel === est.nivel && act.paralelo === est.paralelo;
}

/**
 * «Acciones preventivas» de otro informe del mismo periodo (son institucionales: iguales para todos
 * los estudiantes). Solo se copia lo que sale en el formato: sin fuentes, observaciones ni
 * justificaciones, que pueden remitir al expediente de otro estudiante.
 */
export function preventivasCopiables(processesData: string | null | undefined): IntervencionBimensual[] {
  if (!processesData) return [];
  const p = leerDatosBimensuales(processesData).procesos.find((x) => x.id === PROCESO_PREVENCION);
  if (!p) return [];
  return p.intervenciones
    .filter((i) => (i.descripcion.trim() || i.ejecutor.trim()) && !sinServicio(i.estado))
    // Otro informe puede tener actividades sin vínculo con la violencia sexual: no se copian.
    .filter((i) => vinculoPrevencionViolenciaSexual(`${i.descripcion} ${i.actores}`) !== "no")
    .map((i) =>
      intervencionVacia({
        inicio: i.inicio,
        fin: i.fin,
        estado: i.estado,
        ejecutor: i.ejecutor,
        actores: i.actores,
        descripcion: i.descripcion,
        resultado: i.resultado,
        beneficiarios: { ...i.beneficiarios },
        personasNoAplica: i.personasNoAplica,
        tipoConteo: i.tipoConteo,
        tipoHecho: i.tipoHecho,
        origen: "anterior",
        revisada: true,
      })
    );
}

/**
 * «Acciones preventivas» del seguimiento de violencia sexual: solo actividades vinculadas a la
 * prevención de la violencia y de la violencia sexual (decisión del profesional: p. ej. un minuto
 * cívico por el día de las personas con discapacidad no va). Se evalúa el título o la descripción de
 * la actividad, no todo su informe (donde «derechos» o «protección» aparecen en cualquier tema).
 */
const VINCULO_FUERTE =
  /\b(violencias?|sexual(es|idad)?|abusos?|acoso|ciberacoso|grooming|sexting|eneis|eis|noviazgo|enamoramiento|afectividad|consentimiento|g[eé]nero|mujer(es)?|igualdad|trata|explotaci[oó]n|machismo|femicidio|embarazo)\b/i;
const VINCULO_DEBIL =
  /\b(relaciones (sanas|saludables)|derechos|protecci[oó]n|autocuidado|cuerpo|buen trato|rutas?|protocolos?|riesgos? psicosociales?|redes sociales|internet seguro|educando en familia|no eres mi propiedad)\b/i;
const TEMA_AJENO =
  /\b(discapacidad|medio ambiente|ambiental|reciclaje|agua|[aá]rbol|bandera|himno|independencia|fundaci[oó]n|aniversario|patri[oa]s?|c[ií]vic[oa] patri|salud bucal|alimentaci[oó]n|nutrici[oó]n|tr[aá]nsito|vial|simulacro|sismos?|evacuaci[oó]n|deportes?|lectura|idioma|ciencia|matem[aá]tica|tecnolog[ií]a|interculturalidad|pueblos|navidad|carnaval|reciclar)\b/i;

/** «si»: vinculada; «no»: tema ajeno reconocible; «dudoso»: no se identifica el tema. */
export function vinculoPrevencionViolenciaSexual(tituloODescripcion: string): "si" | "no" | "dudoso" {
  const t = (tituloODescripcion || "").replace(/_/g, " ");
  if (VINCULO_FUERTE.test(t)) return "si";
  if (TEMA_AJENO.test(t)) return "no";
  return VINCULO_DEBIL.test(t) ? "si" : "dudoso";
}

export function vinculadaAPrevencionViolenciaSexual(tituloODescripcion: string): boolean {
  return vinculoPrevencionViolenciaSexual(tituloODescripcion) === "si";
}

export const AVISO_VINCULO_DUDOSO =
  "No se identifica su temática: verifique que esté vinculada a la prevención de la violencia sexual antes de mantenerla.";

export const AVISO_SIN_VINCULO_VS =
  "Sin vínculo con la prevención de la violencia sexual: no va en «Acciones preventivas» de este seguimiento (si corresponde, incorpórela manualmente).";
