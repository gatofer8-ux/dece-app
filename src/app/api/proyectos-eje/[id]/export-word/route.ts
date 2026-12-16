import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosProyectoEje18d02, type DeceProjectRow } from "@/lib/formatos18d02Proyectos";

/** «Proyecto por cada eje» (E.D1.C1.DE1.) del Distrito 18D02. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const institutionId = session.user.institution_id;
  if (!usaFormatos18d02(institutionId)) return NextResponse.json({ error: "Este formato es el del Distrito 18D02." }, { status: 404 });
  const p = db.prepare("SELECT * FROM dece_projects WHERE id = ? AND institution_id = ?").get(params.id, institutionId) as DeceProjectRow | undefined;
  if (!p) return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
  const nombre = `${p.axis}_${p.title}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
  return respuestaDocx18d02(rellenar18d02("proyecto_eje", datosProyectoEje18d02(p)), `Proyecto_${nombre || "eje"}.docx`);
}
