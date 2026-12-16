"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { MAX_FILAS_CRONOGRAMA, type FilaCronograma } from "@/lib/formatos18d02Proyectos";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

/** Crea o actualiza un «Proyecto por cada eje» (E.D1.C1.DE1., Distrito 18D02). */
export async function saveProyectoEje(formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) redirect("/proyectos-eje");

  const axis = str(formData, "axis");
  const title = str(formData, "title");
  const idPrevio = str(formData, "id");
  if (!axis || !title) redirect(idPrevio ? `/proyectos-eje/${idPrevio}?error=1` : "/proyectos-eje/nuevo?error=1");

  const cronograma: FilaCronograma[] = [];
  for (let i = 0; i < MAX_FILAS_CRONOGRAMA; i++) {
    const f = {
      actividad: str(formData, `cr_${i}_actividad`) || "",
      recursos: str(formData, `cr_${i}_recursos`) || "",
      responsables: str(formData, `cr_${i}_responsables`) || "",
      tiempo: str(formData, `cr_${i}_tiempo`) || "",
      indicador: str(formData, `cr_${i}_indicador`) || "",
    };
    if (Object.values(f).some(Boolean)) cronograma.push(f);
  }

  const campos = {
    school_year_text: str(formData, "school_year_text"),
    axis,
    title,
    topic: str(formData, "topic"),
    diagnosis: str(formData, "diagnosis"),
    delimitation: str(formData, "delimitation"),
    objective_general: str(formData, "objective_general"),
    objectives_specific: str(formData, "objectives_specific"),
    planning: str(formData, "planning"),
    schedule_json: JSON.stringify(cronograma),
    expected_results: str(formData, "expected_results"),
    elaborated_by_name: str(formData, "elaborated_by_name"),
    elaborated_by_role: str(formData, "elaborated_by_role"),
    approved_by_name: str(formData, "approved_by_name"),
    approved_by_role: str(formData, "approved_by_role"),
  };

  let id = idPrevio;
  if (id) {
    const res = db
      .prepare(
        `UPDATE dece_projects SET school_year_text = @school_year_text, axis = @axis, title = @title, topic = @topic,
           diagnosis = @diagnosis, delimitation = @delimitation, objective_general = @objective_general,
           objectives_specific = @objectives_specific, planning = @planning, schedule_json = @schedule_json,
           expected_results = @expected_results, elaborated_by_name = @elaborated_by_name, elaborated_by_role = @elaborated_by_role,
           approved_by_name = @approved_by_name, approved_by_role = @approved_by_role, updated_at = datetime('now')
         WHERE id = @id AND institution_id = @institution_id`
      )
      .run({ ...campos, id, institution_id: institutionId });
    if (!res.changes) redirect("/proyectos-eje");
    logAudit({ userId: session.user.id, action: "EDITAR", entityType: "DeceProject", entityId: id, institutionId });
  } else {
    id = randomUUID();
    db.prepare(
      `INSERT INTO dece_projects (id, institution_id, school_year_text, axis, title, topic, diagnosis, delimitation, objective_general,
         objectives_specific, planning, schedule_json, expected_results, elaborated_by_name, elaborated_by_role, approved_by_name,
         approved_by_role, created_by)
       VALUES (@id, @institution_id, @school_year_text, @axis, @title, @topic, @diagnosis, @delimitation, @objective_general,
         @objectives_specific, @planning, @schedule_json, @expected_results, @elaborated_by_name, @elaborated_by_role, @approved_by_name,
         @approved_by_role, @created_by)`
    ).run({ ...campos, id, institution_id: institutionId, created_by: session.user.id });
    logAudit({ userId: session.user.id, action: "CREAR", entityType: "DeceProject", entityId: id, institutionId });
  }
  revalidatePath("/proyectos-eje");
  redirect(`/proyectos-eje/${id}?guardado=1`);
}
