"use server";

import fs from "fs";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { getSelectedSchoolYear } from "@/lib/schoolYear";
import { MAX_ATTACHMENT_SIZE, isAllowedAttachmentType, resolveAttachmentPath, saveAttachmentBuffer } from "@/lib/uploads";
import { parseActionPlanItems } from "@/lib/actionPlan";
import { isHeightenedRiskType } from "@/lib/aiPrivacy";
import { isAiConfigured, transcribeDocumentWithAi } from "@/lib/ai";
import { parseInsumos } from "@/lib/evidence/insumos";
import { detectDocumentDate, detectDocumentKind, documentKindLabel, isDocumentKind, primaryStandard } from "@/lib/evidence/classify";
import { extractEvidenceText, mergeExtracted, type ExtractedText } from "@/lib/evidence/extractText";
import {
  caseIdFromPath,
  getEvidence,
  parseEvidencePages,
  sanitizeSourcePath,
  standardCodeFromText,
  type EvidencePage,
} from "@/lib/evidence/store";
import type { ActionPlanRow } from "@/lib/types";

const MAX_PAGES = 10;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);

function str(fd: FormData, k: string): string {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
}

function validDate(v: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

function revalidateTargets(row: { action_plan_id: string | null; source_path: string | null; id?: string }) {
  revalidatePath("/evidencias");
  if (row.id) revalidatePath(`/evidencias/${row.id}`);
  if (row.action_plan_id) revalidatePath(`/plan-accion/${row.action_plan_id}/gestion-documental`);
  if (row.source_path) revalidatePath(row.source_path);
}

export type UploadEvidenceResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Sube una evidencia (escaneo o archivo digital), la digitaliza dentro del
 * servidor y la deja "por revisar" para que el DECE confirme el texto.
 */
export async function uploadEvidence(formData: FormData): Promise<UploadEvidenceResult> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { ok: false, error: "Selecciona al menos un archivo o toma una foto." };
  if (files.length > MAX_PAGES) return { ok: false, error: `Máximo ${MAX_PAGES} páginas por documento.` };
  for (const f of files) {
    if (!isAllowedAttachmentType(f.type)) return { ok: false, error: `Tipo de archivo no permitido: ${f.name}. Usa PDF, Word, Excel, JPG o PNG.` };
    if (f.size > MAX_ATTACHMENT_SIZE) return { ok: false, error: `${f.name} supera los 15 MB.` };
  }
  if (files.length > 1 && !files.every((f) => IMAGE_TYPES.has(f.type))) {
    return { ok: false, error: "Para un documento de varias páginas sube solo fotos (JPG o PNG), o un único PDF." };
  }

  const source = str(formData, "source") === "ESCANEO" ? "ESCANEO" : "DIGITAL";
  let scope: "INSUMO" | "DOCUMENTO" | "GENERAL" = "GENERAL";

  // Destino: insumo de una actividad del Plan de Acción
  let actionPlanId: string | null = null;
  let planItemId: string | null = null;
  let insumoKey: string | null = null;
  let insumoText: string | null = null;
  let standard: string | null = null;
  const planParam = str(formData, "action_plan_id");
  if (planParam) {
    const plan = db.prepare("SELECT * FROM action_plans WHERE id = ? AND institution_id = ?").get(planParam, institutionId) as
      | ActionPlanRow
      | undefined;
    if (!plan) return { ok: false, error: "El Plan de Acción no existe en tu institución." };
    const item = parseActionPlanItems(plan.items_data).find((i) => i.id === str(formData, "plan_item_id"));
    if (!item) return { ok: false, error: "La actividad del Plan de Acción ya no existe. Recarga la página." };
    actionPlanId = plan.id;
    planItemId = item.id;
    standard = standardCodeFromText(item.expected_goal_standard);
    const key = str(formData, "insumo_key");
    if (key) {
      const ins = parseInsumos(item.supplies_inputs).find((i) => i.key === key);
      if (!ins) return { ok: false, error: "Ese insumo ya no está en la actividad (¿se editó el plan?). Recarga la página." };
      insumoKey = ins.key;
      insumoText = ins.text;
    }
    scope = "INSUMO";
  }

  // Destino: físico de un documento de SADEX
  const sourcePath = sanitizeSourcePath(str(formData, "source_path"));
  let caseFileId: string | null = null;
  if (!actionPlanId && sourcePath) {
    scope = "DOCUMENTO";
    const cid = caseIdFromPath(sourcePath);
    if (cid) {
      const c = db.prepare("SELECT id FROM case_files WHERE id = ? AND institution_id = ?").get(cid, institutionId) as { id: string } | undefined;
      caseFileId = c?.id ?? null;
    }
  }

  // Guardar archivos (originales, sin modificar)
  const folder = `evidencias/${institutionId}`;
  const stored: EvidencePage[] = [];
  const buffers: Buffer[] = [];
  for (const f of files) {
    const buf = Buffer.from(await f.arrayBuffer());
    const saved = saveAttachmentBuffer(buf, f.name, folder);
    stored.push({ filename: f.name, path: saved.relativePath, mime_type: f.type, size: saved.size });
    buffers.push(buf);
  }

  // Digitalizar (todo dentro del servidor)
  const parts: ExtractedText[] = [];
  for (let i = 0; i < files.length; i++) parts.push(await extractEvidenceText(buffers[i], files[i].type, files[i].name));
  const extracted = mergeExtracted(parts);

  const kindParam = str(formData, "document_kind");
  const kind = isDocumentKind(kindParam) ? kindParam : detectDocumentKind(extracted.text)?.kind ?? null;
  if (!standard) standard = primaryStandard(kind);
  const title =
    str(formData, "title").slice(0, 200) ||
    insumoText?.slice(0, 200) ||
    (kind ? documentKindLabel(kind) : files[0].name.replace(/\.[a-z0-9]+$/i, "")).slice(0, 200);
  const documentDate = validDate(str(formData, "document_date")) ?? detectDocumentDate(extracted.text);
  const year = await getSelectedSchoolYear(institutionId);

  const id = randomUUID();
  db.prepare(
    `INSERT INTO evidence_documents (id, institution_id, school_year_id, scope, action_plan_id, plan_item_id, insumo_key, insumo_text,
       document_kind, standard_code, source_path, case_file_id, title, document_date, source, filename, path, mime_type, size,
       page_count, pages_json, text_method, ocr_text, ocr_confidence, reviewed_text, status, notes, uploaded_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'POR_REVISAR', ?, ?)`
  ).run(
    id,
    institutionId,
    year?.id ?? null,
    scope,
    actionPlanId,
    planItemId,
    insumoKey,
    insumoText,
    kind,
    standard,
    sourcePath,
    caseFileId,
    title,
    documentDate,
    source,
    stored[0].filename,
    stored[0].path,
    stored[0].mime_type,
    stored.reduce((a, p) => a + p.size, 0),
    extracted.pageCount ?? stored.length,
    stored.length > 1 ? JSON.stringify(stored.slice(1)) : null,
    extracted.method,
    extracted.text || null,
    extracted.confidence,
    null,
    session.user.id
  );

  logAudit({
    userId: session.user.id,
    action: "CREAR",
    entityType: "EvidenceDocument",
    entityId: id,
    details: `${source} · ${stored.length} archivo(s) · texto: ${extracted.method}`,
    institutionId,
  });
  revalidateTargets({ action_plan_id: actionPlanId, source_path: sourcePath, id });
  return { ok: true, id };
}

