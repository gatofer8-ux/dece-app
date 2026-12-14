// Ficha del estudiante con la PLANTILLA PROPIA de la institución (.docx con
// marcadores {{...}}). Si la institución subió su formato (p. ej. el "Registro
// acumulativo general" de la U.E. Rumiñahui), SADEX lo llena con los datos del
// estudiante en lugar de usar la ficha del sistema. Módulo puro: sin base de datos.
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import type { InstitutionRow, StudentRow } from "./types";
import { parseJsonArray } from "./student";
import { studentFichaData, institutionHeaderName } from "./studentFicha";
import { currentSchoolYearText } from "./schoolYearText";
import { getDocumentStandards } from "./documentStandards";
import { injectStandardsIntoDocx } from "./docxStandards";

export const DOC_TYPE_FICHA_ESTUDIANTIL = "FICHA_ESTUDIANTIL";

const CHECKED = "☒";
const UNCHECKED = "☐";
const box = (on: boolean) => (on ? CHECKED : UNCHECKED);

function norm(s?: string | null): string {
  return (s || "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

const ORDINAL_WORDS: Record<string, number> = {
  PRIMER: 1, PRIMERO: 1, SEGUNDO: 2, TERCER: 3, TERCERO: 3, CUARTO: 4, QUINTO: 5,
  SEXTO: 6, SEPTIMO: 7, OCTAVO: 8, NOVENO: 9, DECIMO: 10,
};

/** Grados del registro acumulativo: Inicial 1-2, EGB 1-10 y BGU 1-3. */
export const GRADE_KEYS = [
  "i1", "i2",
  ...Array.from({ length: 10 }, (_, i) => `egb${i + 1}`),
  "bgu1", "bgu2", "bgu3",
] as const;

/**
 * Convierte el curso guardado ("8VO DE EGB", "3RO DE BACHILLERATO, CIENCIAS",
 * "GRUPO DE 4 AÑOS", "10° EGB"...) en la clave de grado del registro acumulativo.
 * Devuelve null si no se reconoce (no se marca ningún grado).
 */
export function courseGradeKey(course?: string | null): string | null {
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
  if (/BACHILLERATO|BGU|\bBT\b/.test(c)) return n >= 1 && n <= 3 ? `bgu${n}` : null;
  if (/EGB|BASICA/.test(c)) return n >= 1 && n <= 10 ? `egb${n}` : null;
  return null;
}

/** "Sí/No": null cuando el dato está vacío (no se marca ninguna casilla). */
function hasCondition(v?: string | null): boolean | null {
  const t = norm(v);
  if (!t) return null;
  return !/^(NINGUN[AO]?|NO|NO REFIERE|NO POSEE|N\/A|NA|-)\.?$/.test(t);
}

/** Datos disponibles para los marcadores {{...}} de la plantilla propia. */
export type FichaTemplateData = Record<string, string>;

export function buildFichaTemplateData(
  student: StudentRow,
  institution: Pick<InstitutionRow, "name" | "amie_code"> & { school_year_regime?: string | null }
): FichaTemplateData {
  const f = studentFichaData(student);
  const schoolYear = currentSchoolYearText(institution.school_year_regime || undefined);
  const standards = getDocumentStandards("ficha_estudiantil");

  const birthPlace = [student.birth_parish, student.birth_canton, student.birth_province, student.birth_country]
    .filter(Boolean)
    .join(", ");

  // Grado actual dentro del registro acumulativo.
  const gradeKey = courseGradeKey(student.course);
  const jornada = norm(student.jornada);
  const grades: Record<string, string> = {};
  for (const k of GRADE_KEYS) {
    const on = k === gradeKey;
    grades[`g_${k}_par`] = on ? student.parallel || "" : "";
    grades[`g_${k}_m`] = on && jornada.startsWith("MAT") ? "X" : "";
    grades[`g_${k}_v`] = on && jornada.startsWith("VESP") ? "X" : "";
    grades[`g_${k}_anio`] = on ? schoolYear : "";
  }

  const etnia = norm(student.ethnicity);
  const nee = parseJsonArray<string>(student.nee_types).map(norm);
  const neeDisc = nee.filter((n) => n && n !== "NINGUNA");
  const neeLabels: Record<string, string> = {
    FISICA: "Física", INTELECTUAL: "Intelectual", VISUAL: "Visual", AUDITIVA: "Auditiva",
    MULTIDISCAPACIDAD: "Multidiscapacidad", PSICOLOGICA: "Psicológica",
  };
  const discNo = nee.includes("NINGUNA") && neeDisc.length === 0;
  const discSi = neeDisc.length > 0;
  const carnet = hasCondition(student.disability_card_detail) ? student.disability_card_detail || "" : "";

  const lives = norm(student.lives_with);
  const guardian = norm(student.legal_guardian);
  const otherRep = guardian === "REPRESENTANTE" || (!guardian && Boolean(student.representative));
  const enf = hasCondition(student.medical_condition);
  const alg = hasCondition(student.medical_allergies);

  return {
    // Institución y documento
    institucion: institutionHeaderName(institution.name, institution.amie_code),
    amie: institution.amie_code || "",
    anio_lectivo: schoolYear,
    estandar: standards.map((s) => `${s.code} ${s.text}`).join("\n"),
    estandar_codigo: standards.map((s) => s.code).join(" "),
    estandar_texto: standards.map((s) => s.text).join(" "),
    // Estudiante
    est_nombres: student.full_name || "",
    est_cedula: student.document_id || "",
    est_tipo_documento: f.documentLabel,
    est_fecha_nacimiento: f.birthDate,
    est_edad: f.age != null ? String(f.age) : "",
    est_lugar_nacimiento: birthPlace,
    est_pais: student.birth_country || "",
    est_provincia: student.birth_province || "",
    est_canton: student.birth_canton || "",
    est_parroquia: student.birth_parish || "",
    est_nacionalidad: student.nationality || "",
    est_genero: student.gender ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1).toLowerCase() : "",
    est_etnia: student.ethnicity || "",
    est_curso: student.course || "",
    est_paralelo: student.parallel || "",
    est_jornada: f.jornada,
    est_direccion: student.address || "",
    est_barrio: student.neighborhood || "",
    est_telefono: student.rep_phone || "",
    ...grades,
    // Grupo étnico
    x_etnia_negro: box(etnia === "NEGRO"),
    x_etnia_blanco: box(etnia === "BLANCO"),
    x_etnia_mestizo: box(etnia === "MESTIZO"),
    x_etnia_indigena: box(etnia === "INDIGENA"),
    x_etnia_afro: box(etnia.startsWith("AFRO")),
    x_etnia_montubio: box(etnia === "MONTUBIO"),
    // Discapacidad / NEE
    x_disc_no: discNo ? "X" : "",
    x_disc_si: discSi ? "X" : "",
    disc_tipo: neeDisc.map((n) => neeLabels[n] || n).join(", "),
    disc_carne: carnet,
    // Madre, padre y representante
    madre_nombre: student.mother_name || "",
    madre_cedula: student.mother_document_id || "",
    madre_instruccion: student.mother_education || "",
    madre_ocupacion: student.mother_occupation || "",
    madre_trabajo: student.mother_workplace || "",
    madre_telefono: student.mother_phone || "",
    madre_domicilio: student.mother_address || "",
    padre_nombre: student.father_name || "",
    padre_cedula: student.father_document_id || "",
    padre_instruccion: student.father_education || "",
    padre_ocupacion: student.father_occupation || "",
    padre_trabajo: student.father_workplace || "",
    padre_telefono: student.father_phone || "",
    padre_domicilio: student.father_address || "",
    // Representante legal (quien firma), sea padre, madre u otra persona.
    rep_nombre: f.authName,
    rep_cedula: f.authDoc,
    // Solo si el representante NO es el padre ni la madre.
    otro_rep_nombre: otherRep ? student.representative || "" : "",
    otro_rep_cedula: otherRep ? student.representative_document_id || "" : "",
    otro_rep_instruccion: otherRep ? student.representative_education || "" : "",
    otro_rep_ocupacion: otherRep ? student.representative_occupation || "" : "",
    otro_rep_trabajo: otherRep ? student.representative_workplace || "" : "",
    otro_rep_telefono: otherRep ? student.rep_phone || "" : "",
    // Con quién vive
    x_vive_padres: box(lives === "PADRES"),
    x_vive_madre: box(lives === "MADRE"),
    x_vive_padre: box(lives === "PADRE"),
    x_vive_solo: box(lives === "SOLO" || lives === "SOLA"),
    x_vive_otros: box(lives !== "" && !["PADRES", "MADRE", "PADRE", "SOLO", "SOLA"].includes(lives)),
    vive_con_otro: [lives === "ABUELITA" || lives === "ABUELITO" || lives === "ABUELOS" ? "Abuelita/o" : "", student.lives_with_other || ""]
      .filter(Boolean)
      .join(" — "),
    // Salud
    x_enf_si: box(enf === true),
    x_enf_no: box(enf === false),
    enfermedad: enf ? student.medical_condition || "" : "",
    x_alergia_si: box(alg === true),
    x_alergia_no: box(alg === false),
    alergias: alg ? student.medical_allergies || "" : "",
    intol_medicamentos: student.medical_medication_intolerance || "",
    intol_alimentos: student.medical_food_intolerance || "",
  };
}


/**
 * Marcadores con texto de relleno: {{campo|……………}} escribe el dato o, si está
 * vacío, los puntos para llenar a mano (útil en formatos impresos).
 */
function fallbackParser(tag: string) {
  const bar = tag.indexOf("|");
  const name = (bar >= 0 ? tag.slice(0, bar) : tag).trim();
  const fallback = bar >= 0 ? tag.slice(bar + 1) : "";
  return {
    get(scope: Record<string, unknown>) {
      if (name === ".") return scope;
      const v = scope?.[name];
      return v === undefined || v === null || v === "" ? fallback : v;
    },
  };
}

function newTemplater(buffer: Buffer) {
  const zip = new PizZip(buffer);
  if (!zip.file("word/document.xml")) throw new Error("El archivo no es un documento Word (.docx) válido.");
  return new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: "{{", end: "}}" },
    parser: fallbackParser,
    nullGetter: () => "",
  });
}

