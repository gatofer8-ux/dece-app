/* eslint-disable @next/next/no-img-element */
import { getDocumentStandards } from "@/lib/documentStandards";
import { COLUMNAS_PLAN, TEXTOS_PLAN, type DatosPlanInstitucional } from "@/lib/planAtencionInstitucional";

const celda: React.CSSProperties = { border: "1px solid #000", padding: "0 6.5px", verticalAlign: "middle", whiteSpace: "pre-wrap" };
const centro: React.CSSProperties = { ...celda, textAlign: "center" };
const titulo: React.CSSProperties = { ...centro, fontWeight: "bold", height: "33px" };
const TOTAL = COLUMNAS_PLAN.reduce((a, b) => a + b, 0);

// Márgenes, tamaños y posiciones del formato, en píxeles (A4 = 794 × 1123).
const MARGEN_IZQ = 94.5;
const MARGEN_DER = 66;
const ALTO_PIE = 85;

/**
 * Impresión: hoja A4 sin márgenes laterales para que las franjas ocupen todo el ancho. El membrete
 * se repite por ir en el encabezado de la tabla exterior; el pie y «Página X de Y», en el margen inferior.
 */
const CSS_IMPRESION = `
/* Solo las cifras de «Página X de Y» van en negrita. */
@font-face { font-family: PlanPie; src: local("Calibri"), local("Carlito"); }
@font-face { font-family: PlanPie; src: local("Calibri Bold"), local("Calibri-Bold"), local("Carlito Bold"); unicode-range: U+30-39; }
.plan-inst, .plan-inst td { font-family: "Times New Roman", Times, serif; }
@media print {
  @page {
    size: A4 portrait;
    margin: 0 0 100px 0;
    @bottom-left { content: none; }
    @bottom-right { content: none; }
    @bottom-center {
      content: "Página " counter(page) " de " counter(pages);
      width: 794px;
      height: 100px;
      box-sizing: border-box;
      padding: 16px ${MARGEN_DER}px 0 0;
      text-align: right;
      vertical-align: top;
      font: 14.67px PlanPie, Calibri, Carlito, sans-serif;
      color: #000;
      background: url("/membrete_plan_footer.png") 2.4px 12px / 912.6px 84.8px no-repeat;
    }
  }
  /* Los contenedores de la aplicación no deben aportar márgenes, fondo ni recorte a la hoja. */
  html, body, :has(.plan-inst) {
    margin: 0 !important;
    padding: 0 !important;
    height: auto !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow: visible !important;
    background: #fff !important;
  }
  .plan-inst { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;

function Membrete({ m }: { m: DatosPlanInstitucional["membrete"] }) {
  return (
    <div style={{ position: "relative", height: "104px", overflow: "hidden", fontSize: "16px", lineHeight: "18.4px" }}>
      <img src="/membrete_plan_header.png" alt="Gobierno del Ecuador — Ministerio de Educación, Deporte y Cultura" style={{ position: "absolute", left: "-0.8px", top: "0.8px", width: "809.5px", height: "88px", maxWidth: "none" }} />
      {m.sello && <img src={m.sello} alt="Sello institucional" style={{ position: "absolute", left: "179px", top: "15px", width: "72px", height: "72px", objectFit: "contain", objectPosition: "left top" }} />}
      <div style={{ position: "absolute", left: MARGEN_IZQ, right: MARGEN_DER, top: "28.4px", textAlign: "center" }}>
        <div style={{ fontWeight: "bold" }}>{m.nombre}</div>
        <div>Departamento de Consejería Estudiantil</div>
        <div>Año Lectivo {m.anioLectivo}</div>
      </div>
    </div>
  );
}

/** Plan de atención en el formato de la institución (misma estructura y medidas que el Word). */
export default function PlanAtencionInstitucionalHoja({ d }: { d: DatosPlanInstitucional }) {
  return (
    <div className="plan-inst mt-4 print:mt-0 overflow-x-auto print:overflow-visible" style={{ fontSize: "14.67px", color: "#000", lineHeight: 1.15 }}>
      <style dangerouslySetInnerHTML={{ __html: CSS_IMPRESION }} />
      <table style={{ width: "794px", borderCollapse: "collapse", tableLayout: "fixed" }}>
        <thead>
          <tr>
            <td style={{ padding: 0 }}>
              <Membrete m={d.membrete} />
            </td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ padding: `0 ${MARGEN_DER}px 0 ${MARGEN_IZQ}px`, verticalAlign: "top" }}>
              {/* Estándar de calidad que evidencia el documento, con el mismo tamaño que en el Word (7 pt). */}
              {getDocumentStandards("plan_atencion").map((s) => (
                <p key={s.code} style={{ fontSize: "9.33px", margin: "0 0 4px" }}>
                  <b>{s.code}</b> {s.text}
                </p>
              ))}
              <TablaPlan d={d} />
            </td>
          </tr>
        </tbody>
      </table>
      {/* En pantalla, el pie va al final; al imprimir lo pone cada página. */}
      <div className="print:hidden" style={{ position: "relative", width: "794px", height: ALTO_PIE, marginTop: "24px", overflow: "hidden" }}>
        <img src="/membrete_plan_footer.png" alt="Dirección y contacto del Ministerio de Educación" style={{ position: "absolute", left: "2.4px", top: 0, width: "912.6px", height: "84.8px", maxWidth: "none" }} />
      </div>
    </div>
  );
}

function TablaPlan({ d }: { d: DatosPlanInstitucional }) {
  return (
      <table className="w-full" style={{ borderCollapse: "collapse", tableLayout: "fixed" }}>
        <colgroup>
          {COLUMNAS_PLAN.map((c, i) => (
            <col key={i} style={{ width: `${(c * 100) / TOTAL}%` }} />
          ))}
        </colgroup>
        <tbody>
          <tr>
            <td colSpan={6} style={{ ...titulo, height: "26px", fontSize: "13.3px", background: "#DDD9C3", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>{TEXTOS_PLAN.titulo}</td>
          </tr>
          <tr>
            <td colSpan={6} style={titulo}>{TEXTOS_PLAN.datos}</td>
          </tr>
          <tr style={{ height: "35px" }}>
            <td colSpan={2} style={celda}><b>Nombre de estudiante a atender:</b></td>
            <td colSpan={4} style={celda}>{d.estudiante}</td>
          </tr>
          <tr style={{ height: "33px" }}>
            <td colSpan={4} style={celda}><b>Grado/curso:</b> {d.curso}</td>
            <td colSpan={2} style={celda}><b>Jornada:</b> {d.jornada}</td>
          </tr>
          <tr style={{ height: "33px" }}>
            <td colSpan={4} style={celda}><b>Nombre docente tutor/a:</b> {d.tutor}</td>
            <td colSpan={2} style={celda}><b>Fecha de elaboración del plan:</b> {d.fecha}</td>
          </tr>
          <tr>
            <td colSpan={6} style={{ ...celda, textAlign: "justify", height: "85px" }}><b>Resumen del diagnóstico situacional:</b> {d.diagnostico}</td>
          </tr>
          <tr>
            <td colSpan={6} style={{ ...centro, height: "33px" }}>
              <b>Tipo o tipos de intervención psicosocial a realizar:</b>
              {`     ${d.tipos.join("     ")}`}
            </td>
          </tr>
          <tr>
            <td colSpan={6} style={titulo}>{TEXTOS_PLAN.acciones}</td>
          </tr>
          <tr>
            {TEXTOS_PLAN.columnas.map((c, i) => (
              <td key={c} colSpan={i === 1 || i === 2 ? 2 : 1} style={titulo}>{c}</td>
            ))}
          </tr>
          {d.acciones.map((a, i) => (
            <tr key={i} className="break-inside-avoid" style={{ height: "33px" }}>
              <td style={centro}>{a.accion}</td>
              <td colSpan={2} style={centro}>{a.profesional}</td>
              <td colSpan={2} style={centro}>{a.tiempo}</td>
              <td style={centro}>{a.observaciones}</td>
            </tr>
          ))}
          <tr className="break-inside-avoid">
            <td colSpan={6} style={titulo}>{TEXTOS_PLAN.firma}</td>
          </tr>
          <tr className="break-inside-avoid">
            <td colSpan={6} style={{ ...centro, height: "105px", verticalAlign: "bottom" }}>
              {d.firma && <img src={d.firma} alt="Firma digital" className="max-h-20 max-w-[200px] object-contain mx-auto" />}
              Nombre profesional DECE: {d.profesional}
            </td>
          </tr>
          <tr className="break-inside-avoid">
            <td colSpan={6} style={{ ...centro, height: "33px", fontStyle: "italic" }}>{TEXTOS_PLAN.confidencial}</td>
          </tr>
        </tbody>
      </table>
  );
}