/** Guarda la revisión del DECE: tipo, fecha, título y texto corregido. */
export async function updateEvidence(id: string, formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const row = getEvidence(id, institutionId);
  if (!row || row.deleted_at) return { ok: false, error: "Evidencia no encontrada." };

  const kindParam = str(formData, "document_kind");
  const kind = kindParam === "" ? null : isDocumentKind(kindParam) ? kindParam : row.document_kind;
  const standard = row.scope === "INSUMO" ? row.standard_code : primaryStandard(kind) ?? row.standard_code;
  const title = str(formData, "title").slice(0, 200) || row.title;
  const text = (formData.get("reviewed_text") as string | null) ?? "";
  const notes = str(formData, "notes").slice(0, 2000) || null;

  db.prepare(
    `UPDATE evidence_documents SET title = ?, document_kind = ?, standard_code = ?, document_date = ?, reviewed_text = ?,
       notes = ?, status = 'REVISADA', updated_at = datetime('now') WHERE id = ?`
  ).run(title, kind, standard, validDate(str(formData, "document_date")), text.slice(0, 200_000), notes, id);

  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "EvidenceDocument", entityId: id, institutionId });
  revalidateTargets(row);
  return { ok: true };
}

/** ¿Se puede enviar este documento a la IA? (nunca en casos de confidencialidad reforzada) */
function aiBlockReason(row: { case_file_id: string | null; mime_type: string | null }): string | null {
  if (!isAiConfigured() || !process.env.GEMINI_API_KEY?.trim()) return "La lectura con IA no está configurada en este servidor.";
  if (row.case_file_id) {
    const c = db.prepare("SELECT risk_type FROM case_files WHERE id = ?").get(row.case_file_id) as { risk_type: string } | undefined;
    if (c && isHeightenedRiskType(c.risk_type)) {
      return "Este documento pertenece a un caso de confidencialidad reforzada: no se envía a la IA. Corrige el texto a mano.";
    }
  }
  const mime = row.mime_type || "";
  if (!(mime === "application/pdf" || IMAGE_TYPES.has(mime))) return "La IA solo lee fotos o PDF escaneados.";
  return null;
}

