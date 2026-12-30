"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTodayEcuador } from "@/components/ui";
import { MIN_MOTIVO_RIESGO, TIPO_CONSTANCIA_RIESGO, negativaVigente } from "@/lib/acercamientoEstudiante";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireOwnedCase } from "@/lib/scopedDb";
import { requireInstitutionId, requireRole } from "@/lib/session";

/** Deja constancia en la bitácora de la situación de riesgo que justifica acercarse al estudiante. */
export async function registrarRiesgoSinAutorizacion(caseId: string, formato: "semiestructurada" | "preguntas", formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  requireOwnedCase(caseId, institutionId);

  const destino = `/casos/${caseId}/${formato === "preguntas" ? "entrevistas-preguntas" : "entrevistas"}/nueva`;
  const motivo = String(formData.get("motivo") || "").trim().slice(0, 1000);
  if (motivo.length < MIN_MOTIVO_RIESGO || formData.get("confirma") !== "on") redirect(`${destino}?falta=1`);

  if (negativaVigente(caseId)) {
    const id = randomUUID();
    db.prepare(`INSERT INTO case_actions (id, case_file_id, author_id, date, type, description) VALUES (?, ?, ?, ?, ?, ?)`).run(
      id,
      caseId,
      session.user.id,
      getTodayEcuador(),
      TIPO_CONSTANCIA_RIESGO,
      `Acercamiento al estudiante por situación de riesgo, sin autorización del representante: ${motivo}`
    );
    logAudit({ userId: session.user.id, action: "CREAR", entityType: "CaseAction", entityId: id, details: `${caseId}: ${TIPO_CONSTANCIA_RIESGO}`, institutionId });
    revalidatePath(`/casos/${caseId}`);
  }
  redirect(destino);
}
