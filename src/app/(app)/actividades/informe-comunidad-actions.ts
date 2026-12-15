"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { assignNextReportNumber } from "@/lib/reportNumbering";
import { getSignatureDefaults } from "@/lib/caseDocumentDefaults";
import { generateWithFallback, isAiConfigured } from "@/lib/ai";
import { textoDelGuion, MAX_GUION_BYTES } from "@/lib/guionTexto";
import {
  EJES,
  MAX_GUION,
  PROYECTOS,
  actividadDelInforme,
  parseBorrador,
  parseInforme,
  promptInforme,
  totalAsistentes,
  type BorradorIa,
} from "@/lib/informeActividad";

const txt = (fd: FormData, k: string, max = 300) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

function leer(fd: FormData, institucion: string) {
  const informe = parseInforme(txt(fd, "informe_json", 60000), institucion);
  return {
    informe,
    tema: txt(fd, "tema", 400),
    elaboradoNombre: txt(fd, "elaborado_nombre"),
    elaboradoCargo: txt(fd, "elaborado_cargo"),
    aprobadoNombre: txt(fd, "aprobado_nombre"),
    aprobadoCargo: txt(fd, "aprobado_cargo"),
  };
}

function nombreInstitucion(institutionId: string): string {
  return (db.prepare("SELECT name FROM institutions WHERE id = ?").get(institutionId) as { name: string } | undefined)?.name || "";
}

/** Crea el informe con el formato "Actividades – Comunidad educativa" (y su actividad si no la tiene). */
export async function createInformeComunidad(activityId: string | null, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const v = leer(formData, nombreInstitucion(institutionId));
  const sig = getSignatureDefaults(session as never, institutionId);
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" });

  let actId = activityId;
  if (actId) {
    const ok = db.prepare("SELECT id FROM activities WHERE id = ? AND institution_id = ?").get(actId, institutionId);
    if (!ok) throw new Error("Actividad no encontrada.");
  } else {
    // Como el informe "suelto" del otro formato: se registra también la actividad.
    actId = randomUUID();
    const { axis, theme } = actividadDelInforme(v.informe);
    db.prepare(
      `INSERT INTO activities (id, institution_id, title, axis, prevention_theme, description, target_audience, courses, date, responsible_id, participants_count, evidence_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      actId,
      institutionId,
      v.tema || "Actividad con la comunidad educativa",
      axis,
      theme,
      v.informe.contenidos.slice(0, 2000) || null,
      "Comunidad educativa",
      v.informe.cursos.map((c) => c.curso).filter(Boolean).join("; ") || null,
      hoy,
      session.user.id,
      totalAsistentes(v.informe.asistentes) || null,
      null
    );
  }

  const { reportNumber } = assignNextReportNumber({
    institutionId,
    userId: session.user.id,
    userName: session.user.name,
    schoolYearText: sig.schoolYearText,
    reportType: "INFORME_TALLER",
  });
  const id = randomUUID();
  const eje = EJES.find((e) => e.value === v.informe.eje)?.label || "";
  db.prepare(
    `INSERT INTO activity_reports
       (id, institution_id, created_by_id, activity_id, report_number, report_date, school_year_text, tema, activity_name,
        activity_axis, activity_date, participants_count, elaborated_by_name, elaborated_by_role, elaborated_date,
        approved_by_name, approved_by_role, approved_date, report_format, community_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMUNIDAD', ?)`
  ).run(
    id,
    institutionId,
    session.user.id,
    actId,
    reportNumber,
    hoy,
    sig.schoolYearText,
    v.tema || null,
    v.tema || null,
    eje.toUpperCase() || null,
    hoy,
    totalAsistentes(v.informe.asistentes) || null,
    v.elaboradoNombre || null,
    v.elaboradoCargo || null,
    hoy,
    v.aprobadoNombre || null,
    v.aprobadoCargo || null,
    hoy,
    JSON.stringify(v.informe)
  );

  logAudit({ userId: session.user.id, action: "CREAR", entityType: "ActivityReport", entityId: id, institutionId });
  revalidatePath("/actividades");
  redirect(`/actividades/${actId}/informe/${id}/editar?guardado=1#fotos`);
}

export async function updateInformeComunidad(reportId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const existing = db
    .prepare("SELECT activity_id FROM activity_reports WHERE id = ? AND institution_id = ? AND report_format = 'COMUNIDAD'")
    .get(reportId, institutionId) as { activity_id: string | null } | undefined;
  if (!existing) throw new Error("Informe no encontrado.");
  const v = leer(formData, nombreInstitucion(institutionId));
  const eje = EJES.find((e) => e.value === v.informe.eje)?.label || "";
  db.prepare(
    `UPDATE activity_reports
        SET tema = ?, activity_name = ?, activity_axis = ?, participants_count = ?, elaborated_by_name = ?, elaborated_by_role = ?,
            approved_by_name = ?, approved_by_role = ?, community_json = ?, updated_at = datetime('now')
      WHERE id = ? AND institution_id = ?`
  ).run(
    v.tema || null,
    v.tema || null,
    eje.toUpperCase() || null,
    totalAsistentes(v.informe.asistentes) || null,
    v.elaboradoNombre || null,
    v.elaboradoCargo || null,
    v.aprobadoNombre || null,
    v.aprobadoCargo || null,
    JSON.stringify(v.informe),
    reportId,
    institutionId
  );
  logAudit({ userId: session.user.id, action: "EDITAR", entityType: "ActivityReport", entityId: reportId, institutionId });
  revalidatePath("/actividades");
  redirect(`/actividades/${existing.activity_id ?? "sueltos"}/informe/${reportId}/editar?guardado=1`);
}

/**
 * Redacta el desarrollo, los acuerdos, los compromisos y los logros a partir del guion del
 * taller (archivo) y/o de la descripción escrita o dictada. El texto sale seudonimizado.
 */
export async function generarInformeComunidadIa(formData: FormData): Promise<{ borrador?: BorradorIa; error?: string; guion?: number }> {
  await requireRole(["ADMIN", "DECE"]);
  if (!isAiConfigured()) return { error: "La ayuda de IA todavía no está configurada en este sistema." };

  let guion = "";
  const file = formData.get("guion");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_GUION_BYTES) return { error: "El guion supera los 15 MB." };
    const r = await textoDelGuion(file.name, file.type || "", Buffer.from(await file.arrayBuffer()));
    if ("error" in r) return { error: r.error };
    guion = r.texto.trim().slice(0, MAX_GUION);
    if (!guion) return { error: "El archivo del guion no tiene texto que se pueda leer." };
  }
  const descripcion = txt(formData, "descripcion", 8000);
  if (!guion && descripcion.length < 30) {
    return { error: "Sube el guion del taller o describe la actividad (qué se hizo, con quién y cómo) para generar el informe." };
  }
  const proyecto = PROYECTOS.find((p) => p.value === txt(formData, "proyecto"));
  const res = await generateWithFallback({
    prompt: promptInforme({
      tema: txt(formData, "tema", 400),
      proyecto: proyecto?.label || "",
      objetivo: txt(formData, "objetivo", 2000),
      cursos: txt(formData, "cursos", 2000),
      fecha: txt(formData, "fecha", 200),
      guion,
      descripcion,
    }),
    temperature: 0.3,
    maxOutputTokens: 3000,
  });
  if ("error" in res) return { error: res.error };
  const borrador = parseBorrador(res.text);
  if (!borrador) return { error: "La IA no devolvió un informe válido. Intenta de nuevo." };
  return { borrador, guion: guion.length };
}
