import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { parseActionPlanItems } from "@/lib/actionPlan";
import { parseInsumos } from "@/lib/evidence/insumos";
import { DOCUMENT_KINDS, DOCUMENT_KIND_INFO, documentKindLabel, isDocumentKind } from "@/lib/evidence/classify";
import { evidenceByPlanInsumo, evidenceForDocument, sanitizeSourcePath } from "@/lib/evidence/store";
import EvidenceUploader from "@/components/evidence/EvidenceUploader";
import EvidenceList from "@/components/evidence/EvidenceList";
import type { ActionPlanRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function NuevaEvidenciaPage({
  searchParams,
}: {
  searchParams: { plan?: string; item?: string; insumo?: string; ref?: string; kind?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const kindOptions = DOCUMENT_KINDS.map((k) => ({ value: k, label: DOCUMENT_KIND_INFO[k].label })).sort((a, b) =>
    a.label.localeCompare(b.label, "es")
  );

  let context: React.ReactNode = null;
  let backHref = "/evidencias";
  let backLabel = "Evidencias";
  let existing = null as null | ReturnType<typeof evidenceForDocument>;
  let target: { actionPlanId?: string; planItemId?: string; insumoKey?: string; sourcePath?: string } = {};
  let defaultTitle: string | undefined;

  if (searchParams.plan) {
    const plan = db.prepare("SELECT * FROM action_plans WHERE id = ? AND institution_id = ?").get(searchParams.plan, institutionId) as
      | ActionPlanRow
      | undefined;
    const item = plan ? parseActionPlanItems(plan.items_data).find((i) => i.id === searchParams.item) : undefined;
    const insumo = item ? parseInsumos(item.supplies_inputs).find((i) => i.key === searchParams.insumo) : undefined;
    if (plan && item) {
      target = { actionPlanId: plan.id, planItemId: item.id, insumoKey: insumo?.key };
      defaultTitle = insumo?.text;
      backHref = `/plan-accion/${plan.id}/gestion-documental#item-${item.id}`;
      backLabel = "Gestión documental del POA";
      existing = evidenceByPlanInsumo(plan.id, institutionId).get(`${item.id}::${insumo?.key ?? ""}`) ?? [];
      context = (
        <div className="rounded-lg border border-cyan-200 bg-cyan-50/60 p-3 text-xs text-slate-700 space-y-1">
          <div>
            <span className="font-semibold">Plan de Acción {plan.school_year_text}</span> ·{" "}
            {item.expected_goal_standard?.split("\n")[0] || item.component}
          </div>
          <div className="line-clamp-2">{item.action}</div>
          {insumo && (
            <div className="text-sm font-semibold text-slate-900">
              Insumo / medio de verificación: <span className="font-normal">{insumo.text}</span>
            </div>
          )}
        </div>
      );
    }
  } else {
    const ref = sanitizeSourcePath(searchParams.ref);
    if (ref) {
      target = { sourcePath: ref };
      backHref = ref;
      backLabel = "Volver al documento";
      existing = evidenceForDocument(institutionId, ref);
      const kind = isDocumentKind(searchParams.kind) ? searchParams.kind : null;
      defaultTitle = kind ? `${documentKindLabel(kind)} (físico firmado)` : undefined;
      context = (
        <div className="rounded-lg border border-cyan-200 bg-cyan-50/60 p-3 text-xs text-slate-700">
          Respaldo físico del documento{kind ? <> <strong>{documentKindLabel(kind)}</strong></> : null} ·{" "}
          <Link href={ref} className="text-brand-700 hover:underline">
            ver la versión de SADEX
          </Link>
        </div>
      );
    }
  }

  const kind = isDocumentKind(searchParams.kind) ? searchParams.kind : undefined;

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-16">
      <div className="text-xs font-semibold text-slate-500">
        <Link href={backHref} className="hover:text-slate-800">
          ← {backLabel}
        </Link>
      </div>
      <PageHeader
        title="Subir evidencia"
        description="Escanea o fotografía el documento físico para digitalizarlo, o sube el archivo digital. Queda guardado y vinculado."
      />
      {context}
      <div className="card p-5">
        <EvidenceUploader {...target} documentKind={kind} kindOptions={kindOptions} defaultTitle={defaultTitle} />
      </div>
      {existing && existing.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-700">Ya subidas aquí ({existing.length})</h3>
          <EvidenceList items={existing} />
        </div>
      )}
    </div>
  );
}
