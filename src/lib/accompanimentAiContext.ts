/**
 * Contexto para la IA del «Informe Técnico de Acompañamiento a víctimas de violencia».
 *
 * La IA nunca recibe datos identificativos: aquí no se incluyen nombres, cédula, fecha de
 * nacimiento, teléfonos ni domicilio, y el texto resultante se seudonimiza igualmente con las
 * entidades del caso (por si aparecen en la descripción o en el historial). En casos de
 * confidencialidad reforzada solo se envía el contexto mínimo no identificativo.
 */
import { pseudonymize, isHeightenedConfidentiality, minimalCaseContext } from "./aiPrivacy";
import { caseEntities, RISK_TYPE_LABELS } from "./caseContext";
import { lineaGeneroEstudiante } from "./generoEstudiante";
import { lineaRolEstudiante } from "./studentRole";
import { studentGradeLabel, isBachilleratoStudent, getBachilleratoSpecialty } from "./studentCourse";
import type { CaseFileRow, StudentRow } from "./types";

export function ageFromBirthDate(birthDate: string | null | undefined, today: Date = new Date()): string {
  if (!birthDate) return "";
  const t = new Date(birthDate).getTime();
  if (Number.isNaN(t)) return "";
  const age = Math.floor((today.getTime() - t) / (365.25 * 24 * 3600 * 1000));
  return age >= 0 && age < 100 ? `${age} años` : "";
}

export function buildAccompanimentAiContext(params: {
  caseFile: CaseFileRow;
  student?: StudentRow;
  /** Historial de acciones ya formateado (una línea por acción). */
  actionItems: string[];
  today?: Date;
}): string {
  const { caseFile, student, actionItems } = params;
  const today = params.today ?? new Date();
  const riskLabel = RISK_TYPE_LABELS[caseFile.risk_type] || caseFile.risk_type;

  if (isHeightenedConfidentiality(caseFile.risk_type)) {
    return [
      minimalCaseContext({ code: caseFile.code, riskLabel, status: caseFile.status, priority: caseFile.priority }),
      lineaGeneroEstudiante((student as any)?.gender),
      lineaRolEstudiante(caseFile.student_role),
    ]
      .filter(Boolean)
      .join("\n");
  }

  let studentDetails = "";
  if (student) {
    const st = student as any;
    const fullGrade = studentGradeLabel(st) || [st.course, st.parallel].filter(Boolean).join(" ");
    const isBach = isBachilleratoStudent(st);
    const specialty = isBach ? getBachilleratoSpecialty(st) : "";
    const ageStr = ageFromBirthDate(st.birth_date, today);
    studentDetails = [
      `DATOS DEL ESTUDIANTE (no se envían nombres ni datos de identificación; referirse a él o ella como estudiante, sin inventar nombres):`,
      lineaGeneroEstudiante(st.gender),
      `- Edad: ${ageStr || "s/n"}`,
      `- Nivel Educativo: ${isBach ? "BACHILLERATO" : st.education_level || "Educación General Básica (EGB)"}`,
      `- Pertenece a Bachillerato: ${isBach ? "SÍ (Estudiante de nivel Bachillerato)" : "NO (Educación General Básica - EGB)"}`,
      isBach && specialty ? `- Especialidad / Figura Profesional de Bachillerato: ${specialty}` : "",
      `- Grado / Curso oficial: ${fullGrade}`,
      `- Jornada: ${st.jornada || "Matutina"}`,
      st.lives_with ? `- Convivencia familiar: vive con ${st.lives_with}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const actionsText = actionItems.length
    ? `HISTORIAL DE ACCIONES DE ACOMPAÑAMIENTO REALIZADAS (CON FECHAS OBLIGATORIAS):\n${actionItems.join("\n")}`
    : `HISTORIAL DE ACCIONES: Caso detectado el ${caseFile.detection_date || today.toISOString().slice(0, 10)}.`;

  const context = [
    `EXPEDIENTE DEL CASO: Código ${caseFile.code || "s/n"} | Tipo de riesgo: ${riskLabel || ""}`,
    lineaRolEstudiante(caseFile.student_role),
    caseFile.description ? `Descripción / motivo del caso: ${caseFile.description}` : "",
    caseFile.detection_date ? `Fecha de detección: ${caseFile.detection_date}` : "",
    studentDetails,
    actionsText,
  ]
    .filter(Boolean)
    .join("\n\n");

  return pseudonymize(context, caseEntities(caseFile, student));
}

/** Texto que ya escribió el usuario, listo para la IA (vacío en confidencialidad reforzada). */
export function accompanimentTextForAi(text: string, caseFile: CaseFileRow, student?: StudentRow): string {
  if (isHeightenedConfidentiality(caseFile.risk_type)) return "";
  return pseudonymize(text || "", caseEntities(caseFile, student));
}
