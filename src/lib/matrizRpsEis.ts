/**
 * MATRIZ RPS-EIS (act. abril 2026, Distrito 18D01): el Excel que se descarga es el propio formato
 * (templates/matriz_rps_eis.xlsx) con las filas llenas desde la 5; la 4 es el «Ejemplo» del formato.
 * Las columnas con lista desplegable solo admiten una opción idéntica a la de la hoja «LISTA DE DATOS».
 */
import PizZip from "pizzip";
import fs from "fs";
import path from "path";
import { db } from "./db";
import {
  CAT_ENTORNO, CAT_GRADO, CAT_RELACION, CAT_TIPO_CASO,
  cargarCaso, enCatalogo, filaCasoRps, type CasoCompleto,
} from "./matrices18d02";
import { columnaANumero, generarXlsx, llenarHoja, rutaHoja, type FilaXlsx } from "./xlsxRelleno";
import type { InstitutionRow, RiskMatrixEntryRow } from "./types";

const SI_NO = ["Si", "No"] as const;
const SEXO = ["Masculino", "Femenino"] as const;
const PLAN = ["Plan de acompañamiento y restitución de derechos", "Plan de atención y seguimiento psicosocial", "Ambos"] as const;
const PEDAGOGICO = ["Adaptaciones curriculares", "Ajustes razonables", "Flexibilidad educativa", "No aplica", "Otro"] as const;
const ATENCION = ["Individual", "Individual y familiar", "Individual y comunitario", "Familiar", "Familiar y comunitario", "Comunitario"] as const;

export type SeccionRps = "registro" | "victima" | "acompanamiento" | "infractora" | "denuncia";
export const SECCIONES_RPS: Record<SeccionRps, string> = {
  registro: "Registro y riesgo psicosocial",
  victima: "Presunta víctima (persona en riesgo psicosocial)",
  acompanamiento: "Acompañamiento y restitución de la presunta víctima",
  infractora: "Presunta persona infractora (violencia física, psicológica y acoso escolar)",
  denuncia: "Denuncia",
};

export interface CampoRps {
  /** Nombre en el formulario; si coincide con una columna de la tabla, se guarda en ella. */
  clave: string;
  columna: string;
  etiqueta: string;
  seccion: SeccionRps;
  opciones: readonly string[];
}

