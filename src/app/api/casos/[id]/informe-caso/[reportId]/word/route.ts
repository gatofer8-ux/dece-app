import { NextRequest, NextResponse } from "next/server";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { articuloEstudiante, leerContenido, membreteDe } from "@/lib/informeCasoTutor";
import { generateInformeCasoDocx } from "@/lib/informeCasoTutorDocx";
import { cargarCaso, cargarInforme } from "@/app/(app)/casos/[id]/informe-caso/cargar";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string; reportId: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const datos = cargarCaso(params.id, institutionId);
  const informe = datos ? cargarInforme(params.reportId, params.id, institutionId) : undefined;
  if (!datos || !informe) return NextResponse.json({ error: "Informe no encontrado." }, { status: 404 });

  const buffer = await generateInformeCasoDocx({
    contenido: leerContenido(informe.content_json),
    membrete: membreteDe(datos.institution),
    numero: informe.report_number || "",
    articulo: articuloEstudiante(datos.student.gender),
  });
  const base = `INFORME_DE_CASO_${(informe.report_number || informe.id).replace(/[^A-Za-z0-9-]+/g, "_")}`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${base}.docx"`,
      "Cache-Control": "no-store",
    },
  });
}
