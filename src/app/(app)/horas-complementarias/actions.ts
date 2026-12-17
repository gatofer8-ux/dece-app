"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import {
  MAX_ACCIONES_DIA,
  MAX_ANEXOS_DIA,
  MES_VALIDO,
  diasHabilesDelMes,
  profesionalesDece,
  type DiaHoras,
  type HorasComplementariasRow,
} from "@/lib/formatos18d02HorasComplementarias";
import type { InstitutionRow } from "@/lib/types";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 2000) : null;
};

/** Crea la planificación de un mes (o abre la que ya existe para ese profesional y mes). */
export async function crearHorasComplementarias(formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) redirect("/horas-complementarias");

  const mes = str(formData, "month") || "";
  // Un profesional DECE planifica sus propias horas; ADMIN puede hacerlo por cualquiera del equipo.
  const userId = session.user.role === "ADMIN" ? str(formData, "user_id") : session.user.id;
  if (!MES_VALIDO.test(mes) || !userId) redirect("/horas-complementarias/nueva?error=1");
  const equipo = profesionalesDece(institutionId);
  if (session.user.role === "ADMIN" && !equipo.some((p) => p.id === userId)) redirect("/horas-complementarias/nueva?error=1");

  const existente = db
    .prepare("SELECT id FROM dece_complementary_hours WHERE institution_id = ? AND user_id = ? AND month = ?")
    .get(institutionId, userId, mes) as { id: string } | undefined;
  if (existente) redirect(`/horas-complementarias/${existente.id}?existente=1`);

  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined;
  const nombre = (titulo?: string | null, n?: string | null) => [titulo, n].map((x) => (x || "").trim()).filter(Boolean).join(" ") || null;
  const id = randomUUID();
  db.prepare(
    `INSERT INTO dece_complementary_hours (id, institution_id, user_id, month, default_entry, default_exit, default_complementary, days_json,
       reviewed_by_name, reviewed_by_role, approved_by_name, approved_by_role, received_by_role, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, 'COORDINACIÓN DECE', ?, 'RECTORADO', 'INSPECCIÓN GENERAL', ?)`
  ).run(
    id,
    institutionId,
    userId,
    mes,
    str(formData, "default_entry"),
    str(formData, "default_exit"),
    str(formData, "default_complementary"),
    nombre(ie?.dece_coordinator_title, ie?.dece_coordinator_name),
    nombre(ie?.rector_title, ie?.rector_name),
    session.user.id
  );
  logAudit({ userId: session.user.id, action: "CREAR", entityType: "HorasComplementarias", entityId: id, institutionId, details: mes });
  revalidatePath("/horas-complementarias");
  redirect(`/horas-complementarias/${id}`);
}

/** Guarda los días y las firmas de una planificación (solo su profesional o ADMIN). */
export async function guardarHorasComplementarias(formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const id = str(formData, "id") || "";
  const plan = db
    .prepare("SELECT * FROM dece_complementary_hours WHERE id = ? AND institution_id = ?")
    .get(id, institutionId) as HorasComplementariasRow | undefined;
  if (!plan) redirect("/horas-complementarias");
  if (session.user.role !== "ADMIN" && plan.user_id !== session.user.id) redirect(`/horas-complementarias/${id}`);

  const fechas = diasHabilesDelMes(plan.month);
  const dias: DiaHoras[] = [];
  fechas.forEach((fecha, i) => {
    const p = `d${i}_`;
    if (str(formData, `${p}fecha`) !== fecha) return; // el formulario no corresponde a este mes
    const acciones = [];
    for (let j = 0; j < MAX_ACCIONES_DIA; j++) {
      const a = { funcion: str(formData, `${p}a${j}_funcion`) || "", accion: str(formData, `${p}a${j}_accion`) || "", verificable: str(formData, `${p}a${j}_verificable`) || "" };
      if (a.funcion || a.accion || a.verificable) acciones.push(a);
    }
    const dia: DiaHoras = {
      fecha,
      ingreso: str(formData, `${p}ingreso`) || "",
      salida: str(formData, `${p}salida`) || "",
      complementaria: str(formData, `${p}comp`) || "",
      lugar: str(formData, `${p}lugar`) || "",
      presencial: formData.get(`${p}presencial`) === "1",
      acciones,
      // Cumplimiento (informe de verificables)
      almuerzo: str(formData, `${p}almuerzo`) || "",
      tiempo: (str(formData, `${p}tiempo`) || "").replace(/\D/g, "").slice(0, 4),
      observacion: str(formData, `${p}obs`) || "",
      anexos: Array.from({ length: MAX_ANEXOS_DIA }, (_, j) => str(formData, `${p}anexo${j}`) || "").filter(Boolean),
    };
    const cumplimiento = dia.almuerzo || dia.tiempo || dia.observacion || dia.anexos?.length;
    if (dia.ingreso || dia.salida || dia.complementaria || dia.lugar || dia.presencial || acciones.length || cumplimiento) dias.push(dia);
  });

  db.prepare(
    `UPDATE dece_complementary_hours SET default_entry = ?, default_exit = ?, default_complementary = ?, days_json = ?,
       reviewed_by_name = ?, reviewed_by_role = ?, approved_by_name = ?, approved_by_role = ?, received_by_name = ?, received_by_role = ?,
       updated_at = datetime('now')
     WHERE id = ? AND institution_id = ?`
  ).run(
    str(formData, "default_entry"),
    str(formData, "default_exit"),
    str(formData, "default_complementary"),
    JSON.stringify(dias),
    str(formData, "reviewed_by_name"),
    str(formData, "reviewed_by_role"),
    str(formData, "approved_by_name"),
    str(formData, "approved_by_role"),
    str(formData, "received_by_name"),
    str(formData, "received_by_role"),
    id,
    institutionId
  );
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "HorasComplementarias", entityId: id, institutionId, details: plan.month });
  revalidatePath("/horas-complementarias");
  redirect(`/horas-complementarias/${id}?guardado=1`);
}

/** Elimina una planificación (solo su profesional o ADMIN). */
export async function eliminarHorasComplementarias(formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const id = str(formData, "id") || "";
  const plan = db
    .prepare("SELECT user_id, month FROM dece_complementary_hours WHERE id = ? AND institution_id = ?")
    .get(id, institutionId) as { user_id: string; month: string } | undefined;
  if (!plan) redirect("/horas-complementarias");
  if (session.user.role !== "ADMIN" && plan.user_id !== session.user.id) redirect(`/horas-complementarias/${id}`);
  db.prepare("DELETE FROM dece_complementary_hours WHERE id = ? AND institution_id = ?").run(id, institutionId);
  logAudit({ userId: session.user.id, action: "ELIMINAR", entityType: "HorasComplementarias", entityId: id, institutionId, details: plan.month });
  revalidatePath("/horas-complementarias");
  redirect("/horas-complementarias");
}