/** Columnas del formato con lista desplegable. «Multidiscapacidad » termina en espacio duro, como en el formato. */
export const CAMPOS_RPS: CampoRps[] = [
  { clave: "registered_by_role", columna: "R", etiqueta: "Cargo de quien registra", seccion: "registro", opciones: ["DECE Institucional", "Rector/a", "DECE Distrital", "Analista zonal"] },
  { clave: "case_type", columna: "S", etiqueta: "Tipo de riesgo", seccion: "registro", opciones: CAT_TIPO_CASO },
  { clave: "espacio_interaccion", columna: "T", etiqueta: "Espacios de interacción", seccion: "registro", opciones: ["Físico (presencial)", "Digital (en línea o virtual)", "Ambos"] },
  { clave: "lugar_riesgo", columna: "U", etiqueta: "Dónde ocurrió el presunto riesgo", seccion: "registro", opciones: CAT_ENTORNO },
  { clave: "grado", columna: "Z", etiqueta: "Grado o curso", seccion: "victima", opciones: CAT_GRADO },
  { clave: "sexo", columna: "AB", etiqueta: "Sexo", seccion: "victima", opciones: SEXO },
  { clave: "student_ethnicity", columna: "AC", etiqueta: "Etnia", seccion: "victima", opciones: ["Indígena", "Afroecuatoriano/a", "Montubio/a", "Mestizo/a", "Blanco/a"] },
  { clave: "student_nationality", columna: "AD", etiqueta: "Nacionalidad", seccion: "victima", opciones: ["Ecuatoriana", "Venezolana", "Colombiana", "Peruana", "China", "Otra"] },
  { clave: "nacionalidad_indigena", columna: "AE", etiqueta: "Nacionalidad indígena", seccion: "victima", opciones: ["Achuar", "Ai Kofan", "Awá-Kwaiker", "Chachi", "Épera", "Indígena", "Kichwa", "Saraguro", "Secoya", "Shiwiar", "Shuar", "Siona", "Tsáchila", "Waorani", "Zapara", "Otra"] },
  { clave: "student_has_disability", columna: "AF", etiqueta: "Tiene discapacidad", seccion: "victima", opciones: SI_NO },
  { clave: "student_disability_type", columna: "AG", etiqueta: "Tipo de discapacidad", seccion: "victima", opciones: ["Discapacidad Física", "Discapacidad Intelectual", "Discapacidad Psicosocial", "Discapacidad Sensorial (visual y auditiva)", "Multidiscapacidad\u00a0", "Sordoceguera"] },
  { clave: "has_accompaniment_plan", columna: "AH", etiqueta: "¿Cuenta con plan?", seccion: "acompanamiento", opciones: PLAN },
  { clave: "pedagogico", columna: "AJ", etiqueta: "Pedagógico", seccion: "acompanamiento", opciones: PEDAGOGICO },
  { clave: "derivacion_psicologica", columna: "AK", etiqueta: "Derivación psicológica", seccion: "acompanamiento", opciones: SI_NO },
  { clave: "derivacion_medica", columna: "AL", etiqueta: "Derivación médica", seccion: "acompanamiento", opciones: SI_NO },
  { clave: "atencion_psicosocial", columna: "AM", etiqueta: "Atención psicosocial", seccion: "acompanamiento", opciones: ATENCION },
  { clave: "infractor_genero", columna: "AQ", etiqueta: "Género", seccion: "infractora", opciones: SEXO },
  { clave: "infractor_relacion", columna: "AR", etiqueta: "Relación con la víctima", seccion: "infractora", opciones: CAT_RELACION },
  { clave: "infractor_plan", columna: "AS", etiqueta: "¿Cuenta con plan?", seccion: "infractora", opciones: PLAN },
  { clave: "infractor_pedagogico", columna: "AU", etiqueta: "Pedagógico", seccion: "infractora", opciones: PEDAGOGICO },
  { clave: "infractor_derivacion_psicologica", columna: "AV", etiqueta: "Derivación psicológica", seccion: "infractora", opciones: SI_NO },
  { clave: "infractor_derivacion_medica", columna: "AW", etiqueta: "Derivación médica", seccion: "infractora", opciones: SI_NO },
  { clave: "infractor_atencion", columna: "AX", etiqueta: "Atención psicosocial", seccion: "infractora", opciones: ATENCION },
  { clave: "fiscalia_complaint", columna: "AY", etiqueta: "Fiscalía o unidad judicial", seccion: "denuncia", opciones: SI_NO },
  { clave: "jcpdna_complaint", columna: "AZ", etiqueta: "JCPD / JMPD", seccion: "denuncia", opciones: SI_NO },
  { clave: "proceso_jdrc", columna: "BA", etiqueta: "Proceso en la JDRC", seccion: "denuncia", opciones: SI_NO },
  { clave: "medida_proteccion", columna: "BB", etiqueta: "Medida de protección", seccion: "denuncia", opciones: SI_NO },
];

/** Claves que ya tienen columna propia en case_risk_matrix_entries; el resto va en rps_data. */
const EN_TABLA = new Set([
  "registered_by_role", "case_type", "student_ethnicity", "student_nationality", "student_has_disability",
  "student_disability_type", "has_accompaniment_plan", "fiscalia_complaint", "jcpdna_complaint",
]);

export function leerDatosRps(json: string | null | undefined): Record<string, string> {
  try {
    const d = JSON.parse(json || "{}");
    return d && typeof d === "object" && !Array.isArray(d) ? d : {};
  } catch {
    return {};
  }
}

/** Opción guardada de un campo, solo si sigue siendo idéntica a una de la lista. */
export function valorGuardado(campo: CampoRps, entrada?: RiskMatrixEntryRow): string {
  if (!entrada) return "";
  const v = EN_TABLA.has(campo.clave) ? (entrada as unknown as Record<string, unknown>)[campo.clave] : leerDatosRps(entrada.rps_data)[campo.clave];
  return enCatalogo(v, campo.opciones);
}

