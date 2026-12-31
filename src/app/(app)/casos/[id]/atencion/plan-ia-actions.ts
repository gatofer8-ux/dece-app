"use server";

import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { requireOwnedCase } from "@/lib/scopedDb";
import { logger } from "@/lib/logger";
import { draftCarePlanActions, isAiConfigured } from "@/lib/ai";
import { buildCaseContext, caseEntities, RISK_TYPE_LABELS } from "@/lib/caseContext";
import { pseudonymize } from "@/lib/aiPrivacy";
import { lineaGeneroEstudiante } from "@/lib/generoEstudiante";
import { cargaPorProfesional, consentimientoDelCaso, finDelAnioLectivo, hitosDelExpediente } from "@/lib/planIaExpediente";
import { INTERVENTION_TYPE_OPTIONS, type CarePlanAction } from "@/lib/carePlan";
import { conAccionesArt21 } from "@/lib/articulo21";
import { leerAccionesPlan, mesAnio, rangoMeses, textoHitos, AVISO_CONSENTIMIENTO } from "@/lib/carePlanAcciones";
import type { CaseFileRow, StudentRow } from "@/lib/types";

export async function generarAccionesPlanAtencion(params: {
  caseId: string;
  diagnostico: string;
  tiposIntervencion: string[];
  fechaPlan: string;
}): Promise<{ acciones?: CarePlanAction[]; aviso?: string; error?: string }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!isAiConfigured()) return { error: "La ayuda de IA todavía no está configurada en este sistema." };
  try {
    requireOwnedCase(params.caseId, institutionId);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Caso no encontrado." };
  }
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ?").get(params.caseId) as CaseFileRow;
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow | undefined;
  const entidades = caseEntities(caseFile, student);

  const fechaPlan = /^\d{4}-\d{2}-\d{2}$/.test(params.fechaPlan) ? params.fechaPlan : new Date().toISOString().slice(0, 10);
  const fin = await finDelAnioLectivo(institutionId, fechaPlan);
  const consentimiento = consentimientoDelCaso(params.caseId);
  const hitos = hitosDelExpediente(params.caseId, caseFile, consentimiento);
  const tipos = params.tiposIntervencion.map((v) => INTERVENTION_TYPE_OPTIONS.find((o) => o.value === v)?.label || v);
  const inicio = hitos.map((h) => h.fecha).sort()[0] || fechaPlan;

  const res = await draftCarePlanActions({
    diagnostico: pseudonymize(params.diagnostico || "", entidades),
    tiposIntervencion: tipos,
    contextoCaso: `${RISK_TYPE_LABELS[caseFile.risk_type] ? `Problemática registrada: ${RISK_TYPE_LABELS[caseFile.risk_type]}\n` : ""}${buildCaseContext(params.caseId, institutionId)}`,
    hitos: pseudonymize(textoHitos(hitos), entidades),
    mesPlan: mesAnio(fechaPlan),
    rangoAnio: rangoMeses(inicio < fechaPlan ? inicio : fechaPlan, fin),
    lineaGenero: lineaGeneroEstudiante(student?.gender),
    cargaPorProfesional: cargaPorProfesional(institutionId),
    consentimiento: consentimiento.decision,
  });
  if ("error" in res) {
    logger.warn("plan-atencion-ia", "la IA no respondió");
    return { error: `La IA no respondió (${res.error}). Puede escribir las acciones manualmente.` };
  }
  const acciones = leerAccionesPlan(res.text, {
    numerosValidos: hitos.map((h) => h.numero).filter((n): n is string => !!n),
    profesionalPorDefecto: "Profesional DECE",
    tiempoPorDefecto: rangoMeses(fechaPlan, fin),
    sinAutorizacion: consentimiento.decision === "NO_AUTORIZO",
  });
  if (acciones.length === 0) return { error: "La IA no devolvió acciones válidas. Intente de nuevo." };
  const finales =
    consentimiento.decision === "NO_AUTORIZO" ? conAccionesArt21(acciones, rangoMeses(fechaPlan, fin), mesAnio(fechaPlan)) : acciones;
  return { acciones: finales, aviso: AVISO_CONSENTIMIENTO[consentimiento.decision] };
}
