/**
 * MATRIZ RPS-EIS (act. abril 2026, Distrito 18D01): el Excel que se descarga es el propio formato
 * (templates/matriz_rps_eis.xlsx) con las filas llenas desde la 4, donde el formato traía su «Ejemplo».
 * La ubicación («No llenar») sale del AMIE con funciones que buscan en la hoja oculta «AMIE», con las mismas
 * columnas que la matriz zonal de abril 2026; con ÍNDICE/COINCIDIR porque BUSCARX no existe en Excel anteriores.
 * Las columnas con lista desplegable solo admiten una opción idéntica a la de la hoja «LISTA DE DATOS».
 */
import PizZip from "pizzip";
import fs from "fs";
import path from "path";
import { db } from "./db";
import {
  CAT_ENTORNO, CAT_GRADO, CAT_RELACION, CAT_TIPO_CASO,
  cargarCaso, edadEn, enCatalogo, filaCasoRps, type CasoCompleto,
} from "./matrices18d02";
import { parseJsonArray } from "./riskMatrix";
import { nivelEducativo } from "./nivelEducativoRps";
import { columnaANumero, escaparXml, generarXlsx, llenarHoja, rutaHoja, type FilaXlsx } from "./xlsxRelleno";
import type { InstitutionRow, RiskMatrixEntryRow } from "./types";

const SI_NO = ["Si", "No"] as const;
const SEXO = ["Masculino", "Femenino"] as const;
const PLAN = ["Plan de acompañamiento y restitución de derechos", "Plan de atención y seguimiento psicosocial", "Ambos"] as const;
const PEDAGOGICO = ["Adaptaciones curriculares", "Ajustes razonables", "Flexibilidad educativa", "No aplica", "Otro"] as const;
const ATENCION = ["Individual", "Individual y familiar", "Individual y comunitario", "Familiar", "Familiar y comunitario", "Comunitario"] as const;

export type SeccionRps = "registro" | "riesgo" | "victima" | "acompanamiento" | "infractora" | "acompanamiento_infractora" | "denuncia" | "observaciones";

export interface CampoRps {
  /** Nombre en el formulario; si coincide con una columna de la tabla, se guarda también en ella. */
  clave: string;
  columna: string;
  /** Encabezado tal como está en el formato. */
  etiqueta: string;
  seccion: SeccionRps;
  tipo: "lista" | "texto" | "fecha" | "numero";
  opciones: readonly string[];
}

const lista = (columna: string, clave: string, seccion: SeccionRps, etiqueta: string, opciones: readonly string[]): CampoRps => ({ clave, columna, etiqueta, seccion, tipo: "lista", opciones });
const libre = (columna: string, clave: string, seccion: SeccionRps, etiqueta: string, tipo: "texto" | "fecha" | "numero" = "texto"): CampoRps => ({ clave, columna, etiqueta, seccion, tipo, opciones: [] });

const PLAN_TITULO = "¿CUENTA CON PLAN DE ACOMPAÑAMIENTO Y RESTITUCIÓN DE DERECHOS O PLAN DE ATENCIÓN Y SEGUIMIENTO PSICOSOCIAL?";

