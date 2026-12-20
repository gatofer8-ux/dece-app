import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import {
  FILAS_REGISTRO_FORMATO,
  claveGrupo,
  datosAgenda18d02,
  datosRegistro18d02,
  filasRegistro,
  ordenarEstudiantes,
  tipoActividad18d02,
} from "@/lib/formatos18d02Actividades";
import type { ActivityRow, StudentRow } from "@/lib/types";

const nombreArchivo = (base: string, titulo: string, fecha: string) =>
  `${base}_${fecha}_${titulo.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "actividad"}.docx`;

/**
 * Agenda (?doc=agenda) o registro de asistencia (?doc=<plantilla>&grupos=<curso|paralelo|jornada>&blancos=N)
 * de una actividad, en el formato del Distrito 18D02.
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const institutionId = session.user.institution_id;
  if (!usaFormatos18d02(institutionId)) {
    return NextResponse.json({ error: "Estos formatos son los del Distrito 18D02." }, { status: 404 });
  }
  const activity = db.prepare("SELECT * FROM activities WHERE id = ? AND institution_id = ?").get(params.id, institutionId) as ActivityRow | undefined;
  if (!activity) return NextResponse.json({ error: "Actividad no encontrada" }, { status: 404 });
  const tipo = tipoActividad18d02(activity.standard_18d02);
  if (!tipo) return NextResponse.json({ error: "Primero indique a qué estándar aporta la actividad." }, { status: 400 });

  const doc = req.nextUrl.searchParams.get("doc") || "agenda";
  if (doc === "agenda") {
    if (!tipo.agenda) return NextResponse.json({ error: "Este estándar no tiene formato de agenda en el distrito." }, { status: 400 });
    const responsable = activity.responsible_name
      ? { name: activity.responsible_name, job_title: null }
      : (db.prepare("SELECT name, job_title FROM users WHERE id = ?").get(activity.responsible_id) as
          | { name: string; job_title: string | null }
          | undefined);
    const buf = rellenar18d02(tipo.agenda, datosAgenda18d02({ activity, responsable: responsable ?? null }));
    return respuestaDocx18d02(buf, nombreArchivo("Agenda", activity.title, activity.date));
  }

  const registro = tipo.registros.find((r) => r.plantilla === doc);
  if (!registro) return NextResponse.json({ error: "Registro no válido para esta actividad." }, { status: 400 });

  const grupos = new Set(req.nextUrl.searchParams.getAll("grupos"));
  let estudiantes: StudentRow[] = [];
  if (registro.quienes !== "docentes" && grupos.size) {
    estudiantes = ordenarEstudiantes(
      (db.prepare("SELECT * FROM students WHERE active = 1 AND institution_id = ?").all(institutionId) as StudentRow[]).filter((st) =>
        grupos.has(claveGrupo(st))
      )
    );
  }
  const blancosParam = req.nextUrl.searchParams.get("blancos");
  const filasEnBlanco = blancosParam != null && blancosParam !== "" ? Number(blancosParam) : estudiantes.length ? 0 : FILAS_REGISTRO_FORMATO;
  const filas = filasRegistro({ quienes: registro.quienes, plantilla: registro.plantilla, estudiantes, filasEnBlanco, fechaActividad: activity.date });
  const buf = rellenar18d02(registro.plantilla, datosRegistro18d02({ activity, filas }));
  return respuestaDocx18d02(buf, nombreArchivo("Registro_Asistencia", activity.title, activity.date));
}
