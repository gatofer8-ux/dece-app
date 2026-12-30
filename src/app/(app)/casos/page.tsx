import { parseStudentRole, STUDENT_ROLE_LABELS } from "@/lib/studentRole";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader, EmptyState, formatDate, getTodayEcuador } from "@/components/ui";
import {
  CASE_STATUS_LABELS,
  CASE_PRIORITY_LABELS,
  RISK_TYPE_LABELS,
  type CaseFileRow,
} from "@/lib/types";
import { priorityStyle, caseStatusStyle, riskTypeStyle } from "@/lib/statusColors";
import { getUserCoverage, buildCoverageSqlFilter } from "@/lib/distributivo";
import { getInactiveCases } from "@/lib/caseAlerts";
import { casosConInformesFaltantes, etiquetaMes } from "@/lib/informesExternos";
import { getCasesCustodyMap } from "@/lib/physicalCustodyAudit";

export default async function CasosPage({
  searchParams,
}: {
  searchParams?: { estado?: string; prioridad?: string; riesgo?: string; q?: string; alerta?: string; custodia?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const coverage = await getUserCoverage(session.user.id, institutionId, session.user.role);

  const { estado, prioridad, riesgo, q, alerta, custodia } = searchParams || {};
  let where = "WHERE cf.institution_id = ?";
  const params: any[] = [institutionId];

  if (!coverage.isAllInstitutional) {
    const coverageFilter = buildCoverageSqlFilter(coverage, "s");
    if (coverageFilter.sql !== "1=1" && coverageFilter.sql !== "1=0") {
      where += ` AND (cf.opened_by_id = ? OR cf.assigned_to_id = ? OR ${coverageFilter.sql})`;
      params.push(session.user.id, session.user.id, ...coverageFilter.params);
    } else {
      where += " AND (cf.opened_by_id = ? OR cf.assigned_to_id = ?)";
      params.push(session.user.id, session.user.id);
    }
  }
  if (estado) {
    where += " AND cf.status = ?";
    params.push(estado);
  } else {
    where += " AND cf.status != 'CERRADO'";
  }
  if (prioridad) {
    where += " AND cf.priority = ?";
    params.push(prioridad);
  }
  if (riesgo) {
    where += " AND cf.risk_type = ?";
    params.push(riesgo);
  }
  if (q) {
    where += " AND (s.full_name LIKE ? OR cf.code LIKE ?)";
    params.push(`%${q}%`, `%${q}%`);
  }

  let cases = db
    .prepare(
      `SELECT cf.*, s.full_name as student_name, s.course as student_course
       FROM case_files cf JOIN students s ON s.id = cf.student_id
       ${where}
       ORDER BY cf.priority = 'ALTA' DESC, cf.created_at DESC
       LIMIT 300`
    )
    .all(...params) as (CaseFileRow & { student_name: string; student_course: string })[];

  let inactivitySummary = {
    totalOpenCases: 0,
    alertCasesCount: 0,
    urgentAlertCasesCount: 0,
    cases: [] as import("@/lib/caseAlerts").InactiveCaseItem[],
  };
  try {
    inactivitySummary = getInactiveCases(institutionId, 30);
  } catch (err) {
    console.error("[casos] Error consultando casos inactivos:", err);
  }
  const inactiveMap = new Map(inactivitySummary.cases.map((c) => [c.id, c]));

  let informesFaltantes = new Map<string, string[]>();
  try {
    informesFaltantes = casosConInformesFaltantes(institutionId, getTodayEcuador());
  } catch (err) {
    console.error("[casos] Error consultando informes externos:", err);
  }
  const conInformeFaltante = cases.filter((c) => informesFaltantes.has(c.id)).length;
  if (alerta === "informe_externo") {
    cases = cases.filter((c) => informesFaltantes.has(c.id));
  }

  if (alerta === "sin_contacto") {
    cases = cases.filter((c) => inactiveMap.has(c.id));
  }

  const custodyMap = getCasesCustodyMap(cases.map((c) => c.id));

  if (custodia === "conforme") {
    cases = cases.filter((c) => {
      const it = custodyMap.get(c.id);
      return it && it.total > 0 && it.complianceRate === 100;
    });
  } else if (custodia === "proceso") {
    cases = cases.filter((c) => {
      const it = custodyMap.get(c.id);
      return it && it.total > 0 && it.complianceRate < 100 && it.physicalOnly > 0;
    });
  } else if (custodia === "pendiente") {
    cases = cases.filter((c) => {
      const it = custodyMap.get(c.id);
      return it && it.total > 0 && it.pending > 0;
    });
  } else if (custodia === "sin_docs") {
    cases = cases.filter((c) => {
      const it = custodyMap.get(c.id);
      return !it || it.total === 0;
    });
  }

  return (
    <div>
      <PageHeader
        title="Casos y fichas de atención"
        description="Registro de casos de riesgo psicosocial y su seguimiento."
        action={
          <div className="flex items-center gap-2">
            <Link
              href="/casos/importar"
              className="btn-secondary flex items-center gap-1.5 text-xs sm:text-sm"
              title="Cargar matriz Excel de estudiantes en vulnerabilidad y abrir casos en lote"
            >
              <span>📥</span>
              <span>Importar matriz</span>
            </Link>
            <Link href="/casos/nuevo" className="btn-primary">
              + Nuevo caso
            </Link>
          </div>
        }
      />

      {/* Banner Preventivo de Casos en Abandono (>30 días sin conversación) */}
      {inactivitySummary.alertCasesCount > 0 && alerta !== "sin_contacto" && (
        <div className="mb-4 p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-2.5">
            <span className="text-xl mt-0.5">⚠️</span>
            <div>
              <div className="font-bold text-sm text-amber-950">
                Alerta de Abandono: {inactivitySummary.alertCasesCount} caso(s) sin contacto con estudiante o representante (+30 días)
              </div>
              <p className="text-amber-800 mt-0.5">
                Existen expedientes abiertos que no registran entrevistas, visitas, llamadas ni esquelas en más de un mes.
              </p>
            </div>
          </div>
          <Link
            href="/casos?alerta=sin_contacto"
            className="btn-primary text-xs font-bold px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white shrink-0 flex items-center gap-1"
          >
            <span>👁️</span> Ver casos en riesgo ({inactivitySummary.alertCasesCount}) →
          </Link>
        </div>
      )}

      {/* Representante que no autorizó y no ha entregado el informe mensual (Art. 21, Acuerdo 00044-A) */}
      {(conInformeFaltante > 0 || alerta === "informe_externo") && (
        <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 flex items-center justify-between gap-2">
          <span>
            📄 <strong>{conInformeFaltante} caso(s) sin el informe mensual</strong> del acompañamiento psicológico externo (representante que no autorizó).
          </span>
          <Link href={alerta === "informe_externo" ? "/casos" : "/casos?alerta=informe_externo"} className="text-rose-700 hover:underline font-bold shrink-0">
            {alerta === "informe_externo" ? "Quitar filtro ✕" : "Ver casos →"}
          </Link>
        </div>
      )}

      {alerta === "sin_contacto" && (
        <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 flex items-center justify-between gap-2">
          <span>
            📌 <strong>Filtro activo:</strong> Mostrando únicamente casos con más de 30 días sin diálogo o contacto con el estudiante o su representante.
          </span>
          <Link href="/casos" className="text-rose-700 hover:underline font-bold shrink-0">
            Quitar filtro ✕
          </Link>
        </div>
      )}

      {!coverage.isAllInstitutional && (
        <div className="mb-4 p-3 bg-indigo-50/80 border border-indigo-200 rounded-lg text-xs text-indigo-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-indigo-700">📌 Casos en tu cobertura DECE:</span>
            <span>
              {coverage.courses.length > 0
                ? `Mostrando casos de tus cursos asignados (${coverage.courses.join(", ")}) y asignados directamente a ti.`
                : "Mostrando casos asignados directamente a ti."}
            </span>
          </div>
          <Link href="/distributivo" className="text-indigo-700 hover:underline font-semibold shrink-0">
            Ver Distributivo →
          </Link>
        </div>
      )}

      <form className="card p-4 mb-4 flex flex-wrap gap-3" method="get">
        <input type="text" name="q" defaultValue={q} placeholder="Buscar por estudiante o código..." className="input max-w-xs text-xs" />
        <select name="estado" defaultValue={estado || ""} className="select max-w-[180px] text-xs">
          <option value="">Todos los estados (excepto cerrados)</option>
          {Object.entries(CASE_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select name="alerta" defaultValue={alerta || ""} className="select max-w-[200px] text-xs font-medium">
          <option value="">Todas las situaciones</option>
          <option value="sin_contacto">⚠️ Sin contacto (&gt; 30 días)</option>
        </select>
        <select name="prioridad" defaultValue={prioridad || ""} className="select max-w-[160px] text-xs">
          <option value="">Toda prioridad</option>
          {Object.entries(CASE_PRIORITY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select name="riesgo" defaultValue={riesgo || ""} className="select max-w-[220px] text-xs">
          <option value="">Todo tipo de riesgo</option>
          {Object.entries(RISK_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select name="custodia" defaultValue={custodia || ""} className="select max-w-[200px] text-xs font-medium">
          <option value="">Toda custodia física</option>
          <option value="conforme">🟢 Custodia 100% Conforme</option>
          <option value="proceso">🟡 En proceso de archivo</option>
          <option value="pendiente">🔴 Con documentos pendientes</option>
          <option value="sin_docs">⚪ Sin documentos</option>
        </select>
        <button type="submit" className="btn-secondary text-xs">Filtrar</button>
        <Link href="/casos" className="btn-secondary text-xs">Limpiar</Link>
      </form>

      {cases.length === 0 ? (
        <EmptyState
          icon="📁"
          title="No hay casos con estos filtros"
          description="Ajusta los filtros de arriba o registra un nuevo caso desde la ficha de un estudiante."
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">Código</th>
                <th className="text-left px-4 py-3">Estudiante</th>
                <th className="text-left px-4 py-3">Tipo de riesgo</th>
                <th className="text-left px-4 py-3">Prioridad</th>
                <th className="text-left px-4 py-3">Estado</th>
                <th className="text-center px-4 py-3">Custodia</th>
                <th className="text-left px-4 py-3">Detección</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cases.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/casos/${c.id}`} className="font-medium text-brand-700 hover:underline block">
                      {c.code}
                    </Link>
                    {informesFaltantes.has(c.id) && (
                      <span
                        className="mr-1 inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-900 border border-rose-300 whitespace-nowrap"
                        title={`No consta el informe de: ${informesFaltantes.get(c.id)?.map(etiquetaMes).join(", ")}`}
                      >
                        📄 falta informe externo
                      </span>
                    )}
                    {inactiveMap.has(c.id) && (
                      <span
                        className="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap"
                        title={`Sin diálogo con estudiante/representante hace ${inactiveMap.get(c.id)?.days_without_conversation} días (${inactiveMap.get(c.id)?.last_conversation_type})`}
                      >
                        ⚠️ {inactiveMap.get(c.id)?.days_without_conversation}d sin contacto
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {c.student_name}
                    <div className="text-xs text-slate-400">{c.student_course}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${riskTypeStyle(c.risk_type).badge}`}>
                      <span aria-hidden>{riskTypeStyle(c.risk_type).icon}</span>
                      {RISK_TYPE_LABELS[c.risk_type] || c.risk_type}
                    </span>
                    {parseStudentRole(c.student_role) && (
                      <div className="mt-0.5 text-[11px] text-slate-500">{STUDENT_ROLE_LABELS[parseStudentRole(c.student_role)!]}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${priorityStyle(c.priority).badge}`}>
                      {CASE_PRIORITY_LABELS[c.priority] || c.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${caseStatusStyle(c.status).badge}`}>
                      {CASE_STATUS_LABELS[c.status] || c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {(() => {
                      const cust = custodyMap.get(c.id);
                      if (!cust || cust.total === 0) {
                        return (
                          <span
                            className="inline-block text-[10px] text-slate-400 font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800"
                            title="Sin documentos emitidos en este caso"
                          >
                            — Sin docs
                          </span>
                        );
                      }
                      return (
                        <div className="flex flex-col items-center gap-1">
                          {cust.complianceRate === 100 ? (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
                              title={`${cust.total} doc(s): ${cust.digital} digitalizados, ${cust.physicalOnly} en carpeta física`}
                            >
                              <span>🟢</span> 100%
                            </span>
                          ) : cust.complianceRate >= 60 ? (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300"
                              title={`${cust.total} doc(s): ${cust.complianceRate}% custodiado (${cust.pending} pendiente)`}
                            >
                              <span>🟡</span> {cust.complianceRate}%
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
                              title={`${cust.pending} de ${cust.total} documento(s) sin archivar en carpeta física`}
                            >
                              <span>🔴</span> {cust.pending} pend.
                            </span>
                          )}
                          {cust.primaryFileRef && (
                            <span
                              className="text-[10px] font-medium text-amber-800 dark:text-amber-300 max-w-[130px] truncate"
                              title={`Carpeta física: ${cust.primaryFileRef}`}
                            >
                              📁 {cust.primaryFileRef}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(c.detection_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
