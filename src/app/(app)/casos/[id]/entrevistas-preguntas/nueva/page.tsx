import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader, getTodayEcuador } from "@/components/ui";
import { frenoAcercamiento } from "@/lib/acercamientoEstudiante";
import { FrenoEntrevistaEstudiante } from "../../AvisoNoAutorizacion";
import { formatStudentCourseFull } from "@/lib/studentCourse";
import { getInterviewFormat } from "@/lib/entrevistaPreguntasFormat";
import { TIPOS_ENTREVISTA, tipoEntrevista } from "@/lib/entrevistaPreguntas";
import { studentFichaData } from "@/lib/studentFicha";
import type { CaseFileRow, StudentRow } from "@/lib/types";
import { createQuestionInterview } from "../actions";
import PreguntasInterviewForm from "../PreguntasInterviewForm";

export default async function NuevaEntrevistaPreguntasPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { tipo?: string; falta?: string };
}) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as CaseFileRow | undefined;
  if (!caseFile) notFound();
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow;
  const tipo = tipoEntrevista(searchParams.tipo);
  const fija = TIPOS_ENTREVISTA[tipo].estructura;
  const structure = fija ?? getInterviewFormat(institutionId).structure;
  // Sin autorización, solo se entrevista al estudiante si consta una situación de riesgo.
  const freno = tipo === "ESTUDIANTE" ? frenoAcercamiento(caseFile.id, getTodayEcuador()) : null;
  if (freno) {
    return (
      <div className="space-y-4">
        <PageHeader title={structure.title} description={`${student.full_name} — ${caseFile.code}`} />
        <FrenoEntrevistaEstudiante caseId={caseFile.id} negativa={freno} formato="preguntas" falta={searchParams.falta === "1"} />
      </div>
    );
  }
  // Quién responde: el estudiante, el representante legal marcado en la ficha o el docente tutor del curso.
  let nombre = student.full_name;
  if (tipo === "REPRESENTANTE") nombre = studentFichaData(student).authName;
  if (tipo === "DOCENTE") {
    // Tutor del curso y paralelo (cupos del año lectivo); si no está cargado, se escribe a mano.
    const quota = db
      .prepare(
        `SELECT tutor_name FROM institution_course_quotas
          WHERE institution_id = ? AND LOWER(TRIM(course)) = LOWER(TRIM(?))
            AND LOWER(TRIM(parallel)) = LOWER(TRIM(?))
            AND tutor_name IS NOT NULL AND TRIM(tutor_name) != ''
          ORDER BY updated_at DESC LIMIT 1`
      )
      .get(institutionId, student.course || "", student.parallel || "") as { tutor_name: string } | undefined;
    nombre = quota?.tutor_name || "";
  }

  return (
    <div className="space-y-4">
      <PageHeader title={structure.title} description={`${student.full_name} — ${caseFile.code}`} />
      {fija ? (
        <p className="text-xs text-slate-500">
          Formato del Modelo de Gestión del DECE. El Word lleva el membrete de tu institución y los estándares E.D3.C1.DE11 y
          E.D3.C1.DE12.
          {tipo === "DOCENTE" && " Para el docente tutor/a, de área o pedagogo de apoyo a la inclusión."}
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Las preguntas siguen el formato de tu institución.{" "}
          <Link href="/institucion/formatos" className="text-brand-700 underline">Cambiar formato</Link>
        </p>
      )}
      <PreguntasInterviewForm
        caseId={caseFile.id}
        structure={structure}
        tipo={tipo}
        answers={{}}
        defaults={{
          name: nombre,
          course: formatStudentCourseFull(student) || `${student.course} ${student.parallel || ""}`.trim(),
          date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Guayaquil" }),
        }}
        action={createQuestionInterview.bind(null, caseFile.id)}
        cancelHref={`/casos/${caseFile.id}`}
      />
    </div>
  );
}
