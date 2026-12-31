import type { MembreteInstitucional } from "@/lib/informeCasoTutor";
import {
  CASILLAS_EXTERNA,
  CASILLAS_INTERNA,
  OTROS_INTERNA_IE,
  casilla,
  textoExterna,
  textoIntroduccion,
  textoOtroInterna,
  type DatosDerivacionInstitucional,
} from "@/lib/derivacionInstitucional";
import { Membrete } from "../../../informe-caso/InformeCasoHoja";

const SERIF = { fontFamily: '"Times New Roman", Times, serif' };
const borde = "1px solid #000";
const celda: React.CSSProperties = { border: borde, padding: "3px 5px", verticalAlign: "top" };
const negrita: React.CSSProperties = { ...celda, fontWeight: "bold" };
const centro: React.CSSProperties = { ...celda, textAlign: "center", verticalAlign: "middle" };

const Parrafos = ({ texto }: { texto: string }) => (
  <>
    {(texto || "").split("\n").map((l, i) => (
      <p key={i} style={{ textAlign: "justify", minHeight: "1em" }}>
        {l}
      </p>
    ))}
  </>
);

function Barra({ children }: { children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={8} style={{ ...negrita, textAlign: "center" }}>
        {children}
      </td>
    </tr>
  );
}

function Dato({ etiqueta, valor, enNegrita = true }: { etiqueta: string; valor: string; enNegrita?: boolean }) {
  return (
    <tr>
      <td colSpan={3} style={enNegrita ? negrita : celda}>
        {etiqueta}
      </td>
      <td colSpan={5} style={celda}>
        {valor}
      </td>
    </tr>
  );
}

/** Bloque del motivo de referencia: etiqueta en negrita y el texto a continuación. */
function Bloque({ etiqueta, texto }: { etiqueta: string; texto: string }) {
  const [primera = "", ...resto] = (texto || "").split("\n");
  return (
    <tr>
      <td colSpan={8} style={celda}>
        <p style={{ textAlign: "justify" }}>
          <b>{etiqueta}</b> {primera}
        </p>
        <Parrafos texto={resto.join("\n")} />
      </td>
    </tr>
  );
}

