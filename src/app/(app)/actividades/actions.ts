"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { MAX_FILAS_AGENDA, TIPOS_ACTIVIDAD_18D02 } from "@/lib/formatos18d02Actividades";

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length ? t : null;
}

export async function createActivity(formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const id = randomUUID();

  db.prepare(
    `INSERT INTO activities (id, institution_id, title, axis, prevention_theme, description, target_audience, courses, date, responsible_id, participants_count, evidence_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    institutionId,
    str(formData, "title") || "",
    str(formData, "axis") || "PREVENCION",
    str(formData, "prevention_theme"),
    str(formData, "description"),
    str(formData, "target_audience"),
    str(formData, "courses"),
    str(formData, "date") || new Date().toISOString().slice(0, 10),
    session.user.id,
    formData.get("participants_count") ? Number(formData.get("participants_count")) : null,
    str(formData, "evidence_notes")
  );

  logAudit({ userId: session.user.id, action: "CREAR", entityType: "Activity", entityId: id, institutionId });
  revalidatePath("/actividades");
  redirect("/actividades");
}

/** Datos de los formatos del Distrito 18D02 (agenda): estándar, hora, lugar y agenda de trabajo. */
export async function saveActivity18d02(formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const id = str(formData, "id");
  if (!id) return;
  const tipo = str(formData, "standard_18d02");
  const valido = TIPOS_ACTIVIDAD_18D02.some((t) => t.valor === tipo);
  const filas = [];
  for (let i = 0; i < MAX_FILAS_AGENDA; i++) {
    const f = {
      tiempo: str(formData, `ag_${i}_tiempo`) || "",
      actividades: str(formData, `ag_${i}_actividades`) || "",
      recursos: str(formData, `ag_${i}_recursos`) || "",
      responsables: str(formData, `ag_${i}_responsables`) || "",
    };
    if (f.tiempo || f.actividades || f.recursos || f.responsables) filas.push(f);
  }
  const hora = str(formData, "start_time");
  const res = db
    .prepare(
      `UPDATE activities SET standard_18d02 = ?, start_time = ?, place = ?, agenda_json = ?, updated_at = datetime('now')
       WHERE id = ? AND institution_id = ?`
    )
    .run(valido ? tipo : null, hora && /^\d{1,2}:\d{2}$/.test(hora) ? hora : null, str(formData, "place"), JSON.stringify(filas), id, institutionId);
  if (res.changes) logAudit({ userId: session.user.id, action: "EDITAR", entityType: "Activity", entityId: id, institutionId });
  revalidatePath(`/actividades/${id}/formatos`);
  redirect(`/actividades/${id}/formatos?guardado=1`);
}
