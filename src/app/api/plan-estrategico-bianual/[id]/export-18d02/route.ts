import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { generarBianual18d02 } from "@/lib/formatos18d02PlanAccion";
import type { StrategicBianualPlanRow } from "@/lib/types";

/** E.D1.C3.DE5. Plan Estratégico Bianual en el Excel del Distrito 18D02. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE", "AUTORIDAD", "DISTRITO"]);
  const institutionId = session.user.role === "DISTRITO" ? null : requireInstitutionId(session);

  let query = "SELECT sp.*, i.name as inst_name FROM strategic_plans_bianual sp JOIN institutions i ON i.id = sp.institution_id WHERE sp.id = ?";
  const queryParams: string[] = [params.id];
  if (institutionId) {
    query += " AND sp.institution_id = ?";
    queryParams.push(institutionId);
  }
  const plan = db.prepare(query).get(...queryParams) as (StrategicBianualPlanRow & { inst_name: string }) | undefined;
  if (!plan) return new NextResponse("Plan Estratégico Bianual no encontrado", { status: 404 });
  if (!usaFormatos18d02(plan.institution_id)) {
    return NextResponse.json({ error: "Este formato es el del Distrito 18D02." }, { status: 404 });
  }

  const buffer = generarBianual18d02(plan, { nombre: plan.inst_name });
  logAudit({
    userId: session.user.id,
    institutionId: plan.institution_id,
    action: "EXPORTAR",
    entityType: "plan_estrategico_bianual",
    entityId: plan.id,
    details: "Plan Estratégico Bianual (formato 18D02)",
  });
  const periodo = (plan.period_text || "").replace(/[^0-9A-Za-z-]+/g, "_");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Plan_Estrategico_Bianual_DECE_${periodo}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