/** Columnas que se llenan, en el orden del formato. «Multidiscapacidad » termina en espacio duro, como en el formato. */
export const CAMPOS_RPS: CampoRps[] = [
  libre("O", "knowledge_date", "registro", "FECHA DE REGISTRO (dd/mm/aaaa)", "fecha"),
  libre("P", "registered_by_name", "registro", "APELLIDOS Y NOMBRES DE QUIEN REGISTRA"),
  libre("Q", "registra_cedula", "registro", "CÉDULA DE IDENTIDAD"),
  lista("R", "registered_by_role", "registro", "CARGO DE QUIEN REGISTRA", ["DECE Institucional", "Rector/a", "DECE Distrital", "Analista zonal"]),
  lista("S", "case_type", "riesgo", "TIPO DE RIESGO", CAT_TIPO_CASO),
  lista("T", "espacio_interaccion", "riesgo", "ESPACIOS DE INTERACCIÓN", ["Físico (presencial)", "Digital (en línea o virtual)", "Ambos"]),
  lista("U", "lugar_riesgo", "riesgo", "DÓNDE OCURRIO EL PRESUNTO RIESGO PSICOSOCIAL", CAT_ENTORNO),
  libre("V", "victima_documento", "victima", "NÚMERO DE DOCUMENTO DE IDENTIDAD"),
  libre("W", "victima_nacimiento", "victima", "FECHA DE NACIMIENTO", "fecha"),
  libre("Y", "victima_nombre", "victima", "APELLIDOS Y NOMBRES"),
  lista("Z", "grado", "victima", "GRADO O CURSO", CAT_GRADO),
  lista("AB", "sexo", "victima", "SEXO", SEXO),
  lista("AC", "student_ethnicity", "victima", "ETNIA", ["Indígena", "Afroecuatoriano/a", "Montubio/a", "Mestizo/a", "Blanco/a"]),
  lista("AD", "student_nationality", "victima", "NACIONALIDAD", ["Ecuatoriana", "Venezolana", "Colombiana", "Peruana", "China", "Otra"]),
  lista("AE", "nacionalidad_indigena", "victima", "NACIONALIDAD INDÍGENA", ["Achuar", "Ai Kofan", "Awá-Kwaiker", "Chachi", "Épera", "Indígena", "Kichwa", "Saraguro", "Secoya", "Shiwiar", "Shuar", "Siona", "Tsáchila", "Waorani", "Zapara", "Otra"]),
  lista("AF", "student_has_disability", "victima", "TIENE DISCAPACIDAD (SI/NO)", SI_NO),
  lista("AG", "student_disability_type", "victima", "TIPO DE DISCAPACIDAD", ["Discapacidad Física", "Discapacidad Intelectual", "Discapacidad Psicosocial", "Discapacidad Sensorial (visual y auditiva)", "Multidiscapacidad\u00a0", "Sordoceguera"]),
  lista("AH", "has_accompaniment_plan", "acompanamiento", PLAN_TITULO, PLAN),
  lista("AJ", "pedagogico", "acompanamiento", "PEDAGÓGICO", PEDAGOGICO),
  lista("AK", "derivacion_psicologica", "acompanamiento", "DERIVACIÓN PSICOLÓGICA", SI_NO),
  lista("AL", "derivacion_medica", "acompanamiento", "DERIVACIÓN MÉDICA", SI_NO),
  lista("AM", "atencion_psicosocial", "acompanamiento", "ATENCIÓN PSICOSOCIAL", ATENCION),
  libre("AN", "infractor_documento", "infractora", "NÚMERO DE DOCUMENTO DE IDENTIDAD"),
  libre("AO", "infractor_nombre", "infractora", "APELLIDOS Y NOMBRES"),
  libre("AP", "infractor_edad", "infractora", "EDAD", "numero"),
  lista("AQ", "infractor_genero", "infractora", "GÉNERO", SEXO),
  lista("AR", "infractor_relacion", "infractora", "RELACIÓN ENTRE LA VÍCTIMA CON LA PRESUNTA PERSONA AGRESORA", CAT_RELACION),
  lista("AS", "infractor_plan", "acompanamiento_infractora", PLAN_TITULO, PLAN),
  lista("AU", "infractor_pedagogico", "acompanamiento_infractora", "PEDAGÓGICO", PEDAGOGICO),
  lista("AV", "infractor_derivacion_psicologica", "acompanamiento_infractora", "DERIVACIÓN PSICOLÓGICA", SI_NO),
  lista("AW", "infractor_derivacion_medica", "acompanamiento_infractora", "DERIVACIÓN MÉDICA", SI_NO),
  lista("AX", "infractor_atencion", "acompanamiento_infractora", "ATENCIÓN PSICOSOCIAL", ATENCION),
  lista("AY", "fiscalia_complaint", "denuncia", "EXISTE DENUNCIA EN FISCALÍA O UNIDAD JUDICIAL", SI_NO),
  lista("AZ", "jcpdna_complaint", "denuncia", "EXISTE DENUNCIA EN JCPD/JMPD", SI_NO),
  lista("BA", "proceso_jdrc", "denuncia", "EXISTE PROCESO EN LA JDRC", SI_NO),
  lista("BB", "medida_proteccion", "denuncia", "EXISTE MEDIDAD DE PROTECCIÓN", SI_NO),
  libre("BC", "observations", "observaciones", "OBSERVACIONES Y/O NUDOS CRÍTICOS (LLENAR SOLO SI APLICA)"),
];

