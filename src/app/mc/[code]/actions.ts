"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { accesoPorCodigo, validarFila, crearFila, actualizarFila, eliminarFila, obtenerFila } from "@/lib/matrizCasosAtendidosDb";

export type Resultado = { ok?: string; error?: string };

const NO_DISPONIBLE = "El enlace no es válido, venció o fue desactivado. Consulte con el DECE de su institución.";

/** Un profesional con enlace solo agrega y edita sus propias filas; el profesional es siempre él. */
export async function guardarFilaExterna(code: string, filaId: string | null, _prev: Resultado, fd: FormData): Promise<Resultado> {
  const a = accesoPorCodigo(code, true);
  if (!a) return { error: NO_DISPONIBLE };
  if (a.matriz.locked) return { error: "La matriz está bloqueada por el DECE: no se puede editar." };
  const v = validarFila({
    student_name: String(fd.get("student_name") || ""),
    course: String(fd.get("course") || ""),
    parallel: String(fd.get("parallel") || ""),
    jornada: String(fd.get("jornada") || ""),
    caso: String(fd.get("caso") || ""),
    detalle: String(fd.get("detalle") || ""),
    observacion: String(fd.get("observacion") || ""),
    profesional: a.acceso.professional_name,
  });
  if (!v.datos) return { error: v.error };
  try {
    if (filaId) {
      const f = obtenerFila(filaId, a.matriz.institution_id);
      if (!f || f.matrix_id !== a.matriz.id || f.access_id !== a.acceso.id) return { error: "Solo puede editar los casos que usted registró." };
      if (f.locked) return { error: "Este caso fue bloqueado por el DECE." };
      actualizarFila(filaId, a.matriz.institution_id, v.datos);
    } else {
      crearFila(a.matriz, v.datos, { source: "EXTERNO", accessId: a.acceso.id });
    }
    logAudit({ userId: null, action: filaId ? "EDITAR" : "CREAR", entityType: "VulnerabilityMatrixRow", entityId: filaId || a.matriz.id, details: `Enlace de ${a.acceso.professional_name}`, institutionId: a.matriz.institution_id });
  } catch {
    return { error: "No se pudo guardar. Intente de nuevo." };
  }
  revalidatePath(`/mc/${a.acceso.access_code}`);
  return { ok: filaId ? "Caso actualizado." : "Caso agregado a la matriz." };
}

export async function quitarFilaExterna(code: string, filaId: string): Promise<Resultado> {
  const a = accesoPorCodigo(code, true);
  if (!a) return { error: NO_DISPONIBLE };
  if (a.matriz.locked) return { error: "La matriz está bloqueada por el DECE." };
  const f = obtenerFila(filaId, a.matriz.institution_id);
  if (!f || f.matrix_id !== a.matriz.id || f.access_id !== a.acceso.id) return { error: "Solo puede quitar los casos que usted registró." };
  if (f.locked || !eliminarFila(filaId, a.matriz.institution_id)) return { error: "Este caso fue bloqueado por el DECE." };
  logAudit({ userId: null, action: "ELIMINAR", entityType: "VulnerabilityMatrixRow", entityId: filaId, details: `Enlace de ${a.acceso.professional_name}`, institutionId: a.matriz.institution_id });
  revalidatePath(`/mc/${a.acceso.access_code}`);
  return { ok: "Caso quitado de la matriz." };
}
