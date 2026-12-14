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
       SET template_docx = excluded.template_docx, template_name = excluded.template_name,
           updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE, data, name, userId);
}

export function removeFichaTemplate(institutionId: string) {
  db.prepare("DELETE FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?").run(institutionId, DOC_TYPE);
}