/** Lee del formulario los campos de lista: rechaza cualquier valor que no sea una opción del formato. */
export function camposRpsDelFormulario(leer: (clave: string) => string | null): { tabla: Record<string, string | null>; rps: Record<string, string> } {
  const tabla: Record<string, string | null> = {};
  const rps: Record<string, string> = {};
  for (const c of CAMPOS_RPS) {
    const crudo = leer(c.clave);
    if (crudo === null) continue;
    const v = enCatalogo(crudo, c.opciones);
    if (crudo && !v) throw new Error(`«${crudo}» no es una opción de «${c.etiqueta}» en el formato.`);
    if (EN_TABLA.has(c.clave)) tabla[c.clave] = v || null;
    else if (v) rps[c.clave] = v;
  }
  return { tabla, rps };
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

/** Fila del formato: datos del expediente más lo elegido en la entrada del mes (que prevalece). */
export function filaRpsEis(c: CasoCompleto, ie: InstitutionRow): FilaXlsx {
  // Desde la columna N, este formato es el de 18D02 con una columna más (O…BC = N…BB).
  const base = filaCasoRps(c, ie);
  const fila: FilaXlsx = {};
  for (const [col, v] of Object.entries(base)) if (columnaANumero(col) >= columnaANumero("N")) fila[siguiente(col)] = v;
  // El formato pide llenar solo el AMIE y el nombre; el resto de la ubicación dice «No llenar».
  fila.G = (ie.amie_code || "").trim();
  fila.H = (ie.name || "").trim();
  fila.AI = ""; // «No llenar»

  const agresora = c.caso.student_role === "PRESUNTA_AGRESORA";
  if (agresora) {
    // El plan y la atención registrados son de este estudiante, no de la presunta víctima.
    fila.AS = fila.AH;
    fila.AX = fila.AM;
    fila.AH = "";
    fila.AM = "";
  } else if (fila.W && typeof fila.W === "object") {
    const n = /^(\d{4})-(\d{2})-(\d{2})/.exec(fila.W.fecha);
    const hoy = new Date().toISOString().slice(0, 10);
    if (n) fila.X = Number(hoy.slice(0, 4)) - Number(n[1]) - (hoy.slice(5) < `${n[2]}-${n[3]}` ? 1 : 0);
  }
  for (const campo of CAMPOS_RPS) {
    const elegido = agresora && campo.seccion === "victima" ? "" : valorGuardado(campo, c.entrada);
    fila[campo.columna] = elegido || enCatalogo(fila[campo.columna], campo.opciones);
  }
  // Los datos de la persona infractora solo proceden en violencia física, psicológica y acoso escolar.
  if (!["Violencia física", "Violencia psicológica", "Acoso escolar"].includes(String(fila.S)) && !agresora) {
    for (const col of ["AN", "AO", "AP", "AQ", "AR", "AS", "AU", "AV", "AW", "AX"]) fila[col] = "";
  }
  return fila;
}

/** «NIVEL EDUCATIVO» es fórmula en el formato: se guarda su resultado para verlo aun sin recalcular. */
export function nivelEducativo(grado: string): string {
  const i = (CAT_GRADO as readonly string[]).indexOf(grado);
  if (i < 0) return "";
  return i < 2 ? "Inicial" : i === 2 ? "Preparatoria" : i < 6 ? "Básica elemental" : i < 9 ? "Básica media" : i < 12 ? "Básica Superior" : "Bachillerato";
}

export const FILA_INICIAL_RPS = 5;

export function construirExcelRpsEis(filas: FilaXlsx[]): Buffer {
  const zip = new PizZip(fs.readFileSync(path.join(process.cwd(), "templates", "matriz_rps_eis.xlsx")));
  llenarHoja(zip, "CASOS", FILA_INICIAL_RPS, filas);
  const ruta = rutaHoja(zip, "CASOS");
  let xml = zip.file(ruta)!.asText();
  filas.forEach((f, i) => {
    const nivel = nivelEducativo(String(f.Z || ""));
    if (nivel) xml = xml.replace(new RegExp(`(<c r="AA${FILA_INICIAL_RPS + i}"[^>]*><f>[^<]*</f>)<v ?/>`), (_m, a: string) => `${a}<v>${nivel}</v>`);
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
