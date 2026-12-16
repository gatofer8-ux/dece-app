import Link from "next/link";
import {
  GUIA_DOCUMENTOS,
  checklistAuditor,
  estandar,
  pasosArchivo,
  rutaDocumento,
  type DocumentoGuia,
} from "@/lib/guiaArchivoFisico";

const ETIQUETA_FUENTE = {
  formato: "lo pide el formato",
  matriz: "lo pide la Matriz",
  recomendacion: "recomendación",
} as const;

/**
 * "Cómo archivar este documento": tutorial de archivo físico con criterio de
 * auditor (carpeta, rótulo, orden, firmas y evidencias que se revisarán).
 */
export default function GuiaArchivoFisico({ documento, abierta = false }: { documento: DocumentoGuia; abierta?: boolean }) {
  const doc = GUIA_DOCUMENTOS[documento];
  const est = estandar(doc.estandar);
  const ruta = rutaDocumento(doc);
  return (
    <details open={abierta} className="rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/20 dark:border-amber-800 text-xs text-slate-700 dark:text-slate-200">
      <summary className="cursor-pointer select-none px-4 py-3 font-semibold text-amber-900 dark:text-amber-200">
        📁 Cómo archivar este documento · guía del auditor ({doc.estandar ? doc.estandar.replace(/\.$/, "") : "sin estándar de la Matriz"})
      </summary>
      <div className="px-4 pb-4 space-y-4">
        <section>
          <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">1. Dónde va</h4>
          <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
            {ruta.map((r, i) => (
              <span key={r} className="flex items-center gap-1">
                {i > 0 && <span className="text-slate-400">›</span>}
                <span className="rounded bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5">{r}</span>
              </span>
            ))}
          </div>
          {est && <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{est.codigo} {est.enunciado}</p>}
          {doc.tambien?.length ? (
            <p className="mt-1 text-[11px]">
              La Matriz también lo cuenta como evidencia de: <strong>{doc.tambien.map((c) => c.replace(/\.$/, "")).join(", ")}</strong>.
              No saque copias con datos personales: en esas carpetas basta anotarlo en el índice.
            </p>
          ) : null}
          {doc.codigoEnArchivo && (
            <p className="mt-1 rounded bg-white/70 dark:bg-slate-800/60 border border-amber-200 dark:border-amber-800 p-2 text-[11px]">
              ⚠️ Observación de auditoría: el archivo del formato distrital está nombrado <strong>{doc.codigoEnArchivo}</strong>, y la Matriz lo
              lista como evidencia de <strong>{doc.estandar}</strong>. Rotule con el código de la Matriz.
            </p>
          )}
        </section>

        <section>
          <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">2. Cómo guardarlo</h4>
          <ol className="list-decimal pl-5 space-y-1">
            {pasosArchivo(doc).map((p) => (
              <li key={p.texto}>
                {p.texto} {p.recomendacion && <span className="text-[10px] text-amber-700 dark:text-amber-400">(recomendación)</span>}
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">3. Antes de archivar, el auditor revisará</h4>
          <ul className="space-y-1">
            {checklistAuditor(doc).map((c) => (
              <li key={c.texto} className="flex items-start gap-2">
                <span aria-hidden>☐</span>
                <span>
                  {c.texto} <span className="text-[10px] text-slate-500">({ETIQUETA_FUENTE[c.fuente]})</span>
                </span>
              </li>
            ))}
            {doc.notas?.map((n) => (
              <li key={n} className="flex items-start gap-2">
                <span aria-hidden>☐</span>
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </section>

        {est && (
          <section>
            <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">4. Evidencias que pide la Matriz para {est.codigo.replace(/\.$/, "")}</h4>
            <ul className="list-disc pl-5 space-y-0.5">
              {est.evidencias.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {est.nivel && <p className="mt-1 font-medium">{est.nivel}</p>}
          </section>
        )}

        <p className="text-[11px] text-slate-500">
          Fuente: Matriz de documentación requerida por estándar (Estándares e Indicadores de Calidad Educativa – Profesionales del
          DECE, Mineduc 2025) y estructura de carpetas del distrito. Lo marcado como «recomendación» es buena práctica de archivo, no
          norma. <Link href="/institucion/archivo-fisico" className="text-brand-700 underline">Ver la guía completa para armar el archivo</Link>
        </p>
      </div>
    </details>
  );
}
