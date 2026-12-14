import { notFound } from "next/navigation";
import Link from "next/link";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { db } from "@/lib/db";
import PrintButton from "@/components/PrintButton";
import DocumentHeader from "@/components/DocumentHeader";
import {
  parseAttendees,
  parseAgenda,
  parseSignatories,
  ACCEPTANCE_TEXT,
  ACCEPTANCE_NOTE,
  DEPENDENCIA_LABEL,
} from "@/lib/meetingMinutes";
import type { MeetingMinutesRow, InstitutionRow } from "@/lib/types";

function fmt(d: string | null | undefined) {
  if (!d) return "—";
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : d;
}
function lines(t: string | null | undefined) {
  return (t || "").split("\n").map((s) => s.trim()).filter(Boolean);
}

export default async function ImprimirActaReunionPage({ params }: { params: { id: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const m = db
    .prepare("SELECT * FROM meeting_minutes WHERE id = ? AND institution_id = ?")
    .get(params.id, institutionId) as MeetingMinutesRow | undefined;
  if (!m) notFound();
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;

  const attendees = parseAttendees(m.attendees_json);
  const agenda = parseAgenda(m.agenda_json);
  const signatories = parseSignatories(m.signatories_json);
  const attRows = [...attendees, ...Array(Math.max(2, 8 - attendees.length)).fill({ nombre: "", telefono: "" })];
  const sigRows = [...signatories, ...Array(Math.max(2, 8 - signatories.length)).fill({ nombre: "" })];
  // Compatibilidad: actas antiguas guardaron una tabla de compromisos en vez
  // del texto narrativo único del formato oficial.
  const hasNarrativo = (m.desarrollo_narrativo || "").trim().length > 0;
  const legacyAgenda = !hasNarrativo && agenda.length > 0 ? agenda : [];

  const cell = "border border-slate-500 px-2 py-1 align-top text-[10pt]";
  const lbl = `${cell} bg-[#DEEAF6] font-bold text-[#1F3864] text-center`;
  const bar = `${cell} bg-[#BDD7EE] font-bold text-[#1F3864] text-center`;

  return (
    <div className="max-w-3xl mx-auto bg-white">
      <div className="no-print p-3 bg-slate-100 border-b flex items-center justify-between mb-4 rounded-lg">
        <Link href="/actas-reunion" className="text-xs text-slate-600 font-semibold">← Volver</Link>
        <div className="flex items-center gap-2">
          <Link href={`/actas-reunion/${params.id}/editar`} className="text-xs bg-slate-200 px-3 py-1.5 rounded font-semibold">✏️ Editar</Link>
          <a href={`/api/actas-reunion/${params.id}/export-word`} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded font-semibold">📥 Descargar Word</a>
          <PrintButton hideWordButton />
        </div>
      </div>

      <div id="printable-content" className="p-6 print:p-0 text-black">
        <style>{`@media print { @page { size: A4; margin: 1.4cm; } }`}</style>
        <DocumentHeader
          docKind="acta_reunion"
          title={`Acta de Reunión${m.title_suffix ? ` ${m.title_suffix}` : ""}`}
          subtitle="Ministerio de Educación — Departamento de Consejería Estudiantil (DECE)"
          institutionName={institution.name} amieCode={institution.amie_code}
          sealImage={institution.seal_image}
          compact
        />

        <table className="w-full border-collapse mt-3">
          <tbody>
            <tr><td className={bar} colSpan={4}>DATOS GENERALES</td></tr>
            <tr>
              <td className={lbl}>Fecha reunión</td><td className={cell}>{fmt(m.meeting_date)}</td>
              <td className={lbl}>Código Reunión</td><td className={`${cell} font-semibold font-mono`}>{m.meeting_code || "—"}</td>
            </tr>
            <tr>
              <td className={lbl}>Fecha próxima reunión</td><td className={cell}>{fmt(m.next_meeting_date)}</td>
              <td className={lbl}>Dependencia</td><td className={cell}>{DEPENDENCIA_LABEL}</td>
            </tr>
            <tr>
              <td className={lbl}>Responsable del Acta</td>
              <td className={cell}>{m.responsible_name || "—"}</td>
              <td className={cell}>{m.responsible_email || "—"}{m.responsible_phone_ext ? ` / Ext. ${m.responsible_phone_ext}` : ""}</td>
              <td className={cell}>{m.responsible_role || "—"}</td>
            </tr>

            <tr><td className={bar} colSpan={4}>ANTECEDENTES DE LA REUNIÓN</td></tr>
            <tr>
              <td className={lbl}>Tema Reunión</td><td className={cell}>{m.meeting_topic || "—"}</td>
              <td className={lbl}>Institución</td><td className={cell}>{institution.name}</td>
            </tr>
            <tr>
              <td className={lbl}>Lugar</td><td className={cell} colSpan={3}>{m.location || "—"}</td>
            </tr>
            <tr>
              <td className={lbl}>Antecedentes de la Temática</td>
              <td className={`${cell} text-justify`} colSpan={3}>
                {lines(m.thematic_background).map((l, i) => <p key={i} className="mb-1">{l}</p>)}
                {lines(m.thematic_background).length === 0 && "—"}
              </td>
            </tr>
          </tbody>
        </table>

        <table className="w-full border-collapse mt-2">
          <tbody>
            <tr><td className={bar} colSpan={3}>ASISTENTES</td></tr>
            <tr><td className={lbl}>Nombre</td><td className={lbl}>Teléfono de contacto</td><td className={lbl}>Firma</td></tr>
            {attRows.map((a, i) => (
              <tr key={i}>
                <td className={cell}>{a.nombre || " "}</td>
                <td className={cell}>{a.telefono || " "}</td>
                <td className={cell} style={{ height: 30 }}>&nbsp;</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="w-full border-collapse mt-2">
          <tbody>
            <tr><td className={bar} colSpan={4}>DESARROLLO DE LA REUNIÓN</td></tr>
            {legacyAgenda.length ? (
              <>
                <tr>
                  <td className={lbl} style={{ width: "18%" }}>Tema</td>
                  <td className={lbl}>Compromiso</td>
                  <td className={lbl} style={{ width: "18%" }}>Responsable</td>
                  <td className={lbl} style={{ width: "14%" }}>Fecha Plazo</td>
                </tr>
                {legacyAgenda.map((it, i) => (
                  <tr key={i}>
                    <td className={cell}>{it.tema || " "}</td>
                    <td className={`${cell} text-justify`}>{it.compromiso || " "}</td>
                    <td className={cell}>{it.responsable || " "}</td>
                    <td className={cell}>{fmt(it.fecha_plazo)}</td>
                  </tr>
                ))}
              </>
            ) : (
              <tr>
                <td className={`${cell} text-justify`} colSpan={4}>
                  {lines(m.desarrollo_narrativo).map((l, i) => <p key={i} className="mb-1">{l}</p>)}
                  {lines(m.desarrollo_narrativo).length === 0 && "—"}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <table className="w-full border-collapse mt-2">
          <tbody>
            <tr><td className={bar} colSpan={2}>ACEPTACIÓN</td></tr>
            <tr>
              <td className={`${cell} text-justify text-[#1F3864]`} colSpan={2}>
                <p className="mb-1">{ACCEPTANCE_TEXT}</p>
                <p className="font-bold">{ACCEPTANCE_NOTE}</p>
              </td>
            </tr>
            <tr><td className={lbl}>NOMBRE</td><td className={lbl}>FIRMA</td></tr>
            {sigRows.map((s, i) => (
              <tr key={i}>
                <td className={cell}>{s.nombre || " "}</td>
                <td className={cell} style={{ height: 42, verticalAlign: "middle" }}>
                  {s.tipo === "digital" && s.firma_data_url ? (
                    <div className="text-center py-0.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={s.firma_data_url}
                        alt={`Firma digital de ${s.nombre}`}
                        className="h-8 max-w-[130px] object-contain mx-auto"
                      />
                      <span className="text-[6.5pt] text-slate-500 block">Firma digitalizada SADEX</span>
                    </div>
                  ) : s.tipo === "fisica" ? (
                    <div className="text-center py-1">
                      <div className="border-b border-dashed border-slate-400 w-36 mx-auto mb-0.5"></div>
                      <span className="text-[7.5pt] font-semibold text-slate-700 block uppercase">
                        Firma física / Manuscrita
                      </span>
                      {s.referencia_fisica && (
                        <span className="text-[6.5pt] text-slate-500 block">
                          Ref: {s.referencia_fisica}
                        </span>
                      )}
                    </div>
                  ) : s.firma_data_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={s.firma_data_url}
                      alt={`Firma de ${s.nombre}`}
                      className="h-8 max-w-[130px] object-contain mx-auto"
                    />
                  ) : (
                    <div className="text-center py-1">
                      <div className="border-b border-dashed border-slate-300 w-32 mx-auto mb-0.5"></div>
                      <span className="text-[7pt] text-slate-400 block">Firma manuscrita</span>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="w-full border-collapse mt-2">
          <tbody>
            <tr><td className={bar}>OBSERVACIONES Y COMENTARIOS ADICIONALES</td></tr>
            <tr>
              <td className={`${cell} text-justify`} style={{ minHeight: 60 }}>
                {lines(m.additional_comments).map((l, i) => <p key={i} className="mb-1">{l}</p>)}
                {lines(m.additional_comments).length === 0 && " "}
              </td>
            </tr>
          </tbody>
        </table>

        {/* RECUADRO DE CUSTODIA FÍSICA INSTITUCIONAL */}
        {m.physical_file_ref && (
          <div className="mt-4 p-3 bg-amber-50/80 border border-amber-300 rounded text-[9pt] text-amber-950">
            <span className="font-bold">📁 Custodia en Archivo Físico Institucional: </span>
            <span>{m.physical_file_ref}</span>
            {m.physical_evidence_url && (
              <span className="ml-2 text-emerald-800 font-semibold">✓ Acta escaneada/sellada adjunta en expediente digital</span>
            )}
          </div>
        )}

        {/* ANEXO: RESPALDOS FÍSICOS DIGITALIZADOS (SI EXISTEN) */}
        {(sigRows.some((s) => s.respaldo_archivo_url) || m.physical_evidence_url) && (
          <div className="mt-4 pt-3 border-t-2 border-dashed border-slate-300">
            <div className="bg-[#1F3864] text-white px-2 py-1 text-[8pt] font-bold uppercase mb-2">
              ANEXO DE AUDITORÍA: RESPALDOS FÍSICOS DIGITALIZADOS (CONSTANCIA DE FIRMA EN PAPEL)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {m.physical_evidence_url && (
                <div className="border border-slate-300 p-2 rounded text-center bg-slate-50/50">
                  <p className="text-[8pt] font-bold text-slate-800 mb-1">
                    Acta Firmada y Sellada en Físico
                  </p>
                  {m.physical_file_ref && (
                    <p className="text-[7pt] text-slate-500 mb-1">
                      Ubicación: {m.physical_file_ref}
                    </p>
                  )}
                  {m.physical_evidence_url.startsWith("data:image") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.physical_evidence_url}
                      alt="Acta firmada escaneada"
                      className="max-h-56 mx-auto object-contain border border-slate-200 bg-white"
                    />
                  ) : (
                    <a
                      href={m.physical_evidence_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[8pt] text-blue-700 underline block p-3 bg-white border border-slate-200 rounded"
                    >
                      📄 Ver acta completa escaneada (PDF)
                    </a>
                  )}
                </div>
              )}
              {sigRows
                .filter((s) => s.respaldo_archivo_url)
                .map((s, idx) => (
                  <div key={idx} className="border border-slate-300 p-2 rounded text-center bg-slate-50/50">
                    <p className="text-[8pt] font-bold text-slate-800 mb-1">
                      Constancia Física: {s.nombre}
                    </p>
                    {s.referencia_fisica && (
                      <p className="text-[7pt] text-slate-500 mb-1">
                        Ubicación: {s.referencia_fisica}
                      </p>
                    )}
                    {s.respaldo_archivo_url?.startsWith("data:image") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={s.respaldo_archivo_url}
                        alt={`Respaldo físico de ${s.nombre}`}
                        className="max-h-56 mx-auto object-contain border border-slate-200 bg-white"
                      />
                    ) : (
                      <a
                        href={s.respaldo_archivo_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[8pt] text-blue-700 underline block p-3 bg-white border border-slate-200 rounded"
                      >
                        📄 Ver archivo escaneado adjunto ({s.respaldo_nombre || "Documento PDF"})
                      </a>
                    )}
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
