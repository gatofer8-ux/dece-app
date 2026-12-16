import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { generarHorasComplementarias18d02, type HorasComplementariasRow } from "@/lib/formatos18d02HorasComplementarias";
import type { InstitutionRow } from "@/lib/types";

/** «Planificación horas complementarias profesionales DECE» en el Excel del Distrito 18D02. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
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
  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;

  const buffer = generarHorasComplementarias18d02(plan, {
    institucion: ie.name,
    circuito: ie.circuit,
    profesional: { nombre: plan.user_name || "", cargo: plan.user_job_title },
  });
  logAudit({
    userId: session.user.id,
    institutionId,
    action: "EXPORTAR",
    entityType: "HorasComplementarias",
    entityId: plan.id,
    details: `Planificación de horas complementarias ${plan.month}`,
  });
  const persona = (plan.user_name || "profesional").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Horas_complementarias_${plan.month}_${persona}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
