import { db } from "@/lib/db";
import { getSignatureDefaults } from "@/lib/caseDocumentDefaults";
import { previewNextReportNumber } from "@/lib/reportNumbering";
import { fechaLarga, informeVacio, parseInforme, type InformeActividad } from "@/lib/informeActividad";
import type { ActivityRow } from "@/lib/types";

interface SessionLike {
  user?: { id?: string; name?: string | null } | null;
}

export interface InformeComunidadValores {
  numero: string;
  tema: string;
  informe: InformeActividad;
  elaborado: { nombre: string; cargo: string };
  aprobado: { nombre: string; cargo: string };
}

/** "2026 - 2027" → "2026-2027", como en el encabezado del formato. */
export const anioCompacto = (t: string) => t.replace(/\s*-\s*/g, "-").trim();

/**
 * Valores iniciales de un informe nuevo con el formato "Actividades – Comunidad educativa".
 * Los objetivos del Plan Estratégico y quién revisa se toman del último informe de la
 * institución con este formato, para no volver a escribirlos.
 */
export function prefillInformeComunidad(activityId: string | null, session: SessionLike, institutionId: string): InformeComunidadValores {
  const sig = getSignatureDefaults(session as never, institutionId);
  const inst = db.prepare("SELECT name FROM institutions WHERE id = ?").get(institutionId) as { name: string } | undefined;
  const activity = activityId
    ? (db.prepare("SELECT * FROM activities WHERE id = ? AND institution_id = ?").get(activityId, institutionId) as ActivityRow | undefined)
    : undefined;
  const ultimo = db
    .prepare(
      "SELECT community_json FROM activity_reports WHERE institution_id = ? AND report_format = 'COMUNIDAD' ORDER BY created_at DESC LIMIT 1"
    )
    .get(institutionId) as { community_json: string | null } | undefined;

  const informe = informeVacio(inst?.name || "");
  if (ultimo) {
    const prev = parseInforme(ultimo.community_json, inst?.name || "");
    informe.objetivos = prev.objetivos;
    informe.introduccion = prev.introduccion;
    informe.revisado_nombre = prev.revisado_nombre;
    informe.revisado_cargo = prev.revisado_cargo;
  }
  if (!informe.revisado_nombre) informe.revisado_nombre = sig.deceCoordinator.fullName || "";
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" });
  informe.fecha = fechaLarga(activity?.date || hoy);
  if (activity?.courses) informe.cursos = [{ curso: activity.courses, estudiantes: activity.participants_count ?? null }];
  if (activity?.participants_count) informe.asistentes.estudiantes = activity.participants_count;
  if (activity?.prevention_theme && ["ENEIS", "SOCIOEMOCIONAL", "VIOLENCIA", "DROGAS"].includes(activity.prevention_theme)) {
    informe.proyecto = activity.prevention_theme as InformeActividad["proyecto"];
  }

  const { reportNumber } = previewNextReportNumber({
    institutionId,
    userId: session.user?.id,
    userName: session.user?.name,
    schoolYearText: sig.schoolYearText,
    reportType: "INFORME_TALLER",
  });
  return {
    numero: reportNumber,
    tema: activity?.title || "",
    informe,
    elaborado: { nombre: sig.deceProfessional.fullName || session.user?.name || "", cargo: sig.deceProfessional.role || "Analista DECE" },
    aprobado: { nombre: sig.authority.fullName || "", cargo: sig.authority.role || "Rector/a" },
  };
}
