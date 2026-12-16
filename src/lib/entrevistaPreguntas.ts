// Entrevista "por preguntas" a estudiantes (estructura por defecto que cada
// institución puede ajustar: mostrar/ocultar secciones y preguntas o renombrarlas)
// y a representantes o docentes (formatos fijos del Modelo DECE).

export const DOC_TYPE_ENTREVISTA_PREGUNTAS = "ENTREVISTA_PREGUNTAS";

export interface QuestionDef {
  id: string;
  text: string;
  visible: boolean;
}

export interface SectionDef {
  id: string;
  title: string;
  visible: boolean;
  questions: QuestionDef[];
}

export interface InterviewStructure {
  title: string;
  sections: SectionDef[];
}

export interface Letterhead {
  institutionName: string;
  motto: string;
  department: string;
  showSchoolYear: boolean;
  showLogo: boolean;
}

export const MAX_TEMPLATE_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT = 600;

const q = (id: string, text: string): QuestionDef => ({ id, text, visible: true });

export const DEFAULT_STRUCTURE: InterviewStructure = {
  title: "ENTREVISTA A ESTUDIANTES",
  sections: [
    {
      id: "A",
      title: "A.- MOTIVO",
      visible: true,
      questions: [
        q("a1", "¿Conoces el motivo de haberte convocado al departamento de consejería estudiantil? o ¿cuál es el motivo por el cual acuden al departamento de consejería estudiantil?"),
        q("a2", "¿Cuáles crees que son las causas de esas dificultades?"),
        q("a3", "¿Cómo te sientes con lo que está sucediendo?"),
        q("a4", "¿Has tratado de solucionar el problema? ¿Cómo?"),
      ],
    },
    {
      id: "B",
      title: "B.- ADAPTACIÓN EN EL CONTEXTO EDUCATIVO",
      visible: true,
      questions: [
        q("b1", "¿Cómo te sientes en la institución educativa?"),
        q("b2", "¿Cómo te sientes con tus compañeros/as de aula?"),
        q("b3", "¿Hay alguna/a materia/s que te generen preocupación? ¿Qué te preocupa?"),
        q("b4", "¿De qué manera recibes apoyo de tu docente tutor, otro/as docentes y autoridades de la institución? (sientes confianza para plantear preguntas; sientes apertura para expresar tu opinión; sientes que te escucha)"),
        q("b5", "¿Qué cosa te gusta hacer en el recreo?"),
        q("b6", "¿Qué opinas sobre la amistad? ¿Cuántos amigos/as tienes? ¿Qué hacen cuando están juntos/as? ¿Quiénes son tus amigos/as?"),
        q("b7", "¿Hay alguna situación que suceda al interior y/o exterior de la institución educativa que te preocupa?"),
      ],
    },
    {
      id: "C",
      title: "C.- RELACIONES FAMILIARES",
      visible: true,
      questions: [
        q("c1", "¿Cómo te sientes en tu hogar?"),
        q("c2", "¿Quiénes conforman tu hogar?"),
        q("c3", "¿Qué haces en tu tiempo libre en la casa?"),
        q("c4", "¿Cuánto tiempo comparten en familia? (entre semana, fines de semana, feriados, vacaciones)"),
        q("c5", "¿Cómo te relacionas con los integrantes de tu familia?"),
        q("c6", "¿Qué reglas usan en tu hogar para mantener un orden?"),
      ],
    },
    {
      id: "D",
      title: "D.- OTROS ASPECTOS",
      visible: true,
      questions: [
        q("d1", "¿Asistes a un curso o actividad antes/ después de clases o los fines de semana?"),
        q("d2", "¿Qué logros has alcanzado en tu vida? o ¿Qué es lo que más disfrutas hacer?"),
        q("d3", "¿Cuál es el mayor reto que tienes en este momento?"),
      ],
    },
  ],
};

/** A quién se entrevista con el formato por preguntas. */
export type TipoEntrevista = "ESTUDIANTE" | "REPRESENTANTE" | "DOCENTE";
export function tipoEntrevista(v: unknown): TipoEntrevista {
  const t = typeof v === "string" ? v.toUpperCase() : "";
  if (t.startsWith("REPRESENTANTE")) return "REPRESENTANTE";
  if (t.startsWith("DOCENTE")) return "DOCENTE";
  return "ESTUDIANTE";
}

