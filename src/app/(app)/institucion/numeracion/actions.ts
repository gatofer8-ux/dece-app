"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { normalizeSchoolYearCode } from "@/lib/reportNumberingShared";
import { filasMatriz, getMatrizConfig, limpiarEnlace, marcarRegistradas, setMatrizConfig, textoFila } from "@/lib/matrizNumeracion";

export type MatrizActionState = { error: string | null; savedMessage?: string };

/** Código del año lectivo activo de la institución (p. ej. «2026/2027»). */
export async function anioActivoMatriz(institutionId: string): Promise<string> {
  const activo = db.prepare("SELECT name FROM school_years WHERE institution_id = ? AND is_active = 1").get(institutionId) as
    | { name: string }
    | undefined;
  return normalizeSchoolYearCode(activo?.name);
}

export async function guardarMatrizConfigAction(_prev: MatrizActionState, formData: FormData): Promise<MatrizActionState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const enlaceCrudo = String(formData.get("enlace") || "").trim();
  const enlace = limpiarEnlace(enlaceCrudo);
  if (enlaceCrudo && !enlace) return { error: "El enlace de la matriz debe ser una dirección https:// válida." };
  const activa = formData.get("activa") === "on";
  setMatrizConfig(institutionId, session.user.id, { activa, enlace });
  logAudit({
    userId: session.user.id,
    action: "EDITAR",
    entityType: "Institution",
    entityId: institutionId,
    details: `Matriz de numeración externa: ${activa ? "activada" : "desactivada"}`,
    institutionId,
  });
  revalidatePath("/institucion/numeracion");
  return { error: null, savedMessage: activa ? "Matriz de numeración activada." : "Matriz de numeración desactivada." };
}

export async function marcarFilasMatrizAction(ids: string[], registrada: boolean): Promise<{ error: string | null; n: number }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const limpios = (Array.isArray(ids) ? ids : []).filter((x) => typeof x === "string" && x.length <= 64).slice(0, 500);
  const n = marcarRegistradas(institutionId, session.user.id, limpios, registrada);
  revalidatePath("/institucion/numeracion");
  return { error: null, n };
}

export interface PendienteMatriz {
  id: string;
  codigo: string;
  detalle: string;
  texto: string;
}

/** Números que el profesional emitió en el año activo y aún no marcó como anotados en la matriz. */
export async function pendientesMatrizAction(): Promise<{ activa: boolean; enlace: string; total: number; filas: PendienteMatriz[] }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  if (session.user.is_demo_mode) return { activa: false, enlace: "", total: 0, filas: [] };
  const institutionId = requireInstitutionId(session);
  const config = getMatrizConfig(institutionId);
  if (!config.activa) return { activa: false, enlace: "", total: 0, filas: [] };
  const filas = filasMatriz(institutionId, {
    anio: await anioActivoMatriz(institutionId),
    profesionalId: session.user.id,
    soloPendientes: true,
  });
  return {
    activa: true,
    enlace: config.enlace,
    total: filas.length,
    filas: filas.slice(0, 5).map((f) => ({
      id: f.id,
      codigo: f.codigo,
      detalle: [f.fecha, f.esActividad ? f.nombres : f.asunto].filter(Boolean).join(" · "),
      texto: textoFila(f),
    })),
  };
}
