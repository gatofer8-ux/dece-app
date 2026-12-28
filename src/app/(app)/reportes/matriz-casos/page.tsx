import Link from "next/link";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { getSelectedSchoolYear, ensureDefaultSchoolYear } from "@/lib/schoolYear";
import { PageHeader } from "@/components/ui";
import MatrizCasosEditor, { type FilaVista } from "@/components/matriz-casos/MatrizCasosEditor";
import { ESTANDAR_MATRIZ, filasIncompletas, resumen } from "@/lib/matrizCasosAtendidos";
import { obtenerOCrearMatriz, matrizAlDia, contarExcluidas, listarFilas, listarAccesos, cursosDeInstitucion, profesionalesDeMatriz } from "@/lib/matrizCasosAtendidosDb";
import { guardarFila, quitarFila, cambiarBloqueoFila } from "./actions";
import AccionesMatriz from "./AccionesMatriz";
import EnlacesMatriz from "./EnlacesMatriz";

export const metadata = { title: "Matriz de casos atendidos" };
export const dynamic = "force-dynamic";

export default async function MatrizCasosPage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  // Con «Todos los años» se trabaja la matriz del año lectivo activo.
  const anio = (await getSelectedSchoolYear(institutionId)) || ensureDefaultSchoolYear(institutionId);

  if (!anio) {
    return (
      <div className="space-y-4">
        <PageHeader title="Matriz de casos atendidos" description="Registro de Casos de Riesgo Psicosocial del DECE." />
        <p className="card p-4 text-sm text-slate-700">No hay un año lectivo configurado. Créelo en «Años lectivos» para trabajar la matriz.</p>
      </div>
    );
  }

  // Se actualiza sola con los expedientes al abrirla (si no está bloqueada).
  const m = matrizAlDia(obtenerOCrearMatriz(institutionId, { id: anio.id, name: anio.name }));
  const excluidas = contarExcluidas(m.id);
  const filas = listarFilas(m.id);
  const vista: FilaVista[] = filas.map((f) => ({ ...f, editable: true }));
  const r = resumen(filas);
  const incompletas = filasIncompletas(filas);
  const accesos = listarAccesos(m.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Matriz de casos atendidos"
        description={`Año lectivo ${anio.name}. Estándar ${ESTANDAR_MATRIZ.codigo} «${ESTANDAR_MATRIZ.nombre}»: ${ESTANDAR_MATRIZ.descripcion}`}
        action={
          <Link href="/reportes" className="btn-secondary text-sm">
            ← Reportes
          </Link>
        }
      />

      <AccionesMatriz matrixId={m.id} bloqueada={!!m.locked} ultimaSync={m.last_sync_at} excluidas={excluidas} />

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Total", r.total],
          ["Vulnerabilidad", r.porTipo.VULNERABILIDAD],
          ["Psicosocial", r.porTipo.PSICOSOCIAL],
          ["NEE", r.porTipo.NEE],
        ].map(([t, v]) => (
          <div key={String(t)} className="card p-3">
            <p className="text-xs text-slate-500">{t}</p>
            <p className="text-2xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      {incompletas.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {incompletas.length} caso(s) con datos por completar ({[...new Set(incompletas.flatMap((x) => x.faltan))].join(", ")}). Aparecen marcados con «Falta»; complételos antes de
          entregar la matriz.
        </div>
      )}

      <MatrizCasosEditor
        filas={vista}
        cursos={cursosDeInstitucion(institutionId, m.id)}
        profesionales={profesionalesDeMatriz(institutionId, m.id)}
        matrizBloqueada={!!m.locked}
        puedeAgregar
        guardar={guardarFila.bind(null, m.id)}
        quitar={quitarFila.bind(null, m.id)}
        bloquear={cambiarBloqueoFila.bind(null, m.id)}
      />

      <EnlacesMatriz
        matrixId={m.id}
        finAnio={anio.end_date?.slice(0, 10) || ""}
        accesos={accesos.map((a) => ({
          id: a.id,
          profesional: a.professional_name,
          codigo: a.access_code,
          activo: !!a.active,
          vence: a.expires_at,
          ultimoUso: a.last_used_at,
          usos: a.uses,
        }))}
      />
    </div>
  );
}
