/**
 * «Seguimiento de la atención psicosocial» en el formato propio de la institución
 * (ficha de seguimiento de caso con datos informativos, profesional que lleva el caso
 * y registro de seguimiento con tipo de intervención marcado). Se activa por institución
 * en «Formatos de documentos» y se usa en la vista de impresión y en la descarga Word.
 */
import { db } from "./db";
import { RISK_TYPE_LABELS, INTERVENTION_TYPE_LABELS } from "./types";
import type { CaseActionRow, CaseFileRow, InstitutionRow, StudentRow } from "./types";
import { currentSchoolYearSpaced } from "./schoolYearText";

export const DOC_TYPE_SEGUIMIENTO = "SEGUIMIENTO_CASO";

/** SISTEMA: ficha de seguimiento de SADEX (horizontal). INSTITUCIONAL: ficha de seguimiento de caso de la institución. */
export type SeguimientoModel = "SISTEMA" | "INSTITUCIONAL";

export interface SeguimientoFormat {
  modelo: SeguimientoModel;
  /** Lema de la institución, debajo del nombre en el encabezado (opcional). */
  lema: string;
}

export function getSeguimientoFormat(institutionId: string): SeguimientoFormat {
  const row = db
    .prepare("SELECT structure_json FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?")
    .get(institutionId, DOC_TYPE_SEGUIMIENTO) as { structure_json: string | null } | undefined;
  let data: { modelo?: unknown; lema?: unknown } = {};
  try {
    data = JSON.parse(row?.structure_json || "{}") || {};
  } catch {
    data = {};
  }
  return {
    modelo: data.modelo === "INSTITUCIONAL" ? "INSTITUCIONAL" : "SISTEMA",
    lema: typeof data.lema === "string" ? data.lema.trim().slice(0, 200) : "",
  };
}

export function setSeguimientoFormat(institutionId: string, userId: string, format: SeguimientoFormat) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, structure_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET structure_json = excluded.structure_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE_SEGUIMIENTO, JSON.stringify({ modelo: format.modelo, lema: format.lema.trim().slice(0, 200) }), userId);
}

export type TipoIntervencion = "INDIVIDUAL" | "FAMILIAR" | "GRUPAL" | "CRISIS" | "OTRA";

export interface FilaSeguimiento {
  id: string;
  tipo: TipoIntervencion;
  /** Texto de «Otras:» cuando el tipo no es uno de los cuatro del formato. */
  otra: string;
  /** Tipo de acción registrado en SADEX (p. ej. «Entrevista a representante legal»). */
  accion: string;
  descripcion: string;
  observaciones: string;
  fecha: string;
}

export interface DatosSeguimientoInstitucional {
  institucion: { nombre: string; lema: string; anioLectivo: string; sello: string | null };
  estudiante: {
    nombre: string;
    cedula: string;
    curso: string;
    paralelo: string;
    jornada: string;
    direccion: string;
    fechaNacimiento: string;
    edad: string;
    dificultad: string;
  };
  representante: { nombre: string; cedula: string; telefono: string };
  profesional: { nombre: string; cargo: string; correo: string; telefono: string };
  filas: FilaSeguimiento[];
}

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Tipo de intervención para las casillas del formato. Usa el tipo registrado; si no hay,
 * lo deduce solo de palabras explícitas en el tipo de acción y, si no coincide, va a «Otras».
 */
export function tipoDeIntervencion(a: Pick<CaseActionRow, "intervention_type" | "type">): { tipo: TipoIntervencion; otra: string } {
  const it = (a.intervention_type || "").toUpperCase();
  if (it === "INDIVIDUAL" || it === "FAMILIAR" || it === "GRUPAL" || it === "CRISIS") return { tipo: it, otra: "" };
  const t = sinAcentos(a.type || "");
  if (/\bcrisis\b/.test(t)) return { tipo: "CRISIS", otra: "" };
  if (/\bgrupal\b/.test(t)) return { tipo: "GRUPAL", otra: "" };
  if (/\bfamiliar\b|\brepresentante\b|\bpadre\b|\bmadre\b/.test(t)) return { tipo: "FAMILIAR", otra: "" };
  if (/\bindividual\b/.test(t)) return { tipo: "INDIVIDUAL", otra: "" };
  const otra = (a.intervention_type && INTERVENTION_TYPE_LABELS[a.intervention_type]) || a.intervention_type || a.type || "";
  return { tipo: "OTRA", otra };
}

/** «2026-09-01» → «01/09/2026». */
export function fechaDmy(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || "";
}

export function edadEnAnios(nacimientoIso: string | null | undefined, hoy: Date = new Date()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(nacimientoIso || "");
  if (!m) return "";
  let edad = hoy.getFullYear() - Number(m[1]);
  const mes = hoy.getMonth() + 1;
  if (mes < Number(m[2]) || (mes === Number(m[2]) && hoy.getDate() < Number(m[3]))) edad--;
  return edad >= 0 && edad < 120 ? `${edad} años` : "";
}

/** Nombre de la institución como en el formato: mayúsculas y comillas tipográficas. */
export function nombreInstitucionFormato(nombre: string | null | undefined): string {
  return (nombre || "").trim().toUpperCase().replace(/"([^"]*)"/g, "“$1”");
}

export function armarDatosSeguimiento(opts: {
  institution: InstitutionRow;
  lema: string;
  caseFile: CaseFileRow;
  student: StudentRow;
  profesional: { nombre: string; cargo: string; correo: string; telefono: string };
  actions: CaseActionRow[];
  hoy?: Date;
}): DatosSeguimientoInstitucional {
  const { institution, caseFile, student } = opts;
  const dificultad =
    caseFile.risk_type === "OTRO" && caseFile.risk_type_other
      ? caseFile.risk_type_other
      : RISK_TYPE_LABELS[caseFile.risk_type] || caseFile.risk_type || "";
  return {
    institucion: {
      nombre: nombreInstitucionFormato(institution.name),
      lema: opts.lema,
      anioLectivo: currentSchoolYearSpaced(undefined, opts.hoy),
      sello: institution.seal_image || null,
    },
    estudiante: {
      nombre: student.full_name || "",
      cedula: student.document_id || "",
      curso: student.course || "",
      paralelo: student.parallel || "",
      jornada: student.jornada || "",
      direccion: student.address || "",
      fechaNacimiento: fechaDmy(student.birth_date),
      edad: edadEnAnios(student.birth_date, opts.hoy),
      dificultad,
    },
    representante: {
      nombre: student.representative || student.legal_guardian || "",
      cedula: student.representative_document_id || "",
      telefono: student.rep_phone || "",
    },
    profesional: opts.profesional,
    filas: opts.actions.map((a) => {
      const { tipo, otra } = tipoDeIntervencion(a);
      return {
        id: a.id,
        tipo,
        otra,
        accion: a.type || "",
        descripcion: a.description || "",
        observaciones: a.observations || "",
        fecha: fechaDmy(a.date),
      };
    }),
  };
}

/** Profesional DECE que lleva el caso: el asignado al caso o, si no hay, quien genera el documento. */
export function profesionalDelCaso(caseFile: CaseFileRow, usuarioActualId: string) {
  const u = db
    .prepare("SELECT name, email, phone, job_title FROM users WHERE id = ?")
    .get(caseFile.assigned_to_id || usuarioActualId) as
    | { name: string; email: string | null; phone: string | null; job_title: string | null }
    | undefined;
  return {
    nombre: u?.name || "",
    cargo: u?.job_title || "Profesional DECE",
    correo: u?.email || "",
    telefono: u?.phone || "",
  };
}
