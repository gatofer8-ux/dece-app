import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { generateAccompanimentReportDocx } from "@/lib/accompanimentReportDocx";
import type { CaseAccompanimentReportRow } from "@/lib/types";
import { nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosInformeVictimas18d02 } from "@/lib/formatos18d02Proteccion";

export async function GET(_req: NextRequest, { params }: { params: { id: string; reportId: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const report = db
    .prepare("SELECT * FROM case_accompaniment_reports WHERE id = ? AND case_file_id = ? AND institution_id = ?")
    .get(params.reportId, params.id, session.user.institution_id) as CaseAccompanimentReportRow | undefined;
  if (!report) return NextResponse.json({ error: "Informe no encontrado" }, { status: 404 });

  const institution = db
    .prepare("SELECT name, amie_code FROM institutions WHERE id = ?")
    .get(session.user.institution_id) as { name: string; amie_code: string | null } | undefined;
  // Distrito 18D02: formato de Estándares de Calidad del distrito.
  if (usaFormatos18d02(session.user.institution_id)) {
    const datos = datosInformeVictimas18d02({ report, institution: institution ?? null });
    return respuestaDocx18d02(rellenar18d02("informe_victimas", datos), nombreArchivo18d02("Informe_Acompanamiento_Victimas", report.student_full_name || "Informe"));
  }

  const buffer = await generateAccompanimentReportDocx(report, institution);
  const safe = (report.student_full_name || "Informe").replace(/[^a-zA-Z0-9-_]/g, "_").slice(0, 80);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Informe_Tecnico_Acompanamiento_${safe}.docx"`,
    },
  });
}
