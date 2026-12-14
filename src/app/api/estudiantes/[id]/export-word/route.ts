import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { generateStudentFichaDocx } from "@/lib/studentFichaDocx";
import type { StudentRow, InstitutionRow } from "@/lib/types";
import { getFichaModel, getFichaTemplate } from "@/lib/studentFichaTemplateStore";
import { generateRegistroAcumulativoDocx } from "@/lib/registroAcumulativoDocx";
import { croquisPng } from "@/lib/croquisMapa";
import { parseRegistro } from "@/lib/registroAcumulativo";
import { buildFichaTemplateData, fillFichaTemplate } from "@/lib/studentFichaTemplate";

/** Mapa del domicilio para el croquis, si se marcó la ubicación. */
async function mapaDelCroquis(student: StudentRow): Promise<Buffer | null> {
  const r = parseRegistro(student.registro_json);
  return r.croquis_lat != null && r.croquis_lng != null ? croquisPng(r.croquis_lat, r.croquis_lng) : null;
}

// Word (.docx) de la ficha del estudiante, en el formato que eligió la institución
// (Institución → Formatos de documentos): registro acumulativo general, su
// plantilla Word propia o la ficha del sistema. ?formato=sistema fuerza la del sistema.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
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

  const model = req.nextUrl.searchParams.get("formato") === "sistema" ? "SISTEMA" : getFichaModel(institutionId);
  const template = model === "PLANTILLA" ? getFichaTemplate(institutionId) : null;
  let buffer: Buffer;
  let prefix = "Ficha_Estudiante";
  if (model === "REGISTRO_ACUMULATIVO") {
    buffer = await generateRegistroAcumulativoDocx({ student, institution, croquisPng: await mapaDelCroquis(student) });
    prefix = "Registro_Acumulativo";
  } else if (template) {
    try {
      buffer = fillFichaTemplate(template.data, buildFichaTemplateData(student, institution));
    } catch {
      return NextResponse.json(
        { error: "La plantilla propia de la ficha tiene un error. Revísala en Institución → Formatos de documentos." },
        { status: 500 }
      );
    }
  } else {
    buffer = await generateStudentFichaDocx({ student, institution });
  }
  const safeName = student.full_name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9-_]+/g, "_");
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${prefix}_${safeName}.docx"`,
    },
  });
}
