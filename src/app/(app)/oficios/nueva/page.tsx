import { requireRole, requireInstitutionId } from "@/lib/session";
import { db } from "@/lib/db";
import { getSelectedSchoolYear } from "@/lib/schoolYear";
import { previewNextOficioNumber } from "@/lib/oficioNumbering";
import { PageHeader } from "@/components/ui";
import OficioForm, { type OficioCaseOption } from "../OficioForm";
import type { InstitutionRow } from "@/lib/types";
import { obtenerOCrearMatriz, listarFilas } from "@/lib/matrizCasosAtendidosDb";
import { textoOficioMatriz } from "@/lib/matrizCasosAtendidos";

function oficioDeMatriz(institutionId: string, institucion: string, anio: { id: string; name: string }) {
  const m = obtenerOCrearMatriz(institutionId, anio);
  return textoOficioMatriz({ institucion, anioLectivo: anio.name, fechaCorte: new Date().toISOString().slice(0, 10), filas: listarFilas(m.id) });
}

export default async function NuevoOficioPage({
  searchParams,
}: {
  searchParams: { case_file_id?: string; desde?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const institution = db
    .prepare("SELECT * FROM institutions WHERE id = ?")
    .get(institutionId) as InstitutionRow | undefined;

  const selectedYear = await getSelectedSchoolYear(institutionId);
  const schoolYearText =
    selectedYear?.name || `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;

  const preview = previewNextOficioNumber({
    institutionId,
    userId: session.user.id,
    userName: session.user.name,
    schoolYearText,
  });

  // Oficio de entrega de la matriz de casos atendidos (E.D1.C1.DE2), prellenado para revisar.
  const deMatriz =
    searchParams.desde === "matriz-casos" && selectedYear
      ? oficioDeMatriz(institutionId, institution?.name || "la institución educativa", { id: selectedYear.id, name: selectedYear.name })
      : null;

  const cases = db
    .prepare(
      `SELECT cf.id, cf.code as case_code, s.full_name as student_name, cf.risk_type
       FROM case_files cf JOIN students s ON s.id = cf.student_id
       WHERE cf.institution_id = ?
       ORDER BY cf.created_at DESC
       LIMIT 300`
    )
    .all(institutionId) as OficioCaseOption[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emitir Oficio Institucional"
        description="Correspondencia oficial saliente del DECE dirigida a la máxima autoridad institucional o a una entidad externa."
      />

      <OficioForm
        institutionName={institution?.name || "la institución educativa"}
        schoolYearText={schoolYearText}
        previewOficioNumber={preview.oficioNumber}
        cases={cases}
        defaultCaseFileId={searchParams.case_file_id || ""}
        defaultSignerName={session.user.name || ""}
        {...(deMatriz
          ? {
              defaultOficioType: "NOTIFICACION_INFORMATIVA" as const,
              defaultAsunto: deMatriz.asunto,
              defaultBodyContent: deMatriz.cuerpo,
              defaultAddresseeName: [institution?.rector_title, institution?.rector_name].filter(Boolean).join(" "),
              ...(institution?.rector_role ? { defaultAddresseeRole: institution.rector_role } : {}),
            }
          : {})}
      />
    </div>
  );
}
