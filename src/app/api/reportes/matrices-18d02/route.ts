import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { generarMatriz18d02, MATRICES_18D02, type Matriz18d02 } from "@/lib/matrices18d02";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Matrices E.D1.C1.DE2. del Distrito 18D02 en el Excel del distrito.
 * ?matriz=casos|socializaciones|tipologias|vs&desde=AAAA-MM-DD&hasta=AAAA-MM-DD
 * (para «vs» se usa el mes de `hasta`).
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const institutionId = session.user.institution_id;
  if (!institutionId || !usaFormatos18d02(institutionId)) {
    return NextResponse.json({ error: "Estas matrices son las del Distrito 18D02." }, { status: 404 });
  }

  const sp = req.nextUrl.searchParams;
  const matriz = sp.get("matriz") as Matriz18d02 | null;
  if (!matriz || !(matriz in MATRICES_18D02)) return NextResponse.json({ error: "Matriz no válida" }, { status: 400 });
  const desde = sp.get("desde") || "";
  const hasta = sp.get("hasta") || "";
  if (!ISO.test(desde) || !ISO.test(hasta) || desde > hasta) {
    return NextResponse.json({ error: "Indique un período válido (desde ≤ hasta)." }, { status: 400 });
  }

  const def = MATRICES_18D02[matriz];
  const { buffer, filas } = generarMatriz18d02(matriz, institutionId, desde, hasta);
  logAudit({
    userId: session.user.id,
    institutionId,
    action: "EXPORTAR",
    entityType: "matriz_18d02",
    entityId: matriz,
    details: `${def.titulo}: ${desde} a ${hasta} (${filas} filas)`,
  });
  const periodo = matriz === "vs" ? hasta.slice(0, 7) : `${desde}_a_${hasta}`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${def.archivo}_${periodo}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