/**
 * "Entrevista para representantes" del Modelo de Gestión del DECE (formato de
 * la institución, con los estándares E.D3.C1.DE11 y E.D3.C1.DE12). Es fija: no
 * se configura por institución como la de estudiantes.
 */
export const REPRESENTANTES_STRUCTURE: InterviewStructure = {
  title: "ENTREVISTA PARA REPRESENTANTES",
  sections: [
    {
      id: "A",
      title: "A.- MOTIVO",
      visible: true,
      questions: [
        q("ra1", "¿Cuál es el motivo o la razón por la que su representado acude al Departamento de Consejería Estudiantil?"),
        q("ra2", "¿Cuáles son las dificultades o problemas en el ámbito psicosocial que está presentando su representado/a?"),
        q("ra3", "¿Cuáles cree que son las causas para que se estén presentando las dificultades?"),
        q("ra4", "¿Cómo se está sintiendo su representado/a ante las dificultades que se están presentando?"),
        q("ra5", "¿Qué se ha venido haciendo para intentar solucionar el problema y quienes se han involucrado?"),
        q("ra6", "¿Qué considera que hace falta para solucionar el problema y quiénes deberían involucrarse?"),
        q("ra7", "¿Él o la estudiante acudió o está acudiendo a alguna entidad pública o privada para atención psicológica u otro tipo de apoyo?"),
      ],
    },
    {
      id: "B",
      title: "B.- ADAPTACIÓN EN EL CONTEXTO EDUCATIVO",
      visible: true,
      questions: [
        q("rb1", "¿Cómo cree que su representado/a se siente en la institución educativa?"),
        q("rb2", "¿Cómo se siente su representado/a con sus compañeros/as de aula?"),
        q("rb3", "¿Hay alguna/s materia/s que le genere preocupación a su representado/a? ¿Qué le preocupa?"),
        q("rb4", "¿Cómo considera que es el apoyo que recibe su representado/a de su docente tutor, docentes de área, autoridades de la Institución?"),
        q("rb5", "¿Usted sabe si su representado/a tiene amigos/as? ¿Qué hacen cuando están juntos/as? ¿Conoce quiénes son sus amigos/as?"),
      ],
    },
    {
      id: "C",
      title: "C. Relaciones Familiares",
      visible: true,
      questions: [
        q("rc1", "¿Cómo considera que su representado/a se siente en su hogar?"),
        q("rc2", "¿Quiénes conforman su hogar?"),
        q("rc3", "¿Cuánto tiempo comparten en familia? ¿Qué hacen? (entre semana, fines de semana, feriados, vacaciones)"),
        q("rc4", "¿Tal vez su representado/a ha cambiado de actitud? ¿En qué ha cambiado? ¿Desde cuándo? ¿Sabe si existe alguna razón para el cambio de actitud?"),
        q("rc5", "¿Cómo se relacionan entre los Integrantes de su familia?"),
        q("rc6", "¿Tal vez ha observado alguna conducta o situación que pueda poner en riesgo a su representado/a?"),
        q("rc7", "¿Qué reglas usan en casa para mantener la disciplina?"),
      ],
    },
    {
      id: "D",
      title: "D.- OTROS ASPECTOS",
      visible: true,
      questions: [
        q("rd1", "¿Cuáles son los pasatiempos o actividades que más le gusta hacer a su representado/a en el tiempo libre?"),
        q("rd2", "¿Qué aspectos usted destacaría de su representado/a? (habilidades, valores, saberes, etc.)"),
      ],
    },
  ],
};

/**
 * "Entrevista para docentes" de la Guía del Modelo de Gestión del DECE
 * (sección 6.3: docente tutor/a, de área o pedagogo de apoyo a la inclusión).
 * Fija, con los mismos estándares que las demás (E.D3.C1.DE11 y E.D3.C1.DE12).
 */
