// "Registro acumulativo general" (ficha de datos informativos del estudiante),
// formato propio de la U.E. Rumiñahui, unido a la ficha personal de SADEX.
// Este módulo es puro (sin base de datos ni docx): lo usan el formulario del
// estudiante, la vista previa y el generador de Word.
import type { StudentRow } from "./types";
import { parseJsonArray, NEE_TYPE_OPTIONS } from "./student";
import { studentFichaData } from "./studentFicha";

// ---------------------------------------------------------------- grados
/** Grados del registro acumulativo: Inicial 1-2, EGB 1-10 y BGU 1-3. */
export const GRADE_KEYS = [
  "i1", "i2",
  "egb1", "egb2", "egb3", "egb4", "egb5", "egb6", "egb7", "egb8", "egb9", "egb10",
  "bgu1", "bgu2", "bgu3",
] as const;
export type GradeKey = (typeof GRADE_KEYS)[number];

export const GRADE_LABELS: Record<GradeKey, string> = {
  i1: "Inicial 1", i2: "Inicial 2",
  egb1: "1ero EGB", egb2: "2do EGB", egb3: "3ero EGB", egb4: "4to EGB", egb5: "5to EGB",
  egb6: "6to EGB", egb7: "7mo EGB", egb8: "8vo EGB", egb9: "9no EGB", egb10: "10mo EGB",
  bgu1: "1ro BGU", bgu2: "2do BGU", bgu3: "3ro BGU",
};

