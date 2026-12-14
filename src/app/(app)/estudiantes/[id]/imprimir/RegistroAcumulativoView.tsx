// Vista previa del "Registro acumulativo general": mismo contenido y orden que
// el Word (src/lib/registroAcumulativoDocx.ts).
import type { StudentRow } from "@/lib/types";
import { EDUCATION_LEVEL_LABELS } from "@/lib/student";
import { ATRIBUCION_OSM, enlaceGoogleMaps } from "@/lib/croquisMapa";
import {
  ESTRUCTURA_OPTIONS,
  ETNIA_OPTIONS,
  GRADE_KEYS,
  PADRES_SITUACION_OPTIONS,
  PARTO_OPTIONS,
  SERVICIOS_OPTIONS,
  VIVIENDA_TENENCIA_OPTIONS,
  VIVIENDA_TIPO_OPTIONS,
  registroVista,
  type GradeKey,
} from "@/lib/registroAcumulativo";

const box = (on: boolean) => (on ? "☑" : "☐");
const cell = "border border-[#2F5496]/50 px-2 py-1 align-top";
const label = `${cell} font-semibold bg-[#F0F4F8] text-slate-800`;
const bar = "bg-[#2F5496] text-white uppercase font-bold px-2 py-1 tracking-wide mt-3";

function Opts({ list, selected }: { list: { value: string; label: string }[]; selected: string[] | string }) {
  return (
    <span className="flex flex-wrap gap-x-4">
      {list.map((o) => (
        <span key={o.value}>
          {box(Array.isArray(selected) ? selected.includes(o.value) : selected === o.value)} {o.label}
        </span>
      ))}
    </span>
  );
}
const SiNo = ({ v }: { v: boolean | null | string }) => (
  <span>
    {box(v === true || v === "SI")} SI &nbsp; {box(v === false || v === "NO")} NO
  </span>
);
const KV = ({ k, v }: { k: string; v?: string }) => (
  <span>
    <strong>{k}:</strong> {v}
  </span>
);

