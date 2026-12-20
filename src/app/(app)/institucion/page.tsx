import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import type { InstitutionRow } from "@/lib/types";
import InstitutionSettingsForm from "./InstitutionSettingsForm";
import ReportNumberingForm from "./ReportNumberingForm";
import { getReportConfigParts } from "@/lib/reportNumberingShared";

export default async function MiInstitucionPage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;

  const activeYear = db
    .prepare("SELECT name FROM school_years WHERE institution_id = ? AND is_active = 1")
    .get(institutionId) as { name: string } | undefined;
  const numbering = getReportConfigParts(db, institutionId, null, activeYear?.name);
  const lastNumbers: Record<string, number> = Object.fromEntries(
    (
      db
        .prepare("SELECT type_code, last_number FROM report_type_sequences WHERE institution_id = ? AND school_year_code = ?")
        .all(institutionId, numbering.schoolYearCode) as { type_code: string; last_number: number }[]
    ).map((r) => [r.type_code, r.last_number])
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Datos y Membrete Institucional"
        description="Personaliza el nombre de tu colegio, código AMIE, distrito, zona y el logo institucional que aparecerá en los documentos oficiales (Word y PDF)."
      />

      <section className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Formato de documentos</h2>
          <p className="text-xs text-slate-500">
            Adapta la entrevista a estudiantes al formato de tu institución: membrete, secciones y preguntas, o tu propia plantilla Word.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/institucion/formatos" className="btn-secondary text-xs">Configurar formato de la entrevista</Link>
          <Link href="/institucion/archivo-fisico" className="btn-secondary text-xs">📁 Guía de archivo físico (estándares)</Link>
        </div>
      </section>

      <section className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Registro de numeración</h2>
          <p className="text-xs text-slate-500">
            Números emitidos en SADEX con la fila lista para la matriz de numeración de la institución (por ejemplo, la del Drive) y descarga en Excel.
          </p>
        </div>
        <Link href="/institucion/numeracion" className="btn-secondary text-xs">📒 Registro y matriz de numeración</Link>
      </section>

      <ReportNumberingForm
        mode={numbering.numberingMode}
        codes={numbering.typeCodes}
        lastNumbers={lastNumbers}
        siglasSinInstitucion={numbering.siglasSinInstitucion}
        parts={{
          mineduc: numbering.mineducCode,
          zone: numbering.zoneCode,
          district: numbering.districtCode,
          institution: numbering.institutionCode,
          dece: numbering.deceCode,
          schoolYear: numbering.schoolYearCode,
        }}
      />

      <InstitutionSettingsForm institution={institution} />
    </div>
  );
}
