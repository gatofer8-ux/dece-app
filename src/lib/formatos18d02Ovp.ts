/**
 * Constancia de aplicación del proyecto OVP (E.D2.C1.DE6. «Herramientas OVP»)
 * del Distrito 18D02: una por estudiante, cada una en su página.
 */
import type { StudentRow } from "./types";
import { jornadaTexto } from "./formatos18d02";
import { studentGradeOnly } from "./studentCourse";

const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());

export function datosConstanciasOvp18d02(
  estudiantes: StudentRow[],
  comun: { anioLectivo: string; ciudad: string; fechaFirma: string }
): { constancias: Record<string, unknown>[] } {
  const base = { anio_lectivo: s(comun.anioLectivo), ciudad: s(comun.ciudad), fecha_firma: s(comun.fechaFirma) };
  const constancias = estudiantes.map((st, i) => ({
    ...base,
    rep: s(st.representative) || s(st.legal_guardian),
    rep_ci: s(st.representative_document_id),
    rep_tel: s(st.rep_phone),
    estudiante: s(st.full_name),
    est_ci: s(st.document_id),
    curso: studentGradeOnly(st),
    paralelo: s(st.parallel),
    jornada: jornadaTexto(st.jornada).toLowerCase(),
    ultima: i === estudiantes.length - 1,
  }));
  // Sin estudiantes: una constancia en blanco para llenar a mano.
  return { constancias: constancias.length ? constancias : [{ ...base, ultima: true }] };
}
