import { NextResponse } from "next/server";
import { requireRole } from "@/lib/session";
import { buscarInstituciones } from "@/lib/catalogoAmie";

// Búsqueda en el catálogo público de instituciones (AMIE) para llenar los datos al
// registrar o editar una institución.
export async function GET(req: Request) {
  await requireRole(["SUPERADMIN", "DISTRITO", "ADMIN", "DECE"]);
  const q = new URL(req.url).searchParams.get("q") || "";
  return NextResponse.json({ resultados: buscarInstituciones(q.slice(0, 80)) });
}
