"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formatDate, getTodayEcuador } from "@/components/ui";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { TIPO_INFORME_EXTERNO, esMes, etiquetaMes } from "@/lib/informesExternos";
import { requireOwnedCase } from "@/lib/scopedDb";
import { requireInstitutionId, requireRole } from "@/lib/session";

const texto = (fd: FormData, k: string, max: number) => String(fd.get(k) || "").trim().slice(0, max);

export async function registrarInformeExterno(caseId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  requireOwnedCase(caseId, institutionId);

  const hoy = getTodayEcuador();
  const mes = texto(formData, "report_month", 7);
  const recibido = texto(formData, "received_date", 10);
  const proveedor = texto(formData, "provider", 200);
  const notas = texto(formData, "notes", 1000);
  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(recibido) && !Number.isNaN(Date.parse(recibido));
  // Un informe describe un mes ya iniciado y no puede haberse recibido en el futuro ni antes de ese mes.
  if (!esMes(mes) || !fechaValida || recibido > hoy || mes > recibido.slice(0, 7)) {
    redirect(`/casos/${caseId}?informe=error#informes-externos`);
  }

  const id = randomUUID();
  const actionId = randomUUID();
  db.transaction(() => {
    db.prepare("INSERT INTO case_actions (id, case_file_id, author_id, date, type, description) VALUES (?, ?, ?, ?, ?, ?)").run(
      actionId,
      caseId,
      session.user.id,
      recibido,
      TIPO_INFORME_EXTERNO,
      `El representante legal entregó el ${formatDate(recibido)} el informe del acompañamiento psicológico externo de ${etiquetaMes(mes)}${proveedor ? ` (${proveedor})` : ""}.${notas ? ` ${notas}` : ""}`
    );
    db.prepare(
      `INSERT INTO external_care_reports (id, case_file_id, institution_id, created_by, report_month, received_date, provider, notes, action_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, caseId, institutionId, session.user.id, mes, recibido, proveedor || null, notas || null, actionId);
  })();
  logAudit({ userId: session.user.id, action: "CREAR", entityType: "ExternalCareReport", entityId: id, details: `${caseId}: ${mes}`, institutionId });
  revalidatePath(`/casos/${caseId}`);
  redirect(`/casos/${caseId}#informes-externos`);
}

/** Borra el registro y la entrada de bitácora que se creó con él. */
export async function borrarInformeExterno(reportId: string, caseId: string) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  requireOwnedCase(caseId, institutionId);
  const r = db
    .prepare("SELECT action_id FROM external_care_reports WHERE id = ? AND case_file_id = ? AND institution_id = ?")
    .get(reportId, caseId, institutionId) as { action_id: string | null } | undefined;
  if (!r) return;
  db.transaction(() => {
    db.prepare("DELETE FROM external_care_reports WHERE id = ?").run(reportId);
    if (r.action_id) db.prepare("DELETE FROM case_actions WHERE id = ? AND case_file_id = ? AND type = ?").run(r.action_id, caseId, TIPO_INFORME_EXTERNO);
  })();
  logAudit({ userId: session.user.id, action: "BORRAR", entityType: "ExternalCareReport", entityId: reportId, details: caseId, institutionId });
  revalidatePath(`/casos/${caseId}`);
}
