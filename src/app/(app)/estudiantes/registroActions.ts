"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { parseRegistro } from "@/lib/registroAcumulativo";
import { buscarDireccion } from "@/lib/croquisMapa";

/** Busca en el mapa la dirección del domicilio (solo se envía la dirección, no el nombre). */
export async function buscarDireccionAction(direccion: string) {
  await requireRole(["ADMIN", "DECE"]);
  const res = await buscarDireccion(typeof direccion === "string" ? direccion : "");
  return res ?? { error: "No se encontró esa dirección en el mapa. Marca el punto a mano o prueba con barrio, cantón y provincia." };
}

/** Destinos permitidos al volver después de guardar (evita redirecciones a otros sitios). */
function destinoSeguro(volver: string | null, studentId: string): string {
  if (volver && /^\/(atencion-diaria|estudiantes)(\/|\?|$)/.test(volver)) return volver;
  return `/estudiantes/${studentId}`;
}

/** Guarda solo el registro acumulativo (página propia, p. ej. desde Atención diaria). */
export async function guardarRegistroAction(studentId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const raw = formData.get("registro_json");
  const registro = parseRegistro(typeof raw === "string" ? raw : null);
  const res = db
    .prepare("UPDATE students SET registro_json = ? WHERE id = ? AND institution_id = ?")
    .run(JSON.stringify(registro), studentId, institutionId);
  if (res.changes === 0) throw new Error("Estudiante no encontrado.");
  logAudit({
    userId: session.user.id,
    action: "EDITAR",
    entityType: "Student",
    entityId: studentId,
    details: "Registro acumulativo general",
    institutionId,
  });
  revalidatePath(`/estudiantes/${studentId}`);
  const volver = formData.get("volver");
  redirect(destinoSeguro(typeof volver === "string" ? volver : null, studentId));
}
