import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { getCaseDocumentDefaults } from "@/lib/caseDocumentDefaults";
import { studentGradeLabel } from "@/lib/studentCourse";
import { generateSeguimientoDocx } from "@/lib/seguimientoDocx";
import { armarDatosSeguimiento, getSeguimientoFormat, profesionalDelCaso } from "@/lib/seguimientoInstitucional";
import { generateSeguimientoInstitucionalDocx } from "@/lib/seguimientoInstitucionalDocx";
import type { CaseFileRow, StudentRow, CaseActionRow, UserRow, InstitutionRow } from "@/lib/types";
import { INTERVENTION_TYPE_LABELS, RISK_TYPE_LABELS } from "@/lib/types";
import { currentSchoolYearSpaced } from "@/lib/schoolYearText";
import {
  conTitulo,
  datosSeguimiento18d02,
  fechaDmy,
  nombreArchivo18d02,
  rellenar18d02,
  respuestaDocx18d02,
  usaFormatos18d02,
} from "@/lib/formatos18d02";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as CaseFileRow | undefined;
  if (!caseFile) {
    return NextResponse.json({ error: "Caso no encontrado." }, { status: 404 });
  }

  const allActions = db
    .prepare("SELECT * FROM case_actions WHERE case_file_id = ? ORDER BY date ASC, created_at ASC")
    .all(caseFile.id) as CaseActionRow[];
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow;
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  const users = db.prepare("SELECT * FROM users WHERE institution_id = ?").all(institutionId) as UserRow[];
  const userMap: Record<string, string> = {};
  users.forEach((u) => {
    userMap[u.id] = u.name;
  });

  const defaults = getCaseDocumentDefaults(caseFile.id, session, institutionId);
  const professional = {
    name: defaults?.deceProfessional.fullName || session.user.name || "Profesional DECE",
  };

  const studentGrade = studentGradeLabel(student) || [student.course, student.parallel].filter(Boolean).join(" ");

  // Parámetros de personalización (reflejan las opciones elegidas en la vista de impresión)
  const { searchParams } = new URL(req.url);
  const folioNumber = Math.max(1, Math.min(4, parseInt(searchParams.get("folio") || "1", 10) || 1));
  const blankRowsCount = Math.max(0, parseInt(searchParams.get("blank") || "0", 10) || 0);
  const showPerRowSign = searchParams.get("sign") === "1";
  const idsParam = searchParams.get("ids");
  const selectedIds = idsParam ? new Set(idsParam.split(",").filter(Boolean)) : null;
  const actions = selectedIds ? allActions.filter((a) => selectedIds.has(a.id)) : allActions;

  // Formato propio de la institución (elegido en «Formatos de documentos»): manda sobre el del distrito.
  const formato = getSeguimientoFormat(institutionId);
  if (formato.modelo === "INSTITUCIONAL" && req.nextUrl.searchParams.get("formato") !== "nee") {
    const datos = armarDatosSeguimiento({
      institution,
      lema: formato.lema,
      caseFile,
      student,
      profesional: profesionalDelCaso(caseFile, session.user.id),
      actions,
    });
    const buf = await generateSeguimientoInstitucionalDocx(datos, { filasEnBlanco: blankRowsCount, hoja: folioNumber });
    const nombre = `Seguimiento_Atencion_Psicosocial_${student.full_name.replace(/[^a-zA-Z0-9-_]/g, "_")}${folioNumber > 1 ? `_Hoja_${folioNumber}` : ""}.docx`;
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${nombre}"`,
      },
    });
  }

  // Distrito 18D02: "Registro de sesión, seguimiento, individual, familiar y grupal".
  if (usaFormatos18d02(institutionId)) {
    const plan = db
      .prepare("SELECT plan_date, tutor_name FROM case_care_plans WHERE case_file_id = ? ORDER BY plan_date ASC, created_at ASC")
      .all(caseFile.id) as { plan_date: string | null; tutor_name: string | null }[];
    const alerta = db
      .prepare("SELECT docente_tutor FROM case_alert_notifications WHERE case_file_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(caseFile.id) as { docente_tutor: string | null } | undefined;
    const tutor = [...plan].reverse().find((p) => p.tutor_name?.trim())?.tutor_name || alerta?.docente_tutor || "";
    const dificultad =
      caseFile.risk_type === "OTRO" && caseFile.risk_type_other
        ? caseFile.risk_type_other
        : RISK_TYPE_LABELS[caseFile.risk_type] || caseFile.risk_type || "";
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" });
    // ?formato=nee: «Ficha de seguimiento NEE» (E.D2.C3.DE10.), mismas columnas que la DE12.
    const nee = req.nextUrl.searchParams.get("formato") === "nee";
    const buf = rellenar18d02(
      nee ? "seguimiento_nee" : "seguimiento",
      datosSeguimiento18d02({
        anioLectivo: currentSchoolYearSpaced(),
        estudiante: student.full_name,
        fechaNacimientoIso: student.birth_date,
        hoyIso: hoy,
        curso: student.course || "",
        paralelo: student.parallel || "",
        jornada: student.jornada || "",
        dificultad,
        profesional: professional.name,
        tutor,
        fechaInicioPlanIso: plan[0]?.plan_date || null,
        filas: actions.map((a) => ({
          tipo: a.intervention_type ? INTERVENTION_TYPE_LABELS[a.intervention_type] || a.intervention_type : a.type,
          descripcion: a.description || "",
          responsable: conTitulo(userMap[a.author_id] || professional.name),
          fecha: fechaDmy(a.date),
          observaciones: a.observations || "",
        })),
        minimoFilas: 13 + blankRowsCount,
      })
    );
    return respuestaDocx18d02(buf, nombreArchivo18d02(nee ? "Seguimiento_NEE" : "Registro_sesion_seguimiento", student.full_name));
  }

  const buffer = await generateSeguimientoDocx({
    student,
    studentGrade,
    actions,
    institution,
    professional,
    userMap,
    folioNumber,
    showPerRowSign,
    blankRowsCount,
  });

  const fileName = `Seguimiento_Atencion_Psicosocial_${student.full_name.replace(/[^a-zA-Z0-9-_]/g, "_")}${folioNumber > 1 ? `_Folio_${folioNumber}` : ""}.docx`;

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
