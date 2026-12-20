import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { normalizeSchoolYearCode } from "@/lib/reportNumberingShared";
import { filasMatriz, generarMatrizXlsx } from "@/lib/matrizNumeracion";

export const dynamic = "force-dynamic";

/** Excel del registro de números emitidos con la estructura de la matriz de numeración (una hoja por sigla). */
export async function GET(req: NextRequest) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const pedido = req.nextUrl.searchParams.get("anio") || "";
  let anio = pedido;
  if (!/^\d{4}\/\d{4}$/.test(anio)) {
    const activo = db.prepare("SELECT name FROM school_years WHERE institution_id = ? AND is_active = 1").get(institutionId) as
      | { name: string }
      | undefined;
    anio = normalizeSchoolYearCode(activo?.name);
  }
  const buffer = await generarMatrizXlsx(filasMatriz(institutionId, { anio }));
  const nombre = `NUMERACION_SADEX_${anio.replace("/", "-")}.xlsx`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
