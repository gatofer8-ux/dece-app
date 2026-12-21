/* eslint-disable @next/next/no-img-element */
import type { ContenidoInformeCaso, MembreteInstitucional } from "@/lib/informeCasoTutor";
import { fechaLarga } from "@/lib/informeCasoTutor";
import { fechaDmy } from "@/lib/seguimientoInstitucional";

const SERIF = { fontFamily: '"Times New Roman", Times, serif' };
const borde = "1px solid #000";
const celda: React.CSSProperties = { border: borde, padding: "4px 6px", verticalAlign: "top" };
const PUNTOS = "……………………………………………………………………………………………………………….…";
export const FILAS_NOMINA = 13;

export function Membrete({ m }: { m: MembreteInstitucional }) {
  return (
    <>
      <img src="/membrete_gobierno_header.png" alt="Gobierno del Ecuador — Ministerio de Educación, Deporte y Cultura" className="block w-full h-auto select-none" />
      <div className="relative text-center mt-1" style={{ fontSize: "13px", lineHeight: 1.25 }}>
        <img src={m.sello || "/institution-logo-default.png"} alt="Sello institucional" className="absolute left-6 top-0 h-14 w-auto object-contain" />
        <div style={{ color: "#002060", fontWeight: "bold", textDecoration: "underline" }}>{m.nombre}</div>
        {m.lema && <div style={{ fontStyle: "italic", color: "#3B3838" }}>“{m.lema.replace(/^[“"]|[”"]$/g, "")}”</div>}
        <div style={{ fontWeight: "bold" }}>DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL</div>
        <div style={{ color: "#3B3838" }}>Año Lectivo {m.anioLectivo}</div>
      </div>
    </>
  );
}

const Parrafos = ({ texto }: { texto: string }) => (
  <>
    {(texto || "").split("\n").map((l, i) => (
      <p key={i} style={{ textAlign: "justify", minHeight: "1em" }}>
        {l}
      </p>
    ))}
  </>
);

function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={2} style={{ ...celda, fontWeight: "bold" }}>
        {children}
      </td>
    </tr>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <tr>
      <td style={{ ...celda, width: "38%", fontWeight: "bold" }}>{etiqueta}</td>
      <td style={celda}>{valor}</td>
    </tr>
  );
}