export const DOCENTES_STRUCTURE: InterviewStructure = {
  title: "ENTREVISTA PARA DOCENTES",
  sections: [
    {
      id: "A",
      title: "A.- MOTIVO",
      visible: true,
      questions: [
        q("da1", "¿Por qué considera que su estudiante requiere la atención psicosocial del departamento de consejería estudiantil?"),
        q("da2", "¿Cuáles son las dificultades o problemas en el ámbito psicosocial que está presentando él o la estudiante?"),
        q("da3", "¿Cuáles cree que son las causas para que se estén presentando las dificultades?"),
        q("da4", "¿Cómo cree que se siente él o la estudiante ante las dificultades que se están presentando?"),
        q("da5", "¿Qué se ha venido haciendo para intentar solucionar el problema al interior de la institución educativa y quienes se han involucrado?"),
        q("da6", "¿Qué considera que hace falta para solucionar el problema y quiénes deberían involucrarse?"),
      ],
    },
    {
      id: "B",
      title: "B.- ADAPTACIÓN EN EL CONTEXTO EDUCATIVO",
      visible: true,
      questions: [
        q("db1", "¿Cómo cree que él o la estudiante se siente en la institución educativa?"),
        q("db2", "¿Cómo se siente él o la estudiante con sus compañeros/as de aula?"),
        q("db3", "¿Hay alguna/s materia/s que le genere preocupación a él o la estudiante? ¿Qué le preocupa?"),
        q("db4", "¿Cómo considera que es la relación entre usted y él o la estudiante?"),
        q("db5", "¿Cómo considera que es la relación entre el estudiante con otros/as docentes?"),
        q("db6", "¿Cómo considera que es la relación entre él o la estudiante con las autoridades de su institución?"),
        q("db7", "¿Tal vez él o la estudiante ha cambiado de actitud? ¿En qué ha cambiado? ¿Desde cuándo? ¿Sabe si existe alguna razón para el cambio de actitud?"),
        q("db8", "¿Usted ha visto que él o la estudiante comparte tiempo con amigos/as? ¿Qué hacen cuando están juntos/as? ¿Quiénes son sus amigos/as? ¿Cómo son sus relaciones?"),
        q("db9", "¿Ha observado o identificado tal vez alguna conducta o situación que pueda poner en riesgo a él o la estudiante?"),
        q("db10", "¿Qué aspectos usted destacaría de él o la estudiante? (habilidades, valores, saberes, etc.)"),
      ],
    },
    {
      id: "C",
      title: "C.- RELACIONES FAMILIARES",
      visible: true,
      questions: [
        q("dc1", "¿Cómo considera que él o la estudiante se siente en su hogar?"),
        q("dc2", "¿Conoce quiénes conforman el hogar de él o la estudiante?"),
        q("dc3", "¿Conoce si él o la estudiante comparte suficiente tiempo con su familia?"),
        q("dc4", "¿Conoce cómo se relaciona él o la estudiante con los/as integrantes de su familia?"),
        q("dc5", "¿Conoce si él o la representante cumple su responsabilidad de apoyar y acompañar a él o la estudiante en su proceso de desarrollo integral?"),
      ],
    },
    {
      id: "D",
      title: "D.- COMENTARIOS ADICIONALES U OBSERVACIONES",
      visible: true,
      questions: [q("dd1", "Comentarios adicionales u observaciones")],
    },
  ],
};

/** Datos de cada tipo de entrevista por preguntas (textos, firma, estándar, archivo). */
export const TIPOS_ENTREVISTA: Record<
  TipoEntrevista,
  {
    /** Estructura fija del Modelo DECE; la de estudiantes la configura cada institución. */
    estructura: InterviewStructure | null;
    accion: string;
    etiqueta: string;
    datos: string;
    nombre: string;
    curso: string;
    firma?: string;
    estandar: "entrevista_estudiante" | "entrevista_representante" | "entrevista_docente";
    archivo: string;
    conQuien: string;
    ejemplo: string;
  }