/** Claves que ya tienen columna propia en case_risk_matrix_entries; el resto va en rps_data. */
const EN_TABLA = new Set([
  "registered_by_role", "case_type", "student_ethnicity", "student_nationality", "student_has_disability",
  "student_disability_type", "has_accompaniment_plan", "fiscalia_complaint", "jcpdna_complaint",
  "knowledge_date", "registered_by_name", "observations",
]);

export function leerDatosRps(json: string | null | undefined): Record<string, string> {
  try {
    const d = JSON.parse(json || "{}");
    return d && typeof d === "object" && !Array.isArray(d) ? d : {};
  } catch {
    return {};
  }
}

/** Texto de una celda para comparar o mostrar en el formulario (fecha en AAAA-MM-DD). */
export function textoCelda(v: FilaXlsx[string] | undefined): string {
  if (v === null || v === undefined) return "";
  return typeof v === "object" ? String(v.fecha).slice(0, 10) : String(v);
}

const esAgresora = (c: CasoCompleto) => c.caso.student_role === "PRESUNTA_AGRESORA";

/** Datos del propio estudiante: se corrigen en su ficha, no en la matriz. */
export const CLAVES_DE_FICHA = {
  victima: ["victima_documento", "victima_nacimiento", "victima_nombre"],
  infractora: ["infractor_documento", "infractor_nombre"],
} as const;
export const clavesDeFicha = (c: CasoCompleto): readonly string[] => CLAVES_DE_FICHA[esAgresora(c) ? "infractora" : "victima"];

/** Secciones con datos de personas: dependen de si el estudiante es la víctima o la persona infractora. */
const DE_PERSONAS: SeccionRps[] = ["victima", "acompanamiento", "infractora", "acompanamiento_infractora"];

/**
 * Lo que se guarda: solo lo que difiere del expediente, para que lo demás siga al día con sus fichas.
 * Rechaza cualquier valor de lista que no sea una opción del formato.
 */
export function datosDelFormulario(c: CasoCompleto, ie: InstitutionRow, leer: (clave: string) => string | null): { tabla: Record<string, string | null>; rps: Record<string, string> } {
  const auto = filaRpsEis({ ...c, entrada: undefined }, ie);
  const propuesta = filaRpsEis({ ...c, entrada: undefined }, ie, true);
  const fichas = clavesDeFicha(c);
  const tabla: Record<string, string | null> = {};
  const rps: Record<string, string> = { modo: esAgresora(c) ? "infractora" : "victima" };
  for (const campo of CAMPOS_RPS) {
    const crudo = leer(campo.clave);
    if (crudo === null || fichas.includes(campo.clave)) continue;
    const v = validar(campo, crudo);
    if (crudo.trim() && !v) throw new Error(`«${crudo}» no es un valor válido para «${campo.etiqueta}» en el formato.`);
    if (EN_TABLA.has(campo.clave)) tabla[campo.clave] = v || null;
    if (v !== textoCelda(auto[campo.columna]) || v !== textoCelda(propuesta[campo.columna])) rps[campo.clave] = v;
  }
  return { tabla, rps };
}

function validar(campo: CampoRps, crudo: string): string {
  const v = crudo.trim();
  if (campo.tipo === "lista") return enCatalogo(v, campo.opciones);
  if (campo.tipo === "fecha") return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
  if (campo.tipo === "numero") return /^\d{1,3}$/.test(v) ? String(Number(v)) : "";
  return v;
}

const aCelda = (campo: CampoRps, v: string): FilaXlsx[string] => (campo.tipo === "fecha" ? (v ? { fecha: v } : null) : campo.tipo === "numero" ? (v ? Number(v) : null) : v);

