import { NextRequest, NextResponse } from "next/server";
import { getSession, institucionParaApi } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { obtenerMatriz } from "@/lib/matrizCasosAtendidosDb";
import { excelDeMatriz, nombreArchivo } from "@/lib/matrizCasosDescargas";
import { mesValido } from "@/lib/matrizCasosAtendidos";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const institutionId = institucionParaApi(session, ["ADMIN", "DECE", "AUTORIDAD"]);
  if (!institutionId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const mes = mesValido(sp.get("mes"));
  const m = obtenerMatriz(sp.get("matrix") || "", institutionId);
  if (!m) return NextResponse.json({ error: "Matriz no encontrada" }, { status: 404 });

  const buf = await excelDeMatriz(m, mes);
  logAudit({ userId: session.user.id, action: "EXPORTAR", entityType: "VulnerabilityMatrix", entityId: m.id, institutionId });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo(m, "xlsx", "", mes)}"`,
      "Cache-Control": "no-store",
    },
  });
}