> = {
  ESTUDIANTE: {
    estructura: null,
    accion: "Entrevista a estudiantes",
    etiqueta: "Por preguntas",
    datos: "Datos del estudiante",
    nombre: "Nombres y apellidos",
    curso: "Curso / paralelo / jornada",
    estandar: "entrevista_estudiante",
    archivo: "Entrevista_a_estudiantes",
    conQuien: "un estudiante",
    ejemplo: "Ej.: El estudiante refiere que se siente bien en el colegio, que tiene dos amigos con quienes comparte el recreo...",
  },
  REPRESENTANTE: {
    estructura: REPRESENTANTES_STRUCTURE,
    accion: "Entrevista a representantes",
    etiqueta: "Para representantes",
    datos: "Datos de la entrevista",
    nombre: "Nombres y apellidos del representante",
    curso: "Curso / paralelo / jornada del estudiante",
    firma: "Representante Legal",
    estandar: "entrevista_representante",
    archivo: "Entrevista_a_representantes",
    conQuien: "el representante legal de un estudiante",
    ejemplo: "Ej.: La madre refiere que su hijo se muestra más callado en casa desde hace un mes, que comparten los fines de semana...",
  },
  DOCENTE: {
    estructura: DOCENTES_STRUCTURE,
    accion: "Entrevista a docentes",
    etiqueta: "Para docentes",
    datos: "Datos de la entrevista",
    nombre: "Nombres y apellidos del docente",
    curso: "Curso / paralelo / jornada del estudiante",
    firma: "Docente",
    estandar: "entrevista_docente",
    archivo: "Entrevista_a_docentes",
    conQuien: "un/a docente del estudiante (tutor/a, de área o de apoyo a la inclusión)",
    ejemplo: "Ej.: La docente tutora refiere que el estudiante dejó de entregar tareas hace dos semanas y se aísla en el recreo...",
  },
};

export function defaultLetterhead(institutionName: string): Letterhead {
  return {
    institutionName,
    motto: "",
    department: "DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL",
    showSchoolYear: true,
    showLogo: true,
  };
}

function clean(v: unknown, max = MAX_TEXT): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Normaliza una estructura venida de la base o del formulario; nunca lanza. */
export function parseStructure(raw: unknown): InterviewStructure {
  let obj: any = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return structuredClone(DEFAULT_STRUCTURE);
    }
  }
  if (!obj || !Array.isArray(obj.sections)) return structuredClone(DEFAULT_STRUCTURE);

  const usedIds = new Set<string>();
  const uid = (base: string) => {
    let id = base || "x";
    let n = 2;
    while (usedIds.has(id)) id = `${base}_${n++}`;
    usedIds.add(id);
    return id;
  };

  const sections: SectionDef[] = obj.sections.slice(0, 20).map((s: any, i: number) => ({
    id: uid(clean(s?.id, 20).replace(/[^A-Za-z0-9_]/g, "") || `S${i + 1}`),
    title: clean(s?.title, 160) || `SECCIÓN ${i + 1}`,
    visible: s?.visible !== false,
    questions: (Array.isArray(s?.questions) ? s.questions : []).slice(0, 40).map((qq: any, j: number) => ({
      id: uid(clean(qq?.id, 20).replace(/[^A-Za-z0-9_]/g, "") || `p${i + 1}_${j + 1}`),
      text: clean(qq?.text) || "(pregunta sin texto)",
      visible: qq?.visible !== false,
    })),
  }));

  return { title: clean(obj.title, 160) || DEFAULT_STRUCTURE.title, sections };
}

export function parseLetterhead(raw: unknown, institutionName: string): Letterhead {
  const base = defaultLetterhead(institutionName);
  let obj: any = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return base;
    }
  }
  if (!obj || typeof obj !== "object") return base;
  return {
    institutionName: clean(obj.institutionName, 200) || base.institutionName,
    motto: clean(obj.motto, 250),
    department: clean(obj.department, 200) || base.department,
    showSchoolYear: obj.showSchoolYear !== false,
    showLogo: obj.showLogo !== false,
  };
}

/** Solo lo visible, sin secciones que queden vacías. */
export function visibleStructure(s: InterviewStructure): InterviewStructure {
  return {
    title: s.title,
    sections: s.sections
      .filter((sec) => sec.visible)
      .map((sec) => ({ ...sec, questions: sec.questions.filter((qq) => qq.visible) }))
      .filter((sec) => sec.questions.length > 0),
  };
}

/** Agrupa preguntas de a dos por fila (la última queda a ancho completo si es impar). */
export function pairQuestions<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return rows;
}

export type Answers = Record<string, string>;

export function parseAnswers(raw: unknown): Answers {
  try {
    const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!obj || typeof obj !== "object") return {};
    const out: Answers = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v.slice(0, MAX_ANSWER);
    }
    return out;
  } catch {
    return {};
  }
}

/* ------------------------------------------------------------------------- */
/* Reparto del relato libre en las preguntas (IA)                            */
/* ------------------------------------------------------------------------- */

/**
 * El relato no tiene límite de largo. Para que la IA no se quede corta, un
 * relato largo se envía por partes de este tamaño (en caracteres) y las
 * respuestas de cada parte se juntan.
 */
