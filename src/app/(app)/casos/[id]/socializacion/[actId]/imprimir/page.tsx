import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { formatDate, formatDateTime } from "@/components/ui";
import type { CaseFileRow, StudentRow, SocializationActRow, InstitutionRow } from "@/lib/types";
import {
  NORMATIVE_TEXT,
  CONFIDENTIALITY_TEXT,
  formatCurricularAdaptationText,
  parseJsonArray,
  type TeacherSignatureEntry,
} from "@/lib/socializationAct";
import { formatStudentCourseFull } from "@/lib/studentCourse";
import PrintButton from "@/components/PrintButton";
import DocumentHeader from "@/components/DocumentHeader";
import DocumentFooter from "@/components/DocumentFooter";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";

export default async function ImprimirActaSocializacionPage({ params }: { params: { id: string; actId: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caseFile = db
    .prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as CaseFileRow | undefined;
  if (!caseFile) notFound();

  const act = db
    .prepare("SELECT * FROM socialization_acts WHERE id = ? AND case_file_id = ?")
    .get(params.actId, caseFile.id) as SocializationActRow | undefined;
  if (!act) notFound();

  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow;
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  const formato18d02 = usaFormatos18d02(institutionId);

  const courseFormatted = formatStudentCourseFull(student);
  const agreements = parseJsonArray<string>(act.agreements);
  const rawTeacherSignatures = parseJsonArray<TeacherSignatureEntry>(act.teacher_signatures);
  const teacherSignatures =
    rawTeacherSignatures.length > 0
      ? rawTeacherSignatures
      : Array.from({ length: 18 }).map(() => ({ asignatura: "", docente: "" }));

  const sigMap: Record<string, any> = (() => {
    try {
      return act.signatures_json ? JSON.parse(act.signatures_json) : {};
    } catch {
      return {};
    }
  })();
  const deceSig = sigMap.dece;
  const approvedSig = sigMap.approved;
  const receivedSig = sigMap.received;

  return (
    <div className="max-w-4xl mx-auto bg-white">
      {/* Barra superior con botón único de descarga Word y botón de edición */}
      <div className="no-print p-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between mb-4 rounded-lg">
        <div className="flex items-center gap-3">
          <Link
            href={`/casos/${caseFile.id}`}
            className="text-xs text-slate-600 hover:text-slate-900 font-semibold"
          >
            ← Volver al caso
          </Link>
          <span className="text-slate-300">|</span>
          <Link
            href={`/casos/${caseFile.id}/socializacion/${act.id}/editar`}
            className="text-xs text-blue-700 hover:text-blue-900 font-semibold flex items-center gap-1"
          >
            ✏️ Editar datos
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/casos/${caseFile.id}/socializacion/${act.id}/export-word`}
            className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs transition-colors"
          >
            📥 Descargar Word (.docx)
          </a>
          <PrintButton hideWordButton={true} className="p-0 bg-transparent border-none" />
        </div>
      </div>
      {formato18d02 && (
        <div className="no-print mx-4 mt-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 space-y-1">
          <p>
            <strong>Distrito 18D02:</strong> «Descargar Word» entrega el formato de Estándares de Calidad del distrito. Esta vista de impresión es el formato general de SADEX. Si el caso es de violencia sexual, el formato del distrito indica mencionar el artículo 156 del RLOEI en el apartado de riesgo (campo «Base legal»).
          </p>
        </div>
      )}
      <div className="no-print mx-4 mt-3">
        <GuiaArchivoFisico documento="acta_socializacion" />
      </div>

      <div id="printable-content" className="p-8 print:p-0 text-sm">
        <DocumentHeader
          docKind="acta_socializacion"
          title="Acta de Socialización de Estudiantes en Situación de Vulnerabilidad"
          subtitle="Departamento de Consejería Estudiantil"
          institutionName={institution.name} amieCode={institution.amie_code}
          sealImage={institution.seal_image}
        />
        <p className="text-center text-xs text-slate-500 mb-4">
          {institution.name} · Fecha del acta: {formatDate(act.act_date)}{act.act_place ? ` · Lugar: ${act.act_place}` : ""}
        </p>

        {act.physical_file_ref && (
          <div className="mb-4 p-2.5 bg-amber-50/80 border border-amber-300 rounded text-xs text-amber-900 flex items-center justify-between print:border-amber-400">
            <div>
              <span className="font-bold">📁 Respaldo Físico DECE:</span> Documento original custodiado en:{" "}
              <span className="font-semibold underline">{act.physical_file_ref}</span>
            </div>
            <span className="text-[10px] bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded font-medium print:hidden">
              Custodia Institucional
            </span>
          </div>
        )}

        <section className="mb-4 border border-slate-300 p-3 text-xs text-slate-600">
          <p className="whitespace-pre-wrap">{NORMATIVE_TEXT}</p>
        </section>

        <section className="mb-4 text-sm">
          <p>
            Con este antecedente me permito indicar que, por medio de la presente acta, se da a conocer que a la
            estudiante/el estudiante <strong>{student.full_name}</strong>, quien cursa el <strong>{courseFormatted}</strong>, se encuentra recibiendo atención psicosocial por
            parte del Departamento de Consejería Estudiantil de la {institution.name}, por encontrarse en situación
            de vulnerabilidad; dificultades <strong>{act.vulnerability_type}</strong>.
          </p>
        </section>

        {/* Apartado: Estrategias para el acompañamiento socioemocional */}
        <section className="mb-4">
          <h2 className="font-semibold uppercase text-xs mb-2 bg-[#2F5496] text-white px-2.5 py-1 rounded-xs">
            ESTRATEGIAS PARA EL ACOMPAÑAMIENTO SOCIOEMOCIONAL
          </h2>
          <div className="border border-slate-200 rounded p-3 bg-slate-50 text-xs leading-relaxed whitespace-pre-wrap">
            {act.psychosocial_strategies || "Sin registrar."}
          </div>
        </section>

        <section className="mb-4">
          <h2 className="font-semibold uppercase text-xs mb-2 bg-[#2F5496] text-white px-2.5 py-1 rounded-xs">Acuerdos</h2>
          {agreements.length === 0 ? (
            <p className="text-slate-400">Sin registrar.</p>
          ) : (
            <ul className="list-disc pl-5 space-y-1 text-xs">
              {agreements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
              {formatCurricularAdaptationText(act.curricular_adaptation_grade) && (
                <li>
                  {formatCurricularAdaptationText(act.curricular_adaptation_grade)}
                </li>
              )}
            </ul>
          )}

          {/* Renglones para acuerdo a mano adicional */}
          <div className="mt-3 pt-2 text-xs border-t border-slate-200/60">
            <p className="font-semibold text-slate-700 mb-2">
              Acuerdo adicional acordado en la socialización (a completar a mano):
            </p>
            <div className="space-y-3 pt-1">
              <div className="border-b border-slate-300 h-4"></div>
              <div className="border-b border-slate-300 h-4"></div>
              <div className="border-b border-slate-300 h-4"></div>
            </div>
          </div>
        </section>

        <section className="mb-4">
          <h2 className="font-semibold uppercase text-xs mb-2 bg-[#2F5496] text-white px-2.5 py-1 rounded-xs">Firmas de responsabilidad</h2>
          <table className="w-full text-xs border border-slate-300 border-collapse">
            <thead>
              <tr className="bg-[#2F5496] text-white">
                <th className="border border-slate-300 px-2 py-1.5 text-left w-3/12">Asignatura</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-4/12">Nombre del docente</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-3/12">Firma</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-2/12">Cédula</th>
              </tr>
            </thead>
            <tbody>
              {teacherSignatures.map((t, i) => (
                <tr key={i} className="h-8 print:h-9">
                  <td className="border border-slate-300 px-2 py-1.5 font-normal text-slate-800 align-middle">
                    {t.asignatura || <span className="text-slate-300">&nbsp;</span>}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 font-normal text-slate-800 align-middle">
                    {t.docente || (t.asignatura ? <span className="text-slate-400">................................................</span> : <span className="text-slate-300">&nbsp;</span>)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 align-middle">&nbsp;</td>
                  <td className="border border-slate-300 px-2 py-1.5 align-middle">&nbsp;</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <p className="text-xs text-slate-500 mb-4">
          NOTA: El presente documento será enviado de manera digital a los correos institucionales.
        </p>

        <p className="text-xs text-slate-400 italic whitespace-pre-wrap border-t border-slate-200 pt-3 mb-6">
          {CONFIDENTIALITY_TEXT}
        </p>

        <section className="mb-4">
          <table className="w-full text-xs border border-slate-800 border-collapse">
            <thead>
              <tr className="bg-[#2F5496] text-white">
                <th className="border border-slate-400 px-2 py-1 text-left w-1/4">Rol</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Nombre</th>
                <th className="border border-slate-400 px-2 py-1 text-center w-1/3">Firma</th>
                <th className="border border-slate-400 px-2 py-1 text-left w-1/6">Fecha</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-400 px-2 py-1 font-medium">Desarrollo del documento</td>
                <td className="border border-slate-400 px-2 py-1">{act.prepared_by_name || "—"}</td>
                <td className="border border-slate-400 px-2 py-1 text-center align-middle">
                  {deceSig?.tipo === "digital" && deceSig.firma_data_url ? (
                    <div className="flex flex-col items-center py-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={deceSig.firma_data_url} alt="Firma Digital" className="h-10 object-contain max-w-[130px]" />
                      <span className="text-[8.5pt] text-emerald-700 font-medium">✓ Firma digital</span>
                    </div>
                  ) : deceSig?.tipo === "fisica" ? (
                    <div className="py-1 text-center">
                      <div className="border-b border-dotted border-slate-500 w-28 mx-auto mb-0.5"></div>
                      <span className="text-[8.5pt] text-amber-800 font-semibold block">Firma en papel</span>
                      {deceSig.referencia_fisica && (
                        <span className="text-[7.5pt] text-slate-500 block">📁 {deceSig.referencia_fisica}</span>
                      )}
                    </div>
                  ) : (
                    <div className="h-9">&nbsp;</div>
                  )}
                </td>
                <td className="border border-slate-400 px-2 py-1">{formatDate(act.act_date)}</td>
              </tr>
              <tr>
                <td className="border border-slate-400 px-2 py-1 font-medium">
                  Aprobación del documento<br /><span className="text-slate-400 font-normal">Rectora/Rector</span>
                </td>
                <td className="border border-slate-400 px-2 py-1">{act.approved_by_name || "—"}</td>
                <td className="border border-slate-400 px-2 py-1 text-center align-middle">
                  {approvedSig?.tipo === "digital" && approvedSig.firma_data_url ? (
                    <div className="flex flex-col items-center py-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={approvedSig.firma_data_url} alt="Firma Digital" className="h-10 object-contain max-w-[130px]" />
                      <span className="text-[8.5pt] text-emerald-700 font-medium">✓ Firma digital</span>
                    </div>
                  ) : approvedSig?.tipo === "fisica" ? (
                    <div className="py-1 text-center">
                      <div className="border-b border-dotted border-slate-500 w-28 mx-auto mb-0.5"></div>
                      <span className="text-[8.5pt] text-amber-800 font-semibold block">Firma en papel</span>
                      {approvedSig.referencia_fisica && (
                        <span className="text-[7.5pt] text-slate-500 block">📁 {approvedSig.referencia_fisica}</span>
                      )}
                    </div>
                  ) : (
                    <div className="h-9">&nbsp;</div>
                  )}
                </td>
                <td className="border border-slate-400 px-2 py-1">{formatDate(act.act_date)}</td>
              </tr>
              <tr>
                <td className="border border-slate-400 px-2 py-1 font-medium">
                  Recibido por<br /><span className="text-slate-400 font-normal">{act.received_by_role || "—"}</span>
                </td>
                <td className="border border-slate-400 px-2 py-1">{act.received_by_name || "—"}</td>
                <td className="border border-slate-400 px-2 py-1 text-center align-middle">
                  {receivedSig?.tipo === "digital" && receivedSig.firma_data_url ? (
                    <div className="flex flex-col items-center py-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={receivedSig.firma_data_url} alt="Firma Digital" className="h-10 object-contain max-w-[130px]" />
                      <span className="text-[8.5pt] text-emerald-700 font-medium">✓ Firma digital</span>
                    </div>
                  ) : receivedSig?.tipo === "fisica" ? (
                    <div className="py-1 text-center">
                      <div className="border-b border-dotted border-slate-500 w-28 mx-auto mb-0.5"></div>
                      <span className="text-[8.5pt] text-amber-800 font-semibold block">Firma en papel</span>
                      {receivedSig.referencia_fisica && (
                        <span className="text-[7.5pt] text-slate-500 block">📁 {receivedSig.referencia_fisica}</span>
                      )}
                    </div>
                  ) : (
                    <div className="h-9">&nbsp;</div>
                  )}
                </td>
                <td className="border border-slate-400 px-2 py-1">{formatDate(act.act_date)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <DocumentFooter institution={institution} />

        {/* Anexo de Auditoría Distrital: Documento Físico Escaneado */}
        {act.physical_evidence_url && (
          <div className="mt-8 pt-6 border-t-2 border-dashed border-slate-300 break-before-page print:pt-4">
            <div className="bg-slate-100 p-3 rounded-t border border-slate-300 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase text-slate-800 tracking-wider">
                  ANEXO DE AUDITORÍA DISTRITAL: ACTA FÍSICA SOCIALIZADA Y DIGITALIZADA
                </h3>
                <p className="text-[11px] text-slate-500">
                  Documento original con firmas y sellos institucionales digitalizado para auditoría del Ministerio de Educación.
                </p>
              </div>
              {act.physical_file_ref && (
                <span className="text-xs text-amber-800 font-semibold bg-amber-50 border border-amber-300 px-2.5 py-1 rounded">
                  📁 {act.physical_file_ref}
                </span>
              )}
            </div>
            <div className="border border-t-0 border-slate-300 p-4 bg-white flex flex-col items-center justify-center min-h-[300px]">
              {act.physical_evidence_url.startsWith("data:application/pdf") ? (
                <div className="w-full text-center py-8">
                  <p className="text-xs font-medium text-slate-700 mb-3">
                    📄 Documento oficial en formato PDF adjunto como respaldo de auditoría distrital.
                  </p>
                  <a
                    href={act.physical_evidence_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors"
                  >
                    Ver documento PDF original escaneado ↗
                  </a>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={act.physical_evidence_url}
                  alt="Acta Física Socializada Digitalizada"
                  className="max-h-[880px] w-auto object-contain border border-slate-200 rounded shadow-xs"
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