/** Informe de caso al docente tutor y acta de socialización (misma estructura que el Word). */
export default function InformeCasoHoja({
  c,
  membrete,
  numero,
  articulo,
}: {
  c: ContenidoInformeCaso;
  membrete: MembreteInstitucional;
  numero: string;
  /** «la estudiante» / «el estudiante». */
  articulo: string;
}) {
  const e = c.estudiante;
  const f = c.firmas;
  const gris = (fondo: string): React.CSSProperties => ({ ...celda, background: fondo, fontWeight: "bold", textAlign: "center" });
  return (
    <div style={{ ...SERIF, fontSize: "14px", color: "#000" }}>
      <div className="hoja-informe">
        <Membrete m={membrete} />
        <p className="text-right mt-3">
          {c.ciudad || "……………"}, {fechaLarga(c.fecha) || "……………………"}
        </p>
        <p className="text-center font-bold my-3">INFORME DE CASO</p>
        <p style={{ textAlign: "justify" }}>
          <b>Sres/as. Docentes de:</b> {c.docentesDe}
        </p>
        <p className="mb-2">
          <b>Asunto:</b> {c.asunto}
        </p>
        <table className="w-full" style={{ borderCollapse: "collapse" }}>
          <tbody>
            <Titulo>DATOS PERSONALES DEL/LA ESTUDIANTE</Titulo>
            <Dato etiqueta="Apellidos y nombres completos:" valor={e.nombre} />
            <Dato etiqueta="Fecha de nacimiento:" valor={e.fechaNacimiento} />
            <Dato etiqueta="N° documento identidad:" valor={e.cedula} />
            <Dato etiqueta="Dirección domiciliaria:" valor={e.direccion} />
            <Dato etiqueta="Nacionalidad:" valor={e.nacionalidad} />
            <Dato etiqueta="Nombre del representante:" valor={e.representante} />
            <Dato etiqueta="Número telefónico:" valor={e.telefono} />
            <Titulo>FECHA DE ELABORACIÓN Y DURACIÓN PREVISTA</Titulo>
            <tr>
              <td style={celda}>
                <b>Fecha de elaboración:</b> {fechaDmy(c.fecha)}
              </td>
              <td style={celda}>
                <b>Duración prevista:</b> {c.duracion}
              </td>
            </tr>
            <tr>
              <td colSpan={2} style={celda}>
                <b>Número de Informe:</b> {numero}
              </td>
            </tr>
            <Titulo>SÍNTESIS DE LA INFORMACIÓN</Titulo>
            <tr>
              <td colSpan={2} style={celda}>
                <p className="font-bold">Situación actual</p>
                <Parrafos texto={c.situacionActual} />
                <p className="font-bold mt-2">Antecedentes familiares, sociales y académicos:</p>
                <p className="mt-1">
                  <b>Familiar:</b>
                </p>
                <Parrafos texto={c.antecedenteFamiliar} />
                <p className="mt-1">
                  <b>Social:</b>
                </p>
                <Parrafos texto={c.antecedenteSocial} />
                <p className="mt-1">
                  <b>Académico:</b>
                </p>
                <Parrafos texto={c.antecedenteAcademico} />
              </td>
            </tr>
            <Titulo>CONCLUSIONES</Titulo>
            <tr>
              <td colSpan={2} style={celda}>
                <Parrafos texto={c.conclusiones} />
              </td>
            </tr>
            <Titulo>RECOMENDACIONES</Titulo>
            <tr>
              <td colSpan={2} style={celda}>
                <Parrafos texto={c.recomendaciones} />
                <p className="mt-2" style={{ fontWeight: "bold", fontStyle: "italic", textAlign: "justify" }}>
                  Reserve la confidencialidad del contenido del presente informe emitido por el Departamento de Consejería Estudiantil.
                </p>
              </td>
            </tr>
            <Titulo>FIRMAS DE RESPONSABILIDAD</Titulo>
            <tr>
              <td colSpan={2} style={{ ...celda, padding: 6 }}>
                <table className="w-full" style={{ borderCollapse: "collapse" }}>
                  <tbody>
                    {(
                      [
                        ["DESARROLLO DEL DOCUMENTO", f.analista, f.analistaCargo],
                        ["REVISIÓN DEL DOCUMENTO", f.coordinador, f.coordinadorCargo],
                        ["APROBACIÓN DEL DOCUMENTO", f.autoridad, f.autoridadCargo],
                      ] as const
                    ).map(([titulo, nombre, cargo], i) => (
                      <FilaFirma key={titulo} titulo={titulo} nombre={nombre} cargo={cargo} conEncabezado={i === 0} gris={gris} />
                    ))}
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="hoja-acta" style={{ breakBefore: "page", pageBreakBefore: "always" }}>
        <div className="print:hidden my-8 border-t-2 border-dashed border-slate-300" />
        <Membrete m={membrete} />
        <p className="text-right mt-3">{c.ciudad || "……………"}, ……de…………………del 20…</p>
        <p className="text-center font-bold my-3">ACTA DE SOCIALIZACIÓN DE CASO</p>
        <p style={{ textAlign: "justify" }}>
          Para constancia de que el informe de caso de {articulo} {e.nombre || "………………………………………"} fue recibido y socializado firman los docentes de{" "}
          {c.cursoActa || "………………………………"}.
        </p>
        <p className="font-bold mt-3 mb-1">Nómina de asistentes</p>
        <table className="w-full" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Nombre del Docente", "Cargo", "Firma"].map((h) => (
                <th key={h} style={{ ...celda, textAlign: "center" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: FILAS_NOMINA }, (_, i) => (
              <tr key={i} style={{ height: "1.9em" }}>
                <td style={{ ...celda, width: "45%" }} />
                <td style={{ ...celda, width: "25%" }} />
                <td style={celda} />
              </tr>
            ))}
          </tbody>
        </table>
        <p className="font-bold mt-3">Asuntos tratados</p>
        {Array.from({ length: 5 }, (_, i) => (
          <p key={`a${i}`} className="overflow-hidden whitespace-nowrap">{PUNTOS}</p>
        ))}
        <p className="font-bold mt-3">Acuerdos y compromisos</p>
        {Array.from({ length: 8 }, (_, i) => (
          <p key={`c${i}`} className="overflow-hidden whitespace-nowrap">{PUNTOS}</p>
        ))}
        <p className="mt-3" style={{ textAlign: "justify" }}>
          Segura de que la información será utilizada con la Ética Profesional que los caracteriza y para los fines consiguientes.
        </p>
        <div className="mt-12 text-center">
          <p>…………………………………..</p>
          <p>{f.analista}</p>
          <p className="font-bold">{(f.analistaCargo || "Analista DECE").toUpperCase()}</p>
        </div>
      </div>
    </div>
  );
}

function FilaFirma({
  titulo,
  nombre,
  cargo,
  conEncabezado,
  gris,
}: {
  titulo: string;
  nombre: string;
  cargo: string;
  conEncabezado: boolean;
  gris: (fondo: string) => React.CSSProperties;
}) {
  return (
    <>
      <tr>
        <td colSpan={3} style={gris("#BFBFBF")}>
          {titulo}
        </td>
      </tr>
      {conEncabezado && (
        <tr>
          <td style={gris("#D9D9D9")}>Nombre</td>
          <td style={gris("#D9D9D9")}>Cargo</td>
          <td style={gris("#D9D9D9")}>Firma</td>
        </tr>
      )}
      <tr style={{ height: "3.2em" }}>
        <td style={{ ...celda, width: "40%", verticalAlign: "middle" }}>{nombre}</td>
        <td style={{ ...celda, width: "30%", verticalAlign: "middle", textAlign: "center" }}>{cargo}</td>
        <td style={celda} />
      </tr>
    </>
  );
}
