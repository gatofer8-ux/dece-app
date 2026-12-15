import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosExtramural18d02, type VisitaExtramural } from "@/lib/formatos18d02Proteccion";
import type { InstitutionRow, StudentRow } from "@/lib/types";

/** Ficha para el Acompañamiento psicosocial extramural (formato del Distrito 18D02). */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const institutionId = session.user.institution_id;
  if (!usaFormatos18d02(institutionId)) {
    return NextResponse.json({ error: "La ficha extramural en Word está disponible para el formato del Distrito 18D02." }, { status: 404 });
  }

  const visit = db
    .prepare("SELECT * FROM home_visits WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as (VisitaExtramural & { student_id: string; professional_id: string | null }) | undefined;
  if (!visit) return NextResponse.json({ error: "Visita no encontrada" }, { status: 404 });

  const student = db
    .prepare("SELECT * FROM students WHERE id = ? AND institution_id = ?")
    .get(visit.student_id, institutionId) as StudentRow | undefined;
  if (!student) return NextResponse.json({ error: "Estudiante no encontrado" }, { status: 404 });

  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined;
  const profesional = visit.professional_id
    ? ((db.prepare("SELECT name FROM users WHERE id = ?").get(visit.professional_id) as { name: string } | undefined)?.name ?? "")
    : "";

  const datos = datosExtramural18d02({ visit, student, institution: institution ?? null, profesional });
  return respuestaDocx18d02(rellenar18d02("extramural", datos), nombreArchivo18d02("Ficha_Acompanamiento_Extramural", student.full_name));
}
