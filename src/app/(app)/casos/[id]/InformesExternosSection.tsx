import Link from "next/link";
import DeleteButton from "@/components/DeleteButton";
import { formatDate, getTodayEcuador } from "@/components/ui";
import { db } from "@/lib/db";
import { estadoInformesExternos, etiquetaMes } from "@/lib/informesExternos";
import { borrarInformeExterno, registrarInformeExterno } from "./informes-externos-actions";

interface Informe {
  id: string;
  report_month: string;
  received_date: string;
  provider: string | null;
  notes: string | null;
}

/** Registro mensual del acompañamiento psicológico externo (representante que no autorizó). */
export default function InformesExternosSection({ caseId, error }: { caseId: string; error: boolean }) {
  const hoy = getTodayEcuador();
  const estado = estadoInformesExternos(caseId, hoy);
  const informes = db
    .prepare("SELECT id, report_month, received_date, provider, notes FROM external_care_reports WHERE case_file_id = ? ORDER BY report_month DESC, received_date DESC")
    .all(caseId) as Informe[];
  if (!estado && informes.length === 0) return null;

  return (
    <section id="informes-externos" className="card scroll-mt-4 p-5">
      <h2 className="text-sm font-semibold text-slate-700">Informes mensuales del acompañamiento externo</h2>
      <p className="mt-1 text-xs text-slate-500">Los entrega el representante que no autorizó la atención del DECE (Art. 21, Acuerdo 00044-A).</p>

      {estado && (
        <ul className="mt-3 space-y-1 text-xs">
          <li className={estado.hayActa ? "text-slate-600" : "font-semibold text-rose-700"}>
            {estado.hayActa ? (
              "✓ Hay un acta de compromiso registrada desde la negativa. Verifique que esté firmada."
            ) : (
              <>
                No consta un acta de compromiso desde la negativa.{" "}
                <Link href={`/casos/${caseId}/corresponsabilidad/nueva`} className="underline">Crear acta</Link>
              </>
            )}
          </li>
          {estado.faltan.length > 0 && <li className="font-semibold text-rose-700">No consta el informe de: {estado.faltan.map(etiquetaMes).join(", ")}.</li>}
          {estado.pendienteEsteMes && <li className="text-amber-800">Pendiente este mes: {etiquetaMes(estado.mesActual)}.</li>}
        </ul>
      )}

      <div className="mt-3 space-y-2">
        {informes.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 text-sm">
            <div>
              <div className="font-medium first-letter:uppercase">{etiquetaMes(i.report_month)}</div>
              <div className="text-xs text-slate-500">
                Recibido el {formatDate(i.received_date)}
                {i.provider ? ` · ${i.provider}` : ""}
              </div>
              {i.notes && <div className="text-xs text-slate-500">{i.notes}</div>}
            </div>
            <DeleteButton
              onDelete={async () => {
                "use server";
                await borrarInformeExterno(i.id, caseId);
              }}
              confirmMessage="¿Borrar este informe mensual y su entrada en la bitácora? Esta acción no se puede deshacer."
            />
          </div>
        ))}
        {informes.length === 0 && <p className="text-sm text-slate-400">Sin informes registrados.</p>}
      </div>

      {estado && (
        <form action={registrarInformeExterno.bind(null, caseId)} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-700 sm:col-span-2">
              Revise las fechas: el informe no puede recibirse en el futuro ni antes del mes que informa.
            </p>
          )}
          <div>
            <label className="label text-xs" htmlFor="ext-mes">Mes que informa</label>
            <input id="ext-mes" type="month" name="report_month" required max={hoy.slice(0, 7)} defaultValue={estado.faltan[0] ?? estado.mesActual} className="input" />
          </div>
          <div>
            <label className="label text-xs" htmlFor="ext-recibido">Fecha en que lo entregó</label>
            <input id="ext-recibido" type="date" name="received_date" required max={hoy} defaultValue={hoy} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label text-xs" htmlFor="ext-proveedor">Institución o profesional que brinda la atención (opcional)</label>
            <input id="ext-proveedor" name="provider" maxLength={200} defaultValue={informes[0]?.provider ?? ""} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label text-xs" htmlFor="ext-notas">Observaciones (opcional)</label>
            <textarea id="ext-notas" name="notes" rows={2} maxLength={1000} className="textarea" />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className="btn-primary text-xs">Registrar informe recibido</button>
          </div>
        </form>
      )}
    </section>
  );
}
