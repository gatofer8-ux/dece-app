"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import {
  NUMBERED_REPORT_TYPES,
  cleanTypeCode,
  parseNumberingMode,
  normalizeSchoolYearCode,
  teamIssuedYearKey,
  SIN_INSTITUCION_KEY,
} from "@/lib/reportNumberingShared";

export type NumberingActionState = { error: string | null; savedMessage?: string };

/** Código del año lectivo activo de la institución (ej. "2026/2027"). */
function activeSchoolYearCodeFor(institutionId: string): string {
  const activeYear = db
    .prepare("SELECT name FROM school_years WHERE institution_id = ? AND is_active = 1")
    .get(institutionId) as { name: string } | undefined;
  return normalizeSchoolYearCode(activeYear?.name);
}

/**
 * Guarda el modo de numeración de informes de la institución, la sigla de cada
 * tipo de documento y, para el modo por equipo, el último número ya emitido de
 * cada sigla en el año lectivo activo (para continuar la numeración que el
 * equipo llevaba antes de usar SADEX).
 */
export async function saveReportNumberingAction(
  _prev: NumberingActionState,
  formData: FormData
): Promise<NumberingActionState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const mode = parseNumberingMode(String(formData.get("report_numbering_mode") || ""));

  const codes: Record<string, string> = {};
  for (const t of NUMBERED_REPORT_TYPES) {
    codes[t.type] = cleanTypeCode(String(formData.get(`code_${t.type}`) || "")) || t.defaultCode;
  }

  // Siglas cuyo número va sin el código de la institución (si dos tipos comparten sigla, basta uno).
  const sinInstitucion = Array.from(
    new Set(NUMBERED_REPORT_TYPES.filter((t) => formData.get(`noinst_${t.type}`) === "on").map((t) => codes[t.type]))
  ).sort();

  // Último número emitido por sigla (si dos tipos comparten sigla, comparten contador).
  const lastByCode = new Map<string, number>();
  for (const t of NUMBERED_REPORT_TYPES) {
    const raw = String(formData.get(`last_${t.type}`) ?? "").trim();
    if (raw === "") continue;
    if (!/^\d{1,4}$/.test(raw)) {
      return { error: `El último número emitido de "${t.label}" debe ser un número entero entre 0 y 9999.` };
    }
    const value = parseInt(raw, 10);
    const code = codes[t.type];
    lastByCode.set(code, Math.max(lastByCode.get(code) ?? 0, value));
  }

  const schoolYearCode = activeSchoolYearCodeFor(institutionId);

  if (mode === "EQUIPO_TIPO") {
    for (const [code, value] of Array.from(lastByCode.entries())) {
      const issued = db
        .prepare(
          "SELECT MAX(sequence_number) AS n FROM dece_issued_reports WHERE institution_id = ? AND school_year_code = ?"
        )
        .get(institutionId, teamIssuedYearKey(schoolYearCode, code)) as { n: number | null };
      if (issued?.n && value < issued.n) {
        return {
          error: `La sigla ${code} ya tiene emitido en SADEX el número ${String(issued.n).padStart(3, "0")}; el último número no puede ser menor.`,
        };
      }
    }
  }

  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE institutions SET report_numbering_mode = ?, report_type_codes = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(mode, JSON.stringify({ ...codes, [SIN_INSTITUCION_KEY]: sinInstitucion }), institutionId);

    if (mode === "EQUIPO_TIPO") {
      const upsert = db.prepare(
        `INSERT INTO report_type_sequences (institution_id, school_year_code, type_code, last_number, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(institution_id, school_year_code, type_code) DO UPDATE SET
           last_number = excluded.last_number,
           updated_at = datetime('now')`
      );
      for (const [code, value] of Array.from(lastByCode.entries())) {
        upsert.run(institutionId, schoolYearCode, code, value);
      }
    }
  });
  tx();

  logAudit({
    userId: session.user.id,
    action: "EDITAR",
    entityType: "Institution",
    entityId: institutionId,
    details: `Numeración de informes: ${mode}`,
    institutionId,
  });
  revalidatePath("/institucion");
  const time = new Date().toLocaleTimeString("es-EC", { timeZone: "America/Guayaquil" });
  return { error: null, savedMessage: `Numeración guardada (${time}).` };
}
