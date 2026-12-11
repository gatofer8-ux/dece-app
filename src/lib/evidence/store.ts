import { db } from "@/lib/db";

export interface EvidencePage {
  filename: string;
  path: string;
  mime_type: string;
  size: number;
}

export interface EvidenceRow {
  id: string;
  institution_id: string;
  school_year_id: string | null;
  scope: "INSUMO" | "DOCUMENTO" | "GENERAL";
  action_plan_id: string | null;
  plan_item_id: string | null;
  insumo_key: string | null;
  insumo_text: string | null;
  document_kind: string | null;
  standard_code: string | null;
  source_path: string | null;
  case_file_id: string | null;
  title: string;
  document_date: string | null;
  source: "ESCANEO" | "DIGITAL";
  filename: string;
  path: string;
  mime_type: string | null;
  size: number | null;
  page_count: number | null;
  pages_json: string | null;
  text_method: "OCR_LOCAL" | "IA" | "TEXTO_DIGITAL" | "NINGUNO";
  ocr_text: string | null;
  ocr_confidence: number | null;
  reviewed_text: string | null;
  status: "POR_REVISAR" | "REVISADA";
  notes: string | null;
  uploaded_by_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  deleted_by_id: string | null;
}

/** Columnas para listados (sin el texto completo, que puede ser largo). */
const LIST_COLUMNS = `e.id, e.scope, e.action_plan_id, e.plan_item_id, e.insumo_key, e.insumo_text, e.document_kind,
  e.standard_code, e.source_path, e.title, e.document_date, e.source, e.filename, e.mime_type, e.size, e.page_count,
  e.text_method, e.ocr_confidence, e.status, e.created_at, u.name AS uploaded_by_name`;

export type EvidenceListItem = Pick<
  EvidenceRow,
  | "id"
  | "scope"
  | "action_plan_id"
  | "plan_item_id"
  | "insumo_key"
  | "insumo_text"
  | "document_kind"
  | "standard_code"
  | "source_path"
  | "title"
  | "document_date"
  | "source"
  | "filename"
  | "mime_type"
  | "size"
  | "page_count"
  | "text_method"
  | "ocr_confidence"
  | "status"
  | "created_at"
> & { uploaded_by_name: string | null };

export function parseEvidencePages(row: Pick<EvidenceRow, "pages_json">): EvidencePage[] {
  if (!row.pages_json) return [];
  try {
    const v = JSON.parse(row.pages_json);
    return Array.isArray(v) ? v.filter((p) => p && typeof p.path === "string") : [];
  } catch {
    return [];
  }
}

export function getEvidence(id: string, institutionId: string): EvidenceRow | undefined {
  return db.prepare("SELECT * FROM evidence_documents WHERE id = ? AND institution_id = ?").get(id, institutionId) as
    | EvidenceRow
    | undefined;
}

/** Evidencias de un plan, agrupadas por actividad e insumo: "itemId::insumoKey" -> lista. */
export function evidenceByPlanInsumo(planId: string, institutionId: string): Map<string, EvidenceListItem[]> {
  const rows = db
    .prepare(
      `SELECT ${LIST_COLUMNS} FROM evidence_documents e LEFT JOIN users u ON u.id = e.uploaded_by_id
       WHERE e.action_plan_id = ? AND e.institution_id = ? AND e.deleted_at IS NULL
       ORDER BY e.created_at DESC`
    )
    .all(planId, institutionId) as EvidenceListItem[];
  const map = new Map<string, EvidenceListItem[]>();
  for (const r of rows) {
    const k = `${r.plan_item_id}::${r.insumo_key ?? ""}`;
    const cur = map.get(k);
    if (cur) cur.push(r);
    else map.set(k, [r]);
  }
  return map;
}

/** Físicos subidos desde la vista de un documento concreto de SADEX. */
export function evidenceForDocument(institutionId: string, sourcePath: string): EvidenceListItem[] {
  return db
    .prepare(
      `SELECT ${LIST_COLUMNS} FROM evidence_documents e LEFT JOIN users u ON u.id = e.uploaded_by_id
       WHERE e.institution_id = ? AND e.source_path = ? AND e.deleted_at IS NULL
       ORDER BY e.created_at DESC`
    )
    .all(institutionId, sourcePath) as EvidenceListItem[];
}

export interface EvidenceSearch {
  q?: string;
  kind?: string;
  standard?: string;
  scope?: string;
  status?: string;
  retired?: boolean;
}

export function searchEvidence(institutionId: string, f: EvidenceSearch, limit = 200): EvidenceListItem[] {
  const where = ["e.institution_id = ?", f.retired ? "e.deleted_at IS NOT NULL" : "e.deleted_at IS NULL"];
  const args: unknown[] = [institutionId];
  if (f.q && f.q.trim()) {
    where.push(
      "(e.title LIKE ? ESCAPE '\\' OR e.insumo_text LIKE ? ESCAPE '\\' OR COALESCE(e.reviewed_text, e.ocr_text, '') LIKE ? ESCAPE '\\' OR e.filename LIKE ? ESCAPE '\\')"
    );
    const like = `%${f.q.trim().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    args.push(like, like, like, like);
  }
  if (f.kind) {
    where.push("e.document_kind = ?");
    args.push(f.kind);
  }
  if (f.standard) {
    where.push("e.standard_code = ?");
    args.push(f.standard);
  }
  if (f.scope) {
    where.push("e.scope = ?");
    args.push(f.scope);
  }
  if (f.status) {
    where.push("e.status = ?");
    args.push(f.status);
  }
  args.push(limit);
  return db
    .prepare(
      `SELECT ${LIST_COLUMNS} FROM evidence_documents e LEFT JOIN users u ON u.id = e.uploaded_by_id
       WHERE ${where.join(" AND ")} ORDER BY e.created_at DESC LIMIT ?`
    )
    .all(...args) as EvidenceListItem[];
}

/** Código base del estándar que aparece al inicio de un texto ("E.D2.C1.DE6.c Implementa…" -> "E.D2.C1.DE6"). */
export function standardCodeFromText(text: string | null | undefined): string | null {
  const m = (text || "").match(/E\.D\d\.C\d\.DE\d+/);
  return m ? m[0] : null;
}

/** Ruta interna segura de una vista de SADEX (sin dominio, sin consulta). */
export function sanitizeSourcePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const p = raw.split(/[?#]/)[0].trim();
  if (!p.startsWith("/") || p.startsWith("//") || p.length > 300 || /[\s<>"']/.test(p)) return null;
  return p;
}

/** Id del caso si la vista pertenece a un expediente (/casos/<id>/...). */
export function caseIdFromPath(p: string | null): string | null {
  const m = p?.match(/^\/casos\/([0-9a-zA-Z-]{8,})(?:\/|$)/);
  return m && m[1] !== "nuevo" ? m[1] : null;
}