/** Revisa que la plantilla compile (marcadores bien cerrados); devuelve un mensaje legible si no. */
export function validateFichaTemplate(buffer: Buffer): string | null {
  try {
    newTemplater(buffer).render({});
    return null;
  } catch (e: any) {
    const sub = e?.properties?.errors as any[] | undefined;
    if (sub?.length) {
      const first = sub[0]?.properties;
      return `La plantilla tiene un marcador mal escrito: ${first?.explanation || sub[0]?.message || "revisa las llaves {{ }}"}.`;
    }
    return e?.message?.startsWith("El archivo")
      ? e.message
      : "No se pudo leer la plantilla. Verifica que sea un .docx válido y que los marcadores {{ }} estén completos.";
  }
}

/**
 * Llena la plantilla propia. Si la plantilla no trae el estándar de calidad
 * ({{estandar_codigo}} o el código escrito), se agrega al inicio del documento.
 */
export function fillFichaTemplate(buffer: Buffer, data: FichaTemplateData): Buffer {
  const t = newTemplater(buffer);
  t.render(data);
  const zip = t.getZip();
  const doc = zip.file("word/document.xml");
  if (doc) zip.file("word/document.xml", syncCheckboxStates(doc.asText()));
  const out = zip.generate({ type: "nodebuffer", compression: "DEFLATE" }) as Buffer;
  return injectStandardsIntoDocx(out, "ficha_estudiantil");
}