function norm(s?: string | null): string {
  return (s || "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

// Bachillerato en cualquier forma: "BACHILLERATO", "BACH", "BGU", "BT", "BTC", "BTI", "TÉCNICO".
const BACH_RE = /BACHILLERATO|\bBACH\b|\bBGU\b|\bBT[A-Z]?\b|TECNICO/;

/** ¿El estudiante cursa Bachillerato Técnico? (por el curso o por la especialidad). */
export function esBachilleratoTecnico(course?: string | null, specialty?: string | null): boolean {
  const c = norm(course);
  return /TECNICO|\bBT[A-Z]?\b/.test(c) || /TECNICO/.test(norm(specialty));
}

/**
 * Figura profesional del Bachillerato Técnico: la especialidad registrada o, si no
 * la hay, la que viene en el nombre del curso ("... TÉCNICO - SEGURIDAD INFORMÁTICA").
 */
export function figuraProfesional(course?: string | null, specialty?: string | null): string {
  const sp = (specialty || "").trim();
  if (sp) return sp.replace(/^t[ée]cnico\s+(en\s+)?/i, "").trim() || sp;
  const m = /T[ÉE]CNICO\s*[-–:]\s*(.+)$/i.exec(course || "");
  return m ? m[1].trim() : "";
}

function especialidadTexto(student: StudentRow, tecnico: boolean): string {
  const curso = norm(student.course);
  if (!tecnico) return student.bachillerato_specialty ? `especialidad ${student.bachillerato_specialty}` : "";
  const figura = figuraProfesional(student.course, student.bachillerato_specialty);
  const partes: string[] = [];
  if (!curso.includes("TECNICO")) partes.push("Bachillerato Técnico");
  if (figura && !curso.includes(norm(figura))) partes.push(`figura profesional ${figura}`);
  return partes.join(", ");
}

/** Etiquetas de la grilla de grados: "BT" en lugar de "BGU" si el estudiante es de Bachillerato Técnico. */
export function gradeLabelsFor(tecnico: boolean): Record<GradeKey, string> {
  return tecnico ? { ...GRADE_LABELS, bgu1: "1ro BT", bgu2: "2do BT", bgu3: "3ro BT" } : GRADE_LABELS;
}

const ORDINAL_WORDS: Record<string, number> = {
  PRIMER: 1, PRIMERO: 1, SEGUNDO: 2, TERCER: 3, TERCERO: 3, CUARTO: 4, QUINTO: 5,
  SEXTO: 6, SEPTIMO: 7, OCTAVO: 8, NOVENO: 9, DECIMO: 10,
};

/**
 * Convierte el curso guardado ("8VO DE EGB", "3RO DE BACHILLERATO, CIENCIAS",
 * "GRUPO DE 4 AÑOS", "10° EGB"...) en la clave de grado del registro acumulativo.
 * Devuelve null si no se reconoce.
 */
export function courseGradeKey(course?: string | null): GradeKey | null {
  const c = norm(course);
  if (!c) return null;
  const grupo = /GRUPO\s+DE\s+(\d)\s+ANOS/.exec(c);
  if (grupo) return grupo[1] === "3" ? "i1" : grupo[1] === "4" ? "i2" : null;
  const inicial = /INICIAL\s*(1|2|I{1,2})\b/.exec(c);
  if (inicial) return inicial[1] === "1" || inicial[1] === "I" ? "i1" : "i2";

  let n: number | null = null;
  const digits = /^(\d{1,2})/.exec(c);
  if (digits) n = Number(digits[1]);
  else {
    const word = /^([A-Z]+)/.exec(c);
    if (word && ORDINAL_WORDS[word[1]]) n = ORDINAL_WORDS[word[1]];
  }
  if (!n) return null;
  if (BACH_RE.test(c)) return n >= 1 && n <= 3 ? (`bgu${n}` as GradeKey) : null;
  if (/EGB|BASICA/.test(c)) return n >= 1 && n <= 10 ? (`egb${n}` as GradeKey) : null;
  return null;
}

// ---------------------------------------------------------------- opciones
export const ESTADO_CIVIL_OPTIONS = ["Soltero/a", "Casado/a", "Unión de hecho", "Divorciado/a", "Separado/a", "Viudo/a"];
export const PADRES_SITUACION_OPTIONS = [
  { value: "JUNTOS", label: "Juntos" },
  { value: "SEPARADOS", label: "Separados" },
  { value: "FALLECIDOS", label: "Fallecidos" },
  { value: "FUERA_PAIS", label: "Fuera del país" },
];
export const ESTRUCTURA_OPTIONS = [
  { value: "MONOPARENTAL", label: "Monoparental" },
  { value: "NUCLEAR", label: "Nuclear" },
  { value: "AMPLIADA", label: "Ampliada" },
  { value: "RECONSTITUIDA", label: "Reconstituida" },
];
export const VIVIENDA_TENENCIA_OPTIONS = [
  { value: "PROPIA", label: "Propia" },
  { value: "ARRENDADA", label: "Arrendada" },
  { value: "PRESTADA", label: "Prestada" },
  { value: "ANTICRESIS", label: "Anticresis" },
  { value: "CON_PRESTAMO", label: "Con préstamo" },
];
export const VIVIENDA_TIPO_OPTIONS = [
  { value: "COMPARTIDA", label: "Compartida" },
  { value: "DEPARTAMENTO", label: "Departamento" },
  { value: "CUARTO", label: "Cuarto" },
  { value: "CASA", label: "Casa" },
];
export const SERVICIOS_OPTIONS = [
  { value: "LUZ", label: "Luz eléctrica" },
  { value: "AGUA", label: "Agua potable" },
  { value: "SSHH", label: "SSHH" },
  { value: "POZO_SEPTICO", label: "Pozo séptico" },
  { value: "TELEFONO", label: "Teléfono" },
  { value: "CABLE", label: "Cable" },
  { value: "CELULAR", label: "Celular" },
  { value: "COMPUTADORA_INTERNET", label: "Computadora / internet" },
];
export const PARTO_OPTIONS = [
  { value: "NORMAL", label: "Normal" },
  { value: "CESAREA", label: "Cesárea" },
  { value: "NATURAL", label: "Natural" },
];
export const ETNIA_OPTIONS = [
  { value: "NEGRO", label: "Negro" },
  { value: "BLANCO", label: "Blanco" },
  { value: "MESTIZO", label: "Mestizo" },
  { value: "INDIGENA", label: "Indígena" },
  { value: "AFRODESCENDIENTE", label: "Afrodescendiente" },
];

// ---------------------------------------------------------------- datos
export type SiNo = "SI" | "NO" | "";
export interface GradoRegistro { paralelo: string; jornada: "M" | "V" | ""; anio: string }
export interface FamiliarRegistro {
  nombre: string; parentesco: string; estado_civil: string; edad: string;
  instruccion: string; ocupacion: string; lugar: string;
}
export interface PersonaExtra { edad: string; estado_civil: string }

export interface Registro {
  grados: Partial<Record<GradeKey, GradoRegistro>>;
  // Identificación
  disc_porcentaje: string;
  disc_ac: string;
  cambios_domicilio: string;
  telefonos: string;
  // Familia
  madre: PersonaExtra;
  padre: PersonaExtra;
  representante: PersonaExtra;
  referencias_adicionales: string;
  padres_situacion: string[];
  estructura: string;
  antecedentes_familiares: string;
  hermanos: string;
  lugar_que_ocupa: string;
  familiares: FamiliarRegistro[];
  // Vivienda
  vivienda_tenencia: string;
  vivienda_tipo: string[];
  servicios: string[];
  // Salud
  tratamiento: SiNo;
  tratamiento_cual: string;
  medicamentos: SiNo;
  medicamentos_cual: string;
  atencion_lugar: string;
  // Anamnesis
  embarazo: string;
  parto: string;
  complicaciones: SiNo;
  complicaciones_detalle: string;
  gatear: string;
  caminar: string;
  esfinter_urinal: string;
  esfinter_anal: string;
  destete: string;
  balbuceo: string;
  primeras_palabras: string;
  primeras_oraciones: string;
  antecedentes_medicos_familiares: string;
  // Otros
  antecedentes_academicos: string;
  observaciones: string;
  croquis_descripcion: string;
  /** Cómo se incluyen los expedientes del DECE al precargar: mención general o con detalle. */
  modo_expedientes: "GENERAL" | "DETALLE";
  /** Ubicación del domicilio marcada en el mapa (croquis). */
  croquis_lat: number | null;
  croquis_lng: number | null;
}

export function emptyRegistro(): Registro {
  return {
    grados: {},
    disc_porcentaje: "", disc_ac: "", cambios_domicilio: "", telefonos: "",
    madre: { edad: "", estado_civil: "" },
    padre: { edad: "", estado_civil: "" },
    representante: { edad: "", estado_civil: "" },
    referencias_adicionales: "", padres_situacion: [], estructura: "", antecedentes_familiares: "",
    hermanos: "", lugar_que_ocupa: "", familiares: [],
    vivienda_tenencia: "", vivienda_tipo: [], servicios: [],
    tratamiento: "", tratamiento_cual: "", medicamentos: "", medicamentos_cual: "", atencion_lugar: "",
    embarazo: "", parto: "", complicaciones: "", complicaciones_detalle: "",
    gatear: "", caminar: "", esfinter_urinal: "", esfinter_anal: "", destete: "",
    balbuceo: "", primeras_palabras: "", primeras_oraciones: "", antecedentes_medicos_familiares: "",
    antecedentes_academicos: "", observaciones: "", croquis_descripcion: "",
    modo_expedientes: "GENERAL",
    croquis_lat: null, croquis_lng: null,
  };
}

/** Coordenadas del croquis: ambas válidas o ninguna. */
function coordenadas(lat: unknown, lng: unknown): { croquis_lat: number | null; croquis_lng: number | null } {
  const a = typeof lat === "string" ? Number(lat) : lat;
  const b = typeof lng === "string" ? Number(lng) : lng;
  const ok =
    typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b) &&
    Math.abs(a) <= 85 && Math.abs(b) <= 180 && !(a === 0 && b === 0);
  return ok ? { croquis_lat: Math.round(a * 1e6) / 1e6, croquis_lng: Math.round(b * 1e6) / 1e6 } : { croquis_lat: null, croquis_lng: null };
}

const MAX = 2000;
const s = (v: unknown, max = MAX) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const siNo = (v: unknown): SiNo => (v === "SI" || v === "NO" ? v : "");
const pick = (v: unknown, allowed: { value: string }[]) =>
  typeof v === "string" && allowed.some((o) => o.value === v) ? v : "";
const pickMany = (v: unknown, allowed: { value: string }[]) =>
  Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && allowed.some((o) => o.value === x)))] : [];
