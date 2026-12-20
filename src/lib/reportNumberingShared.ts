/**
 * Funciones puras para la estructura y formateo de numeración de informes DECE.
 * Sin dependencias de base de datos para poder ejecutarse tanto en servidor como en cliente.
 *
 * Estructura oficial requerida:
 * [Mineduc]-[Coordinación Zonal]-[Distrito]-[Institución]-[DECE]-[Profesional]-[Año lectivo]-[Número consecutivo]
 * Ejemplo:
 * Mineduc-CZ3-18D02-UESR-DECE-MJ-2025/2026-001
 */

import type Database from "better-sqlite3";
import type { InstitutionRow, UserRow } from "./types";
import { deriveAcronym } from "./codesShared";

/**
 * Obtiene las iniciales de una persona (ej: Marlon Jácome -> MJ)
 */
export function getInitials(name?: string | null): string {
  if (!name) return "DECE";
  return name
    .replace(/^(psc|lic|ing|mg|msc|dr|dra)\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .join("")
    .toUpperCase()
    .slice(0, 4) || "DECE";
}

export interface ReportConfigParts {
  mineducCode: string;
  zoneCode: string;
  districtCode: string;
  institutionCode: string;
  deceCode: string;
  professionalCode: string;
  schoolYearCode: string;
  /** PROFESIONAL (por defecto) o EQUIPO_TIPO. */
  numberingMode: ReportNumberingMode;
  /** Sigla de cada tipo de documento (solo se usa en EQUIPO_TIPO). */
  typeCodes: Record<string, string>;
  /** Siglas cuyo número va sin el código de la institución (solo EQUIPO_TIPO). */
  siglasSinInstitucion?: string[];
}

/**
 * Parte del código que falta configurar (zona, distrito, siglas o profesional).
 * Antes se completaba con los datos de la U.E. Santa Rosa (CZ3, 18D02, UESR, MJ).
 */
export const MISSING_CODE_PART = "[COMPLETAR]";

/**
 * Limpia y normaliza una parte del código alfanumérico evitando caracteres extraños
 */
export function cleanCodePart(val?: string | null, fallback = ""): string {
  if (!val) return fallback;
  const cleaned = val.trim().replace(/[^a-zA-Z0-9]/g, "");
  return cleaned || fallback;
}

/**
 * Normaliza el código de zona (ej: "ZONA 3", "Zona 3", "CZ3", "3" -> "CZ3")
 */
export function formatZoneCode(rawZone?: string | null, explicitCode?: string | null): string {
  const codeToTry = explicitCode?.trim() || rawZone?.trim();
  if (!codeToTry) return MISSING_CODE_PART;
  const numMatch = codeToTry.match(/(?:cz|zona|coordinacion\s*zonal)?\s*(\d+)/i);
  if (numMatch) {
    return `CZ${numMatch[1]}`;
  }
  return cleanCodePart(codeToTry.toUpperCase(), MISSING_CODE_PART);
}

/**
 * Normaliza el código de distrito (ej: "18D02 AMBATO 2", "18d02" -> "18D02")
 */
export function formatDistrictCode(rawDistrict?: string | null, explicitCode?: string | null): string {
  if (explicitCode && explicitCode.trim()) {
    return cleanCodePart(explicitCode.toUpperCase(), MISSING_CODE_PART);
  }
  if (!rawDistrict) return MISSING_CODE_PART;
  const match = rawDistrict.match(/\b(\d{2}D\d{2})\b/i);
  if (match) {
    return match[1].toUpperCase();
  }
  return cleanCodePart(rawDistrict.split(/\s+/)[0].toUpperCase(), MISSING_CODE_PART);
}

/**
 * Normaliza las siglas o código de la institución (ej: "UESR", "Unidad Educativa Santa Rosa" -> "UESR")
 */
export function formatInstitutionAcronym(
  institutionName?: string | null,
  explicitAcronym?: string | null
): string {
  if (explicitAcronym && explicitAcronym.trim()) {
    return cleanCodePart(explicitAcronym.toUpperCase(), MISSING_CODE_PART);
  }
  if (!institutionName) return MISSING_CODE_PART;
  const derived = deriveAcronym(institutionName);
  return derived && derived !== "IE" ? derived : cleanCodePart(institutionName.slice(0, 4).toUpperCase(), MISSING_CODE_PART);
}

/**
 * Obtiene el código o iniciales del profesional DECE (ej: Marlon Jácome -> "MJ")
 */
export function getProfessionalReportCode(
  user?: { name?: string | null; professional_code?: string | null } | null
): string {
  if (user?.professional_code && user.professional_code.trim()) {
    return cleanCodePart(user.professional_code.toUpperCase(), MISSING_CODE_PART);
  }
  if (user?.name) {
    return getInitials(user.name) || MISSING_CODE_PART;
  }
  return MISSING_CODE_PART;
}

/**
 * Normaliza el año lectivo al formato canónico requerido: YYYY/YYYY (ej: "2025/2026")
 */
export function normalizeSchoolYearCode(yearText?: string | null): string {
  if (!yearText) {
    const currentYear = new Date().getFullYear();
    return `${currentYear}/${currentYear + 1}`;
  }
  const match = yearText.match(/(\d{4})\s*[-/]\s*(\d{4})/);
  if (match) {
    return `${match[1]}/${match[2]}`;
  }
  const singleYear = yearText.match(/\b(\d{4})\b/);
  if (singleYear) {
    const y = parseInt(singleYear[1], 10);
    return `${y}/${y + 1}`;
  }
  const currentYear = new Date().getFullYear();
  return `${currentYear}/${currentYear + 1}`;
}

/**
 * Da formato con ceros a la izquierda al consecutivo (ej. 1 -> "001", 12 -> "012", 105 -> "105")
 */
export function formatSequenceNumber(seq: number): string {
  if (seq <= 0) return "001";
  return String(seq).padStart(3, "0");
}

/**
 * Ensambla el código completo de numeración oficial del informe
 * Mineduc-CZ3-18D02-UESR-DECE-MJ-2025/2026-001
 */
export function buildReportNumberString(parts: {
  mineduc: string;
  zone: string;
  district: string;
  institution: string;
  dece: string;
  professional: string;
  schoolYear: string;
  sequence: number;
}): string {
  return `${parts.mineduc}-${parts.zone}-${parts.district}-${parts.institution}-${parts.dece}-${parts.professional}-${parts.schoolYear}-${formatSequenceNumber(
    parts.sequence
  )}`;
}

/**
 * Obtiene los componentes de configuración para numeración de informes
 */
export function getReportConfigParts(
  dbInstance: Database.Database,
  institutionId: string,
  userOrId?: { id?: string; name?: string | null; professional_code?: string | null } | string | null,
  schoolYearText?: string | null
): ReportConfigParts {
  const institution = dbInstance
    .prepare("SELECT * FROM institutions WHERE id = ?")
    .get(institutionId) as InstitutionRow | undefined;

  let userObj: { name?: string | null; professional_code?: string | null } | null = null;
  if (typeof userOrId === "string") {
    userObj = dbInstance
      .prepare("SELECT name, professional_code FROM users WHERE id = ?")
      .get(userOrId) as UserRow | null;
  } else if (userOrId) {
    userObj = userOrId;
  }

  const mineducCode = institution?.mineduc_code?.trim() || "Mineduc";
  const zoneCode = formatZoneCode(institution?.zona, institution?.zone_code);
  const districtCode = formatDistrictCode(institution?.district, institution?.district_code);
  const institutionCode = formatInstitutionAcronym(institution?.name, institution?.acronym);
  const deceCode = institution?.dece_code?.trim() || "DECE";
  const professionalCode = getProfessionalReportCode(userObj);
  const schoolYearCode = normalizeSchoolYearCode(schoolYearText);
  const numberingMode = parseNumberingMode(institution?.report_numbering_mode);
  const typeCodes = parseReportTypeCodes(institution?.report_type_codes);
  const siglasSinInstitucion = parseSiglasSinInstitucion(institution?.report_type_codes);

  return {
    mineducCode,
    zoneCode,
    districtCode,
    institutionCode,
    deceCode,
    professionalCode,
    schoolYearCode,
    numberingMode,
    typeCodes,
    siglasSinInstitucion,
  };
}

// ---------------------------------------------------------------------------
// Numeración por equipo DECE y por tipo de documento (modo EQUIPO_TIPO)
// Ej.: 024-CZ3-18D01-UER-DECE-IT-26/27
// ---------------------------------------------------------------------------

export type ReportNumberingMode = "PROFESIONAL" | "EQUIPO_TIPO";

export function parseNumberingMode(raw?: string | null): ReportNumberingMode {
  return raw === "EQUIPO_TIPO" ? "EQUIPO_TIPO" : "PROFESIONAL";
}

/**
 * Tipos de documento que SADEX numera. La sigla por defecto es solo una
 * sugerencia: cada institución la ajusta en "Mi institución".
 */
export const NUMBERED_REPORT_TYPES: ReadonlyArray<{ type: string; label: string; defaultCode: string }> = [
  { type: "SITUACIONAL", label: "Informe técnico situacional", defaultCode: "IT" },
  { type: "INFORME_TECNICO_ACOMPANAMIENTO", label: "Informe técnico de acompañamiento", defaultCode: "ITA" },
  { type: "BIMENSUAL", label: "Informe bimensual de acompañamiento", defaultCode: "IB" },
  { type: "CIERRE", label: "Informe técnico de cierre de caso", defaultCode: "ICC" },
  { type: "VIOLENCIA", label: "Reporte de hecho de violencia", defaultCode: "RHV" },
  { type: "INFORME_TALLER", label: "Informe de actividad / taller", defaultCode: "IA" },
  { type: "GESTION_ANUAL", label: "Informe de gestión anual", defaultCode: "IGA" },
  { type: "INFORME_CASO", label: "Informe de caso al docente tutor", defaultCode: "IC" },
];

/** Normaliza una sigla de documento: mayúsculas, solo letras y números, máx. 6. */
export function cleanTypeCode(raw?: string | null): string {
  return (raw || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

/** Lee el JSON de siglas de la institución y completa con las siglas por defecto. */
export function parseReportTypeCodes(raw?: string | null): Record<string, string> {
  let stored: Record<string, unknown> = {};
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) stored = parsed;
    } catch {
      stored = {};
    }
  }
  const result: Record<string, string> = {};
  for (const t of NUMBERED_REPORT_TYPES) {
    const value = stored[t.type];
    const code = cleanTypeCode(typeof value === "string" ? value : "");
    result[t.type] = code || t.defaultCode;
  }
  return result;
}

