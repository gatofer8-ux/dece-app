"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { saveAttachmentBuffer, MAX_ATTACHMENT_SIZE } from "@/lib/uploads";
import { extractEvidenceText } from "@/lib/evidence/extractText";
import { generateWithFallback, isAiConfigured } from "@/lib/ai";
import {
  leerPlantillaXlsx,
  revisarFila,
  marcarDuplicadas,
  guardarActividades,
  promptActividadDesdeDocumento,
  leerRespuestaActividad,
  actividadPorEtiquetas,
  MAX_FILAS,
  type FilaRevisada,
  type FilaActividad,
  type OrigenCarga,
} from "@/lib/actividadesImportacion";

export type ResultadoLectura =
  | { ok: true; filas: FilaRevisada[]; avisos: string[] }
  | { ok: false; error: string };

const MIME_POR_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

function mimeDe(file: File): string {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return MIME_POR_EXTENSION[ext] || file.type || "";
}

async function archivo(formData: FormData, campo: string): Promise<File | null> {
  const f = formData.get(campo);
  return f instanceof File && f.size > 0 ? f : null;
}

/** Lee la plantilla Excel y devuelve las filas revisadas (no guarda nada). */
export async function leerExcelActividadesAction(formData: FormData): Promise<ResultadoLectura> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const f = await archivo(formData, "archivo");
  if (!f) return { ok: false, error: "Seleccione el archivo Excel." };
  if (!/\.xlsx$/i.test(f.name)) return { ok: false, error: "El archivo debe ser Excel (.xlsx)." };
  if (f.size > MAX_ATTACHMENT_SIZE) return { ok: false, error: "El archivo supera los 15 MB." };
  const r = await leerPlantillaXlsx(Buffer.from(await f.arrayBuffer()));
  if ("error" in r) return { ok: false, error: r.error };
  return { ok: true, filas: marcarDuplicadas(institutionId, r.filas), avisos: r.avisos };
}

/** Lee el informe de una actividad (Word, PDF o foto) y propone los datos para revisarlos. */
export async function leerDocumentoActividadAction(formData: FormData): Promise<ResultadoLectura> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const f = await archivo(formData, "archivo");
  if (!f) return { ok: false, error: "Seleccione el informe de la actividad." };
  if (f.size > MAX_ATTACHMENT_SIZE) return { ok: false, error: "El archivo supera los 15 MB." };
  const mime = mimeDe(f);
  if (!Object.values(MIME_POR_EXTENSION).includes(mime)) {
    return { ok: false, error: "Use un informe en Word (.docx), PDF o una foto (JPG/PNG)." };
  }
  const extraido = await extractEvidenceText(Buffer.from(await f.arrayBuffer()), mime, f.name);
  const texto = extraido.text.trim();
  if (!texto) {
    return { ok: false, error: extraido.warning || "No se pudo leer texto del documento. Puede cargar la actividad con la plantilla Excel." };
  }

  const avisos: string[] = [];
  let datos: Partial<Record<keyof FilaActividad, unknown>> | null = null;
  if (isAiConfigured()) {
    const r = await generateWithFallback({ prompt: promptActividadDesdeDocumento(texto), temperature: 0.1, maxOutputTokens: 1500 });
    if ("text" in r) datos = leerRespuestaActividad(r.text);
    if (!datos) avisos.push("La IA no pudo interpretar el documento: se completó lo que se reconoció por etiquetas.");
  } else {
    avisos.push("La ayuda de IA no está configurada: se completó lo que se reconoció por etiquetas.");
  }
  if (!datos) datos = actividadPorEtiquetas(texto);
  if (!datos.evidencias) datos.evidencias = `Informe de la actividad (${f.name})`;
  if (extraido.method === "OCR_LOCAL") avisos.push("El texto se obtuvo por reconocimiento de imagen (OCR): revise cada dato.");
  avisos.push("Revise y corrija los datos antes de guardar: se tomaron del documento.");
  return { ok: true, filas: marcarDuplicadas(institutionId, [revisarFila(datos, 0)]), avisos };
}

/**
 * Guarda las filas revisadas por el profesional. Vuelve a validarlas en el servidor (no confía en la
 * vista previa) y, si vienen de un documento, lo guarda como respaldo de la actividad.
 */
export async function guardarActividadesCargadasAction(
  formData: FormData
): Promise<{ ok: true; guardadas: number; omitidas: number } | { ok: false; error: string }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const origen: OrigenCarga = formData.get("origen") === "DOCUMENTO" ? "DOCUMENTO" : "EXCEL";
  let crudas: unknown;
  try {
    crudas = JSON.parse(String(formData.get("filas") || "[]"));
  } catch {
    return { ok: false, error: "No se pudieron leer las filas. Vuelva a cargar el archivo." };
  }
  if (!Array.isArray(crudas) || crudas.length === 0) return { ok: false, error: "No hay actividades para guardar." };
  if (crudas.length > MAX_FILAS) return { ok: false, error: `Máximo ${MAX_FILAS} actividades por carga.` };

  const filas = marcarDuplicadas(
    institutionId,
    crudas.map((c, i) => revisarFila((c || {}) as Partial<Record<keyof FilaActividad, unknown>>, Number((c as FilaRevisada)?.filaOrigen) || i + 2))
  );
  if (!filas.some((f) => f.errores.length === 0 && !f.duplicada)) {
    return { ok: false, error: "Ninguna actividad está lista para guardarse: corrija los errores marcados." };
  }

  let adjuntoId: string | null = null;
  const doc = origen === "DOCUMENTO" ? await archivo(formData, "archivo") : null;
  if (doc && doc.size <= MAX_ATTACHMENT_SIZE && mimeDe(doc)) {
    const { relativePath, size } = saveAttachmentBuffer(Buffer.from(await doc.arrayBuffer()), doc.name, "actividades");
    adjuntoId = randomUUID();
    db.prepare(
      "INSERT INTO attachments (id, institution_id, filename, path, mime_type, size, uploaded_by_id) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(adjuntoId, institutionId, doc.name, relativePath, mimeDe(doc), size, session.user.id);
  }

  const { ids, omitidas } = guardarActividades({ institutionId, userId: session.user.id, filas, origen, evidenciaAdjuntoId: adjuntoId });
  for (const id of ids) {
    logAudit({ userId: session.user.id, action: "CREAR", entityType: "Activity", entityId: id, institutionId, details: `Carga ${origen === "EXCEL" ? "desde Excel" : "desde documento"}` });
  }
  revalidatePath("/actividades");
  revalidatePath("/reportes");
  return { ok: true, guardadas: ids.length, omitidas };
}
