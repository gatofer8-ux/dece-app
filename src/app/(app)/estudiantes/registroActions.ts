"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { parseRegistro } from "@/lib/registroAcumulativo";
import { buscarLugares, nombreDelPunto, sugerirLugares, type Lugar, type ResultadoBusqueda } from "@/lib/croquisLugares";

// Mapa del croquis: solo se envía la dirección escrita o el punto, nunca el nombre del estudiante.

/** Busca la dirección del domicilio y devuelve varios lugares para elegir. */
export async function buscarLugaresAction(direccion: string): Promise<ResultadoBusqueda> {
  await requireRole(["ADMIN", "DECE"]);
  return buscarLugares(typeof direccion === "string" ? direccion : "");
}

/** Sugerencias mientras se escribe la dirección. */
export async function sugerirLugaresAction(texto: string): Promise<Lugar[]> {
  await requireRole(["ADMIN", "DECE"]);
  return sugerirLugares(typeof texto === "string" ? texto : "");
}

/** Calle y barrio del punto marcado en el mapa. */
export async function nombreDelPuntoAction(lat: number, lng: number): Promise<string | null> {
  await requireRole(["ADMIN", "DECE"]);
  return nombreDelPunto(Number(lat), Number(lng));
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
