"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import {
  DEFAULT_STRUCTURE,
  MAX_TEMPLATE_BYTES,
  defaultLetterhead,
  parseLetterhead,
  parseStructure,
} from "@/lib/entrevistaPreguntas";
import { validateTemplate } from "@/lib/entrevistaPreguntasDocx";
import {
  removeInterviewTemplate,
  saveInterviewFormat,
  saveInterviewTemplate,
} from "@/lib/entrevistaPreguntasFormat";
import { db } from "@/lib/db";
import { validateFichaTemplate } from "@/lib/studentFichaTemplate";
import { getFichaTemplateName, removeFichaTemplate, saveFichaTemplate, setFichaModel } from "@/lib/studentFichaTemplateStore";
import { setSeguimientoFormat } from "@/lib/seguimientoInstitucional";
import { setDerivacionInstitucionalActiva } from "@/lib/derivacionInstitucional";
import { setInformeCasoActivo } from "@/lib/informeCasoTutor";
import { setPlanAtencionInstitucionalActivo } from "@/lib/planAtencionInstitucional";
import { setPlanRestitucionInstitucionalActivo } from "@/lib/planRestitucionInstitucional";

export interface FormatState {
  error: string | null;
  ok?: string | null;
}

const PATH = "/institucion/formatos";

export async function saveInterviewFormatAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const inst = db.prepare("SELECT name FROM institutions WHERE id = ?").get(institutionId) as { name: string } | undefined;
  const structureRaw = formData.get("structure_json");
  const letterheadRaw = formData.get("letterhead_json");
  if (typeof structureRaw !== "string" || typeof letterheadRaw !== "string") {
    return { error: "No se recibieron los datos del formato." };
  }

  const structure = parseStructure(structureRaw);
  const letterhead = parseLetterhead(letterheadRaw, inst?.name || "");
  if (!structure.sections.some((s) => s.visible && s.questions.some((q) => q.visible))) {
    return { error: "Debe quedar al menos una pregunta visible en la entrevista." };
  }

  saveInterviewFormat(institutionId, session.user.id, letterhead, structure);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: "ENTREVISTA_PREGUNTAS formato", institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Formato guardado. Se aplicará a los documentos que se exporten desde ahora." };
}

export async function resetInterviewFormatAction(): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const inst = db.prepare("SELECT name FROM institutions WHERE id = ?").get(institutionId) as { name: string } | undefined;
  saveInterviewFormat(institutionId, session.user.id, defaultLetterhead(inst?.name || ""), structuredClone(DEFAULT_STRUCTURE));
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: "ENTREVISTA_PREGUNTAS restablecido", institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Se restableció el formato estándar." };
}

export async function uploadInterviewTemplateAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const file = formData.get("template");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecciona un archivo .docx." };
  if (!file.name.toLowerCase().endsWith(".docx")) return { error: "La plantilla debe ser un archivo Word (.docx)." };
  if (file.size > MAX_TEMPLATE_BYTES) return { error: "La plantilla pesa más de 2 MB. Reduce el tamaño de las imágenes." };

  const buffer = Buffer.from(await file.arrayBuffer());
  const problem = validateTemplate(buffer);
  if (problem) return { error: problem };

  const safeName = file.name.replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]/g, "_").slice(0, 120);
  saveInterviewTemplate(institutionId, session.user.id, safeName, buffer);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Plantilla propia: ${safeName}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Plantilla subida. Las entrevistas se exportarán con tu formato." };
}

export async function removeInterviewTemplateAction(): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  removeInterviewTemplate(institutionId, session.user.id);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: "Plantilla propia eliminada", institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Plantilla eliminada. Se usará el formato del sistema." };
}

// ---- Ficha del estudiante: formato propio de la institución
export async function uploadFichaTemplateAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const file = formData.get("template");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecciona un archivo .docx." };
  if (!file.name.toLowerCase().endsWith(".docx")) return { error: "El formato debe ser un archivo Word (.docx)." };
  if (file.size > MAX_TEMPLATE_BYTES) return { error: "El archivo pesa más de 2 MB. Reduce el tamaño de las imágenes." };

  const buffer = Buffer.from(await file.arrayBuffer());
  const problem = validateFichaTemplate(buffer);
  if (problem) return { error: problem };

  const safeName = file.name.replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]/g, "_").slice(0, 120);
  saveFichaTemplate(institutionId, session.user.id, safeName, buffer);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Ficha del estudiante, formato propio: ${safeName}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Formato subido. Las fichas de los estudiantes se descargarán en Word con este formato." };
}

export async function removeFichaTemplateAction(): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  removeFichaTemplate(institutionId);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: "Ficha del estudiante: formato propio eliminado", institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Formato propio eliminado. Se usará la ficha del sistema." };
}

export async function setFichaModelAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const model = formData.get("modelo");
  if (model !== "SISTEMA" && model !== "REGISTRO_ACUMULATIVO" && model !== "PLANTILLA") return { error: "Elige un formato." };
  if (model === "PLANTILLA" && !getFichaTemplateName(institutionId)) return { error: "Primero sube tu plantilla Word." };
  if (model === "PLANTILLA") {
    // Con plantilla subida, quitar la elección explícita hace que la plantilla mande.
    db.prepare("UPDATE institution_document_formats SET structure_json = NULL WHERE institution_id = ? AND doc_type = 'FICHA_ESTUDIANTIL'").run(institutionId);
  } else {
    setFichaModel(institutionId, session.user.id, model);
  }
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Ficha del estudiante: formato ${model}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Formato de la ficha guardado." };
}

export async function setSeguimientoFormatAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const modelo = formData.get("modelo");
  if (modelo !== "SISTEMA" && modelo !== "INSTITUCIONAL") return { error: "Elige un formato." };
  const lema = String(formData.get("lema") || "").trim().slice(0, 200);
  setSeguimientoFormat(institutionId, session.user.id, { modelo, lema });
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Ficha de seguimiento: formato ${modelo}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: "Formato de la ficha de seguimiento guardado." };
}

export async function setInformeCasoActivoAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const activo = formData.get("activo") === "on";
  setInformeCasoActivo(institutionId, session.user.id, activo);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Informe de caso al docente tutor: ${activo ? "activado" : "desactivado"}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: activo ? "Informe de caso al docente tutor activado." : "Informe de caso al docente tutor desactivado." };
}

export async function setDerivacionInstitucionalAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const activo = formData.get("activo") === "on";
  setDerivacionInstitucionalActiva(institutionId, session.user.id, activo);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Ficha de derivación institucional: ${activo ? "activada" : "desactivada"}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: activo ? "Ficha de derivación de la institución activada." : "Se usará la ficha de derivación general." };
}

export async function setPlanRestitucionInstitucionalAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const activo = formData.get("activo") === "on";
  setPlanRestitucionInstitucionalActivo(institutionId, session.user.id, activo);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Plan de restitución institucional: ${activo ? "activado" : "desactivado"}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: activo ? "Plan de acompañamiento de la institución activado." : "Se usará el plan de acompañamiento general." };
}

export async function setPlanAtencionInstitucionalAction(_prev: FormatState, formData: FormData): Promise<FormatState> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const activo = formData.get("activo") === "on";
  setPlanAtencionInstitucionalActivo(institutionId, session.user.id, activo);
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "InstitutionDocumentFormat", entityId: institutionId, details: `Plan de atención institucional: ${activo ? "activado" : "desactivado"}`, institutionId });
  revalidatePath(PATH);
  return { error: null, ok: activo ? "Plan de atención de la institución activado." : "Se usará el plan de atención general." };
}