/* ───────────── propuestas a partir de textos del expediente (solo en pantalla, hasta guardar) ───────────── */

const plano = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Opción a la que apunta un texto libre, solo si apunta a una. */
function unica(texto: unknown, reglas: [RegExp, string][]): string {
  const t = plano(texto);
  const r = new Set(reglas.filter(([re]) => re.test(t)).map(([, o]) => o));
  return r.size === 1 ? [...r][0] : "";
}
export const lugarDesdeTexto = (t: unknown) =>
  enCatalogo(t, CAT_ENTORNO) ||
  unica(t, [
    [/whatsapp/, "Aplicaciones mensajería (WhatsApp)"], [/area de juegos|juegos infantiles/, "Área de juegos dentro de la IE"], [/auditorio/, "Auditorios dentro de la IE"],
    [/\baulas?\b|salon de clases/, "Aula dentro de la IE"], [/\bbanos?\b/, "Baños dentro de la IE"], [/bodega/, "Bodegas dentro de la IE"], [/\bcanchas?\b/, "Cachas dentro de la IE"],
    [/\bhogar\b|domicilio|\bcasa\b|vivienda/, "Hogar"], [/pasillo/, "Pasillos dentro de la IE"], [/\bpatio\b/, "Patio dentro de la IE"],
    [/redes sociales|facebook|instagram|tiktok/, "Redes sociales"], [/videojuego/, "Videojuegos en línea"], [/fuera de la (ie|institucion)/, "Fuera de la IE"],
  ]);
export const relacionDesdeTexto = (t: unknown) =>
  enCatalogo(t, CAT_RELACION) ||
  unica(t, [
    [/companer[oa]s? de (aula|curso|clase)/, "Compañero/a de aula"], [/\b(docente|profesora?)\b/, "Docente"], [/enamorad|novi[oa]\b/, "Enamorado/a-Novio/a"],
    [/\b(padre|madre|papa|mama|padrastro|madrastra|herman[oa]|ti[oa]|abuel[oa]|prim[oa]|familiar|pariente)\b/, "Pariente"],
    [/desconocid/, "Desconocido/a"], [/conserje|limpieza/, "Conserjes/Personal de limpieza"], [/chofer|transportista/, "Choferes de transporte escolar"],
    [/rectora?\b|vicerrector|inspector general/, "Autoridad de la IE"],
  ]);
const espacioDe = (lugar: string) =>
  !lugar || lugar === "Fuera de la IE" ? "" : /WhatsApp|línea|Redes|Plataformas/.test(lugar) ? "Digital (en línea o virtual)" : "Físico (presencial)";

function proponer(c: CasoCompleto, fila: FilaXlsx) {
  const poner = (col: string, v: string | number | null) => {
    if (!textoCelda(fila[col]) && v) fila[col] = v;
  };
  const { vr } = c;
  poner("U", lugarDesdeTexto(vr?.incident_place));
  poner("T", espacioDe(textoCelda(fila.U)));

  const id = c.caso.id;
  const plan = id
    ? (db.prepare("SELECT perpetrators, perpetrator_relation FROM case_restitution_plans WHERE case_file_id = ? ORDER BY elaboration_date DESC, created_at DESC LIMIT 1").get(id) as { perpetrators: string | null; perpetrator_relation: string | null } | undefined)
    : undefined;
  poner("AR", relacionDesdeTexto(vr?.perpetrator_relationship) || relacionDesdeTexto(plan?.perpetrator_relation));
  if (!esAgresora(c)) {
    const p = parseJsonArray<{ nombre?: string; edad?: string; sexo?: string }>(plan?.perpetrators || "[]").find((x) => x.nombre?.trim());
    const mismo = !vr?.perpetrator_name || plano(vr.perpetrator_name) === plano(p?.nombre);
    const edad = (v: unknown) => Number(/\d{1,3}/.exec(String(v ?? ""))?.[0] || 0) || null;
    poner("AN", (vr?.perpetrator_document_id || "").trim());
    poner("AO", (vr?.perpetrator_name || p?.nombre || "").trim());
    poner("AP", edad(vr?.perpetrator_age) || (mismo ? edad(p?.edad) : null));
    poner("AQ", enCatalogo(vr?.perpetrator_gender, SEXO) || (mismo ? enCatalogo(p?.sexo, SEXO) : ""));
  }

  const [psicologica, medica, atencion] = esAgresora(c) ? ["AV", "AW", "AX"] : ["AK", "AL", "AM"];
  const derivaciones = id ? (db.prepare("SELECT care_type_required FROM referrals WHERE case_file_id = ?").all(id) as { care_type_required: string | null }[]) : [];
  const pide = (re: RegExp) => (derivaciones.some((d) => re.test(plano(d.care_type_required))) ? "Si" : "");
  poner(psicologica, pide(/psicolog|salud mental/));
  poner(medica, pide(/\bmedic[ao]|pediatr|ginecolog|psiquiatr|neurolog/));
  const planAtencion = id ? (db.prepare("SELECT intervention_types t FROM case_care_plans WHERE case_file_id = ? ORDER BY plan_date DESC, created_at DESC LIMIT 1").get(id) as { t: string | null } | undefined) : undefined;
  const tipos = parseJsonArray<string>(planAtencion?.t || "[]");
  const ind = tipos.includes("INDIVIDUAL");
  const fam = tipos.includes("FAMILIAR");
  poner(atencion, ind && fam ? "Individual y familiar" : ind ? "Individual" : fam ? "Familiar" : "");
}

