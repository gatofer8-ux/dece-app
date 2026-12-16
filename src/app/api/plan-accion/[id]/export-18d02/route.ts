import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { generarPlanAccion18d02, generarSeguimientoPlan18d02 } from "@/lib/formatos18d02PlanAccion";
import { evidenceByPlanInsumo } from "@/lib/evidence/store";
import type { ActionPlanRow } from "@/lib/types";

/**
 * E.D1.C3.DE5. del Distrito 18D02 en el Excel del distrito.
 * ?formato=plan (Plan de Acción DECE) | seguimiento (Matriz de seguimiento del plan)
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE", "AUTORIDAD", "DISTRITO"]);
  const institutionId = session.user.role === "DISTRITO" ? null : requireInstitutionId(session);
  const formato = req.nextUrl.searchParams.get("formato") || "plan";
  if (formato !== "plan" && formato !== "seguimiento") return NextResponse.json({ error: "Formato no válido" }, { status: 400 });

  let query = "SELECT ap.*, i.name as inst_name FROM action_plans ap JOIN institutions i ON i.id = ap.institution_id WHERE ap.id = ?";
  const queryParams: string[] = [params.id];
  if (institutionId) {
    query += " AND ap.institution_id = ?";
    queryParams.push(institutionId);
  }
  const plan = db.prepare(query).get(...queryParams) as (ActionPlanRow & { inst_name: string }) | undefined;
  if (!plan) return new NextResponse("Plan de Acción no encontrado", { status: 404 });
  if (!usaFormatos18d02(plan.institution_id)) {
    return NextResponse.json({ error: "Este formato es el del Distrito 18D02." }, { status: 404 });
  }

  const ie = { nombre: plan.inst_name };
  const { buffer } =
    formato === "plan"
      ? generarPlanAccion18d02(plan, ie)
      : generarSeguimientoPlan18d02(plan, ie, evidenceByPlanInsumo(plan.id, plan.institution_id));
  logAudit({
    userId: session.user.id,
    institutionId: plan.institution_id,
    action: "EXPORTAR",
    entityType: "plan_accion",
    entityId: plan.id,
    details: formato === "plan" ? "Plan de Acción DECE (formato 18D02)" : "Matriz de seguimiento del Plan de Acción (formato 18D02)",
  });
  const anio = (plan.school_year_text || "").replace(/[^0-9A-Za-z-]+/g, "_");
  const archivo = formato === "plan" ? `Plan_Accion_DECE_${anio}.xlsx` : `Seguimiento_Plan_Accion_DECE_${anio}.xlsx`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${archivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
