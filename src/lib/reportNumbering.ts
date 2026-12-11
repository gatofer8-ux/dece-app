import { randomUUID } from "crypto";
import type Database from "better-sqlite3";
import {
  type ReportConfigParts,
  getReportConfigParts,
  composeReportNumber,
  reportTypeCode,
  teamIssuedYearKey,
} from "./reportNumberingShared";
import { db as defaultDb } from "./db";

export * from "./reportNumberingShared";

function getDb(dbInstance?: Database.Database): Database.Database {
  return dbInstance || defaultDb;
}

function resolveUserParam(params: {
  userId?: string | null;
  userName?: string | null;
  professionalCode?: string | null;
}): { id?: string; name?: string | null; professional_code?: string | null } | string | null {
  if (params.userId) return params.userId;
  if (params.userName || params.professionalCode) {
    return { name: params.userName, professional_code: params.professionalCode };
  }
  return null;
}

/** Último consecutivo emitido en el contador que corresponde (institución, o sigla del equipo). */
function readLastNumber(
  resolvedDb: Database.Database,
  institutionId: string,
  config: ReportConfigParts,
  reportType: string
): number {
  if (config.numberingMode === "EQUIPO_TIPO") {
    const row = resolvedDb
      .prepare(
        "SELECT last_number FROM report_type_sequences WHERE institution_id = ? AND school_year_code = ? AND type_code = ?"
      )
      .get(institutionId, config.schoolYearCode, reportTypeCode(reportType, config.typeCodes)) as
      | { last_number: number }
      | undefined;
    return row?.last_number || 0;
  }
  const row = resolvedDb
    .prepare("SELECT last_number FROM dece_report_sequences WHERE institution_id = ? AND school_year_code = ?")
    .get(institutionId, config.schoolYearCode) as { last_number: number } | undefined;
  return row?.last_number || 0;
}

/**
 * Previsualiza el siguiente número de informe que se asignará (sin consumir la secuencia).
 * Visible en el formulario antes de guardar. En el modo por equipo y tipo de documento
 * el tipo de informe decide qué contador se usa.
 */
export function previewNextReportNumber(
  params: {
    institutionId: string;
    userId?: string | null;
    userName?: string | null;
    professionalCode?: string | null;
    schoolYearText?: string | null;
    reportType?: string | null;
  },
  dbInstance?: Database.Database
): { reportNumber: string; sequenceNumber: number; schoolYearCode: string } {
  const resolvedDb = getDb(dbInstance);
  const reportType = params.reportType || "SITUACIONAL";
  const config = getReportConfigParts(resolvedDb, params.institutionId, resolveUserParam(params), params.schoolYearText);
  const nextSequence = readLastNumber(resolvedDb, params.institutionId, config, reportType) + 1;

  return {
    reportNumber: composeReportNumber(config, reportType, nextSequence),
    sequenceNumber: nextSequence,
    schoolYearCode: config.schoolYearCode,
  };
}

/**
 * Asigna atómicamente el siguiente número consecutivo de informe dentro de una transacción.
 * Garantiza:
 * 1. Concurrencia segura: dos usuarios guardando al mismo tiempo no reciben el mismo número.
 * 2. Unicidad estricta dentro del año lectivo correspondiente.
 * 3. No reutilización: si se elimina un informe, el contador nunca retrocede.
 * 4. Registro inmutable en dece_issued_reports.
 *
 * Modo PROFESIONAL (por defecto): un contador por institución y año, con las
 * iniciales del profesional (Mineduc-CZ3-18D02-UESR-DECE-MJ-2025/2026-001).
 * Modo EQUIPO_TIPO: un contador del equipo DECE por cada sigla de documento
 * (024-CZ3-18D01-UER-DECE-IT-26/27).
 */
export function assignNextReportNumber(
  params: {
    institutionId: string;
    userId?: string | null;
    userName?: string | null;
    professionalCode?: string | null;
    schoolYearText?: string | null;
    reportType: string;
    recordId?: string | null;
    caseFileId?: string | null;
    studentId?: string | null;
  },
  dbInstance?: Database.Database
): { reportNumber: string; sequenceNumber: number; schoolYearCode: string } {
  const resolvedDb = getDb(dbInstance);
  const { institutionId, userId, schoolYearText, reportType, recordId, caseFileId, studentId } = params;

  const config = getReportConfigParts(resolvedDb, institutionId, resolveUserParam(params), schoolYearText);
  const isTeam = config.numberingMode === "EQUIPO_TIPO";
  const typeCode = reportTypeCode(reportType, config.typeCodes);

  const executeAssignment = resolvedDb.transaction(() => {
    // 1. Asegura o incrementa la secuencia atómicamente
    if (isTeam) {
      resolvedDb
        .prepare(
          `INSERT INTO report_type_sequences (institution_id, school_year_code, type_code, last_number, updated_at)
           VALUES (?, ?, ?, 1, datetime('now'))
           ON CONFLICT(institution_id, school_year_code, type_code) DO UPDATE SET
             last_number = report_type_sequences.last_number + 1,
             updated_at = datetime('now')`
        )
        .run(institutionId, config.schoolYearCode, typeCode);
    } else {
      resolvedDb
        .prepare(
          `INSERT INTO dece_report_sequences (institution_id, school_year_code, last_number, updated_at)
           VALUES (?, ?, 1, datetime('now'))
           ON CONFLICT(institution_id, school_year_code) DO UPDATE SET
             last_number = dece_report_sequences.last_number + 1,
             updated_at = datetime('now')`
        )
        .run(institutionId, config.schoolYearCode);
    }

    // 2. Obtiene el consecutivo asignado
    const assignedSeq = readLastNumber(resolvedDb, institutionId, config, reportType);
    const reportNumber = composeReportNumber(config, reportType, assignedSeq);

    // 3. Registra en el log inmutable de informes emitidos
    resolvedDb
      .prepare(
        `INSERT INTO dece_issued_reports (
           id, institution_id, school_year_code, sequence_number, report_number,
           report_type, record_id, case_file_id, student_id, professional_id, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        randomUUID(),
        institutionId,
        isTeam ? teamIssuedYearKey(config.schoolYearCode, typeCode) : config.schoolYearCode,
        assignedSeq,
        reportNumber,
        reportType,
        recordId || null,
        caseFileId || null,
        studentId || null,
        userId || null
      );

    return {
      reportNumber,
      sequenceNumber: assignedSeq,
      schoolYearCode: config.schoolYearCode,
    };
  });

  return executeAssignment();
}
