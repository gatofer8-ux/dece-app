import Link from "next/link";
import { formatDate, getTodayEcuador } from "@/components/ui";
import { estadoInformesExternos, etiquetaMes } from "@/lib/informesExternos";
import { MIN_MOTIVO_RIESGO } from "@/lib/acercamientoEstudiante";
import type { ConsentimientoCaso } from "@/lib/consentimientoCaso";
import { registrarRiesgoSinAutorizacion } from "./acercamiento-actions";

/** Aviso permanente: el representante no autorizó y el DECE no puede acercarse al estudiante. */
export function AvisoNoAutorizacion({ caseId, negativa }: { caseId: string; negativa: ConsentimientoCaso | null }) {
  if (!negativa) return null;
  const faltan = estadoInformesExternos(caseId, getTodayEcuador())?.faltan ?? [];
  return (
    <div role="alert" className="mb-4 rounded-r-md border-l-4 border-rose-600 bg-rose-50 p-4 text-rose-900">
      <h3 className="text-sm font-semibold">⛔ El representante NO AUTORIZÓ la atención psicosocial ({formatDate(negativa.fecha)})</h3>
      <p className="mt-1 text-xs">
        <strong>No se acerque al estudiante</strong> para entrevistas, sesiones ni acompañamiento, salvo que exista una situación de riesgo.
      </p>
      <p className="mt-1 text-xs">
        Sí corresponde: trabajar con el representante (
        <Link href={`/casos/${caseId}/corresponsabilidad/nueva`} className="font-semibold underline">acta de compromiso</Link>
        ), el seguimiento institucional con docentes y, si hay indicios de vulneración de derechos, activar el protocolo.
      </p>
      <p className="mt-1 text-xs">
        <strong>El representante debe informar cada mes</strong> del acompañamiento psicológico externo del estudiante. Si no firma el acta o no
        informa mensualmente, elabore el{" "}
        <Link href={`/casos/${caseId}/hecho-violencia/nueva`} className="font-semibold underline">reporte de hecho de violencia</Link> y remítalo a la
        máxima autoridad para activar la ruta por negligencia (Art. 21, Acuerdo MINEDEC-MINEDEC-2026-00044-A).
      </p>
      {faltan.length > 0 && (
        <p className="mt-2 text-xs font-semibold">
          ⚠️ No consta el informe de: {faltan.map(etiquetaMes).join(", ")}.{" "}
          <Link href={`/casos/${caseId}#informes-externos`} className="underline">Registrar un informe recibido</Link>
        </p>
      )}
    </div>
  );
}

/** Reemplaza el formulario de entrevista mientras no conste la situación de riesgo. */
export function FrenoEntrevistaEstudiante({
  caseId,
  negativa,
  formato,
  falta,
}: {
  caseId: string;
  negativa: ConsentimientoCaso;
  formato: "semiestructurada" | "preguntas";
  falta: boolean;
}) {
  return (
    <div className="max-w-3xl space-y-4">
      <AvisoNoAutorizacion caseId={caseId} negativa={negativa} />
      {formato === "semiestructurada" && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-800">La entrevista es con el representante, sin el estudiante</h3>
          <p className="mt-1 text-xs text-slate-500">Puede realizarla: la negativa solo impide acercarse al estudiante.</p>
          <Link href={`/casos/${caseId}/entrevistas/nueva?con=representante`} className="btn-secondary mt-3 inline-block text-xs">
            Continuar con el representante
          </Link>
        </div>
      )}
      <form action={registrarRiesgoSinAutorizacion.bind(null, caseId, formato)} className="card space-y-3 p-5">
        <h3 className="text-sm font-semibold text-slate-800">Existe una situación de riesgo</h3>
        <p className="text-xs text-slate-500">El motivo queda registrado en la bitácora del caso con su nombre y la fecha. Vale solo por hoy.</p>
        {falta && (
          <p role="alert" className="text-xs font-semibold text-rose-700">
            Describa la situación de riesgo (mínimo {MIN_MOTIVO_RIESGO} caracteres) y marque la confirmación.
          </p>
        )}
        <div>
          <label className="label text-xs" htmlFor="motivo-riesgo">¿Cuál es la situación de riesgo?</label>
          <textarea id="motivo-riesgo" name="motivo" rows={3} required minLength={MIN_MOTIVO_RIESGO} maxLength={1000} className="textarea" />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirma" required className="mt-1" />
          <span>Confirmo que hay una situación de riesgo que justifica acercarme al estudiante sin la autorización del representante.</span>
        </label>
        <div className="flex gap-3">
          <Link href={`/casos/${caseId}`} className="btn-secondary">Volver al caso</Link>
          <button type="submit" className="btn-primary">Registrar y continuar</button>
        </div>
      </form>
    </div>
  );
}
