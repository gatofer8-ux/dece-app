"use client";

import { useEffect, useState } from "react";
import { buildWordDocument } from "@/lib/wordExportStyles";

/**
 * Descarga el contenido imprimible (id="printable-content", presente en
 * todas las vistas de impresión) como un documento .doc editable en Word.
 * Usa el truco clásico y ampliamente compatible de servir HTML con
 * extensión .doc: Word lo abre e interpreta como un documento normal, con
 * tablas, negritas y bordes editables — no es una réplica exacta del PDF,
 * pero conserva todo el contenido y el formato básico, listo para ajustar.
 */
function downloadAsWord(fileNamePrefix: string) {
  const content = document.getElementById("printable-content");
  if (!content) return;
  const title = document.title || fileNamePrefix;
  const html = buildWordDocument(content.innerHTML, title);
  const blob = new Blob(["﻿", html], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileNamePrefix}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PrintButton({
  fileNamePrefix = "documento",
  hideWordButton = false,
  className,
}: {
  fileNamePrefix?: string;
  hideWordButton?: boolean;
  className?: string;
}) {
  return (
    <div className={`no-print flex justify-end gap-2 ${className !== undefined ? className : "p-4 bg-slate-100 border-b border-slate-200"}`}>
      {!hideWordButton && (
        <button onClick={() => downloadAsWord(fileNamePrefix)} className="btn-secondary">
          ⬇️ Descargar en Word (editable)
        </button>
      )}
      <UploadPhysicalLink />
      <button onClick={() => window.print()} className="btn-primary">
        🖨️ Imprimir / Guardar como PDF
      </button>
    </div>
  );
}

/** Tipo de documento de las vistas de impresión con membrete propio sin código de estándar. */
const PATH_KINDS: [RegExp, string][] = [
  [/^\/casos\/[^/]+\/corresponsabilidad\//, "acta_corresponsabilidad"],
  [/^\/casos\/[^/]+\/alertas\//, "alerta_notificacion"],
  [/^\/casos\/[^/]+\/asesoramiento-autoridad\//, "registro_atencion_docentes_autoridades"],
  [/^\/atencion-diaria\//, "registro_atencion_diaria"],
];

function kindFromPath(pathname: string): string {
  return PATH_KINDS.find(([re]) => re.test(pathname))?.[1] ?? "";
}

/**
 * Enlace para respaldar el documento físico firmado (escaneado o digital).
 * Toma el tipo de documento del membrete (data-doc-kind) y la ruta actual,
 * para que la evidencia quede vinculada a esta vista.
 */
function UploadPhysicalLink() {
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => {
    // Solo para quien puede subir evidencias (DECE / administrador).
    if (!document.querySelector("[data-can-upload-evidence=\"1\"]")) return;
    const kind = document.querySelector("[data-doc-kind]")?.getAttribute("data-doc-kind") || kindFromPath(window.location.pathname);
    const params = new URLSearchParams({ ref: window.location.pathname });
    if (kind) params.set("kind", kind);
    setHref(`/evidencias/nueva?${params.toString()}`);
  }, []);
  if (!href) return null;
  return (
    <a href={href} className="btn-secondary" title="Sube el documento firmado escaneado (se digitaliza) o su archivo digital">
      📎 Subir físico escaneado
    </a>
  );
}
