import Link from "next/link";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader, formatDate } from "@/components/ui";
import { DOCUMENT_KINDS, DOCUMENT_KIND_INFO, documentKindLabel } from "@/lib/evidence/classify";
import { searchEvidence } from "@/lib/evidence/store";
import { EvidenceStatusBadge, TEXT_METHOD_LABEL } from "@/components/evidence/EvidenceList";

export const dynamic = "force-dynamic";

const SCOPE_LABEL: Record<string, string> = {
  INSUMO: "Insumo del POA",
  DOCUMENTO: "Físico de un documento",
  GENERAL: "General",
};

export default async function EvidenciasPage({
  searchParams,
}: {
  searchParams: { q?: string; kind?: string; scope?: string; status?: string; retiradas?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE", "AUTORIDAD"]);
  const institutionId = requireInstitutionId(session);
  const retired = searchParams.retiradas === "1";
  const items = searchEvidence(institutionId, {
    q: searchParams.q,
    kind: searchParams.kind || undefined,
    scope: searchParams.scope || undefined,
    status: searchParams.status || undefined,
    retired,
  });
  const kindOptions = DOCUMENT_KINDS.map((k) => ({ value: k, label: DOCUMENT_KIND_INFO[k].label })).sort((a, b) =>
    a.label.localeCompare(b.label, "es")
  );
  const canUpload = session.user.role !== "AUTORIDAD";

  return (
    <div className="space-y-5 pb-16">
      <PageHeader
        title="Evidencias y documentos escaneados"
        description="Respaldo de los insumos del Plan de Acción y de los documentos físicos firmados, digitalizados para buscar en su texto."
        action={
          canUpload ? (
            <Link href="/evidencias/nueva" className="btn-primary">
              📷 Subir evidencia
            </Link>
          ) : undefined
        }
      />

      <form className="card p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end" method="get">
        <label className="block sm:col-span-2">
          <span className="text-xs font-semibold text-slate-600">Buscar en título y texto</span>
          <input name="q" defaultValue={searchParams.q ?? ""} className="input mt-1" placeholder="Ej.: registro de asistencia, 8vo B…" />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Tipo</span>
          <select name="kind" defaultValue={searchParams.kind ?? ""} className="input mt-1">
            <option value="">Todos</option>
            {kindOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Estado</span>
          <select name="status" defaultValue={searchParams.status ?? ""} className="input mt-1">
            <option value="">Todos</option>
            <option value="POR_REVISAR">Por revisar</option>
            <option value="REVISADA">Revisadas</option>
          </select>
        </label>
        <div className="flex gap-2">
          <button className="btn-primary flex-1">Filtrar</button>
          <Link href={retired ? "/evidencias" : "/evidencias?retiradas=1"} className="btn-secondary text-xs whitespace-nowrap">
            {retired ? "Activas" : "Retiradas"}
          </Link>
        </div>
      </form>

      <div className="card overflow-x-auto">
        {items.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            {retired
              ? "No hay evidencias retiradas."
              : "Aún no hay evidencias. Súbelas desde aquí, desde «Gestión documental» del Plan de Acción o con el botón «Subir físico» de cada documento."}
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Evidencia</th>
                <th>Tipo / estándar</th>
                <th>Origen</th>
                <th>Fecha</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id}>
                  <td className="max-w-md">
                    <Link href={`/evidencias/${e.id}`} className="font-semibold text-slate-900 hover:underline">
                      {e.source === "ESCANEO" ? "📷 " : "📄 "}
                      {e.title}
                    </Link>
                    <div className="text-[11px] text-slate-500">
                      {SCOPE_LABEL[e.scope]}
                      {e.insumo_text && e.insumo_text !== e.title ? ` · ${e.insumo_text}` : ""}
                    </div>
                  </td>
                  <td className="text-xs text-slate-600">
                    {documentKindLabel(e.document_kind)}
                    {e.standard_code && <div className="text-[11px] text-slate-400">{e.standard_code}.</div>}
                  </td>
                  <td className="text-xs text-slate-600">
                    {TEXT_METHOD_LABEL[e.text_method]}
                    {e.text_method === "OCR_LOCAL" && typeof e.ocr_confidence === "number" ? ` · ${Math.round(e.ocr_confidence)}%` : ""}
                  </td>
                  <td className="text-xs text-slate-600 whitespace-nowrap">{formatDate(e.document_date || e.created_at)}</td>
                  <td>
                    <EvidenceStatusBadge status={e.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
