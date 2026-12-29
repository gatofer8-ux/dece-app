import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { currentReportMonth } from "@/lib/riskMatrix";
import { cargarCaso } from "@/lib/matrices18d02";
import { CAMPOS_RPS, clavesDeFicha, filaRpsEis, fueraDeRpsEis, textoCelda } from "@/lib/matrizRpsEis";
import type { InstitutionRow, RiskMatrixEntryRow } from "@/lib/types";
import { upsertRiskMatrixEntry } from "../../actions";
import MatrizRpsForm, { type CeldaRps } from "./MatrizRpsForm";

export default async function MatrizRpsPage({ params, searchParams }: { params: { id: string }; searchParams?: { mes?: string; guardado?: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caso = cargarCaso(params.id, institutionId);
  if (!caso) notFound();
  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  const mes = /^\d{4}-\d{2}$/.test(searchParams?.mes || "") ? searchParams!.mes! : currentReportMonth();
  const entradas = db
    .prepare("SELECT * FROM case_risk_matrix_entries WHERE case_file_id = ? ORDER BY report_month DESC, updated_at DESC")
    .all(params.id) as RiskMatrixEntryRow[];
  const delMes = entradas.find((e) => e.report_month === mes);
  // Sin entrada este mes: se parte de la anterior, para no volver a elegir todo.
  const entrada = delMes ?? entradas.find((e) => e.report_month < mes);

  const fila = filaRpsEis({ ...caso, entrada }, ie, true);
  const delExpediente = filaRpsEis({ ...caso, entrada: undefined }, ie, true);
  const fichas = clavesDeFicha(caso);
  const celdas: CeldaRps[] = CAMPOS_RPS.map((c) => {
    const valor = textoCelda(fila[c.columna]);
    return { ...c, opciones: [...c.opciones], valor, deFicha: fichas.includes(c.clave), precargado: !!valor && valor === textoCelda(delExpediente[c.columna]) };
  });

  return (
    <div>
      <PageHeader
        title="Matriz de Riesgos Psicosociales (RPS-EIS)"
        description={`${caso.est.full_name} — ${caso.caso.code}`}
        action={<Link href={`/casos/${params.id}`} className="btn-secondary text-sm">← Volver al expediente</Link>}
      />
      {searchParams?.guardado === "1" && (
        <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          ✓ Guardado.{" "}
          {!fueraDeRpsEis(caso.caso.risk_type) && (
            <>
              El caso ya sale en la matriz de este mes.{" "}
              <Link href={`/reportes/matriz-riesgos?mes=${mes}`} className="underline">Ir al reporte para descargar el Excel</Link>
            </>
          )}
        </p>
      )}
      <MatrizRpsForm
        key={`${mes}-${entrada?.updated_at ?? ""}`}
        caseId={params.id}
        studentId={caso.est.id}
        mes={mes}
        yaIncluido={!!delMes}
        sexual={fueraDeRpsEis(caso.caso.risk_type)}
        agresora={caso.caso.student_role === "PRESUNTA_AGRESORA"}
        institucion={{ amie: textoCelda(fila.G), nombre: textoCelda(fila.H) }}
        celdas={celdas}
        distrito={{ tramite: entrada?.district_case_number || "", ingreso: (entrada?.district_intake_date || "").slice(0, 10) }}
        action={upsertRiskMatrixEntry.bind(null, params.id)}
      />
    </div>
  );
}
