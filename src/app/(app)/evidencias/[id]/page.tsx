import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader, formatDateTime } from "@/components/ui";
import { DOCUMENT_KINDS, DOCUMENT_KIND_INFO, documentKindLabel } from "@/lib/evidence/classify";
import { getEvidence, parseEvidencePages } from "@/lib/evidence/store";
import EvidenceReviewForm from "@/components/evidence/EvidenceReviewForm";
import { EvidenceStatusBadge, TEXT_METHOD_LABEL } from "@/components/evidence/EvidenceList";
import { evidenceAiStatus } from "../actions";

export const dynamic = "force-dynamic";

export default async function EvidenciaDetailPage({ params, searchParams }: { params: { id: string }; searchParams: { nuevo?: string } }) {
  const session = await requireRole(["ADMIN", "DECE", "AUTORIDAD"]);
  const institutionId = requireInstitutionId(session);
  const row = getEvidence(params.id, institutionId);
  if (!row) notFound();
  const canEdit = session.user.role !== "AUTORIDAD";

  const files = [
    { filename: row.filename, mime_type: row.mime_type || "", size: row.size || 0 },
    ...parseEvidencePages(row),
  ].map((f, i) => ({ ...f, url: `/api/evidencias/${row.id}?p=${i}` }));
  const uploader = row.uploaded_by_id
    ? (db.prepare("SELECT name FROM users WHERE id = ?").get(row.uploaded_by_id) as { name: string } | undefined)?.name
    : null;
  const ai = canEdit ? await evidenceAiStatus(row.id) : { allowed: false, reason: null };

  const backHref = row.action_plan_id
    ? `/plan-accion/${row.action_plan_id}/gestion-documental#item-${row.plan_item_id}`
    : row.source_path || "/evidencias";
  const kindOptions = DOCUMENT_KINDS.map((k) => ({ value: k, label: DOCUMENT_KIND_INFO[k].label })).sort((a, b) =>
    a.label.localeCompare(b.label, "es")
  );
  const text = row.reviewed_text ?? row.ocr_text ?? "";
  const lowConfidence = row.text_method === "OCR_LOCAL" && typeof row.ocr_confidence === "number" && row.ocr_confidence < 70;

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-16">
      <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-500">
        <Link href={backHref} className="hover:text-slate-800">
          ← {row.action_plan_id ? "Gestión documental del POA" : row.source_path ? "Volver al documento" : "Evidencias"}
        </Link>
        <Link href="/evidencias" className="hover:text-slate-800">
          Todas las evidencias
        </Link>
      </div>
      <PageHeader title={row.title} description={documentKindLabel(row.document_kind) + (row.standard_code ? ` · ${row.standard_code}.` : "")} />

      {searchParams.nuevo && row.status === "POR_REVISAR" && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          ✅ Evidencia guardada.{" "}
          {row.text_method === "NINGUNO"
            ? "No se pudo leer su texto automáticamente; puedes escribirlo abajo."
            : "Revisa el texto digitalizado, corrige lo necesario y pulsa «Guardar revisión»."}
        </div>
      )}
      {row.deleted_at && (
        <div className="rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700">
          Esta evidencia está retirada desde {formatDateTime(row.deleted_at)}: no cuenta como respaldo.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="card p-4 space-y-3 lg:sticky lg:top-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <EvidenceStatusBadge status={row.status} />
            <span>{row.source === "ESCANEO" ? "📷 Escaneado / foto" : "📄 Archivo digital"}</span>
            <span>· {TEXT_METHOD_LABEL[row.text_method]}</span>
            {row.text_method === "OCR_LOCAL" && typeof row.ocr_confidence === "number" && (
              <span className={lowConfidence ? "font-semibold text-amber-700" : ""}>· lectura {Math.round(row.ocr_confidence)}%</span>
            )}
          </div>
          {lowConfidence && (
            <p className="rounded border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800">
              Lectura baja (letra manuscrita o foto poco nítida): revisa el texto con cuidado
              {ai.allowed ? " o usa «Mejorar lectura con IA»." : "."}
            </p>
          )}
          {files.map((f, i) => (
            <div key={i} className="space-y-1">
              {f.mime_type.startsWith("image/") && f.mime_type !== "image/heic" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`${f.url}&inline=1`} alt={`Página ${i + 1} de ${row.title}`} className="w-full rounded border border-slate-200" />
              ) : (
                <div className="flex items-center gap-3 rounded border border-slate-200 bg-slate-50 p-4 text-sm">
                  <span className="text-3xl" aria-hidden>
                    📄
                  </span>
                  <span className="min-w-0 truncate">{f.filename}</span>
                </div>
              )}
              <div className="flex gap-3 text-xs">
                {(f.mime_type === "application/pdf" || f.mime_type.startsWith("image/")) && (
                  <a href={`${f.url}&inline=1`} target="_blank" rel="noopener" className="text-brand-700 hover:underline">
                    Abrir {files.length > 1 ? `página ${i + 1}` : "original"} ↗
                  </a>
                )}
                <a href={f.url} className="text-brand-700 hover:underline">
                  Descargar
                </a>
              </div>
            </div>
          ))}
          <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-[11px] text-slate-500 border-t border-slate-100 pt-2">
            {row.insumo_text && (
              <>
                <dt>Insumo</dt>
                <dd className="text-slate-700">{row.insumo_text}</dd>
              </>
            )}
            {row.source_path && (
              <>
                <dt>Documento</dt>
                <dd>
                  <Link href={row.source_path} className="text-brand-700 hover:underline">
                    ver en SADEX
                  </Link>
                </dd>
              </>
            )}
            <dt>Subido</dt>
            <dd>
              {formatDateTime(row.created_at)}
              {uploader ? ` · ${uploader}` : ""}
            </dd>
          </dl>
        </div>

        <div className="card p-5">
          <EvidenceReviewForm
            id={row.id}
            canEdit={canEdit}
            title={row.title}
            documentKind={row.document_kind ?? ""}
            documentDate={row.document_date ?? ""}
            text={text}
            notes={row.notes ?? ""}
            kindOptions={kindOptions}
            kindLocked={false}
            ai={ai}
            retired={!!row.deleted_at}
            backHref={backHref}
          />
        </div>
      </div>
    </div>
  );
}
