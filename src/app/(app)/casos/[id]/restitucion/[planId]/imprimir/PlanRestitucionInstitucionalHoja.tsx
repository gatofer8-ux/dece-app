/* eslint-disable @next/next/no-img-element */
import { getDocumentStandards } from "@/lib/documentStandards";
import type { MembreteInstitucional } from "@/lib/informeCasoTutor";
import { ANCHO_TABLA, COLUMNAS, type Fila } from "@/lib/planRestitucionInstitucional";
import { Membrete } from "../../../informe-caso/InformeCasoHoja";

const linea = "1px solid #000";

const CSS = `
.plan-rest td { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
@media print {
  /* El encabezado se repite en cada hoja; el pie queda fijo al borde inferior. */
  @page { size: letter portrait; margin: 0; }
  /* Los contenedores de la aplicación no deben aportar márgenes, fondo ni recorte a la hoja. */
  html, body, :has(.plan-rest) {
    margin: 0 !important;
    padding: 0 !important;
    height: auto !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow: visible !important;
    background: #fff !important;
  }
  .plan-rest .pie { position: fixed; bottom: 0; left: 0; right: 0; }
  .plan-rest .espacio-pie { height: 2.6cm; }
  .plan-rest .cuerpo { padding: 0 1.9cm; }
  .plan-rest tr.fila { break-inside: avoid; }
  .plan-rest tr.unida { break-after: avoid; }
}`;

/** Plan de acompañamiento y restitución en el formato de la institución (misma tabla que el Word). */
export default function PlanRestitucionInstitucionalHoja({ filas, membrete }: { filas: Fila[]; membrete: MembreteInstitucional }) {
  return (
    <div className="plan-rest" style={{ fontFamily: '"Times New Roman", Times, serif', color: "#000", lineHeight: 1.15 }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <table className="w-full" style={{ borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <td style={{ paddingBottom: 12, fontWeight: "normal" }}>
              <Membrete m={membrete} />
            </td>
          </tr>
        </thead>
        <tfoot>
          <tr>
            <td className="espacio-pie" />
          </tr>
        </tfoot>
        <tbody>
          <tr>
            <td className="cuerpo">
              {/* Estándar de calidad que evidencia el documento, como en el Word. */}
              {getDocumentStandards("plan_restitucion").map((s) => (
                <p key={s.code} style={{ fontSize: "7pt", margin: "0 0 4px" }}>
                  <b>{s.code}</b> {s.text}
                </p>
              ))}
              <p className="text-center font-bold mx-5 mb-4" style={{ border: linea, fontSize: "12pt", padding: "3px 0" }}>
                PLAN DE ACOMPAÑAMIENTO Y RESTITUCIÓN
              </p>
              <table className="w-full" style={{ borderCollapse: "collapse", tableLayout: "fixed", borderTop: linea, borderBottom: linea }}>
                <colgroup>
                  {COLUMNAS.map((c, i) => (
                    <col key={i} style={{ width: `${(c / ANCHO_TABLA) * 100}%` }} />
                  ))}
                </colgroup>
                <tbody>
                  {filas.map((f, i) =>
                    f.separador ? (
                      <tr key={i} className="unida">
                        <td colSpan={COLUMNAS.length} style={{ height: 5, padding: 0, background: `#${f.separador}`, borderTop: linea, borderBottom: linea }} />
                      </tr>
                    ) : (
                      <tr key={i} className={`fila${f.unida ? " unida" : ""}`} style={f.alto ? { height: f.alto / 15 } : undefined}>
                        {(f.celdas || []).map((c, j) => (
                          <td
                            key={j}
                            colSpan={c.span}
                            style={{
                              borderTop: linea,
                              borderBottom: linea,
                              borderLeft: j > 0 ? linea : undefined,
                              padding: c.centro ? "2px 3px" : "2px 7px",
                              background: c.fondo ? `#${c.fondo}` : undefined,
                              textAlign: c.centro ? "center" : "left",
                              verticalAlign: c.medio ? "middle" : "top",
                              overflowWrap: "break-word",
                            }}
                          >
                            {c.parrafos.map((p, k) => (
                              <p key={k} style={{ minHeight: "1em", fontSize: `${(p[0]?.s ?? 20) / 2}pt` }}>
                                {p.map((x, m) => (
                                  <span key={m} style={{ fontWeight: x.b ? "bold" : "normal", fontSize: `${(x.s ?? 20) / 2}pt` }}>
                                    {x.t}
                                  </span>
                                ))}
                              </p>
                            ))}
                            {c.firma && <img src={c.firma} alt="Firma" className="mx-auto h-10 w-auto object-contain" />}
                          </td>
                        ))}
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>
      <img src="/membrete_gobierno_footer.png" alt="Ministerio de Educación, Deporte y Cultura" className="pie block w-full h-auto select-none" />
    </div>
  );
}