/** Ficha de derivación en el formato de la institución (misma estructura que el Word). */
export default function DerivacionInstitucionalHoja({ d, membrete }: { d: DatosDerivacionInstitucional; membrete: MembreteInstitucional }) {
  const e = d.estudiante;
  const f = d.firmas;
  return (
    <div style={{ ...SERIF, fontSize: "13px", color: "#000", lineHeight: 1.3 }}>
      <Membrete m={membrete} />
      <p className="text-center font-bold mt-4 mb-2" style={{ fontSize: "15px" }}>
        FICHA DE DERIVACIÓN
      </p>
      <p className="font-bold mb-3" style={{ textAlign: "justify" }}>
        {textoIntroduccion(d)}
      </p>
      <table className="w-full" style={{ borderCollapse: "collapse", tableLayout: "fixed" }}>
        <colgroup>
          {Array.from({ length: 8 }, (_, i) => (
            <col key={i} style={{ width: "12.5%" }} />
          ))}
        </colgroup>
        <tbody>
          <Dato etiqueta="Nro. de informe:" valor={d.numero} />
          <Dato etiqueta="Tipo de derivación:" valor={d.tipo} />
          <Barra>DATOS INSTITUCIONALES</Barra>
          <Dato etiqueta="Nombre de la Institución Educativa:" valor={d.institucion.nombre} enNegrita={false} />
          <Dato etiqueta="Dirección y número telefónico de la institución:" valor={d.institucion.direccionTelefono} enNegrita={false} />
          <Dato etiqueta="Fecha de derivación:" valor={d.fecha} enNegrita={false} />
          <Barra>INTERNA</Barra>
          <tr>
            <td colSpan={4} style={{ ...negrita, textAlign: "center" }}>
              INTERNA A LA INSTITUCIÓN EDUCATIVA
            </td>
            <td colSpan={4} style={{ ...negrita, textAlign: "center" }}>
              INTERNA AL MINISTERIO DE EDUCACIÓN
            </td>
          </tr>
          {CASILLAS_INTERNA.map(([ie, me]) => (
            <tr key={ie.valor}>
              <td colSpan={3} style={celda}>
                {ie.etiqueta}
              </td>
              <td style={centro}>{casilla(d, ie.valor)}</td>
              <td colSpan={3} style={celda}>
                {me.etiqueta}
              </td>
              <td style={centro}>{casilla(d, me.valor)}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={3} style={celda}>
              Otro (indique):
            </td>
            <td style={centro}>{casilla(d, OTROS_INTERNA_IE)}</td>
            <td colSpan={4} style={celda}>
              {textoOtroInterna(d)}
            </td>
          </tr>
          <Barra>EXTERNA</Barra>
          {CASILLAS_EXTERNA.map((c) => (
            <tr key={c.valor}>
              <td colSpan={3} style={celda}>
                {c.etiqueta}
              </td>
              <td style={{ ...centro, fontWeight: "bold" }}>{casilla(d, c.valor)}</td>
              <td colSpan={4} style={celda}>
                {textoExterna(d, c.valor)}
              </td>
            </tr>
          ))}
          <Barra>DATOS PERSONALES DE ÉL/LA ESTUDIANTE DERIVADO/A</Barra>
          <Dato etiqueta="Apellidos y nombres completos:" valor={e.nombre} />
          <tr>
            <td style={negrita}>Edad:</td>
            <td style={celda}>{e.edad}</td>
            <td style={negrita}>Fecha de nacimiento:</td>
            <td style={celda}>{e.fechaNacimiento}</td>
            <td style={celda}>Grado/curso:</td>
            <td style={celda}>{e.curso}</td>
            <td style={celda}>Género:</td>
            <td style={celda}>{e.genero}</td>
          </tr>
          <Dato etiqueta="N° documento identidad:" valor={e.cedula} />
          <Dato etiqueta="Dirección domiciliaria:" valor={e.direccion} />
          <Dato etiqueta="Nacionalidad:" valor={e.nacionalidad} />
          {e.discapacidad && <Dato etiqueta="Discapacidad:" valor={e.discapacidad} />}
          <Dato etiqueta="Nombre del representante:" valor={e.representante} />
          <Dato etiqueta="Número telefónico:" valor={e.telefono} />
          <Barra>MOTIVO DE REFERENCIA</Barra>
          <tr>
            <td colSpan={8} style={celda}>
              <p style={{ textAlign: "justify" }}>
                <b>Situación actual:</b> {d.situacionActual.split("\n")[0]}
              </p>
              <Parrafos texto={d.situacionActual.split("\n").slice(1).join("\n")} />
              <p className="font-bold mt-2">Antecedentes familiares, sociales y académicos:</p>
              <Parrafos texto={d.antecedentes} />
            </td>
          </tr>
          <Bloque etiqueta="Acciones desarrolladas:" texto={d.acciones} />
          <Bloque etiqueta="Tipo de atención que se requiere de parte de la entidad interna/externa:" texto={d.atencion} />
          <Bloque etiqueta="Observaciones:" texto={d.observaciones} />
        </tbody>
      </table>
      <table className="w-full" style={{ borderCollapse: "collapse", tableLayout: "fixed", breakInside: "avoid" }}>
        <tbody>
          <tr>
            {["FICHA ELABORADA POR:", "AUTORIZADA POR:", "RECIBIDA POR:"].map((h) => (
              <td key={h} style={{ ...negrita, textAlign: "center", width: "33.33%" }}>
                {h}
              </td>
            ))}
          </tr>
          <tr style={{ height: "5.5em" }}>
            <td style={celda} />
            <td style={celda} />
            <td style={{ ...celda, fontWeight: "bold" }}>
              <p>Nombres y apellidos:</p>
              <p>Número de cédula:</p>
              <p>Cargo:</p>
              <p>Sello de la Institución:</p>
            </td>
          </tr>
          <tr>
            <td style={centro}>
              <div>{f.elaboro}</div>
              <div className="font-bold">{f.elaboroCargo}</div>
            </td>
            <td style={centro}>
              <div>{f.autorizo}</div>
              <div className="font-bold">{f.autorizoCargo}</div>
            </td>
            <td style={celda} />
          </tr>
          <tr>
            <td style={negrita}>Fecha: {d.fecha}</td>
            <td style={negrita}>Fecha:</td>
            <td style={negrita}>Fecha:</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
