import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { generarPlantillaXlsx } from "@/lib/actividadesImportacion";

export const dynamic = "force-dynamic";

/** Plantilla vacía para cargar actividades realizadas por profesionales sin cuenta en SADEX. */
export async function GET() {
  const session = await getSession();
  if (!session?.user?.institution_id || !["ADMIN", "DECE"].includes(session.user.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const buf = await generarPlantillaXlsx();
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="Plantilla_carga_actividades_SADEX.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
