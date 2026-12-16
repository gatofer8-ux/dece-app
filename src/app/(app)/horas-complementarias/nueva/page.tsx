import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import { profesionalesDece } from "@/lib/formatos18d02HorasComplementarias";
import { crearHorasComplementarias } from "../actions";

export default async function NuevaHorasComplementariasPage({ searchParams }: { searchParams: { error?: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) redirect("/horas-complementarias");
  const equipo = session.user.role === "ADMIN" ? profesionalesDece(institutionId) : [];
  const hoy = new Date();
  const siguiente = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
  const mesSugerido = `${siguiente.getFullYear()}-${String(siguiente.getMonth() + 1).padStart(2, "0")}`;
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Nueva planificación de horas complementarias" action={<Link href="/horas-complementarias" className="btn-secondary">← Volver</Link>} />
      {searchParams.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          Indique el mes{session.user.role === "ADMIN" ? " y el profesional" : ""}.
        </div>
      )}
      <form action={crearHorasComplementarias} className="card p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="month">Mes *</label>
            <input id="month" name="month" type="month" required defaultValue={mesSugerido} className="input" />
          </div>
          {session.user.role === "ADMIN" && (
            <div>
              <label className="label" htmlFor="user_id">Profesional DECE *</label>
              <select id="user_id" name="user_id" required className="input" defaultValue="">
                <option value="" disabled>Seleccione…</option>
                {equipo.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        <p className="text-xs text-slate-500">Jornada habitual (se puede cambiar día por día). Escríbala como en el formato, p. ej. «7H00», «15H30», «13H30 - 15H30».</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="default_entry">Hora de ingreso</label>
            <input id="default_entry" name="default_entry" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="default_exit">Hora de salida</label>
            <input id="default_exit" name="default_exit" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="default_complementary">Horas complementarias</label>
            <input id="default_complementary" name="default_complementary" className="input" />
          </div>
        </div>
        <button type="submit" className="btn-primary">Crear y planificar los días</button>
      </form>
    </div>
  );
}