export default function RegistroAcumulativoView({ student, schoolYear }: { student: StudentRow; schoolYear: string }) {
  const v = registroVista(student, schoolYear);
  const { r, f } = v;
  const level = student.education_level ? EDUCATION_LEVEL_LABELS[student.education_level] || student.education_level : "";
  const curso = [
    student.course || "",
    student.parallel ? `paralelo “${student.parallel}”` : "",
    f.jornada ? `jornada ${f.jornada}` : "",
    level ? `nivel ${level}` : "",
    v.especialidadTexto,
  ]
    .filter(Boolean)
    .join(" — ");

  const Grade = ({ k }: { k: GradeKey }) => {
    const g = v.grados[k];
    return (
      <div className={g ? "font-semibold" : ""}>
        <div>
          {v.gradeLabels[k]} &ldquo;{g?.paralelo || "  "}&rdquo;
        </div>
        <div className="font-normal">
          M {box(g?.jornada === "M")} &nbsp; V {box(g?.jornada === "V")}
        </div>
        {!k.startsWith("i") && <div className="font-normal">AÑO: {g?.anio}</div>}
      </div>
    );
  };
  const keys = GRADE_KEYS.slice(2);
  const fam = r.familiares.length > 0 ? r.familiares : [null, null, null];

  return (
    <div className="space-y-0">
      {/* Grados del registro acumulativo */}
      <table className="w-full border-collapse mt-2 table-fixed">
        <tbody>
          <tr>
            <td className={cell}>
              <Grade k="i1" />
              <Grade k="i2" />
            </td>
            {keys.slice(0, 6).map((k) => (
              <td key={k} className={cell}>
                <Grade k={k} />
              </td>
            ))}
          </tr>
          <tr>
            {keys.slice(6).map((k) => (
              <td key={k} className={cell}>
                <Grade k={k} />
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      <div className={bar}>1.- Datos de identificación / información</div>
      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <td className={`${label} w-[24%]`}>Apellidos y nombres del/la estudiante</td>
            <td className={cell} colSpan={2}>{student.full_name}</td>
            <td className={`${cell} w-[16%] text-center align-middle text-slate-500`} rowSpan={4}>FOTO</td>
          </tr>
          <tr>
            <td className={label}>{f.documentLabel === "N° de cédula" ? "Cédula de ciudadanía" : f.documentLabel}</td>
            <td className={cell}>{student.document_id}</td>
            <td className={cell}><KV k="Género" v={student.gender || ""} /></td>
          </tr>
          <tr>
            <td className={label}>Lugar y fecha de nacimiento</td>
            <td className={cell}>{v.birthPlace}</td>
            <td className={cell}><KV k="Fecha" v={`${f.birthDate}${f.age != null ? ` (${f.age} años)` : ""}`} /></td>
          </tr>
          <tr>
            <td className={label}>Nacionalidad</td>
            <td className={cell} colSpan={2}>{student.nationality}</td>
          </tr>
          <tr><td className={label}>Curso actual</td><td className={cell} colSpan={3}>{curso}</td></tr>
          <tr>
            <td className={label}>Grupo étnico</td>
            <td className={cell} colSpan={3}>
              <Opts list={ETNIA_OPTIONS} selected={v.etnia.marcada} />
              {v.etnia.otra && <span> Otro: {v.etnia.otra}</span>}
            </td>
          </tr>
          <tr>
            <td className={label}>Necesidad educativa específica</td>
            <td className={cell} colSpan={3}>
              <span className="flex flex-wrap gap-x-4">
                {v.nee.lista.map((o) => <span key={o.label}>{box(o.on)} {o.label}</span>)}
              </span>
            </td>
          </tr>
          <tr>
            <td className={label}>Discapacidad</td>
            <td className={cell} colSpan={3}>
              <span className="flex flex-wrap gap-x-5">
                <span>NO {box(v.nee.discapacidad === false)} &nbsp; SI {box(v.nee.discapacidad === true)}</span>
                <KV k="Porcentaje" v={r.disc_porcentaje} />
                <KV k="N° carné" v={v.nee.carnet} />
                <KV k="A.C." v={r.disc_ac} />
              </span>
            </td>
          </tr>
          <tr><td className={label}>Domicilio</td><td className={cell} colSpan={3}>{student.address}</td></tr>
          <tr><td className={label}>Sector – referencias</td><td className={cell} colSpan={3}>{student.neighborhood}</td></tr>
          <tr><td className={label}>Cambios de domicilio</td><td className={cell} colSpan={3}>{r.cambios_domicilio}</td></tr>
          <tr><td className={label}>Teléfonos</td><td className={cell} colSpan={3}>{v.telefonos}</td></tr>
        </tbody>
      </table>

      <div className={bar}>2.- Datos familiares</div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {["Nombre", "Edad", "Estado civil", "Instrucción", "Profesión u ocupación", "Lugar de trabajo", "Teléfonos de contacto"].map((h) => (
              <th key={h} className={`${label} text-center`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {v.personas.map((p) => (
            <tr key={p.rol}>
              <td className={`${cell} w-[28%]`}>
                <div>
                  <strong>{p.rol === "Representante" ? "Representante (si no es el padre ni la madre)" : p.rol}</strong>
                  {p.esRepresentante && <span> {box(true)} representante legal</span>}
                </div>
                <div>{p.nombre}</div>
                <div>C.C.: {p.cedula}</div>
                {p.domicilio && <div>Domicilio: {p.domicilio}</div>}
              </td>
              <td className={`${cell} text-center`}>{p.edad}</td>
              <td className={cell}>{p.estado_civil}</td>
              <td className={cell}>{p.instruccion}</td>
              <td className={cell}>{p.ocupacion}</td>
              <td className={cell}>{p.trabajo}</td>
              <td className={cell}>{p.telefono}</td>
            </tr>
          ))}
          <tr>
            <td className={cell} colSpan={7}>
              <KV k="Nombre y números adicionales de referencia (hermanos, tíos, vecinos)" v={r.referencias_adicionales} />
            </td>
          </tr>
        </tbody>
      </table>

      <div className={bar}>3.- Estructura familiar y situación socioeconómica</div>
      <table className="w-full border-collapse">
        <tbody>
          <tr><td className={`${label} w-[24%]`}>Padres</td><td className={cell}><Opts list={PADRES_SITUACION_OPTIONS} selected={r.padres_situacion} /></td></tr>
          <tr><td className={label}>Estructura familiar</td><td className={cell}><Opts list={ESTRUCTURA_OPTIONS} selected={r.estructura} /></td></tr>
          <tr><td className={label}>Descripción de la estructura familiar – antecedentes familiares</td><td className={`${cell} whitespace-pre-line`}>{r.antecedentes_familiares}</td></tr>
          <tr>
            <td className={label}>Hermanos</td>
            <td className={cell}>{r.hermanos} &nbsp;&nbsp;&nbsp; <KV k="Lugar que ocupa" v={r.lugar_que_ocupa} /></td>
          </tr>
          <tr>
            <td className={label}>El estudiante vive con</td>
            <td className={cell}>
              <span className="flex flex-wrap gap-x-4">
                <span>{box(v.viveCon.padres)} Padre/Madre</span>
                <span>{box(v.viveCon.madre)} Madre</span>
                <span>{box(v.viveCon.padre)} Padre</span>
                <span>{box(v.viveCon.solo)} Solo/a</span>
                <span>{box(v.viveCon.otros)} Otros</span>
              </span>
              {v.viveCon.especificar && <div><KV k="Especificar" v={v.viveCon.especificar} /></div>}
            </td>
          </tr>
        </tbody>
      </table>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {["Nombre", "Parentesco", "Estado civil", "Edad", "Instrucción", "Profesión / ocupación", "Lugar / empresa"].map((h) => (
              <th key={h} className={`${label} text-center`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {fam.map((m, i) => (
            <tr key={i} className="h-6">
              <td className={cell}>{m?.nombre}</td>
              <td className={cell}>{m?.parentesco}</td>
              <td className={cell}>{m?.estado_civil}</td>
              <td className={`${cell} text-center`}>{m?.edad}</td>
              <td className={cell}>{m?.instruccion}</td>
              <td className={cell}>{m?.ocupacion}</td>
              <td className={cell}>{m?.lugar}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className={bar}>3.1 Condiciones de vivienda</div>
      <table className="w-full border-collapse">
        <tbody>
          <tr><td className={`${label} w-[24%]`}>Tenencia</td><td className={cell}><Opts list={VIVIENDA_TENENCIA_OPTIONS} selected={r.vivienda_tenencia} /></td></tr>
          <tr><td className={label}>Tipo</td><td className={cell}><Opts list={VIVIENDA_TIPO_OPTIONS} selected={r.vivienda_tipo} /></td></tr>
          <tr><td className={label}>Servicios</td><td className={cell}><Opts list={SERVICIOS_OPTIONS} selected={r.servicios} /></td></tr>
        </tbody>
      </table>

      <div className={bar}>3.2 Condiciones de salud del estudiante</div>
      <table className="w-full border-collapse table-fixed">
        <tbody>
          <tr>
            {["Tiene alguna enfermedad", "Tiene alergias", "Recibe tratamientos médicos", "Medicamentos que utiliza", "Dónde recibe atención"].map((h) => (
              <td key={h} className={label}>{h}</td>
            ))}
          </tr>
          <tr>
            <td className={cell}><SiNo v={v.salud.enfermedad} /><div><KV k="Cuál" v={v.salud.enfermedadCual} /></div></td>
            <td className={cell}><SiNo v={v.salud.alergia} /><div><KV k="Cuál" v={v.salud.alergiaCual} /></div></td>
            <td className={cell}><SiNo v={r.tratamiento} /><div><KV k="Cuál" v={r.tratamiento_cual} /></div></td>
            <td className={cell}><SiNo v={r.medicamentos} /><div><KV k="Cuál" v={r.medicamentos_cual} /></div></td>
            <td className={cell}>{r.atencion_lugar}</td>
          </tr>
          <tr>
            <td className={cell} colSpan={5}>
              <div><KV k="Intolerancia a medicamentos" v={v.salud.intolMedicamentos} /></div>
              <div><KV k="Intolerancia a alimentos" v={v.salud.intolAlimentos} /></div>
            </td>
          </tr>
        </tbody>
      </table>

      <div className={bar}>Anamnesis – parto, nacimiento, niñez, adolescencia</div>
      <table className="w-full border-collapse">
        <tbody>
          <tr><td className={`${label} w-[24%]`}>Embarazo</td><td className={cell}>{r.embarazo}</td></tr>
          <tr>
            <td className={label}>Parto</td>
            <td className={cell}>
              <span className="flex flex-wrap gap-x-6">
                <Opts list={PARTO_OPTIONS} selected={r.parto} />
                <span><strong>Complicaciones:</strong> <SiNo v={r.complicaciones} /></span>
              </span>
              {r.complicaciones_detalle && <div><KV k="Especificar" v={r.complicaciones_detalle} /></div>}
            </td>
          </tr>
          <tr>
            <td className={label}>Desarrollo motor</td>
            <td className={cell}>
              <span className="flex flex-wrap gap-x-5">
                <KV k="Gatear" v={r.gatear} /><KV k="Caminar" v={r.caminar} />
                <KV k="Control de esfínteres – urinal" v={r.esfinter_urinal} /><KV k="anal" v={r.esfinter_anal} />
              </span>
            </td>
          </tr>
          <tr>
            <td className={label}>Destete y lenguaje</td>
            <td className={cell}>
              <span className="flex flex-wrap gap-x-5">
                <KV k="Destete" v={r.destete} /><KV k="Balbuceo" v={r.balbuceo} />
                <KV k="Primeras palabras" v={r.primeras_palabras} /><KV k="Primeras oraciones" v={r.primeras_oraciones} />
              </span>
            </td>
          </tr>
          <tr><td className={label}>Antecedentes médicos familiares</td><td className={cell}>{r.antecedentes_medicos_familiares}</td></tr>
        </tbody>
      </table>

      <div className={bar}>4.- Antecedentes académicos</div>
      <div className={`${cell} min-h-[48px] whitespace-pre-line`}>
        <span className="text-slate-500">(fecha de ingreso a la UE; procedencia; repetición de años; asignaturas)</span>
        {r.antecedentes_academicos && <div>{r.antecedentes_academicos}</div>}
      </div>
      <div className={`${cell} min-h-[40px] mt-2 whitespace-pre-line`}>
        <strong>Observaciones:</strong>
        {r.observaciones && <div>{r.observaciones}</div>}
      </div>

      <div className={bar}>Croquis del lugar del domicilio</div>
      {r.croquis_lat != null && r.croquis_lng != null ? (
        <div className={`${cell} text-center`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/estudiantes/${student.id}/croquis?v=${r.croquis_lat},${r.croquis_lng}`}
            alt="Mapa de la ubicación del domicilio"
            className="mx-auto w-[440px] max-w-full aspect-[2/1] object-cover"
          />
          <div className="text-[9px] text-slate-500">
            {ATRIBUCION_OSM} ·{" "}
            <a href={enlaceGoogleMaps(r.croquis_lat, r.croquis_lng)} target="_blank" rel="noreferrer" className="underline text-[#1F4E9E]">
              Ver en Google Maps
            </a>
          </div>
        </div>
      ) : (
        <div className={`${cell} h-32`} />
      )}
      <div className={cell}><KV k="Descripción breve" v={r.croquis_descripcion} /></div>

      <p className="mt-3">
        <strong>Autorización de salida:</strong> {box(v.autorizaSalida === 1)} SI &nbsp; {box(v.autorizaSalida === 0)} NO &nbsp; AUTORIZO
        que mi representado/a salga solo/a de la institución educativa al domicilio.
      </p>
      <p className="mt-2 text-justify">
        Yo, <strong>{f.authName || "______________________________"}</strong>, con C.C. <strong>{f.authDoc || "______________"}</strong>,
        representante del estudiante <strong>{student.full_name}</strong>, doy mi consentimiento para que se efectúen con mi
        representado/a los procesos enmarcados en los ejes del Modelo de Gestión del DECE (Consejería, Promoción y prevención,
        Atención psicosocial e Inclusión socioeducativa) con la finalidad de mantener el bienestar psicoemocional y escolar del mismo.
      </p>
      <table className="w-full border-collapse mt-3 table-fixed">
        <tbody>
          <tr>
            <td className={`${label} text-center`}>Representante</td>
            <td className={`${label} text-center`}>Firma / nombre del estudiante</td>
          </tr>
          <tr className="h-20">
            <td className={cell}>
              <div><KV k="Nombre" v={f.authName} /></div>
              <div><KV k="C.C." v={f.authDoc} /></div>
              <div className="mt-4 font-semibold">Firma:</div>
            </td>
            <td className={cell} />
          </tr>
        </tbody>
      </table>
      <p className="mt-2 font-semibold">Fecha:</p>
    </div>
  );
}
