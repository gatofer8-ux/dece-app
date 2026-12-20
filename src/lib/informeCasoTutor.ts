/**
 * «Informe de caso» dirigido a los docentes del curso (lo recibe el docente tutor) en casos de
 * vulnerabilidad, antes de pedirle que convoque una junta extraordinaria. Incluye el «Acta de
 * socialización de caso» que firman los docentes. Es un formato institucional: cada institución
 * lo activa en «Formatos de documentos». Los datos de la estudiante se toman del registro y el
 * profesional los revisa. Las firmas quedan para llenar a mano.
 */
import { db } from "./db";
import type { CaseFileRow, InstitutionRow, StudentRow } from "./types";
import { fechaDmy, getSeguimientoFormat, nombreInstitucionFormato, profesionalDelCaso } from "./seguimientoInstitucional";
import { currentSchoolYearSpaced } from "./schoolYearText";

export const DOC_TYPE_INFORME_CASO = "INFORME_CASO_TUTOR";
/** Tipo de documento para la numeración (sigla por defecto «IC»). */
export const REPORT_TYPE_INFORME_CASO = "INFORME_CASO";

export function informeCasoActivo(institutionId: string): boolean {
  const row = db
    .prepare("SELECT structure_json FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?")
    .get(institutionId, DOC_TYPE_INFORME_CASO) as { structure_json: string | null } | undefined;
  try {
    return JSON.parse(row?.structure_json || "{}")?.activo === true;
  } catch {
    return false;
  }
}

export function setInformeCasoActivo(institutionId: string, userId: string, activo: boolean) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, structure_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET structure_json = excluded.structure_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE_INFORME_CASO, JSON.stringify({ activo }), userId);
}

export interface ContenidoInformeCaso {
  ciudad: string;
  /** Fecha de elaboración (aaaa-mm-dd). */
  fecha: string;
  /** «Sres/as. Docentes de: …» */
  docentesDe: string;
  asunto: string;
  duracion: string;
  estudiante: {
    nombre: string;
    fechaNacimiento: string;
    cedula: string;
    direccion: string;
    nacionalidad: string;
    representante: string;
    telefono: string;
  };
  situacionActual: string;
  antecedenteFamiliar: string;
  antecedenteSocial: string;
  antecedenteAcademico: string;
  conclusiones: string;
  recomendaciones: string;
  firmas: {
    analista: string;
    analistaCargo: string;
    coordinador: string;
    coordinadorCargo: string;
    autoridad: string;
    autoridadCargo: string;
  };
  /** Curso, paralelo y jornada como se leen en el acta de socialización. */
  cursoActa: string;
}

const CAMPOS_TEXTO = [
  "ciudad",
  "fecha",
  "docentesDe",
  "asunto",
  "duracion",
  "situacionActual",
  "antecedenteFamiliar",
  "antecedenteSocial",
  "antecedenteAcademico",
  "conclusiones",
  "recomendaciones",
  "cursoActa",
] as const;
const CAMPOS_ESTUDIANTE = ["nombre", "fechaNacimiento", "cedula", "direccion", "nacionalidad", "representante", "telefono"] as const;
const CAMPOS_FIRMAS = ["analista", "analistaCargo", "coordinador", "coordinadorCargo", "autoridad", "autoridadCargo"] as const;

const texto = (v: unknown, max = 8000) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

/** Normaliza el contenido (desde JSON guardado o desde el formulario): solo cadenas y con límite de longitud. */
export function normalizarContenido(raw: unknown): ContenidoInformeCaso {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const e = (o.estudiante && typeof o.estudiante === "object" ? o.estudiante : {}) as Record<string, unknown>;
  const f = (o.firmas && typeof o.firmas === "object" ? o.firmas : {}) as Record<string, unknown>;
  const base = Object.fromEntries(CAMPOS_TEXTO.map((k) => [k, texto(o[k])])) as Record<(typeof CAMPOS_TEXTO)[number], string>;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(base.fecha)) base.fecha = "";
  return {
    ...base,
    estudiante: Object.fromEntries(CAMPOS_ESTUDIANTE.map((k) => [k, texto(e[k], 300)])) as ContenidoInformeCaso["estudiante"],
    firmas: Object.fromEntries(CAMPOS_FIRMAS.map((k) => [k, texto(f[k], 200)])) as ContenidoInformeCaso["firmas"],
  };
}

