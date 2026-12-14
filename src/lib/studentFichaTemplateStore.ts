// Plantilla Word propia de la ficha del estudiante, guardada por institución.
import { db } from "./db";
import { DOC_TYPE_FICHA_ESTUDIANTIL as DOC_TYPE } from "./studentFichaTemplate";

export function getFichaTemplate(institutionId: string): { name: string; data: Buffer } | null {
  const row = db
    .prepare(
      "SELECT template_docx, template_name FROM institution_document_formats WHERE institution_id = ? AND doc_type = ? AND template_docx IS NOT NULL"
    )
    .get(institutionId, DOC_TYPE) as { template_docx: Buffer; template_name: string | null } | undefined;
  if (!row) return null;
  return { name: row.template_name || "ficha.docx", data: Buffer.from(row.template_docx) };
}

export function getFichaTemplateName(institutionId: string): string | null {
  const row = db
    .prepare(
      "SELECT template_name FROM institution_document_formats WHERE institution_id = ? AND doc_type = ? AND template_docx IS NOT NULL"
    )
    .get(institutionId, DOC_TYPE) as { template_name: string | null } | undefined;
  return row ? row.template_name || "ficha.docx" : null;
}

export function saveFichaTemplate(institutionId: string, userId: string, name: string, data: Buffer) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, template_docx, template_name, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET template_docx = excluded.template_docx, template_name = excluded.template_name, structure_json = NULL,
           updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE, data, name, userId);
}

export function removeFichaTemplate(institutionId: string) {
  db.prepare(
    "UPDATE institution_document_formats SET template_docx = NULL, template_name = NULL, updated_at = datetime('now') WHERE institution_id = ? AND doc_type = ?"
  ).run(institutionId, DOC_TYPE);
}

/**
 * Formato de la ficha del estudiante que usa la institución:
 * - REGISTRO_ACUMULATIVO: registro acumulativo general (formato de la U.E. Rumiñahui
 *   unido a la ficha de SADEX, con el membrete del Ministerio).
 * - PLANTILLA: la plantilla Word propia que subió la institución.
 * - SISTEMA: la ficha personal del estudiante de SADEX.
 */
export type FichaModel = "REGISTRO_ACUMULATIVO" | "PLANTILLA" | "SISTEMA";

export function getFichaModel(institutionId: string): FichaModel {
  const row = db
    .prepare("SELECT structure_json, template_docx IS NOT NULL AS has_tpl FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?")
    .get(institutionId, DOC_TYPE) as { structure_json: string | null; has_tpl: number } | undefined;
  if (!row) return "SISTEMA";
  let modelo = "";
  try {
    modelo = JSON.parse(row.structure_json || "{}")?.modelo || "";
  } catch {
    modelo = "";
  }
  if (modelo === "REGISTRO_ACUMULATIVO") return "REGISTRO_ACUMULATIVO";
  if (modelo === "SISTEMA") return "SISTEMA";
  return row.has_tpl ? "PLANTILLA" : "SISTEMA";
}

export function setFichaModel(institutionId: string, userId: string, model: FichaModel) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, structure_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET structure_json = excluded.structure_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE, JSON.stringify({ modelo: model }), userId);
}
