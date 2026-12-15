"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { requireOwnedCase } from "@/lib/scopedDb";
import { logAudit } from "@/lib/audit";
import { autoMarkChecklistItems } from "@/lib/checklistAutoMark";
import { DECISION_ETIQUETA, decisionConsentimiento } from "@/lib/consentimientoPsicosocial";

function text(fd: FormData, key: string, max = 200): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t.length ? t : null;
}

function campos(fd: FormData) {
  return {
    consent_date: text(fd, "consent_date", 10),
    student_name: text(fd, "student_name"),
    course: text(fd, "course"),
    jornada: text(fd, "jornada", 40),
    representative_name: text(fd, "representative_name"),
    representative_document: text(fd, "representative_document", 30),
    representative_phone: text(fd, "representative_phone", 40),
    decision: decisionConsentimiento(fd.get("decision")),
    // Formato 18D02 (solo llegan si el formulario las muestra)
    decision_circulos: fd.has("decision_circulos") ? decisionConsentimiento(fd.get("decision_circulos")) : null,
    decision_imagen: fd.has("decision_imagen") ? decisionConsentimiento(fd.get("decision_imagen")) : null,
    reason: text(fd, "reason", 1500),
  };
}

export async function createConsentimiento(caseId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  requireOwnedCase(caseId, institutionId);

  const c = campos(formData);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO psychosocial_consents
       (id, case_file_id, institution_id, professional_id, consent_date, student_name, course, jornada,
        representative_name, representative_document, representative_phone, decision, reason,
        decision_circulos, decision_imagen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    caseId,
    institutionId,
    session.user.id,
    c.consent_date,
    c.student_name,
    c.course,
    c.jornada,
    c.representative_name,
    c.representative_document,
    c.representative_phone,
    c.decision,
    c.reason,
    c.decision_circulos ?? "PENDIENTE",
    c.decision_imagen ?? "PENDIENTE"
  );

  db.prepare(`INSERT INTO case_actions (id, case_file_id, author_id, type, description) VALUES (?, ?, ?, ?, ?)`).run(
    randomUUID(),
    caseId,
    session.user.id,
    "Consentimiento informado",
    `Consentimiento informado para la atención psicosocial con ${c.representative_name || "el representante legal"} (${DECISION_ETIQUETA[c.decision].toLowerCase()}).`
  );
  autoMarkChecklistItems(caseId, ["consentimiento informado"], "Consentimiento informado para la atención psicosocial");

  logAudit({ userId: session.user.id, action: "CREAR", entityType: "PsychosocialConsent", entityId: id, details: caseId, institutionId });
  revalidatePath(`/casos/${caseId}`);
  redirect(`/casos/${caseId}`);
}

export async function updateConsentimiento(caseId: string, consentId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  requireOwnedCase(caseId, institutionId);

  const c = campos(formData);
  const res = db
    .prepare(
      `UPDATE psychosocial_consents
          SET consent_date = ?, student_name = ?, course = ?, jornada = ?, representative_name = ?,
              representative_document = ?, representative_phone = ?, decision = ?, reason = ?,
              decision_circulos = COALESCE(?, decision_circulos), decision_imagen = COALESCE(?, decision_imagen),
              updated_at = datetime('now')
        WHERE id = ? AND case_file_id = ? AND institution_id = ?`
    )
    .run(
      c.consent_date,
      c.student_name,
      c.course,
      c.jornada,
      c.representative_name,
      c.representative_document,
      c.representative_phone,
      c.decision,
      c.reason,
      c.decision_circulos,
      c.decision_imagen,
      consentId,
      caseId,
      institutionId
    );
  if (!res.changes) throw new Error("Consentimiento no encontrado");

  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "PsychosocialConsent", entityId: consentId, details: caseId, institutionId });
  revalidatePath(`/casos/${caseId}`);
  redirect(`/casos/${caseId}`);
}

export async function deleteConsentimiento(consentId: string, caseId: string) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  requireOwnedCase(caseId, institutionId);
  db.prepare("DELETE FROM psychosocial_consents WHERE id = ? AND case_file_id = ? AND institution_id = ?").run(consentId, caseId, institutionId);
  logAudit({ userId: session.user.id, action: "BORRAR", entityType: "PsychosocialConsent", entityId: consentId, institutionId });
  revalidatePath(`/casos/${caseId}`);
}
