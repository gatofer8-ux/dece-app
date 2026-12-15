import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { currentSchoolYearSpaced } from "@/lib/schoolYearText";
import { isoToDmy } from "@/lib/entrevistaPreguntas";
import { getInterviewFormat } from "@/lib/entrevistaPreguntasFormat";
import { injectStandardsIntoDocx } from "@/lib/docxStandards";
import { decisionConsentimiento, generateConsentimientoDocx } from "@/lib/consentimientoPsicosocial";
import { profesionalConsentimiento } from "@/lib/consentimientoProfesional";
import { datosConsentimiento18d02, nombreArchivo18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export async function GET(_req: NextRequest, { params }: { params: { id: string; consentId: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role) || !session.user.institution_id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const institutionId = session.user.institution_id;

  const row = db
    .prepare("SELECT * FROM psychosocial_consents WHERE id = ? AND case_file_id = ? AND institution_id = ?")
    .get(params.consentId, params.id, institutionId) as Record<string, string | null> | undefined;
  if (!row) return NextResponse.json({ error: "Consentimiento no encontrado" }, { status: 404 });
  const v = (k: string) => row[k] || "";

  const inst = db.prepare("SELECT seal_image FROM institutions WHERE id = ?").get(institutionId) as
    | { seal_image: string | null }
    | undefined;
  const prof = profesionalConsentimiento(row.professional_id, session.user.name || "");

  // Distrito 18D02: formato de Estándares de Calidad (tres autorizaciones).
  if (usaFormatos18d02(institutionId)) {
    const est = db
      .prepare("SELECT s.document_id FROM case_files cf JOIN students s ON s.id = cf.student_id WHERE cf.id = ?")
      .get(params.id) as { document_id: string | null } | undefined;
    const ie = db.prepare("SELECT amie_code, address FROM institutions WHERE id = ?").get(institutionId) as
      | { amie_code: string | null; address: string | null }
      | undefined;
    const buf = rellenar18d02(
      "consentimiento",
      datosConsentimiento18d02({
        estudiante: v("student_name"),
        cedulaEstudiante: est?.document_id || "",
        curso: v("course"),
        jornada: v("jornada"),
        fechaIso: row.consent_date,
        representante: v("representative_name"),
        cedulaRepresentante: v("representative_document"),
        telefono: v("representative_phone"),
        servicio: row.decision,
        circulos: row.decision_circulos,
        imagen: row.decision_imagen,
        profesional: prof.nombre,
        institucion: ie ?? null,
      })
    );
    logAudit({ userId: session.user.id, action: "EXPORTAR", entityType: "PsychosocialConsent", entityId: params.consentId, institutionId });
    return respuestaDocx18d02(buf, nombreArchivo18d02("Consentimiento_informado", v("student_name")));
  }

  let buffer = generateConsentimientoDocx({
    letterhead: getInterviewFormat(institutionId).letterhead,
    logoDataUri: inst?.seal_image || null,
    schoolYear: currentSchoolYearSpaced(),
    student: v("student_name"),
    course: v("course"),
    jornada: v("jornada"),
    phone: v("representative_phone"),
    date: isoToDmy(row.consent_date),
    representative: v("representative_name"),
    representativeDocument: v("representative_document"),
    decision: decisionConsentimiento(row.decision),
    reason: v("reason"),
    professional: prof.nombre,
    professionalDocument: prof.cedula,
  });
  buffer = injectStandardsIntoDocx(buffer, "consentimiento_psicosocial");

  logAudit({ userId: session.user.id, action: "EXPORTAR", entityType: "PsychosocialConsent", entityId: params.consentId, institutionId });
  const fileName = `Consentimiento_informado_${(v("student_name") || "estudiante").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9-_]+/g, "_")}.docx`;
  return new NextResponse(buffer, {
    headers: { "Content-Type": DOCX, "Content-Disposition": `attachment; filename="${fileName}"` },
  });
}
