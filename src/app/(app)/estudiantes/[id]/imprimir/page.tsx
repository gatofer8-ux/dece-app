import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { getFichaModel, getFichaTemplateName } from "@/lib/studentFichaTemplateStore";
import { currentSchoolYearText } from "@/lib/schoolYearText";
import RegistroAcumulativoView from "./RegistroAcumulativoView";
import type { StudentRow, InstitutionRow } from "@/lib/types";
import { LIVES_WITH_OPTIONS, NEE_TYPE_OPTIONS, EDUCATION_LEVEL_LABELS, parseJsonArray, currentSchoolYearLabel } from "@/lib/student";
import { institutionHeaderName, studentFichaData } from "@/lib/studentFicha";
import PrintButton from "@/components/PrintButton";
import DocumentHeader, { GovernmentFooterBand } from "@/components/DocumentHeader";
import DocumentFooter from "@/components/DocumentFooter";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";

function chk(active: boolean) {
  return active ? "☑" : "☐";
}

// Esta ficha reproduce, campo por campo, la plantilla oficial de la
// institución "FICHA PERSONAL DEL ESTUDIANTE" (FICHA ESTUDIANTE-2025.docx):
// 1. Datos del estudiante → 2. Datos familiares → 3. Necesidad educativa
// específica → 4. Datos médicos → Autorización de salida sola/o.
export default async function ImprimirFichaEstudiantePage({ params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);

  const student = db
    .prepare("SELECT * FROM students WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as StudentRow | undefined;
  if (!student) notFound();

  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;

  const model = getFichaModel(institutionId);
  const ownFormat = model === "REGISTRO_ACUMULATIVO" ? "Registro acumulativo general" : model === "PLANTILLA" ? getFichaTemplateName(institutionId) : null;
  const registro = model === "REGISTRO_ACUMULATIVO";
  const formato18d02 = usaFormatos18d02(institutionId);
  const neeTypes = parseJsonArray<string>(student.nee_types);
  const ficha = studentFichaData(student);
  const { age, authName, authDoc, familyRows } = ficha;
  const { natEcuatoriana, natColombiana, natVenezolana, natEstadounidense, natOtra } = ficha.nationality;

  const cell = "border border-[#2F5496]/50 px-2 py-1.5 align-top";
  const labelCell = `${cell} font-semibold bg-[#F0F4F8] text-slate-800`;
  const barCell = "border border-[#2F5496] bg-[#2F5496] text-white uppercase font-bold px-2 py-1.5 tracking-wide";

  return (
    <div className="max-w-[900px] mx-auto bg-white">
      <div className="no-print flex flex-wrap items-center justify-end gap-2 p-4 bg-slate-100 border-b border-slate-200">
        {ownFormat ? (
          <>
            <span className="text-xs text-slate-600 mr-auto">
              Formato de ficha de tu institución: {ownFormat}. El Word se descarga con ese formato.
            </span>
            <a href={`/api/estudiantes/${student.id}/export-word`} className="btn-secondary">
              ⬇️ Descargar formato de la institución (.docx)
            </a>
            <a href={`/api/estudiantes/${student.id}/export-word?formato=sistema`} className="btn-secondary">
              ⬇️ Ficha del sistema (.docx)
            </a>
          </>
        ) : (
          <a href={`/api/estudiantes/${student.id}/export-word`} className="btn-secondary">
            ⬇️ Descargar en Word (.docx)
          </a>
        )}
        {formato18d02 && ownFormat && (
          <a href={`/api/estudiantes/${student.id}/export-word?formato=18d02`} className="btn-secondary">
            ⬇️ Ficha estudiantil 18D02 (.docx)
          </a>
        )}
        <PrintButton hideWordButton className="p-0 bg-transparent border-none" />
      </div>
      {formato18d02 && (
        <div className="no-print p-4 space-y-3">
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            <strong>Distrito 18D02:</strong> {ownFormat ? "«Ficha estudiantil 18D02»" : "«Descargar en Word»"} entrega la «Ficha estudiantil» del distrito (E.D1.C1.DE1.) con los datos que SADEX tiene del estudiante. Lo que falta queda en blanco para completarlo a mano con el representante. Esta vista de impresión es el formato general de SADEX.
          </div>
          <GuiaArchivoFisico documento="ficha_estudiantil" />
        </div>
      )}
      {registro ? (
        <div id="printable-content" className="p-6 print:p-0 text-[11px] leading-snug">
          <DocumentHeader
            docKind="ficha_estudiantil"
            headerMode="GOBIERNO"
            title="Registro acumulativo general"
            subtitle="Ficha de datos informativos del estudiante — DECE"
            institutionName={institution.name}
            amieCode={institution.amie_code}
            sealImage={institution.seal_image}
          />
          <RegistroAcumulativoView student={student} schoolYear={currentSchoolYearText()} />
          <GovernmentFooterBand />
          <DocumentFooter institution={institution} />
        </div>
      ) : (
      <div id="printable-content" className="p-6 print:p-0 text-[11px] leading-snug">
        <DocumentHeader
          docKind="ficha_estudiantil"
          headerMode="GOBIERNO"
          title="Ficha personal del estudiante"
          subtitle="Departamento de Consejería Estudiantil — DECE"
          institutionName={institution.name} amieCode={institution.amie_code}
          sealImage={institution.seal_image}
        />

        <table className="w-full border-collapse mt-2">
          <tbody>
            <tr>
              <td colSpan={4} className={barCell}>1.- Datos del estudiante</td>
            </tr>
            <tr>
              <td className={labelCell}>Apellidos y nombres</td>
              <td className={cell} colSpan={3}>{student.full_name}</td>
            </tr>
            <tr>
              <td className={labelCell}>Grado / curso</td>
              <td className={cell}>{student.course}</td>
              <td className={labelCell}>Paralelo</td>
              <td className={cell}>{student.parallel || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Jornada</td>
              <td className={cell}>{ficha.jornada || "—"}</td>
              <td className={labelCell}>Año lectivo</td>
              <td className={cell}>{currentSchoolYearLabel()}</td>
            </tr>
            <tr>
              <td className={labelCell}>Nivel educativo</td>
              <td className={cell}>{student.education_level ? EDUCATION_LEVEL_LABELS[student.education_level] || student.education_level : "—"}</td>
              <td className={labelCell}>Especialidad de bachillerato</td>
              <td className={cell}>{student.bachillerato_specialty || (student.education_level === "BACHILLERATO" ? "—" : "N/A")}</td>
            </tr>
            <tr>
              <td className={labelCell} colSpan={4}>Lugar de nacimiento</td>
            </tr>
            <tr>
              <td className={labelCell}>País</td>
              <td className={cell}>{student.birth_country || "—"}</td>
              <td className={labelCell}>Provincia</td>
              <td className={cell}>{student.birth_province || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Cantón</td>
              <td className={cell}>{student.birth_canton || "—"}</td>
              <td className={labelCell}>Parroquia</td>
              <td className={cell}>{student.birth_parish || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Fecha de nacimiento</td>
              <td className={cell}>{ficha.birthDate || "—"}</td>
              <td className={labelCell}>
{ficha.documentLabel}
              </td>
              <td className={cell}>{student.document_id || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Años cumplidos</td>
              <td className={cell}>{age ?? "—"}</td>
              <td className={labelCell}>Género</td>
              <td className={cell}>{student.gender || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell} colSpan={4}>Nacionalidad</td>
            </tr>
            <tr>
              <td className={cell} colSpan={4}>
                {chk(natEcuatoriana)} Ecuatoriana&nbsp;&nbsp;&nbsp;
                {chk(natColombiana)} Extranjera colombiana&nbsp;&nbsp;&nbsp;
                {chk(natVenezolana)} Extranjera venezolana&nbsp;&nbsp;&nbsp;
                {chk(natEstadounidense)} Extranjera estadounidense&nbsp;&nbsp;&nbsp;
                {chk(natOtra)} Otra: {natOtra ? student.nationality : "____________________"}
              </td>
            </tr>
            <tr>
              <td className={labelCell}>Dirección</td>
              <td className={cell} colSpan={3}>{student.address || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Barrio o caserío</td>
              <td className={cell} colSpan={3}>{student.neighborhood || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell} colSpan={4}>El estudiante vive con</td>
            </tr>
            <tr>
              <td className={cell} colSpan={4}>
                {LIVES_WITH_OPTIONS.map((o) => (
                  <span key={o.value} className="mr-4 inline-block">
                    {chk(student.lives_with === o.value)} {o.label}
                  </span>
                ))}
                <span className="inline-block">
                  {student.lives_with === "OTRO" ? `— ${student.lives_with_other || ""}` : ""}
                </span>
              </td>
            </tr>

            <tr>
              <td colSpan={4} className={barCell}>2.- Datos familiares del estudiante</td>
            </tr>
            <tr>
              <td className={`${cell} text-slate-500`} colSpan={4}>
                Marcado con X quién es el representante legal del estudiante. Si no es papá ni mamá, se completa además la
                columna "Representante".
              </td>
            </tr>
            <tr>
              <td className={labelCell}>Datos</td>
              <td className={`${labelCell} text-center`}>{chk(student.legal_guardian === "PADRE")} Padre</td>
              <td className={`${labelCell} text-center`}>{chk(student.legal_guardian === "MADRE")} Madre</td>
              <td className={`${labelCell} text-center`}>{chk(student.legal_guardian === "REPRESENTANTE")} Representante</td>
            </tr>
            {familyRows.map((r) => (
              <tr key={r.label}>
                <td className={labelCell}>{r.label}</td>
                <td className={cell}>{r.father || "—"}</td>
                <td className={cell}>{r.mother || "—"}</td>
                <td className={cell}>{r.rep || "—"}</td>
              </tr>
            ))}

            <tr>
              <td colSpan={4} className={barCell}>3.- Necesidad educativa específica del estudiante</td>
            </tr>
            <tr>
              <td className={cell} colSpan={4}>
                {NEE_TYPE_OPTIONS.map((o) => (
                  <span key={o.value} className="mr-4 inline-block">
                    {chk(neeTypes.includes(o.value))} {o.label}
                  </span>
                ))}
              </td>
            </tr>
            <tr>
              <td className={labelCell} colSpan={4}>En caso de poseer carnet de discapacidad, detallar aquí</td>
            </tr>
            <tr>
              <td className={cell} colSpan={4}>{student.disability_card_detail || "—"}</td>
            </tr>

            <tr>
              <td colSpan={4} className={barCell}>4.- Datos médicos del estudiante</td>
            </tr>
            <tr>
              <td className={labelCell}>Enfermedad</td>
              <td className={cell} colSpan={3}>{student.medical_condition || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Alergias</td>
              <td className={cell} colSpan={3}>{student.medical_allergies || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Intolerancia a medicamentos</td>
              <td className={cell} colSpan={3}>{student.medical_medication_intolerance || "—"}</td>
            </tr>
            <tr>
              <td className={labelCell}>Intolerancia a alimentos</td>
              <td className={cell} colSpan={3}>{student.medical_food_intolerance || "—"}</td>
            </tr>
          </tbody>
        </table>

        <div className="mt-4 border border-slate-400 p-3">
          <p className="font-semibold uppercase text-center mb-2">Autorización</p>
          <p className="text-justify">
            Por medio de la presente yo, <strong>{authName || "________________________________"}</strong>, con N°
            C.I. <strong>{authDoc || "________________"}</strong>, padre/madre de familia o representante legal del
            estudiante <strong>{student.full_name}</strong>, estudiante de <strong>{student.course}</strong>
            {student.parallel ? (
              <>
                {" "}
                paralelo &ldquo;<strong>{student.parallel}</strong>&rdquo;
              </>
            ) : (
              ""
            )}
            , jornada <strong>{ficha.jornada || "____________"}</strong>.
          </p>
          <p className="mt-2">
            {chk(student.leaves_alone_authorized === 1)} SI &nbsp;&nbsp; {chk(student.leaves_alone_authorized === 0)} NO
            &nbsp;&nbsp; AUTORIZO que mi representado/a salga solo/a de la institución educativa al domicilio.
          </p>
          <div className="mt-8 text-center">
            <div className="inline-block border-t border-slate-800 px-10 pt-1">FIRMA</div>
          </div>
        </div>

        <GovernmentFooterBand />
        <DocumentFooter institution={institution} />
      </div>
      )}
    </div>
  );
}
