/* eslint-disable @next/next/no-img-element */
import { COLUMNAS_PLAN, TEXTOS_PLAN, type DatosPlanInstitucional } from "@/lib/planAtencionInstitucional";

const celda: React.CSSProperties = { border: "1px solid #000", padding: "4px 7px", verticalAlign: "middle", whiteSpace: "pre-wrap" };
const centro: React.CSSProperties = { ...celda, textAlign: "center" };
const titulo: React.CSSProperties = { ...centro, fontWeight: "bold", height: "33px" };
const TOTAL = COLUMNAS_PLAN.reduce((a, b) => a + b, 0);

/** Plan de atención en el formato de la institución (misma estructura que el Word). */
export default function PlanAtencionInstitucionalHoja({ d }: { d: DatosPlanInstitucional }) {
  const m = d.membrete;
  return (
    <div style={{ fontFamily: '"Times New Roman", Times, serif', fontSize: "14.5px", color: "#000", lineHeight: 1.2 }}>
      <div className="relative mb-4">
        <img src="/membrete_gobierno_header.png" alt="Gobierno del Ecuador — Ministerio de Educación, Deporte y Cultura" className="block w-full h-auto select-none" />
        <div className="relative text-center mt-1" style={{ fontSize: "16px" }}>
          {m.sello && <img src={m.sello} alt="Sello institucional" className="absolute left-20 top-0 h-14 w-auto object-contain" />}
          <div style={{ fontWeight: "bold" }}>{m.nombre}</div>
          <div>Departamento de Consejería Estudiantil</div>
          <div>Año Lectivo {m.anioLectivo}</div>
        </div>
      </div>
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
    </div>
  );
}
