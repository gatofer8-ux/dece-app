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
  { id: "proc-2", nombre: "Acompañamiento psicológico a la o a las víctimas", ayuda: "Atención psicológica externa, acompañamiento psicosocial del DECE, entrevistas y derivaciones psicológicas dirigidas a la estudiante. No incluye talleres ni actividades colectivas." },
  { id: "proc-3", nombre: "Apoyo psicológico a familiares de la o las víctimas", ayuda: "Entrevistas, orientación y contención a representantes y familiares; derivaciones para la familia." },
  { id: "proc-4", nombre: "Apoyo psicológico a la comunidad educativa", ayuda: "Solo talleres o actividades de prevención y apoyo realizados EXCLUSIVAMENTE en el curso de la estudiante (su grado y paralelo). Las actividades de toda la institución o de varios cursos van en «Acciones preventivas»." },
  { id: "proc-5", nombre: "Acompañamiento médico a la o a las víctimas", ayuda: "Atenciones y controles médicos, derivaciones médicas y coordinación con establecimientos de salud." },
  { id: "proc-6", nombre: "Acompañamiento médico a familiares de la o las víctimas", ayuda: "Solo actuaciones médicas de familiares pertinentes al caso." },
  { id: "proc-7", nombre: "Acompañamiento pedagógico a la o a las víctimas", ayuda: "Docentes, tutor, juntas de curso, ajustes razonables, Vicerrectorado, Inspección, seguimiento académico." },
  { id: "proc-8", nombre: "Acciones preventivas a favor de la comunidad educativa", ayuda: "Talleres, campañas, minutos cívicos, ferias, EIS y socialización de rutas ejecutados por el DECE en el periodo para toda la institución o para cursos distintos del de la estudiante. Las actividades exclusivas de su curso van en «Apoyo psicológico a la comunidad educativa»; los registros individuales del expediente no van aquí." },
];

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
/** Apartado de las acciones preventivas institucionales (no exclusivas del curso). */
export const PROCESO_PREVENCION = "proc-8";
export const AVISO_ES_DEL_CURSO =
  "Es una actividad exclusiva del curso de la estudiante: corresponde a «Apoyo psicológico a la comunidad educativa».";
export const AVISO_NO_EXCLUSIVA =
  "Incluye una actividad institucional que no es exclusiva del curso de la estudiante: corresponde a «Acciones preventivas a favor de la comunidad educativa».";

export interface IntervencionBimensual {
  id: string;
  /** dd/mm/aaaa, o vacío. */
  inicio: string;
  /** dd/mm/aaaa, «En proceso» o vacío. */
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
    inicio: aDmy(str("inicio")),
    fin: aDmy(str("fin")),
    estado,
    ejecutor: str("ejecutor"),
    responsable: str("responsable"),
    actores: str("actores"),
    descripcion: str("descripcion"),
    resultado: str("resultado"),
    observaciones: str("observaciones"),
    beneficiarios: ben,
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
}

export function filasDeProceso(p: ProcesoBimensual): FilaExportacion[] {
  const validas = p.intervenciones.filter((i) => i.descripcion.trim() || i.ejecutor.trim());
  if (validas.length === 0) {
    const texto = p.estado ? ESTADOS_INTERVENCION[p.estado] + (p.nota ? `\n${p.nota}` : "") : p.nota || "";
    return [{ proceso: p.nombre, texto, personas: "", inicio: "", fin: "" }];
  }
  return validas.map((i) => ({
    proceso: p.nombre,
    texto: textoIntervencion(i),
    personas: textoBeneficiarios(i.beneficiarios),
    inicio: i.inicio,
    fin: i.fin || (i.estado === "EN_PROCESO" ? "En proceso" : ""),
  }));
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
      beneficiaries_count: Array.from(new Set(conFecha((f) => f.personas))).join(" / "),
      start_date: conFecha((f) => f.inicio)[0] || "",
      end_date: conFecha((f) => f.fin).slice(-1)[0] || "",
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
  if (i.inicio && !ini) avisos.push("La fecha de inicio no es válida (use dd/mm/aaaa).");
  if (i.fin && !fin && !/^en proceso$/i.test(i.fin.trim())) avisos.push("La fecha de finalización no es válida (dd/mm/aaaa o «En proceso»).");
  if (ini && fin && fin < ini) avisos.push("La fecha de finalización es anterior a la de inicio.");
  if (rango) {
    // Una actuación del periodo: debe ejecutarse dentro del bimestre. Los procesos iniciados antes
    // se aceptan solo si tienen una actuación documentada en el periodo (fuente con fecha del periodo).
    const fuenteEnPeriodo = i.fuentes.some((f) => f.fecha >= rango.desde && f.fecha <= rango.hasta);
    if (ini && ini > rango.hasta) avisos.push("La fecha de inicio es posterior al periodo del informe.");
    if (ini && ini < rango.desde && !fuenteEnPeriodo && i.origen !== "manual" && i.origen !== "anterior")
      avisos.push("Inició antes del periodo y no tiene una actuación documentada en el bimestre.");
    if (ini && ini < rango.desde && (i.origen === "manual" || i.origen === "dictado") && !fuenteEnPeriodo)
      avisos.push("Inició antes del periodo: confirme que hubo actuación durante el bimestre.");
  }
  if (i.tipoHecho === "planificado" && (i.estado === "ATENCION_CONFIRMADA" || i.estado === "FINALIZADO"))
    avisos.push("Es una actividad planificada: no puede marcarse como ejecutada.");
  if (i.estado === "EN_PROCESO" && fin) avisos.push("Está «En proceso» pero tiene fecha de finalización.");
  return avisos;
}

/** Clave para detectar intervenciones duplicadas (mismo proceso, misma fuente o mismo texto y fecha). */
export function claveDuplicado(procesoId: string, i: IntervencionBimensual): string {
  const refs = i.fuentes.map((f) => f.ref).sort().join(",");
  if (refs) return `${procesoId}|${refs}`;
  return `${procesoId}|${aIso(i.inicio) || ""}|${i.descripcion.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120)}`;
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