export function leerContenido(json: string | null | undefined): ContenidoInformeCaso {
  try {
    return normalizarContenido(JSON.parse(json || "{}"));
  } catch {
    return normalizarContenido({});
  }
}

/** Lee el formulario: campos con el mismo nombre que el contenido (estudiante.x, firmas.x). */
export function contenidoDesdeFormulario(fd: FormData): ContenidoInformeCaso {
  const g = (k: string) => String(fd.get(k) ?? "");
  return normalizarContenido({
    ...Object.fromEntries(CAMPOS_TEXTO.map((k) => [k, g(k)])),
    estudiante: Object.fromEntries(CAMPOS_ESTUDIANTE.map((k) => [k, g(`estudiante.${k}`)])),
    firmas: Object.fromEntries(CAMPOS_FIRMAS.map((k) => [k, g(`firmas.${k}`)])),
  });
}

/** «8vo EGB», «A», «Matutina» → «8vo EGB, paralelo “A”, jornada matutina». */
export function cursoParaActa(curso: string, paralelo: string, jornada: string): string {
  const partes = [curso.trim()];
  if (paralelo.trim()) partes.push(`paralelo “${paralelo.trim()}”`);
  if (jornada.trim()) partes.push(`jornada ${jornada.trim().toLowerCase()}`);
  return partes.filter(Boolean).join(", ");
}

/** Valores iniciales desde el registro de la estudiante, el caso y la institución. */
export function contenidoInicial(opts: {
  institution: InstitutionRow;
  caseFile: CaseFileRow;
  student: StudentRow;
  usuarioActualId: string;
  hoy?: Date;
}): ContenidoInformeCaso {
  const { institution: i, caseFile, student: s } = opts;
  const prof = profesionalDelCaso(caseFile, opts.usuarioActualId);
  const hoy = opts.hoy || new Date();
  const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(hoy);
  const curso = [s.course, s.parallel ? `“${s.parallel}”` : ""].filter(Boolean).join(" ");
  return normalizarContenido({
    ciudad: "",
    fecha,
    docentesDe: curso,
    asunto: "",
    duracion: "",
    estudiante: {
      nombre: s.full_name || "",
      fechaNacimiento: fechaDmy(s.birth_date),
      cedula: s.document_id || "",
      direccion: s.address || "",
      nacionalidad: s.nationality || "",
      representante: s.representative || s.legal_guardian || "",
      telefono: s.rep_phone || "",
    },
    firmas: {
      analista: prof.nombre,
      analistaCargo: "Analista DECE",
      coordinador: i.dece_coordinator_name || "",
      coordinadorCargo: "Coordinador/a DECE",
      autoridad: [i.rector_title, i.rector_name].filter(Boolean).join(" "),
      autoridadCargo: i.rector_role || "Rector/a",
    },
    cursoActa: cursoParaActa(s.course || "", s.parallel || "", s.jornada || ""),
  });
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** 2026-12-20 → «20 de diciembre de 2026». */
export function fechaLarga(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  return `${parseInt(m[3], 10)} de ${MESES[parseInt(m[2], 10) - 1]} de ${m[1]}`;
}

/** «la estudiante», «el estudiante» o «el/la estudiante», según el registro. */
export function articuloEstudiante(genero: string | null | undefined): string {
  const g = (genero || "").trim().toUpperCase();
  if (g.startsWith("F")) return "la estudiante";
  if (g.startsWith("M")) return "el estudiante";
  return "el/la estudiante";
}

export interface InformeCasoRow {
  id: string;
  institution_id: string;
  case_file_id: string;
  report_number: string | null;
  report_date: string;
  content_json: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MembreteInstitucional {
  nombre: string;
  lema: string;
  anioLectivo: string;
  sello: string | null;
}

export function membreteDe(institution: InstitutionRow, hoy?: Date): MembreteInstitucional {
  return {
    nombre: nombreInstitucionFormato(institution.name),
    lema: getSeguimientoFormat(institution.id).lema,
    anioLectivo: currentSchoolYearSpaced(undefined, hoy),
    sello: institution.seal_image || null,
  };
}
