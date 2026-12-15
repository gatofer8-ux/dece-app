import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { generateRestorativeCircleFichaDocx } from "@/lib/restorativeCircleFichaDocx";
import type { InstitutionRow, RestorativeCircleFichaRow } from "@/lib/types";
import { nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosCirculo18d02 } from "@/lib/formatos18d02Proteccion";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const institutionId = session.user.institution_id;

  const ficha = db
    .prepare("SELECT * FROM restorative_circle_fichas WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as RestorativeCircleFichaRow | undefined;
  if (!ficha) return NextResponse.json({ error: "Ficha no encontrada" }, { status: 404 });

  // Distrito 18D02: formato de Estándares de Calidad del distrito.
  if (usaFormatos18d02(institutionId)) {
    const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined;
    const datos = datosCirculo18d02({ ficha, institution: institution ?? null });
    return respuestaDocx18d02(rellenar18d02("circulo", datos), nombreArchivo18d02("Ficha_Circulo_Restaurativo", ficha.ficha_code || ficha.circle_date || "ficha"));
  }

  const buffer = await generateRestorativeCircleFichaDocx(ficha);
  const safe = (ficha.ficha_code || "Ficha_Circulo_Restaurativo")
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .slice(0, 80);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${safe}.docx"`,
    },
  });
}