/**
 * Las casillas de Word (controles de contenido) guardan su estado aparte del
 * símbolo que muestran. Tras llenar la plantilla, el estado se iguala al
 * símbolo (☒ marcada, ☐ vacía) para que la casilla siga funcionando al hacer clic.
 */
export function syncCheckboxStates(xml: string): string {
  return xml.replace(/<w:sdt>(?:(?!<\/w:sdt>)[\s\S])*?<w14:checkbox>[\s\S]*?<\/w:sdt>/g, (block) => {
    const content = /<w:sdtContent>([\s\S]*?)<\/w:sdtContent>/.exec(block)?.[1] || "";
    const shown = (content.match(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, "")).join("");
    if (shown.includes("☒")) return block.replace(/<w14:checked w14:val="0"\/>/, `<w14:checked w14:val="1"/>`);
    if (shown.includes("☐")) return block.replace(/<w14:checked w14:val="1"\/>/, `<w14:checked w14:val="0"/>`);
    return block;
  });
}

/** Lista de marcadores para mostrar en la pantalla de formatos. */
export const FICHA_TEMPLATE_MARKERS: { group: string; markers: string[] }[] = [
  { group: "Institución y estándar", markers: ["institucion", "amie", "anio_lectivo", "estandar_codigo", "estandar_texto"] },
  {
    group: "Estudiante",
    markers: [
      "est_nombres", "est_cedula", "est_fecha_nacimiento", "est_edad", "est_lugar_nacimiento", "est_nacionalidad",
      "est_genero", "est_etnia", "est_curso", "est_paralelo", "est_jornada", "est_direccion", "est_barrio", "est_telefono",
    ],
  },
  { group: "Grado del registro acumulativo (clave: i1, i2, egb1…egb10, bgu1…bgu3)", markers: ["g_egb8_par", "g_egb8_m", "g_egb8_v", "g_egb8_anio"] },
  { group: "Casillas ☒/☐", markers: ["x_etnia_mestizo", "x_etnia_indigena", "x_vive_padres", "x_vive_madre", "x_vive_otros", "x_enf_si", "x_enf_no", "x_alergia_si", "x_alergia_no"] },
  {
    group: "Familia",
    markers: [
      "madre_nombre", "madre_cedula", "madre_instruccion", "madre_ocupacion", "madre_trabajo", "madre_telefono",
      "padre_nombre", "padre_cedula", "rep_nombre", "rep_cedula", "otro_rep_nombre", "otro_rep_cedula", "vive_con_otro",
    ],
  },
  { group: "Discapacidad y salud", markers: ["x_disc_no", "x_disc_si", "disc_tipo", "disc_carne", "enfermedad", "alergias"] },
];