/**
 * Clave, dentro del mismo JSON de siglas, con las siglas cuyo número va sin el código de la
 * institución (p. ej. una matriz que escribe «001-CZ3-18D01-DECE-IC-26/27»).
 */
export const SIN_INSTITUCION_KEY = "_sinInstitucion";

export function parseSiglasSinInstitucion(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const lista = JSON.parse(raw)?.[SIN_INSTITUCION_KEY];
    return Array.isArray(lista) ? Array.from(new Set(lista.map((x: unknown) => cleanTypeCode(typeof x === "string" ? x : "")).filter(Boolean))) : [];
  } catch {
    return [];
  }
}

/** Sigla del tipo de documento; para un tipo no catalogado usa el propio tipo. */
export function reportTypeCode(reportType: string, typeCodes: Record<string, string>): string {
  return typeCodes[reportType] || cleanTypeCode(reportType) || "DOC";
}

/** "2026/2027" -> "26/27" */
export function shortSchoolYearCode(schoolYearCode: string): string {
  const m = schoolYearCode.match(/(\d{4})\D+(\d{4})/);
  return m ? `${m[1].slice(2)}/${m[2].slice(2)}` : schoolYearCode;
}

/** 024-CZ3-18D01-UER-DECE-IT-26/27 */
export function buildTeamReportNumberString(parts: {
  zone: string;
  district: string;
  institution: string;
  dece: string;
  typeCode: string;
  schoolYear: string;
  sequence: number;
  /** Sin el código de la institución (según la sigla). */
  omitInstitution?: boolean;
}): string {
  const inst = parts.omitInstitution ? [] : [parts.institution];
  return [formatSequenceNumber(parts.sequence), parts.zone, parts.district, ...inst, parts.dece, parts.typeCode, shortSchoolYearCode(parts.schoolYear)].join("-");
}

/** Clave del año en dece_issued_reports para el modo EQUIPO_TIPO (cada sigla lleva su propio contador). */
export function teamIssuedYearKey(schoolYearCode: string, typeCode: string): string {
  return `${schoolYearCode}:${typeCode}`;
}

/** Arma el número de informe según el modo de numeración de la institución. */
export function composeReportNumber(config: ReportConfigParts, reportType: string, sequence: number): string {
  if (config.numberingMode === "EQUIPO_TIPO") {
    const typeCode = reportTypeCode(reportType, config.typeCodes);
    return buildTeamReportNumberString({
      zone: config.zoneCode,
      district: config.districtCode,
      institution: config.institutionCode,
      dece: config.deceCode,
      typeCode,
      schoolYear: config.schoolYearCode,
      sequence,
      omitInstitution: (config.siglasSinInstitucion || []).includes(typeCode),
    });
  }
  return buildReportNumberString({
    mineduc: config.mineducCode,
    zone: config.zoneCode,
    district: config.districtCode,
    institution: config.institutionCode,
    dece: config.deceCode,
    professional: config.professionalCode,
    schoolYear: config.schoolYearCode,
    sequence,
  });
}

