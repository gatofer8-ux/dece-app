import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { datosInstitucion18d02, rellenar18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosVerificables18d02, semanasDelMes, type HorasComplementariasRow } from "@/lib/formatos18d02HorasComplementarias";
import type { InstitutionRow } from "@/lib/types";

/**
 * Informe de verificables (cumplimiento de las horas complementarias) en el Word del Distrito 18D02.
 * ?semana=N para una semana del mes (sin semana: el mes completo) y ?entrega=AAAA-MM-DD.
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE", "AUTORIDAD"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) return NextResponse.json({ error: "Este formato es el del Distrito 18D02." }, { status: 404 });
  const plan = db
    .prepare(
      `SELECT h.*, u.name AS user_name, u.job_title AS user_job_title FROM dece_complementary_hours h LEFT JOIN users u ON u.id = h.user_id
       WHERE h.id = ? AND h.institution_id = ?`
    )
    .get(params.id, institutionId) as (HorasComplementariasRow & { user_name: string | null; user_job_title: string | null }) | undefined;
  if (!plan) return new NextResponse("Planificación no encontrada", { status: 404 });

  const sp = req.nextUrl.searchParams;
  const totalSemanas = semanasDelMes(plan.month).length;
  const n = Number(sp.get("semana"));
  const semana = Number.isInteger(n) && n >= 1 && n <= totalSemanas ? n : null;
  const entregaParam = sp.get("entrega") || "";
  const entrega = /^\d{4}-\d{2}-\d{2}$/.test(entregaParam)
    ? entregaParam
    : new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" });

  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  const buffer = rellenar18d02(
    "verificables_horas",
    datosVerificables18d02(plan, {
      circuito: ie.circuit,
      ciudad: datosInstitucion18d02(ie).ciudad,
      profesional: { nombre: plan.user_name || "", cargo: plan.user_job_title },
      semana,
      entrega,
    })
  );
  logAudit({
    userId: session.user.id,
    institutionId,
    action: "EXPORTAR",
    entityType: "HorasComplementarias",
    entityId: plan.id,
    details: `Informe de verificables ${plan.month}${semana ? ` semana ${semana}` : ""}`,
  });
  const persona = (plan.user_name || "profesional").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Verificables_horas_${plan.month}${semana ? `_semana${semana}` : ""}_${persona}.docx"`,
      "Cache-Control": "no-store",
    },
  });
}
