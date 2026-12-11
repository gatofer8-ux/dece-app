"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadEvidence } from "@/app/(app)/evidencias/actions";

type Mode = "ESCANEO" | "DIGITAL";

interface Props {
  actionPlanId?: string;
  planItemId?: string;
  insumoKey?: string;
  sourcePath?: string;
  documentKind?: string;
  /** Tipos de documento para elegir (vacío = detectar automáticamente). */
  kindOptions: { value: string; label: string }[];
  defaultTitle?: string;
}

const MAX_TOTAL = 24 * 1024 * 1024;
const MAX_SIDE = 2400;
const SCAN_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
const DIGITAL_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/jpeg,image/png,image/webp";

/** Reduce fotos grandes del celular (más rápido de subir y de leer), sin tocar PDF ni otros formatos. */
async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function fmtSize(n: number) {
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export default function EvidenceUploader(props: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("ESCANEO");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [title, setTitle] = useState(props.defaultTitle ?? "");
  const [kind, setKind] = useState(props.documentKind ?? "");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const urls = files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : ""));
    setPreviews(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);

  async function addFiles(list: FileList | null, replace: boolean) {
    if (!list || list.length === 0) return;
    setError(null);
    const incoming = Array.from(list);
    const pdfOrDoc = incoming.find((f) => !f.type.startsWith("image/"));
    if (mode === "DIGITAL" || pdfOrDoc) {
      // Un PDF / Word / Excel es un documento completo: reemplaza lo elegido.
      setFiles([pdfOrDoc ?? incoming[0]]);
      return;
    }
    const shrunk = await Promise.all(incoming.map(shrinkImage));
    setFiles((prev) => {
      const base = replace || prev.some((f) => !f.type.startsWith("image/")) ? [] : prev;
      return [...base, ...shrunk].slice(0, 10);
    });
  }

  function removeAt(i: number) {
    setFiles((prev) => prev.filter((_, j) => j !== i));
  }

  function move(i: number, d: -1 | 1) {
    setFiles((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  async function submit() {
    if (files.length === 0) {
      setError(mode === "ESCANEO" ? "Toma una foto o elige el escaneo." : "Elige el archivo digital.");
      return;
    }
    const total = files.reduce((a, f) => a + f.size, 0);
    if (total > MAX_TOTAL) {
      setError(`El documento pesa ${fmtSize(total)}; el máximo es 24 MB. Sube menos páginas o fotos más livianas.`);
      return;
    }
    setBusy(true);
    setError(null);
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f, f.name));
    fd.append("source", mode);
    if (props.actionPlanId) fd.append("action_plan_id", props.actionPlanId);
    if (props.planItemId) fd.append("plan_item_id", props.planItemId);
    if (props.insumoKey) fd.append("insumo_key", props.insumoKey);
    if (props.sourcePath) fd.append("source_path", props.sourcePath);
    if (kind) fd.append("document_kind", kind);
    if (title.trim()) fd.append("title", title.trim());
    if (date) fd.append("document_date", date);
    try {
      const r = await uploadEvidence(fd);
      if (!r.ok) {
        setError(r.error);
        setBusy(false);
        return;
      }
      router.push(`/evidencias/${r.id}?nuevo=1`);
    } catch (e: any) {
      setError(e?.message?.includes("Body exceeded") ? "El archivo es demasiado grande." : "No se pudo subir. Revisa tu conexión e inténtalo de nuevo.");
      setBusy(false);
    }
  }

  const tab = (m: Mode, label: string, hint: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        setFiles([]);
        setError(null);
      }}
      className={`flex-1 rounded-lg border px-3 py-2.5 text-left transition ${
        mode === m ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-slate-200 bg-white hover:bg-slate-50"
      }`}
      aria-pressed={mode === m}
    >
      <div className="text-sm font-semibold text-slate-900">{label}</div>
      <div className="text-[11px] text-slate-500">{hint}</div>
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2">
        {tab("ESCANEO", "📷 Escaneado o foto", "Se digitaliza solo: SADEX lee el texto (OCR)")}
        {tab("DIGITAL", "📄 Archivo digital", "PDF, Word o Excel: se guarda y se lee su texto")}
      </div>

      {mode === "ESCANEO" ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary text-sm" onClick={() => cameraRef.current?.click()} disabled={busy}>
              📸 Tomar foto {files.length > 0 && files[0].type.startsWith("image/") ? "de otra página" : ""}
            </button>
            <button type="button" className="btn-secondary text-sm" onClick={() => pickRef.current?.click()} disabled={busy}>
              🖼️ Elegir fotos o PDF escaneado
            </button>
          </div>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files, false);
              e.target.value = "";
            }}
          />
          <input
            ref={pickRef}
            type="file"
            accept={SCAN_ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files, false);
              e.target.value = "";
            }}
          />
          <p className="text-[11px] text-slate-500">
            Consejo: foto de frente, con buena luz y la hoja completa. Puedes sumar hasta 10 páginas del mismo documento.
          </p>
        </div>
      ) : (
        <div>
          <label className="btn-secondary text-sm cursor-pointer inline-flex">
            📂 Elegir archivo
            <input
              type="file"
              accept={DIGITAL_ACCEPT}
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files, true);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      )}

      {files.length > 0 && (
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Páginas seleccionadas">
          {files.map((f, i) => (
            <li key={i} className="rounded-lg border border-slate-200 bg-white p-1.5 text-[11px] text-slate-600">
              {previews[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previews[i]} alt={`Página ${i + 1}`} className="h-28 w-full object-cover rounded" />
              ) : (
                <div className="h-28 flex items-center justify-center rounded bg-slate-50 text-3xl">📄</div>
              )}
              <div className="mt-1 truncate" title={f.name}>
                {files.length > 1 ? `Pág. ${i + 1} · ` : ""}
                {f.name}
              </div>
              <div className="flex items-center justify-between">
                <span>{fmtSize(f.size)}</span>
                <span className="flex gap-1">
                  {files.length > 1 && (
                    <>
                      <button type="button" onClick={() => move(i, -1)} aria-label="Subir página" className="px-1 hover:text-slate-900">
                        ↑
                      </button>
                      <button type="button" onClick={() => move(i, 1)} aria-label="Bajar página" className="px-1 hover:text-slate-900">
                        ↓
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => removeAt(i)} aria-label="Quitar" className="px-1 text-red-600 hover:text-red-800">
                    ✕
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block sm:col-span-3">
          <span className="text-xs font-semibold text-slate-600">Título (opcional)</span>
          <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Se completa solo si lo dejas vacío" />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-xs font-semibold text-slate-600">Tipo de documento</span>
          <select className="input mt-1" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Detectar automáticamente</option>
            {props.kindOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">Fecha del documento</span>
          <input type="date" className="input mt-1" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={submit} disabled={busy || files.length === 0}>
          {busy ? "⏳ Guardando y digitalizando…" : mode === "ESCANEO" ? "Subir y digitalizar" : "Subir archivo"}
        </button>
        {busy && (
          <span className="text-xs text-slate-500" role="status">
            {mode === "ESCANEO" ? "Leyendo el texto en el servidor; puede tardar unos 20 segundos por página." : "Guardando y leyendo el texto…"}
          </span>
        )}
      </div>
      <p className="text-[11px] text-slate-400">
        Todo se procesa en el servidor de SADEX. Después podrás revisar y corregir el texto antes de darlo por válido.
      </p>
    </div>
  );
}
