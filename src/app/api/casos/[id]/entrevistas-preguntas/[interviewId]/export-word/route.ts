import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { currentSchoolYearSpaced } from "@/lib/schoolYearText";
import { TIPOS_ENTREVISTA, isoToDmy, parseAnswers, parseStructure, tipoEntrevista } from "@/lib/entrevistaPreguntas";
import { getInterviewFormat, getInterviewTemplate } from "@/lib/entrevistaPreguntasFormat";
import { fillCustomTemplate, generateDefaultInterviewDocx, type InterviewDocData } from "@/lib/entrevistaPreguntasDocx";
import { injectStandardsIntoDocx } from "@/lib/docxStandards";
import { generateMineducInterviewDocx } from "@/lib/entrevistaPreguntasMineduc";
import { nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosEntrevistaSemi18d02 } from "@/lib/formatos18d02Atencion";
import { limpiarDatosXml } from "@/lib/textoXml";
import type { StudentRow } from "@/lib/types";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export async function GET(_req: NextRequest, { params }: { params: { id: string; interviewId: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role) || !session.user.institution_id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const institutionId = session.user.institution_id;

  const row = db
    .prepare(
      "SELECT * FROM student_question_interviews WHERE id = ? AND case_file_id = ? AND institution_id = ?"
    )
    .get(params.interviewId, params.id, institutionId) as
    | {
        interviewee_name: string | null;
        course: string | null;
        application_date: string | null;
        structure_json: string;
        answers_json: string;
        professional_id: string | null;
        interviewee_type: string | null;
      }
    | undefined;
  if (!row) return NextResponse.json({ error: "Entrevista no encontrada" }, { status: 404 });

  const prof = db
    .prepare("SELECT name, title_prefix, job_title FROM users WHERE id = ?")
    .get(row.professional_id || session.user.id) as { name: string; title_prefix: string | null; job_title: string | null } | undefined;
  const inst = db.prepare("SELECT seal_image FROM institutions WHERE id = ?").get(institutionId) as
    | { seal_image: string | null }
    | undefined;

  // Distrito 18D02: entrevistas semiestructuradas del distrito (estudiantes y
  // representantes). La de docentes no tiene formato distrital y sigue con la general.
  const tipoCodigo = tipoEntrevista(row.interviewee_type);
  if (tipoCodigo !== "DOCENTE" && usaFormatos18d02(institutionId)) {
    const student = db
      .prepare("SELECT s.* FROM students s JOIN case_files c ON c.student_id = s.id WHERE c.id = ? AND c.institution_id = ?")
      .get(params.id, institutionId) as StudentRow | undefined;
    if (!student) return NextResponse.json({ error: "Estudiante no encontrado" }, { status: 404 });
    const datos = datosEntrevistaSemi18d02({
      tipo: tipoCodigo,
      structure: parseStructure(row.structure_json),
      answers: parseAnswers(row.answers_json),
      entrevistado: row.interviewee_name || "",
      student,
      fechaIso: row.application_date,
    });
    logAudit({ userId: session.user.id, action: "EXPORTAR", entityType: "StudentQuestionInterview", entityId: params.interviewId, institutionId });
    const plantilla = tipoCodigo === "REPRESENTANTE" ? "entrevista_representantes" : "entrevista_estudiantes";
    return respuestaDocx18d02(rellenar18d02(plantilla, datos), nombreArchivo18d02(TIPOS_ENTREVISTA[tipoCodigo].archivo, row.interviewee_name));
  }

  const format = getInterviewFormat(institutionId);
  const tipo = TIPOS_ENTREVISTA[tipoEntrevista(row.interviewee_type)];
  // Texto pegado desde Word o un PDF puede traer caracteres que el XML de Word no admite.
  const data: InterviewDocData = limpiarDatosXml<InterviewDocData>({
    letterhead: format.letterhead,
    logoDataUri: inst?.seal_image || null,
    structure: parseStructure(row.structure_json),
    answers: parseAnswers(row.answers_json),
    student: row.interviewee_name || "",
    course: row.course || "",
    date: isoToDmy(row.application_date),
    professional: prof ? `${prof.title_prefix ? prof.title_prefix + " " : ""}${prof.name}` : session.user.name || "",
    professionalRole: prof?.job_title || "Profesional DECE",
    schoolYear: currentSchoolYearSpaced(),
    signerLabel: tipo.firma,
  });

  // La plantilla propia que suba la institución es la de estudiantes: las de
  // representantes y docentes salen siempre con el formato institucional del Ministerio.
  const template = tipo.estructura ? null : getInterviewTemplate(institutionId);
  let buffer: Buffer;
  try {
    buffer = template ? fillCustomTemplate(template.data, data) : generateMineducInterviewDocx(data);
  } catch (e) {
    console.error("[entrevista-preguntas] no se pudo generar con el formato institucional, se usa el formato básico:", e);
    try {
      buffer = await generateDefaultInterviewDocx(data);
    } catch (e2) {
      console.error("[entrevista-preguntas] tampoco se pudo generar con el formato básico:", e2);
      return new NextResponse(
        "No se pudo generar el Word de la entrevista. Inténtalo de nuevo; si el problema continúa, comunícalo al administrador.",
        { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }
  }

  // Código del estándar de calidad que evidencia la entrevista (E.D3.C1.DE11 y DE12).
  buffer = injectStandardsIntoDocx(buffer, tipo.estandar);

  logAudit({ userId: session.user.id, action: "EXPORTAR", entityType: "StudentQuestionInterview", entityId: params.interviewId, institutionId });
  const fileName = nombreArchivo18d02(tipo.archivo, row.interviewee_name || "entrevista");
  return new NextResponse(buffer, {
    headers: { "Content-Type": DOCX, "Content-Disposition": `attachment; filename="${fileName}"` },
  });
}
