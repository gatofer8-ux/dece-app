import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { generateStudentFichaDocx } from "@/lib/studentFichaDocx";
import type { StudentRow, InstitutionRow } from "@/lib/types";

// Word (.docx) de la Ficha personal del estudiante: mismo diseño que la vista previa.
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const role = session.user.role;
  if (!["ADMIN", "DECE", "SUPERADMIN"].includes(role)) {
    return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  }
  const institutionId = session.user.institution_id;
  if (!institutionId) return NextResponse.json({ error: "Sin institución" }, { status: 403 });

  const student = db
    .prepare("SELECT * FROM students WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as StudentRow | undefined;
  if (!student) return NextResponse.json({ error: "Estudiante no encontrado" }, { status: 404 });
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;

  const buffer = await generateStudentFichaDocx({ student, institution });
  const safeName = student.full_name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9-_]+/g, "_");
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Ficha_Estudiante_${safeName}.docx"`,
    },
  });
}
