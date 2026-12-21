import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { generateReferralDocx } from "@/lib/docxExport";
import { nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosDerivacion18d02, datosOficioDerivacion18d02, esDerivacionExterna18d02 } from "@/lib/formatos18d02Atencion";
import { armarDatosDerivacion, derivacionInstitucionalActiva } from "@/lib/derivacionInstitucional";
import { generateDerivacionInstitucionalDocx } from "@/lib/derivacionInstitucionalDocx";
import { membreteDe } from "@/lib/informeCasoTutor";
import type { ReferralRow, StudentRow, InstitutionRow, CaseFileRow, UserRow } from "@/lib/types";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string; referralId: string } }
) {
  const session = await getSession();
  if (!session || !session.user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const institutionId = session.user.institution_id;
  const referral = db
    .prepare("SELECT * FROM referrals WHERE id = ?")
    .get(params.referralId) as ReferralRow | undefined;

  if (!referral) {
    return NextResponse.json({ error: "Derivación no encontrada" }, { status: 404 });
  }

  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(referral.case_file_id, institutionId) as CaseFileRow | undefined;

  if (!caseFile) {
    return NextResponse.json({ error: "Caso no encontrado" }, { status: 404 });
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
    : null;

  const user = referral.created_by_id
    ? (db.prepare("SELECT * FROM users WHERE id = ?").get(referral.created_by_id) as UserRow | undefined)
    : null;

  // Formato propio de la institución (activado en «Formatos de documentos»): manda sobre el del distrito.
  if (institution && derivacionInstitucionalActiva(institutionId) && req.nextUrl.searchParams.get("formato") !== "oficio") {
    const datos = armarDatosDerivacion({ referral, caseCode: caseFile.code, student, institution, elaboradoPor: user });
    const buf = await generateDerivacionInstitucionalDocx(datos, membreteDe(institution));
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="Ficha_Derivacion_${student.full_name.replace(/[^a-zA-Z0-9-_]/g, "_")}.docx"`,
      },
    });
  }

  // Distrito 18D02: ficha y oficio de derivación externa con los formatos del distrito.
  // La derivación interna no tiene formato distrital y sigue con el general.
  if (usaFormatos18d02(institutionId) && esDerivacionExterna18d02(referral)) {
    const datos = { referral, student, institution, user };
    if (req.nextUrl.searchParams.get("formato") === "oficio") {
      return respuestaDocx18d02(rellenar18d02("oficio_derivacion", datosOficioDerivacion18d02(datos)), nombreArchivo18d02("Oficio_Derivacion", student.full_name));
    }
    return respuestaDocx18d02(rellenar18d02("derivacion", datosDerivacion18d02(datos)), nombreArchivo18d02("Ficha_Derivacion", student.full_name));
  }

  const docBuffer = await generateReferralDocx({
    referral,
    caseFile,
    student,
    institution,
    user,
  });

  const fileName = `Ficha_Derivacion_${referral.scope}_${student.full_name.replace(/[^a-zA-Z0-9-_]/g, "_")}.docx`;

  return new NextResponse(docBuffer, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
