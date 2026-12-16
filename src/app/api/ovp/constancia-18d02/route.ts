import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { datosInstitucion18d02, fechaLarga18d02, nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { anioLectivo18d02 } from "@/lib/formatos18d02Atencion";
import { claveGrupo, ordenarEstudiantes } from "@/lib/formatos18d02Actividades";
import { datosConstanciasOvp18d02 } from "@/lib/formatos18d02Ovp";
import { studentGradeLabel } from "@/lib/studentCourse";
import type { InstitutionRow, StudentRow } from "@/lib/types";

/**
 * Constancia de aplicación del proyecto OVP (formato E.D2.C1.DE6. del Distrito 18D02).
 * ?studentId=<id> (una) o ?grupo=<curso|paralelo|jornada> (todo el curso), &fecha=AAAA-MM-DD opcional.
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const institutionId = session.user.institution_id;
  if (!usaFormatos18d02(institutionId)) {
    return NextResponse.json({ error: "Este formato es el del Distrito 18D02." }, { status: 404 });
  }

  const sp = req.nextUrl.searchParams;
  const studentId = sp.get("studentId");
  const grupo = sp.get("grupo");
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("fecha") || "") ? (sp.get("fecha") as string) : "";

  let estudiantes: StudentRow[];
  let archivo: string;
  if (studentId) {
    const st = db.prepare("SELECT * FROM students WHERE id = ? AND institution_id = ?").get(studentId, institutionId) as StudentRow | undefined;
    if (!st) return NextResponse.json({ error: "Estudiante no encontrado" }, { status: 404 });
    estudiantes = [st];
    archivo = nombreArchivo18d02("Constancia_OVP", st.full_name);
  } else if (grupo) {
    estudiantes = ordenarEstudiantes(
      (db.prepare("SELECT * FROM students WHERE active = 1 AND institution_id = ?").all(institutionId) as StudentRow[]).filter(
        (st) => claveGrupo(st) === grupo
      )
    );
    if (!estudiantes.length) return NextResponse.json({ error: "No hay estudiantes activos en ese curso" }, { status: 404 });
    archivo = nombreArchivo18d02("Constancias_OVP", studentGradeLabel(estudiantes[0]));
  } else {
    return NextResponse.json({ error: "Indique el estudiante o el curso." }, { status: 400 });
  }

  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined;
  const hoy = new Date().toISOString().slice(0, 10);
  const buf = rellenar18d02(
    "constancia_ovp",
    datosConstanciasOvp18d02(estudiantes, {
      anioLectivo: anioLectivo18d02(institutionId, fecha || hoy),
      ciudad: datosInstitucion18d02(ie).ciudad,
      fechaFirma: fecha ? fechaLarga18d02(fecha) : "",
    })
  );
  return respuestaDocx18d02(buf, archivo);
}
