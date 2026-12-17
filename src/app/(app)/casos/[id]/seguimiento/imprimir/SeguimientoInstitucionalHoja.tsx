/* eslint-disable @next/next/no-img-element */
import type { DatosSeguimientoInstitucional, FilaSeguimiento, TipoIntervencion } from "@/lib/seguimientoInstitucional";

const SERIF = { fontFamily: '"Times New Roman", Times, serif' };
const PUNTOS = "………………………………………………..";
const PUNTOS_CORTOS = "…………………..";
const borde = "1px solid #000";

const TIPOS: [TipoIntervencion, string][] = [
  ["INDIVIDUAL", "Individual"],
  ["FAMILIAR", "Familiar"],
  ["GRUPAL", "Grupal"],
  ["CRISIS", "Crisis"],
];

function Dato({ etiqueta, valor, puntos }: { etiqueta: string; valor: string; puntos: string }) {
  return (
    <>
      <b>{etiqueta}</b> {valor.trim() ? valor : puntos}
    </>
  );
}

function CeldaTipo({ fila }: { fila: FilaSeguimiento | null }) {
  return (
    <td style={{ border: borde, padding: "4px 6px", verticalAlign: "middle", width: "19%" }}>
      {TIPOS.map(([tipo, etiqueta]) => (
        <div key={tipo} className="flex justify-between gap-2" style={{ maxWidth: "7.5rem" }}>
          <span>{etiqueta}</span>
          <span>{fila?.tipo === tipo ? "☒" : "☐"}</span>
        </div>
      ))}
      <div>
        <b>Otras:</b>
      </div>
      <div>{fila?.tipo === "OTRA" && fila.otra ? fila.otra : "………………"}</div>
    </td>
  );
}

