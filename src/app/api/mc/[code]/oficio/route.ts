import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { accesoPorCodigo } from "@/lib/matrizCasosAtendidosDb";
import { oficioDeMatriz, nombreArchivo } from "@/lib/matrizCasosDescargas";
import { mesValido } from "@/lib/matrizCasosAtendidos";

export const dynamic = "force-dynamic";

/** Oficio de entrega de la matriz para la autoridad (toda la matriz o solo los casos del profesional). */
export async function GET(req: Request, { params }: { params: { code: string } }) {
  const a = accesoPorCodigo(params.code, true);
  if (!a) return NextResponse.json({ error: "Enlace no válido, vencido o desactivado." }, { status: 403 });
  const sp = new URL(req.url).searchParams;
  const propio = sp.get("alcance") === "propio";
  const mes = mesValido(sp.get("mes"));
  const buf = await oficioDeMatriz(a.matriz, a.acceso.professional_name, propio ? a.acceso.professional_name : undefined, mes);
  logAudit({ userId: null, action: "EXPORTAR", entityType: "VulnerabilityMatrixOficio", entityId: a.matriz.id, details: `Enlace de ${a.acceso.professional_name}`, institutionId: a.matriz.institution_id });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${nombreArchivo(a.matriz, "docx", "_OFICIO", mes)}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
