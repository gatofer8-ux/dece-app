import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { accesoPorCodigo } from "@/lib/matrizCasosAtendidosDb";
import { excelDeMatriz, nombreArchivo } from "@/lib/matrizCasosDescargas";
import { mesValido } from "@/lib/matrizCasosAtendidos";

export const dynamic = "force-dynamic";

/** Descarga de la matriz completa con el enlace de un profesional sin cuenta (acceso registrado). */
export async function GET(req: Request, { params }: { params: { code: string } }) {
  const a = accesoPorCodigo(params.code, true);
  if (!a) return NextResponse.json({ error: "Enlace no válido, vencido o desactivado." }, { status: 403 });
  const mes = mesValido(new URL(req.url).searchParams.get("mes"));
  const buf = await excelDeMatriz(a.matriz, mes);
  logAudit({ userId: null, action: "EXPORTAR", entityType: "VulnerabilityMatrix", entityId: a.matriz.id, details: `Enlace de ${a.acceso.professional_name}`, institutionId: a.matriz.institution_id });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo(a.matriz, "xlsx", "", mes)}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