export const NARRATIVE_CHUNK = 6000;

/** Largo máximo de una respuesta guardada (protege la base de textos desmedidos). */
export const MAX_ANSWER = 20000;

/**
 * Divide el relato en partes de hasta `max` caracteres sin cortar párrafos ni
 * oraciones (solo corta por palabras si una oración sola pasa del máximo).
 */
export function splitNarrative(text: string, max: number = NARRATIVE_CHUNK): string[] {
  const clean = (text || "").replace(/\r/g, "").trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];

  // Unidades con el separador que las precede: "\n\n" entre párrafos, " " entre oraciones.
  const units: { text: string; sep: string }[] = [];
  for (const para of clean.split(/\n\s*\n/)) {
    const p = para.trim();
    if (!p) continue;
    if (p.length <= max) {
      units.push({ text: p, sep: "\n\n" });
      continue;
    }
    const sentences = p.match(/[^.!?…]+(?:[.!?…]+["»”)]*|$)/g) || [p];
    let first = true;
    for (const raw of sentences) {
      let s = raw.trim();
      while (s.length > max) {
        let cut = s.lastIndexOf(" ", max);
        if (cut < max / 2) cut = max;
        units.push({ text: s.slice(0, cut).trim(), sep: first ? "\n\n" : " " });
        first = false;
        s = s.slice(cut).trim();
      }
      if (s) {
        units.push({ text: s, sep: first ? "\n\n" : " " });
        first = false;
      }
    }
  }

  const chunks: string[] = [];
  let cur = "";
  for (const u of units) {
    if (cur && cur.length + u.sep.length + u.text.length > max) {
      chunks.push(cur);
      cur = "";
    }
    cur = cur ? cur + u.sep + u.text : u.text;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/** Junta las respuestas de cada parte del relato, en orden, una debajo de otra. */
export function mergeAnswers(parts: Record<string, string>[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of parts) {
    for (const [id, value] of Object.entries(part)) {
      const t = (value || "").trim();
      if (!t) continue;
      out[id] = out[id] ? `${out[id]}\n${t}` : t;
    }
  }
  for (const id of Object.keys(out)) out[id] = out[id].slice(0, MAX_ANSWER);
  return out;
}

/** Marcadores que deja el seudonimizado y que no deben quedar en el texto final. */
const PLACEHOLDERS: [RegExp, string][] = [
  [/\[estudiante\]/gi, "el/la estudiante"],
  [/\[representante\]/gi, "el representante"],
  [/\[padre\]/gi, "el padre"],
  [/\[madre\]/gi, "la madre"],
  [/\[la instituci[oó]n\]/gi, "la institución"],
  [/\[direcci[oó]n\]/gi, "el domicilio"],
  [/\[(?:tel[eé]fono|correo|documento|ruc)\]/gi, ""],
];

export function restorePlaceholders(text: string): string {
  let out = text;
  for (const [re, rep] of PLACEHOLDERS) out = out.replace(re, rep);
  return out.replace(/[ \t]{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
}

/**
 * Lee la respuesta de la IA (un objeto JSON {idPregunta: texto}) y se queda solo con
 * preguntas que existen y respuestas con contenido. Nunca lanza.
 */
export function parseDistribution(raw: string, allowedIds: string[]): Record<string, string> {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return {};
  let obj: unknown;
  try {
    obj = JSON.parse(match[0]);
  } catch {
    return {};
  }
  if (!obj || typeof obj !== "object") return {};
  const allowed = new Set(allowedIds);
  const out: Record<string, string> = {};
  for (const [id, value] of Object.entries(obj as Record<string, unknown>)) {
    if (!allowed.has(id) || typeof value !== "string") continue;
    const text = restorePlaceholders(value.replace(/\r/g, "").trim()).slice(0, MAX_ANSWER);
    // La IA a veces responde "No aplica"/"Sin información" para lo que no se dijo: se deja vacío.
    if (!text || /^(?:sin informaci[oó]n|no se (?:menciona|refiere|indica)|n\/a|ninguno)\.?$/i.test(text)) continue;
    out[id] = text;
  }
  return out;
}

/** 2026-11-09 -> 09/11/2026 (formato de fecha del documento institucional). Vacío si no es una fecha ISO. */
export function isoToDmy(iso: string | null | undefined): string {
  const m = (iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}
