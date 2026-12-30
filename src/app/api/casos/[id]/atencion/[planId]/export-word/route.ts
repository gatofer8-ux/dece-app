import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { generateCarePlanDocx } from "@/lib/docxExport";
import { nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosPlanAtencion18d02 } from "@/lib/formatos18d02Atencion";
import { armarDatosPlan, planAtencionInstitucionalActivo } from "@/lib/planAtencionInstitucional";
import { generatePlanAtencionInstitucionalDocx } from "@/lib/planAtencionInstitucionalDocx";
import type {
  CaseCarePlanRow,
  StudentRow,
  InstitutionRow,
  CaseFileRow,
  UserRow,
} from "@/lib/types";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string; planId: string } }
) {
  const session = await getSession();
  if (!session || !session.user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const institutionId = session.user.institution_id;
  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as CaseFileRow | undefined;

  if (!caseFile) {
    return NextResponse.json({ error: "Caso no encontrado" }, { status: 404 });
  }

  const plan = db
    .prepare("SELECT * FROM case_care_plans WHERE id = ? AND case_file_id = ?")
    .get(params.planId, caseFile.id) as CaseCarePlanRow | undefined;

  if (!plan) {
    return NextResponse.json(
      { error: "Plan de atención no encontrado" },
      { status: 404 }
    );
  }

  const student = db
    .prepare("SELECT * FROM students WHERE id = ?")
    .get(caseFile.student_id) as StudentRow | undefined;

  if (!student) {
    return NextResponse.json({ error: "Estudiante no encontrado" }, { status: 404 });
  }

  const institution = institutionId
    ? (db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as
        | InstitutionRow
        | undefined)
    : undefined;

  const professional = plan.professional_id
    ? (db.prepare("SELECT * FROM users WHERE id = ?").get(plan.professional_id) as UserRow | undefined)
    : undefined;

  // Formato propio de la institución (activado en «Formatos de documentos»): manda sobre el del distrito.
  if (planAtencionInstitucionalActivo(institutionId) && req.nextUrl.searchParams.get("formato") !== "nee") {
    const buf = await generatePlanAtencionInstitucionalDocx(armarDatosPlan({ plan, student, institution, professional }));
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="Plan_Atencion_${student.full_name.replace(/[^a-zA-Z0-9-_]/g, "_")}.docx"`,
      },
    });
  }

  // Distrito 18D02: plan de atención del distrito (general, o NEE con ?formato=nee).
  if (usaFormatos18d02(institutionId)) {
    const nee = req.nextUrl.searchParams.get("formato") === "nee";
    const datos = datosPlanAtencion18d02({ plan, student, institution, professional });
    return respuestaDocx18d02(
      rellenar18d02(nee ? "plan_atencion_nee" : "plan_atencion", datos),
      nombreArchivo18d02(nee ? "Plan_Atencion_NEE" : "Plan_Atencion", student.full_name)
    );
  }

  let analystRole = "ANALISTA DECE";
  if (professional) {
    analystRole =
      professional.role === "ADMIN" || /coord/i.test(professional.job_title || "")
        ? "COORDINADOR/A DECE"
        : (professional.job_title || "ANALISTA DECE");
  } else if (session.user.role === "ADMIN") {
    analystRole = "COORDINADOR/A DECE";
  }

  const docBuffer = await generateCarePlanDocx({
    plan,
    student,
    institution,
    professional,
    analystRole,
  });

  const cleanName = student.full_name.replace(/[^a-zA-Z0-9-_]/g, "_");
  const fileName = `Plan_Atencion_${cleanName}.docx`;

  return new NextResponse(docBuffer as unknown as BodyInit, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
