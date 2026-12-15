"use server";

import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { v4 as uuidv4 } from "uuid";
import { TIPOS_INTERVENCION, type Compromiso, type GrupoCompromiso } from "@/lib/formatos18d02Proteccion";

const texto = (formData: FormData, k: string) => {
  const v = formData.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

/** Horas y minutos del formulario → minutos totales (vacío si no se indicó nada). */
const minutos = (formData: FormData, base: string) => {
  const h = texto(formData, `${base}_h`);
  const m = texto(formData, `${base}_m`);
  if (h == null && m == null) return null;
  const total = (Number(h) || 0) * 60 + (Number(m) || 0);
  return Number.isFinite(total) && total >= 0 ? Math.round(total) : null;
};

const siNo = (formData: FormData, k: string) => {
  const v = texto(formData, k);
  return v === "SI" || v === "NO" ? v : null;
};

/** Campos de la ficha de acompañamiento extramural (formato de Estándares de Calidad). */
function camposFicha(formData: FormData) {
  const tipos = formData
    .getAll("intervention_types")
    .map(String)
    .filter((t) => TIPOS_INTERVENCION.some((x) => x.value === t));
  const compromisos = {} as Record<GrupoCompromiso, Compromiso[]>;
  for (const g of ["prof", "est", "rep"] as GrupoCompromiso[]) {
    compromisos[g] = [1, 2, 3]
      .map((n) => ({ compromiso: texto(formData, `c_${g}_${n}`) || "", plazo: texto(formData, `c_${g}_${n}_plazo`) || "" }))
      .filter((c) => c.compromiso || c.plazo);
  }
  return {
    travel_minutes: minutos(formData, "travel"),
    duration_minutes: minutos(formData, "duration"),
    professionals: texto(formData, "professionals"),
    reason: texto(formData, "reason"),
    diag_done: siNo(formData, "diag_done"),
    diag_summary: texto(formData, "diag_summary"),
    rep_interview_done: siNo(formData, "rep_interview_done"),
    rep_interview_summary: texto(formData, "rep_interview_summary"),
    student_interview_done: siNo(formData, "student_interview_done"),
    student_interview_summary: texto(formData, "student_interview_summary"),
    intervention_types: tipos.length ? JSON.stringify(tipos) : null,
    commitments_json: JSON.stringify(compromisos),
    observed_behaviors: texto(formData, "observed_behaviors"),
    identified_alerts: texto(formData, "identified_alerts"),
    observations: texto(formData, "observations"),
  };
}

export async function saveHomeVisit(formData: FormData) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const id = formData.get("id") as string;
  const isNew = id === "nueva";

  const studentId = formData.get("student_id") as string;
  const visitDate = formData.get("visit_date") as string;
  const address = formData.get("address") as string;
  const status = formData.get("status") as string;

  // Optional fields
  const caseFileId = formData.get("case_file_id") as string | null;
  const latitude = formData.get("latitude") ? parseFloat(formData.get("latitude") as string) : null;
  const longitude = formData.get("longitude") ? parseFloat(formData.get("longitude") as string) : null;
  const housingConditions = formData.get("housing_conditions") as string | null;
  const familyDynamics = formData.get("family_dynamics") as string | null;

  if (!studentId || !visitDate || !address || !status) {
    throw new Error("Missing required fields");
  }

  // Los nombres de columna salen de camposFicha (fijos), nunca del formulario.
  const ficha = camposFicha(formData);
  const columnas = Object.keys(ficha);
  const valores = Object.values(ficha);

  if (isNew) {
    const newId = uuidv4();
    db.prepare(
      `INSERT INTO home_visits
       (id, institution_id, case_file_id, student_id, professional_id, visit_date, address, latitude, longitude, housing_conditions, family_dynamics, status, ${columnas.join(", ")})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${columnas.map(() => "?").join(", ")})`
    ).run(
      newId,
      institutionId,
      caseFileId || null,
      studentId,
      session.user.id,
      visitDate,
      address,
      latitude,
      longitude,
      housingConditions,
      familyDynamics,
      status,
      ...valores
    );
  } else {
    db.prepare(
      `UPDATE home_visits
       SET visit_date = ?, address = ?, latitude = ?, longitude = ?, housing_conditions = ?, family_dynamics = ?, status = ?, ${columnas.map((c) => `${c} = ?`).join(", ")}, updated_at = datetime('now')
       WHERE id = ? AND institution_id = ?`
    ).run(
      visitDate,
      address,
      latitude,
      longitude,
      housingConditions,
      familyDynamics,
      status,
      ...valores,
      id,
      institutionId
    );
  }

  revalidatePath("/extramural/visitas");
  redirect("/extramural/visitas");
}
