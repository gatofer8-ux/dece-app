import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { resolveAttachmentPath } from "@/lib/uploads";
import { generateActivityReportDocx, type ActivityReportPhoto } from "@/lib/activityReportDocx";
import { injectStandardsIntoDocx } from "@/lib/docxStandards";
import { getActivityStandards } from "@/lib/documentStandards";
import type { ActivityAxis, ActivityReportRow, InstitutionRow } from "@/lib/types";
import { parseInforme } from "@/lib/informeActividad";
import { generateInformeActividadDocx } from "@/lib/informeActividadDocx";
import { anioCompacto } from "@/lib/informeActividadDefaults";
import { currentSchoolYearSpaced } from "@/lib/schoolYearText";
import { rellenar18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosInformeProyecto18d02, insertarFotos18d02 } from "@/lib/formatos18d02Proyectos";

export async function GET(_req: NextRequest, { params }: { params: { id: string; reportId: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const institutionId = session.user.institution_id;

  const report = db
    .prepare("SELECT * FROM activity_reports WHERE id = ? AND institution_id = ?")
    .get(params.reportId, institutionId) as ActivityReportRow | undefined;
  if (!report) return NextResponse.json({ error: "Informe no encontrado" }, { status: 404 });

  const institution = institutionId
    ? (db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined)
    : null;

  const photoRows = db
    .prepare("SELECT path, mime_type, caption FROM attachments WHERE activity_report_id = ? ORDER BY uploaded_at ASC")
    .all(params.reportId) as { path: string; mime_type: string | null; caption: string | null }[];

  const photos: ActivityReportPhoto[] = [];
  for (const r of photoRows.slice(0, 12)) {
    const abs = resolveAttachmentPath(r.path);
    if (abs && fs.existsSync(abs)) {
      photos.push({ buffer: fs.readFileSync(abs), mime: r.mime_type, caption: r.caption });
    }
  }

  if (report.report_format === "COMUNIDAD") {
    // Formato "Actividades – Comunidad educativa": el estándar va en el propio cuerpo.
    const buffer = await generateInformeActividadDocx({
      institucion: institution?.name || "",
      amie: institution?.amie_code || "",
      anioLectivo: anioCompacto(report.school_year_text || currentSchoolYearSpaced()),
      numero: report.report_number || "",
      tema: report.tema || "",
      informe: parseInforme(report.community_json, institution?.name || ""),
      elaborado: { nombre: report.elaborated_by_name || "", cargo: report.elaborated_by_role || "" },
      aprobado: { nombre: report.approved_by_name || "", cargo: report.approved_by_role || "" },
      fotos: photos.map((p) => ({ buffer: p.buffer, caption: p.caption })),
    });
    const numero = (report.report_number || "").match(/^\d+/)?.[0] || "";
    const nombre = `Informe_actividad_${numero ? numero + "_" : ""}${(report.tema || "actividad").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 60)}`;
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${nombre}.docx"`,
      },
    });
  }

  if (usaFormatos18d02(institutionId)) {
    // Distrito 18D02: «Informe de proyecto de prevención» (E.D1.C1.DE1., Informe General IG-01-2014).
    const act = db.prepare("SELECT start_time FROM activities WHERE id = ? AND institution_id = ?").get(params.id, report.institution_id) as
      | { start_time: string | null }
      | undefined;
    const base = rellenar18d02("informe_proyecto", datosInformeProyecto18d02(report, act?.start_time));
    const buffer = await insertarFotos18d02(base, photos.map((p) => ({ buffer: p.buffer, caption: p.caption })));
    const nombre = (report.tema || report.activity_name || "Informe").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="Informe_Proyecto_${nombre || "actividad"}.docx"`,
      },
    });
  }

  const activity = db
    .prepare("SELECT axis FROM activities WHERE id = ? AND institution_id = ?")
    .get(params.id, report.institution_id) as { axis: ActivityAxis } | undefined;
  const generated = await generateActivityReportDocx({ report, institution, photos });
  const buffer = activity ? injectStandardsIntoDocx(generated, getActivityStandards(activity.axis)) : generated;
  const safe = (report.tema || report.activity_name || "Informe_de_Taller").replace(/[^a-zA-Z0-9-_]/g, "_").slice(0, 80);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Informe_Taller_${safe}.docx"`,
    },
  });
}
