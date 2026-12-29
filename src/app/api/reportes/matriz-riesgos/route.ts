import { NextRequest, NextResponse } from "next/server";
import { getSession, institucionParaApi } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { currentReportMonth } from "@/lib/riskMatrix";
import { generarMatrizRpsEis } from "@/lib/matrizRpsEis";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const institutionId = institucionParaApi(session, ["ADMIN", "DECE", "AUTORIDAD"]);
  if (!institutionId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const pedido = new URL(req.url).searchParams.get("mes") || "";
  const mes = /^\d{4}-\d{2}$/.test(pedido) ? pedido : currentReportMonth();
  const { buffer } = generarMatrizRpsEis(institutionId, mes);

  logAudit({
    userId: session.user.id,
    action: "EXPORTAR",
    entityType: "MatrizRiesgosPsicosociales",
    details: mes,
    institutionId,
  });

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="matriz_riesgos_psicosociales_${mes}.xlsx"`,
    },
  });
}