const siguiente = (col: string) => {
  let n = columnaANumero(col) + 1;
  let s = "";
  while (n > 0) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

/** El formato no contempla violencia sexual: se reporta en la matriz de tipologías. */
export const fueraDeRpsEis = (riskType: string) => riskType === "VIOLENCIA_SEXUAL";

/** El formato pide los datos de la persona infractora solo en estos tipos de riesgo. */
export const TIPOS_CON_INFRACTOR = ["Violencia física", "Violencia psicológica", "Acoso escolar"];

/**
 * Fila del formato: datos del expediente más lo elegido en la entrada del mes (que prevalece).
 * Con `proponer`, añade lo que se deduce de textos del expediente: es para el formulario, donde se revisa.
 */
export function filaRpsEis(c: CasoCompleto, ie: InstitutionRow, conPropuestas = false): FilaXlsx {
  const agresora = esAgresora(c);
  const datos = leerDatosRps(c.entrada?.rps_data);
  // Las entradas guardadas desde esta versión llevan «modo» y son la única fuente de lo elegido.
  const nueva = !!datos.modo;
  // Desde la columna N, este formato es el de 18D02 con una columna más (O…BC = N…BB).
  const base = filaCasoRps(nueva ? { ...c, entrada: undefined } : c, ie);
  const fila: FilaXlsx = {};
  for (const [col, v] of Object.entries(base)) if (columnaANumero(col) >= columnaANumero("N")) fila[siguiente(col)] = v;
  // Se llena solo el AMIE: el resto de la ubicación lo ponen las funciones del formato.
  fila.G = (ie.amie_code || "").trim().toUpperCase();
  fila.H = (ie.name || "").trim();
  fila.AI = ""; // «No llenar»
  if (agresora) {
    // El plan y la atención registrados son de este estudiante, no de la presunta víctima.
    fila.AS = fila.AH;
    fila.AX = fila.AM;
    fila.AH = "";
    fila.AM = "";
  }
  // Si registra otra persona, la cédula de quien abrió el caso no es la suya.
  if (c.abre?.name && textoCelda(fila.P) !== c.abre.name.trim()) fila.Q = "";
  for (const campo of CAMPOS_RPS) if (campo.tipo === "lista") fila[campo.columna] = enCatalogo(fila[campo.columna], campo.opciones);
  if (conPropuestas) proponer(c, fila);

  const fichas = clavesDeFicha(c);
  for (const campo of CAMPOS_RPS) {
    if (fichas.includes(campo.clave)) continue;
    if (nueva) {
      // Si cambió el rol del estudiante, lo elegido sobre las personas ya no corresponde.
      if (DE_PERSONAS.includes(campo.seccion) && datos.modo !== (agresora ? "infractora" : "victima")) continue;
      const v = datos[campo.clave];
      if (v === undefined || (v && !validar(campo, v))) continue;
      fila[campo.columna] = aCelda(campo, validar(campo, v));
    } else if (campo.tipo === "lista" && !(agresora && campo.seccion === "victima")) {
      const v = EN_TABLA.has(campo.clave) ? (c.entrada as unknown as Record<string, unknown> | undefined)?.[campo.clave] : datos[campo.clave];
      fila[campo.columna] = enCatalogo(v, campo.opciones) || fila[campo.columna];
    }
  }
  fila.X = edadEn(textoCelda(fila.W), new Date().toISOString())?.anios ?? null;
  if (!conPropuestas && !agresora && !TIPOS_CON_INFRACTOR.includes(String(fila.S))) {
    for (const campo of CAMPOS_RPS) if (campo.seccion === "infractora" || campo.seccion === "acompanamiento_infractora") fila[campo.columna] = "";
  }
  return fila;
}

export const FILA_INICIAL_RPS = 4;

/** Columna de CASOS → columna de la hoja «AMIE» que busca su función. */
export const UBICACION_RPS: Record<string, string> = { B: "C", C: "H", D: "K", E: "N", F: "F", H: "B", I: "R", J: "P", K: "S", L: "T", M: "U", N: "V" };

/** Lo que darán las funciones para ese AMIE (texto ya escapado para XML), o null si no está en el catálogo. */
function ubicacionDelCatalogo(zip: PizZip, amie: string): Record<string, string> | null {
  if (!/^[A-Z0-9]+$/.test(amie)) return null;
  const xml = zip.file(rutaHoja(zip, "AMIE"))!.asText();
  const i = xml.indexOf(`<t>${amie}</t>`);
  if (i < 0) return null;
  const fila = xml.slice(xml.lastIndexOf("<row ", i), xml.indexOf("</row>", i));
  const celdas = Object.fromEntries([...fila.matchAll(/<c r="([A-Z]+)\d+"[^>]*><is><t>([^<]*)/g)].map((m) => [m[1], m[2]]));
  return Object.fromEntries(Object.entries(UBICACION_RPS).map(([col, origen]) => [col, celdas[origen] || ""]));
}

export function construirExcelRpsEis(filas: FilaXlsx[]): Buffer {
  const zip = new PizZip(fs.readFileSync(path.join(process.cwd(), "templates", "matriz_rps_eis.xlsx")));
  llenarHoja(zip, "CASOS", FILA_INICIAL_RPS, filas);
  const ruta = rutaHoja(zip, "CASOS");
  let xml = zip.file(ruta)!.asText();
  const ubicaciones = new Map<string, Record<string, string> | null>();
  filas.forEach((f, i) => {
    const r = FILA_INICIAL_RPS + i;
    const amie = String(f.G || "");
    if (!ubicaciones.has(amie)) ubicaciones.set(amie, ubicacionDelCatalogo(zip, amie));
    const ubicacion = ubicaciones.get(amie);
    // Se guarda también el resultado de cada función: Excel no las calcula en la vista protegida.
    const resultados: Record<string, string> = { ...ubicacion, X: textoCelda(f.X), AA: nivelEducativo(String(f.Z || "")) };
    const inicio = xml.indexOf(`<c r="A${r}"`);
    const fin = xml.indexOf("</row>", inicio);
    let fila = xml.slice(inicio, fin);
    for (const [col, v] of Object.entries(resultados)) {
      if (v) fila = fila.replace(new RegExp(`(<c r="${col}${r}"[^>]*><f>[^<]*</f>)<v></v>`), (_m, c: string) => `${c}<v>${v}</v>`);
    }
    // Institución que no está en el catálogo: queda el nombre registrado en SADEX.
    if (!ubicacion && f.H) {
      const nombre = escaparXml(String(f.H));
      fila = fila.replace(new RegExp(`<c r="H${r}"( s="\\d+")?[^>]*>.*?</c>`), (_m, s?: string) => `<c r="H${r}"${s || ""} t="inlineStr"><is><t>${nombre}</t></is></c>`);
    }
    xml = xml.slice(0, inicio) + fila + xml.slice(fin);
  });
  zip.file(ruta, xml);
  return generarXlsx(zip);
}

export function generarMatrizRpsEis(institutionId: string, mes: string): { buffer: Buffer; filas: number } {
  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  const entradas = db
    .prepare("SELECT * FROM case_risk_matrix_entries WHERE institution_id = ? AND report_month = ? ORDER BY created_at ASC")
    .all(institutionId, mes) as RiskMatrixEntryRow[];
  const filas = entradas.flatMap((entrada) => {
    const c = cargarCaso(entrada.case_file_id, institutionId);
    return c && !fueraDeRpsEis(c.caso.risk_type) ? [filaRpsEis({ ...c, entrada }, ie)] : [];
  });
  return { buffer: construirExcelRpsEis(filas), filas: filas.length };
}

/* ───────────── la otra persona del hecho, cuando también es estudiante de la institución ───────────── */

export interface EstudianteRps {
  id: string;
  nombre: string;
  curso: string;
  /** Valores para el formulario: { clave del campo: valor }. */
  valores: Record<string, string>;
}

/**
 * Estudiantes de la institución que coinciden con el nombre o la cédula, con sus datos para el bloque de la
 * otra persona: el de la persona infractora o, si el estudiante del caso es la infractora, el de la víctima.
 */
export function buscarEstudiantesRps(c: CasoCompleto, ie: InstitutionRow, texto: string): EstudianteRps[] {
  const partes = plano(texto).split(/\s+/).filter(Boolean);
  if (partes.join("").length < 3) return [];
  const lista = db.prepare("SELECT * FROM students WHERE institution_id = ? AND active = 1 AND id <> ? ORDER BY full_name").all(c.caso.institution_id, c.est.id) as CasoCompleto["est"][];
  return lista
    .filter((e) => {
      const t = plano(`${e.full_name} ${e.document_id || ""}`);
      return partes.every((p) => t.includes(p));
    })
    .slice(0, 8)
    .map((e) => ({ id: e.id, nombre: e.full_name, curso: [e.course, e.parallel].filter(Boolean).join(" "), valores: valoresDeOtraPersona(c, ie, e) }));
}

function valoresDeOtraPersona(c: CasoCompleto, ie: InstitutionRow, est: CasoCompleto["est"]): Record<string, string> {
  const rol = esAgresora(c) ? "PRESUNTA_VICTIMA" : "PRESUNTA_AGRESORA";
  const [datos, acompanamiento]: SeccionRps[] = esAgresora(c) ? ["victima", "acompanamiento"] : ["infractora", "acompanamiento_infractora"];
  // La fila que tendría el hecho visto desde esta persona, solo con su ficha.
  const suya = filaRpsEis({ caso: { ...c.caso, student_role: rol }, est, vr: c.vr, atenciones: [] }, ie);
  const valores: Record<string, string> = {};
  for (const campo of CAMPOS_RPS) if (campo.seccion === datos) valores[campo.clave] = textoCelda(suya[campo.columna]);
  const mismaAula = !!est.course && est.course === c.est.course && !!est.parallel && est.parallel === c.est.parallel;
  valores.infractor_relacion = mismaAula ? "Compañero/a de aula" : "Estudiantes del establecimiento";

  // Plan y atención: solo si tiene un único expediente abierto con ese rol; con varios no se sabe cuál corresponde.
  const casos = db.prepare("SELECT id FROM case_files WHERE institution_id = ? AND student_id = ? AND student_role = ? AND closed_at IS NULL").all(c.caso.institution_id, est.id, rol) as { id: string }[];
  const propio = casos.length === 1 ? cargarCaso(casos[0].id, c.caso.institution_id) : null;
  if (propio) {
    const f = filaRpsEis(propio, ie, true);
    for (const campo of CAMPOS_RPS) if (campo.seccion === acompanamiento && textoCelda(f[campo.columna])) valores[campo.clave] = textoCelda(f[campo.columna]);
  }
  return valores;
}
