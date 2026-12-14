import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { croquisPng } from "@/lib/croquisMapa";
import { parseRegistro } from "@/lib/registroAcumulativo";

// Imagen del mapa del domicilio (croquis del registro acumulativo) para la vista previa.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE", "SUPERADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  }
  const institutionId = session.user.institution_id;
  if (!institutionId) return NextResponse.json({ error: "Sin institución" }, { status: 403 });

  const row = db
    .prepare("SELECT registro_json FROM students WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as { registro_json: string | null } | undefined;
  if (!row) return NextResponse.json({ error: "Estudiante no encontrado" }, { status: 404 });

  const r = parseRegistro(row.registro_json);
  if (r.croquis_lat == null || r.croquis_lng == null) return new NextResponse(null, { status: 404 });
  const png = await croquisPng(r.croquis_lat, r.croquis_lng);
  if (!png) return new NextResponse(null, { status: 502 });
  return new NextResponse(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" },
  });
}