/** Vista HTML de la ficha de seguimiento de caso de la institución (misma estructura que el Word). */
export default function SeguimientoInstitucionalHoja({
  datos,
  filas,
  filasEnBlanco,
  hoja,
}: {
  datos: DatosSeguimientoInstitucional;
  filas: FilaSeguimiento[];
  filasEnBlanco: number;
  hoja: number;
}) {
  const { institucion: inst, estudiante: e, representante: r, profesional: p } = datos;
  const blancos = Math.max(filasEnBlanco, filas.length === 0 ? 1 : 0);
  return (
    <div style={{ ...SERIF, fontSize: "14px", color: "#000" }}>
      <img src="/membrete_gobierno_header.png" alt="Gobierno del Ecuador — Ministerio de Educación, Deporte y Cultura" className="block w-full h-auto select-none" />
      <div className="relative text-center mt-1" style={{ fontSize: "13px", lineHeight: 1.25 }}>
        <img src={inst.sello || "/institution-logo-default.png"} alt="Sello institucional" className="absolute left-6 top-0 h-14 w-auto object-contain" />
        <div style={{ color: "#002060", fontWeight: "bold", textDecoration: "underline" }}>{inst.nombre}</div>
        {inst.lema && <div style={{ fontStyle: "italic", color: "#3B3838" }}>“{inst.lema.replace(/^[“"]|[”"]$/g, "")}”</div>}
        <div style={{ fontWeight: "bold" }}>DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL</div>
        <div style={{ color: "#3B3838" }}>Año Lectivo {inst.anioLectivo}</div>
      </div>

      {hoja <= 1 ? (
        <>
          <p className="text-center font-bold mt-3 mb-2">SEGUIMIENTO DE LA ATENCIÓN PSICOSOCIAL</p>
          <p className="font-bold">1. DATOS INFORMATIVOS:</p>
          <div className="space-y-1 mt-1">
            <p>
              <Dato etiqueta="Nombre:" valor={e.nombre} puntos="……………………………………………" /> &nbsp; <Dato etiqueta="C.C.:" valor={e.cedula} puntos="………………………" />
            </p>
            <p>
              <Dato etiqueta="Curso:" valor={e.curso} puntos="…………………………" /> &nbsp;{" "}
              <Dato etiqueta="Paralelo:" valor={e.paralelo ? `“${e.paralelo}”` : ""} puntos="“……..”" /> &nbsp;{" "}
              <Dato etiqueta="Jornada:" valor={e.jornada} puntos="……………………" />
            </p>
            <p>
              <Dato etiqueta="Dirección:" valor={e.direccion} puntos="………………………………………………………………………" />
            </p>
            <p>
              <Dato etiqueta="Fecha de nacimiento:" valor={e.fechaNacimiento} puntos="……………………………" /> &nbsp;{" "}
              <Dato etiqueta="Edad:" valor={e.edad} puntos="…………………" />
            </p>
            <p>
              <Dato etiqueta="Dificultad detectada:" valor={e.dificultad} puntos="……………………………………………………………" />
            </p>
            <p>
              <Dato etiqueta="Nombre del padre, madre y/o representante legal:" valor={r.nombre} puntos="………………………………" />
            </p>
            <p>
              <Dato etiqueta="C.C.:" valor={r.cedula} puntos="……………………………" /> &nbsp; <Dato etiqueta="Número Telefónico:" valor={r.telefono} puntos="……………………………" />
            </p>
          </div>
          <p className="font-bold mt-3">2. PROFESIONAL DECE QUE LLEVA EL CASO:</p>
          <div className="mt-1">
            <p>
              <Dato etiqueta="Nombre:" valor={p.nombre} puntos="……………………………………" />
            </p>
            <p>
              <Dato etiqueta="Cargo:" valor={p.cargo} puntos="……………………………………" />
            </p>
            <p>
              <Dato etiqueta="Correo:" valor={p.correo} puntos="……………………………………" />
            </p>
            <p>
              <Dato etiqueta="Teléfono:" valor={p.telefono} puntos="……………………………………" />
            </p>
          </div>
          <p className="font-bold mt-3 mb-1">3. REGISTRO DE SEGUIMIENTO:</p>
        </>
      ) : (
        <p className="font-bold mt-3 mb-1">
          REGISTRO DE SEGUIMIENTO (continuación, hoja {hoja}) — {e.nombre}
        </p>
      )}

      <table className="w-full border-collapse" style={{ tableLayout: "fixed", fontSize: "13px", border: borde }}>
        <thead>
          <tr style={{ fontSize: "11px", fontWeight: "bold" }}>
            <th style={{ border: borde, padding: "6px", width: "19%" }}>TIPO DE INTERVENCIÓN</th>
            <th style={{ border: borde, padding: "6px", width: "46%" }}>DESCRIPCIÓN DE LA ATENCIÓN PSICOSOCIAL REALIZADA</th>
            <th style={{ border: borde, padding: "6px", width: "21%" }}>OBSERVACIONES</th>
            <th style={{ border: borde, padding: "6px", width: "14%" }}>FECHA DE ATENCIÓN Y FIRMAS DE LA PERSONA ABORDADA</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id} style={{ verticalAlign: "top", breakInside: "avoid" }}>
              <CeldaTipo fila={f} />
              <td style={{ border: borde, padding: "4px 6px", whiteSpace: "pre-wrap", textAlign: "justify" }}>
                {f.tipo !== "OTRA" && f.accion.trim() && <div className="font-bold">{f.accion}</div>}
                {f.descripcion}
              </td>
              <td style={{ border: borde, padding: "4px 6px", whiteSpace: "pre-wrap" }}>{f.observaciones}</td>
              <td style={{ border: borde, padding: "4px 6px", textAlign: "center" }}>
                <div>{f.fecha}</div>
                <div style={{ marginTop: "40px" }}>……………</div>
                <div style={{ fontSize: "10px", color: "#3B3838" }}>Firma</div>
              </td>
            </tr>
          ))}
          {Array.from({ length: blancos }).map((_, i) => (
            <tr key={`blanco-${i}`} style={{ verticalAlign: "top", breakInside: "avoid" }}>
              <CeldaTipo fila={null} />
              <td style={{ border: borde, padding: "4px 6px", lineHeight: 1.9, overflow: "hidden", whiteSpace: "nowrap" }}>
                {Array.from({ length: 8 }).map((__, j) => (
                  <div key={j}>{PUNTOS}</div>
                ))}
              </td>
              <td style={{ border: borde, padding: "4px 6px", lineHeight: 1.9, overflow: "hidden", whiteSpace: "nowrap" }}>
                {Array.from({ length: 8 }).map((__, j) => (
                  <div key={j}>{PUNTOS_CORTOS}</div>
                ))}
              </td>
              <td style={{ border: borde }} />
            </tr>
          ))}
        </tbody>
      </table>
      <img src="/membrete_gobierno_footer.png" alt="Dirección del Ministerio de Educación, Deporte y Cultura" className="block w-full h-auto select-none mt-6" />
    </div>
  );
}