const persona = (v: any): PersonaExtra => ({ edad: s(v?.edad, 20), estado_civil: s(v?.estado_civil, 60) });

/** Lee y limpia el JSON guardado (o enviado por el formulario). Nunca lanza error. */
export function parseRegistro(raw?: string | null | object): Registro {
  let o: any = raw;
  if (typeof raw === "string") {
    try {
      o = JSON.parse(raw);
    } catch {
      o = null;
    }
  }
  if (!o || typeof o !== "object") return emptyRegistro();

  const grados: Registro["grados"] = {};
  for (const k of GRADE_KEYS) {
    const g = o.grados?.[k];
    if (!g) continue;
    const v: GradoRegistro = {
      paralelo: s(g.paralelo, 10),
      jornada: g.jornada === "M" || g.jornada === "V" ? g.jornada : "",
      anio: s(g.anio, 20),
    };
    if (v.paralelo || v.jornada || v.anio) grados[k] = v;
  }
  const familiares: FamiliarRegistro[] = Array.isArray(o.familiares)
    ? o.familiares
        .slice(0, 15)
        .map((f: any) => ({
          nombre: s(f?.nombre, 150), parentesco: s(f?.parentesco, 60), estado_civil: s(f?.estado_civil, 60),
          edad: s(f?.edad, 20), instruccion: s(f?.instruccion, 80), ocupacion: s(f?.ocupacion, 120), lugar: s(f?.lugar, 150),
        }))
        .filter((f: FamiliarRegistro) => Object.values(f).some(Boolean))
    : [];

  return {
    grados,
    disc_porcentaje: s(o.disc_porcentaje, 20), disc_ac: s(o.disc_ac, 200),
    cambios_domicilio: s(o.cambios_domicilio, 500), telefonos: s(o.telefonos, 200),
    madre: persona(o.madre), padre: persona(o.padre), representante: persona(o.representante),
    referencias_adicionales: s(o.referencias_adicionales, 500),
    padres_situacion: pickMany(o.padres_situacion, PADRES_SITUACION_OPTIONS),
    estructura: pick(o.estructura, ESTRUCTURA_OPTIONS),
    antecedentes_familiares: s(o.antecedentes_familiares),
    hermanos: s(o.hermanos, 60), lugar_que_ocupa: s(o.lugar_que_ocupa, 60),
    familiares,
    vivienda_tenencia: pick(o.vivienda_tenencia, VIVIENDA_TENENCIA_OPTIONS),
    vivienda_tipo: pickMany(o.vivienda_tipo, VIVIENDA_TIPO_OPTIONS),
    servicios: pickMany(o.servicios, SERVICIOS_OPTIONS),
    tratamiento: siNo(o.tratamiento), tratamiento_cual: s(o.tratamiento_cual, 300),
    medicamentos: siNo(o.medicamentos), medicamentos_cual: s(o.medicamentos_cual, 300),
    atencion_lugar: s(o.atencion_lugar, 200),
    embarazo: s(o.embarazo, 300), parto: pick(o.parto, PARTO_OPTIONS),
    complicaciones: siNo(o.complicaciones), complicaciones_detalle: s(o.complicaciones_detalle, 500),
    gatear: s(o.gatear, 60), caminar: s(o.caminar, 60), esfinter_urinal: s(o.esfinter_urinal, 60),
    esfinter_anal: s(o.esfinter_anal, 60), destete: s(o.destete, 60), balbuceo: s(o.balbuceo, 60),
    primeras_palabras: s(o.primeras_palabras, 60), primeras_oraciones: s(o.primeras_oraciones, 60),
    antecedentes_medicos_familiares: s(o.antecedentes_medicos_familiares, 1000),
    antecedentes_academicos: s(o.antecedentes_academicos),
    observaciones: s(o.observaciones),
    croquis_descripcion: s(o.croquis_descripcion, 1000),
    modo_expedientes: o.modo_expedientes === "DETALLE" ? "DETALLE" : "GENERAL",
    ...coordenadas(o.croquis_lat, o.croquis_lng),
  };
}

