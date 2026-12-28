import { requireRole, requireInstitutionId } from "@/lib/session";
import { db } from "@/lib/db";
import { getSelectedSchoolYear, ensureDefaultSchoolYear } from "@/lib/schoolYear";
import { previewNextOficioNumber } from "@/lib/oficioNumbering";
import { PageHeader } from "@/components/ui";
import OficioForm, { type OficioCaseOption } from "../OficioForm";
import type { InstitutionRow } from "@/lib/types";
import { obtenerOCrearMatriz, matrizAlDia, filasDelPeriodo } from "@/lib/matrizCasosAtendidosDb";
import { textoOficioMatriz, mesValido } from "@/lib/matrizCasosAtendidos";

/** Año de la matriz: el seleccionado o, con «Todos», el año lectivo activo. */
function anioDeMatriz(institutionId: string, sel: { id: string; name: string } | null) {
  const y = sel || ensureDefaultSchoolYear(institutionId);
  return y ? { id: y.id, name: y.name } : null;
}

function oficioDeMatriz(institutionId: string, institucion: string, anio: { id: string; name: string }, mes: string | null) {
  const m = matrizAlDia(obtenerOCrearMatriz(institutionId, anio));
  return textoOficioMatriz({ institucion, anioLectivo: anio.name, fechaCorte: new Date().toISOString().slice(0, 10), filas: filasDelPeriodo(m.id, mes), mes });
}

export default async function NuevoOficioPage({
  searchParams,
}: {
  searchParams: { case_file_id?: string; desde?: string; mes?: string };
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
    searchParams.desde === "matriz-casos" ? anioDeMatriz(institutionId, selectedYear) : null;
  const deMatriz2 = deMatriz ? oficioDeMatriz(institutionId, institution?.name || "la institución educativa", deMatriz, mesValido(searchParams.mes)) : null;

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
        {...(deMatriz2
          ? {
              defaultOficioType: "NOTIFICACION_INFORMATIVA" as const,
              defaultAsunto: deMatriz2.asunto,
              defaultBodyContent: deMatriz2.cuerpo,
              defaultAddresseeName: [institution?.rector_title, institution?.rector_name].filter(Boolean).join(" "),
              ...(institution?.rector_role ? { defaultAddresseeRole: institution.rector_role } : {}),
            }
          : {})}
      />
    </div>
  );
}