/**
 * Lee el documento con Gemini (mejor para letra manuscrita). Envía la imagen
 * a Google: solo a pedido expreso del DECE y tras el aviso en pantalla.
 */
export async function transcribeEvidenceWithAi(id: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const row = getEvidence(id, institutionId);
  if (!row || row.deleted_at) return { ok: false, error: "Evidencia no encontrada." };
  const blocked = aiBlockReason(row);
  if (blocked) return { ok: false, error: blocked };

  const all: EvidencePage[] = [
    { filename: row.filename, path: row.path, mime_type: row.mime_type || "", size: row.size || 0 },
    ...parseEvidencePages(row),
  ];
  const pages: { mimeType: string; data: Buffer }[] = [];
  for (const p of all) {
    const full = resolveAttachmentPath(p.path);
    if (!full || !fs.existsSync(full)) return { ok: false, error: "El archivo ya no está en el servidor." };
    pages.push({ mimeType: p.mime_type, data: fs.readFileSync(full) });
  }
  if (pages.reduce((a, p) => a + p.data.length, 0) > 18 * 1024 * 1024) {
    return { ok: false, error: "El documento es demasiado grande para leerlo con IA (máx. 18 MB)." };
  }

  const r = await transcribeDocumentWithAi(pages);
  if ("error" in r) return { ok: false, error: r.error };

  db.prepare(
    `UPDATE evidence_documents SET reviewed_text = ?, text_method = 'IA', status = 'POR_REVISAR', updated_at = datetime('now') WHERE id = ?`
  ).run(r.text.slice(0, 200_000), id);
  logAudit({
    userId: session.user.id,
    action: "EDITAR",
    entityType: "EvidenceDocument",
    entityId: id,
    details: "Transcripción con IA (imagen enviada a Google Gemini a pedido del usuario)",
    institutionId,
  });
  revalidateTargets(row);
  return { ok: true, text: r.text };
}

/** Retira una evidencia (borrado lógico: el archivo se conserva y se puede restaurar). */
export async function setEvidenceRetired(id: string, retired: boolean): Promise<{ ok: boolean; error?: string }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const row = getEvidence(id, institutionId);
  if (!row) return { ok: false, error: "Evidencia no encontrada." };
  if (retired) {
    db.prepare("UPDATE evidence_documents SET deleted_at = datetime('now'), deleted_by_id = ?, updated_at = datetime('now') WHERE id = ?").run(session.user.id, id);
  } else {
    db.prepare("UPDATE evidence_documents SET deleted_at = NULL, deleted_by_id = NULL, updated_at = datetime('now') WHERE id = ?").run(id);
  }
  logAudit({
    userId: session.user.id,
    action: retired ? "ELIMINAR" : "EDITAR",
    entityType: "EvidenceDocument",
    entityId: id,
    details: retired ? "Evidencia retirada (recuperable)" : "Evidencia restaurada",
    institutionId,
  });
  revalidateTargets(row);
  return { ok: true };
}

/** Para la interfaz: si el botón de IA debe mostrarse habilitado y por qué no. */
export async function evidenceAiStatus(id: string): Promise<{ allowed: boolean; reason: string | null }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const row = getEvidence(id, institutionId);
  if (!row) return { allowed: false, reason: "Evidencia no encontrada." };
  const reason = aiBlockReason(row);
  return { allowed: !reason, reason };
}