// ---------------------------------------------------------------- vista
/** "Sí/No" a partir de un texto libre: null si está vacío. */
function hasCondition(v?: string | null): boolean | null {
  const t = norm(v);
  if (!t) return null;
  return !/^(NINGUN[AO]?|NO|NO REFIERE|NO POSEE|N\/A|NA|-)\.?$/.test(t);
}

export interface PersonaVista {
  rol: string;
  esRepresentante: boolean;
  nombre: string; cedula: string; domicilio: string; edad: string; estado_civil: string;
  instruccion: string; ocupacion: string; trabajo: string; telefono: string;
}

/**
 * Todo lo que muestra el registro (vista previa y Word), ya calculado a partir
 * de los datos del estudiante y de su registro acumulativo.
 */
export function registroVista(student: StudentRow, schoolYear: string) {
  const r = parseRegistro(student.registro_json);
  const f = studentFichaData(student);

  // Grados: los guardados; el curso actual se completa con los datos vigentes.
  const grados: Partial<Record<GradeKey, GradoRegistro>> = { ...r.grados };
  const current = courseGradeKey(student.course);
  if (current && !grados[current]) {
    const j = norm(student.jornada);
    grados[current] = {
      paralelo: student.parallel || "",
      jornada: j.startsWith("MAT") ? "M" : j.startsWith("VESP") ? "V" : "",
      anio: schoolYear,
    };
  }

  const nee = parseJsonArray<string>(student.nee_types);
  const neeDisc = nee.filter((n) => n !== "NINGUNA");
  const guardian = norm(student.legal_guardian);
  const otherRep = guardian === "REPRESENTANTE" || (!guardian && Boolean(student.representative));

  const personas: PersonaVista[] = [
    {
      rol: "Madre", esRepresentante: guardian === "MADRE",
      nombre: student.mother_name || "", cedula: student.mother_document_id || "", domicilio: student.mother_address || "",
      edad: r.madre.edad, estado_civil: r.madre.estado_civil, instruccion: student.mother_education || "",
      ocupacion: student.mother_occupation || "", trabajo: student.mother_workplace || "", telefono: student.mother_phone || "",
    },
    {
      rol: "Padre", esRepresentante: guardian === "PADRE",
      nombre: student.father_name || "", cedula: student.father_document_id || "", domicilio: student.father_address || "",
      edad: r.padre.edad, estado_civil: r.padre.estado_civil, instruccion: student.father_education || "",
      ocupacion: student.father_occupation || "", trabajo: student.father_workplace || "", telefono: student.father_phone || "",
    },
    {
      rol: "Representante", esRepresentante: otherRep,
      nombre: otherRep ? student.representative || "" : "", cedula: otherRep ? student.representative_document_id || "" : "",
      domicilio: otherRep ? student.representative_address || "" : "",
      edad: otherRep ? r.representante.edad : "", estado_civil: otherRep ? r.representante.estado_civil : "",
      instruccion: otherRep ? student.representative_education || "" : "",
      ocupacion: otherRep ? student.representative_occupation || "" : "",
      trabajo: otherRep ? student.representative_workplace || "" : "",
      telefono: otherRep ? student.rep_phone || "" : "",
    },
  ];

  const lives = norm(student.lives_with);
  const enf = hasCondition(student.medical_condition);
  const alg = hasCondition(student.medical_allergies);
  const etnia = norm(student.ethnicity);

  const tecnico = esBachilleratoTecnico(student.course, student.bachillerato_specialty);
  return {
    r,
    f,
    grados,
    tecnico,
    gradeLabels: gradeLabelsFor(tecnico),
    figuraProfesional: tecnico ? figuraProfesional(student.course, student.bachillerato_specialty) : "",
    /** Texto de modalidad/especialidad para la línea del curso, sin repetir lo que ya dice el curso. */
    especialidadTexto: especialidadTexto(student, tecnico),
    birthPlace: [student.birth_parish, student.birth_canton, student.birth_province, student.birth_country].filter(Boolean).join(", "),
    etnia: {
      marcada: ETNIA_OPTIONS.find((o) => etnia === o.value || (o.value === "AFRODESCENDIENTE" && etnia.startsWith("AFRO")))?.value || "",
      otra: etnia && !ETNIA_OPTIONS.some((o) => etnia === o.value || (o.value === "AFRODESCENDIENTE" && etnia.startsWith("AFRO")))
        ? student.ethnicity || ""
        : "",
    },
    nee: {
      lista: NEE_TYPE_OPTIONS.map((o) => ({ label: o.label, on: nee.includes(o.value) })),
      discapacidad: neeDisc.length > 0 ? true : nee.includes("NINGUNA") ? false : null,
      carnet: hasCondition(student.disability_card_detail) ? student.disability_card_detail || "" : "",
      carnetTexto: student.disability_card_detail || "",
    },
    telefonos: r.telefonos || student.rep_phone || "",
    personas,
    viveCon: {
      padres: lives === "PADRES", madre: lives === "MADRE", padre: lives === "PADRE",
      solo: lives === "SOLO" || lives === "SOLA",
      otros: lives !== "" && !["PADRES", "MADRE", "PADRE", "SOLO", "SOLA"].includes(lives),
      especificar: [lives.startsWith("ABUEL") ? "Abuelita/o" : "", student.lives_with_other || ""].filter(Boolean).join(" — "),
    },
    salud: {
      enfermedad: enf, enfermedadCual: enf ? student.medical_condition || "" : "",
      alergia: alg, alergiaCual: alg ? student.medical_allergies || "" : "",
      intolMedicamentos: student.medical_medication_intolerance || "",
      intolAlimentos: student.medical_food_intolerance || "",
    },
    autorizaSalida: student.leaves_alone_authorized,
  };
}

export type RegistroVista = ReturnType<typeof registroVista>;
