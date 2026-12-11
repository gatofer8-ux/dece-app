import Link from "next/link";
import { documentKindLabel } from "@/lib/evidence/classify";
import type { EvidenceListItem } from "@/lib/evidence/store";

export const TEXT_METHOD_LABEL: Record<string, string> = {
  OCR_LOCAL: "Digitalizado (OCR)",
  IA: "Leído con IA",
  TEXTO_DIGITAL: "Texto del archivo",
  NINGUNO: "Sin texto",
};

export function EvidenceStatusBadge({ status }: { status: string }) {
  return status === "REVISADA" ? (
    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">Revisada</span>
  ) : (
    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Por revisar</span>
  );
}

/** Lista compacta de evidencias (para insumos, documentos y el repositorio). */
export default function EvidenceList({ items, showKind = true, empty }: { items: EvidenceListItem[]; showKind?: boolean; empty?: string }) {
  if (items.length === 0) return empty ? <p className="text-xs text-slate-500">{empty}</p> : null;
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {items.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs">
          <span aria-hidden>{e.source === "ESCANEO" ? "📷" : "📄"}</span>
          <Link href={`/evidencias/${e.id}`} className="font-semibold text-slate-900 hover:underline min-w-0 truncate max-w-full sm:max-w-[28rem]">
            {e.title}
          </Link>
          {showKind && e.document_kind && <span className="text-slate-500">{documentKindLabel(e.document_kind)}</span>}
          <span className="text-slate-400">
            {TEXT_METHOD_LABEL[e.text_method] ?? e.text_method}
            {e.text_method === "OCR_LOCAL" && typeof e.ocr_confidence === "number" ? ` · ${Math.round(e.ocr_confidence)}%` : ""}
            {e.page_count && e.page_count > 1 ? ` · ${e.page_count} pág.` : ""}
          </span>
          <span className="ml-auto flex items-center gap-2">
            <EvidenceStatusBadge status={e.status} />
            <a href={`/api/evidencias/${e.id}`} className="text-brand-700 hover:underline" title="Descargar el archivo original">
              ⬇
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}
