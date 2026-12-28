"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import {
  obtenerMatriz,
  sincronizarDesdeExpedientes,
  bloquearMatriz,
  validarFila,
  crearFila,
  actualizarFila,
  eliminarFila,
  bloquearFila,
  obtenerFila,
  crearAcceso,
  cambiarAcceso,
  eliminarAcceso,
  restaurarExcluidas,
} from "@/lib/matrizCasosAtendidosDb";

const RUTA = "/reportes/matriz-casos";
export type Resultado = { ok?: string; error?: string };

async function contexto(matrixId: string) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const m = obtenerMatriz(matrixId, institutionId);
  if (!m) throw new Error("Matriz no encontrada.");
  return { session, institutionId, m };
}

const datosDe = (fd: FormData) => ({
  student_name: String(fd.get("student_name") || ""),
  course: String(fd.get("course") || ""),
  parallel: String(fd.get("parallel") || ""),
  jornada: String(fd.get("jornada") || ""),
  caso: String(fd.get("caso") || ""),
  detalle: String(fd.get("detalle") || ""),
  observacion: String(fd.get("observacion") || ""),
  profesional: String(fd.get("profesional") || ""),
});

export async function sincronizarMatriz(matrixId: string): Promise<Resultado> {
  try {
    const { session, institutionId, m } = await contexto(matrixId);
    if (m.locked) return { error: "La matriz está bloqueada: desbloquéela para actualizarla." };
    const r = sincronizarDesdeExpedientes(m);
    logAudit({ userId: session.user.id, action: "ACTUALIZAR", entityType: "VulnerabilityMatrix", entityId: m.id, details: JSON.stringify(r), institutionId });
    revalidatePath(RUTA);
    return { ok: `Actualizada desde los expedientes: ${r.agregadas} nueva(s), ${r.actualizadas} actualizada(s), ${r.bloqueadas} bloqueada(s) sin cambios, ${r.quitadas} quitada(s).` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo actualizar la matriz." };
  }
}

export async function cambiarBloqueoMatriz(matrixId: string, bloquear: boolean): Promise<Resultado> {
  try {
    const { session, institutionId, m } = await contexto(matrixId);
    bloquearMatriz(m.id, institutionId, bloquear);
    logAudit({ userId: session.user.id, action: bloquear ? "BLOQUEAR" : "DESBLOQUEAR", entityType: "VulnerabilityMatrix", entityId: m.id, institutionId });
    revalidatePath(RUTA);
    return { ok: bloquear ? "Matriz bloqueada: ya no se edita ni se sincroniza." : "Matriz desbloqueada." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo cambiar el bloqueo." };
  }
}

export async function guardarFila(matrixId: string, filaId: string | null, _prev: Resultado, fd: FormData): Promise<Resultado> {
  try {
    const { session, institutionId, m } = await contexto(matrixId);
    if (m.locked) return { error: "La matriz está bloqueada." };
    const v = validarFila(datosDe(fd));
    if (!v.datos) return { error: v.error };
    if (filaId) {
      const f = obtenerFila(filaId, institutionId);
      if (!f || f.matrix_id !== m.id) return { error: "Fila no encontrada." };
      if (f.locked) return { error: "La fila está bloqueada: desbloquéela para editarla." };
      actualizarFila(filaId, institutionId, v.datos);
    } else {
      crearFila(m, v.datos, { source: "MANUAL" });
    }
    logAudit({ userId: session.user.id, action: filaId ? "ACTUALIZAR" : "CREAR", entityType: "VulnerabilityMatrixRow", entityId: filaId || m.id, institutionId });
    revalidatePath(RUTA);
    return { ok: filaId ? "Fila actualizada." : "Fila agregada." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar la fila." };
  }
}

export async function quitarFila(matrixId: string, filaId: string): Promise<Resultado> {
  try {
    const { session, institutionId, m } = await contexto(matrixId);
    if (m.locked) return { error: "La matriz está bloqueada." };
    const f = obtenerFila(filaId, institutionId);
    if (!f || f.matrix_id !== m.id) return { error: "Fila no encontrada." };
    if (f.locked) return { error: "La fila está bloqueada." };
    eliminarFila(filaId, institutionId);
    logAudit({ userId: session.user.id, action: "ELIMINAR", entityType: "VulnerabilityMatrixRow", entityId: filaId, institutionId });
    revalidatePath(RUTA);
    return { ok: f.source === "SADEX" ? "Caso quitado de la matriz (no reaparecerá al actualizar; puede restaurarlo)." : "Fila quitada de la matriz." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo quitar la fila." };
  }
}

export async function restaurarQuitadas(matrixId: string): Promise<Resultado> {
  try {
    const { session, institutionId, m } = await contexto(matrixId);
    if (m.locked) return { error: "La matriz está bloqueada." };
    const n = restaurarExcluidas(m.id, institutionId);
    logAudit({ userId: session.user.id, action: "RESTAURAR", entityType: "VulnerabilityMatrix", entityId: m.id, details: String(n), institutionId });
    revalidatePath(RUTA);
    return { ok: `${n} caso(s) devuelto(s) a la matriz.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo restaurar." };
  }
}

export async function cambiarBloqueoFila(matrixId: string, filaId: string, bloquear: boolean): Promise<Resultado> {
  try {
    const { institutionId, m } = await contexto(matrixId);
    const f = obtenerFila(filaId, institutionId);
    if (!f || f.matrix_id !== m.id) return { error: "Fila no encontrada." };
    bloquearFila(filaId, institutionId, bloquear);
    revalidatePath(RUTA);
    return { ok: bloquear ? "Fila bloqueada." : "Fila desbloqueada." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo cambiar el bloqueo." };
  }
}

export async function crearEnlace(matrixId: string, _prev: Resultado, fd: FormData): Promise<Resultado> {
  try {
    const { session, institutionId, m } = await contexto(matrixId);
    const profesional = String(fd.get("professional_name") || "").trim();
    const vence = String(fd.get("expires_at") || "").trim();
    if (!profesional) return { error: "Escriba el nombre del profesional del DECE." };
    if (vence && !/^\d{4}-\d{2}-\d{2}$/.test(vence)) return { error: "Fecha de vencimiento no válida." };
    const a = crearAcceso(m, profesional, vence || null, session.user.id);
    logAudit({ userId: session.user.id, action: "CREAR", entityType: "VulnerabilityMatrixAccess", entityId: a.id, details: a.professional_name, institutionId });
    revalidatePath(RUTA);
    return { ok: `Enlace creado para ${a.professional_name}.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo crear el enlace." };
  }
}

export async function cambiarEnlace(matrixId: string, accesoId: string, activo: boolean): Promise<Resultado> {
  try {
    const { session, institutionId } = await contexto(matrixId);
    cambiarAcceso(accesoId, institutionId, activo);
    logAudit({ userId: session.user.id, action: activo ? "ACTIVAR" : "DESACTIVAR", entityType: "VulnerabilityMatrixAccess", entityId: accesoId, institutionId });
    revalidatePath(RUTA);
    return { ok: activo ? "Enlace activado." : "Enlace desactivado: ya no da acceso a la matriz." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo cambiar el enlace." };
  }
}

export async function borrarEnlace(matrixId: string, accesoId: string): Promise<Resultado> {
  try {
    const { session, institutionId } = await contexto(matrixId);
    eliminarAcceso(accesoId, institutionId);
    logAudit({ userId: session.user.id, action: "ELIMINAR", entityType: "VulnerabilityMatrixAccess", entityId: accesoId, institutionId });
    revalidatePath(RUTA);
    return { ok: "Enlace eliminado. Las filas que registró ese profesional se conservan." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo eliminar el enlace." };
  }
}
