/**
 * «Ficha de derivación» en el formato propio de la institución (hoja vertical con datos
 * institucionales, casillas de derivación interna/externa, datos personales, motivo de
 * referencia y firmas «elaborada / autorizada / recibida por»). Se activa por institución en
 * «Formatos de documentos» y se usa en la vista de impresión y en la descarga Word. Toma los
 * mismos datos que la ficha general: no cambia el formulario de la derivación.
 */
import { db } from "./db";
import type { InstitutionRow, ReferralRow, StudentRow, UserRow } from "./types";
import { PLANTILLA_ANTECEDENTES, antecedentesPropios, destinationGroup, destinationLabel, referralFichaNumber } from "./referral";
import { fechaDmy } from "./seguimientoInstitucional";
import { articuloEstudiante } from "./informeCasoTutor";

export const DOC_TYPE_DERIVACION = "DERIVACION_INSTITUCIONAL";

export function derivacionInstitucionalActiva(institutionId: string | null | undefined): boolean {
  if (!institutionId) return false;
  const row = db
    .prepare("SELECT structure_json FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?")
    .get(institutionId, DOC_TYPE_DERIVACION) as { structure_json: string | null } | undefined;
  try {
    return JSON.parse(row?.structure_json || "{}")?.activo === true;
  } catch {
    return false;
  }
}

export function setDerivacionInstitucionalActiva(institutionId: string, userId: string, activo: boolean) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, structure_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET structure_json = excluded.structure_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE_DERIVACION, JSON.stringify({ activo }), userId);
}

/** Casilla del formato: valor de destino en SADEX y texto impreso. */
export interface Casilla {
  valor: string;
  etiqueta: string;
}

/** Derivación interna: filas con la casilla «a la institución educativa» y la «al Ministerio de Educación». */
export const CASILLAS_INTERNA: [Casilla, Casilla][] = [
  [
    { valor: "DEPARTAMENTO_INCLUSION", etiqueta: "Departamento de Inclusión Educativa:" },
    { valor: "UDAI", etiqueta: "Unidad Distrital de Apoyo a la Inclusión UDAI:" },
  ],
  [
    { valor: "DOCENTE_APOYO_INCLUSION", etiqueta: "Docente de Apoyo a la Inclusión:" },
    { valor: "DIRECCION_DISTRITAL", etiqueta: "Dirección Distrital de Educación:" },
  ],
  [
    { valor: "INSPECCION", etiqueta: "Inspección:" },
    { valor: "OTRO_INTERNA_MINEDUC", etiqueta: "Otro (indique):" },
  ],
];

/** «Otro (indique)» interno a la institución. Rectorado/Vicerrectorado no tiene casilla propia y va aquí. */
export const OTROS_INTERNA_IE = ["OTRO_INTERNA_IE", "RECTORADO_VICERRECTORADO"];

export const CASILLAS_EXTERNA: Casilla[] = [
  { valor: "POLICIA_ESPECIALIZADA", etiqueta: "Unidades especializadas de la policía:" },
  { valor: "SALUD_PUBLICA", etiqueta: "Establecimiento de salud pública:" },
  { valor: "SALUD_PRIVADA", etiqueta: "Establecimiento de salud privado:" },
  { valor: "MIES", etiqueta: "Ministerio de Inclusión Económica y Social:" },
  { valor: "MINISTERIO_MUJER_DDHH", etiqueta: "Ministerio de la Mujer y Derechos Humanos:" },
  { valor: "OTRO_EXTERNA", etiqueta: "Otro (indique):" },
];

export const MARCADA = "☒";
export const VACIA = "☐";

export interface DatosDerivacionInstitucional {
  numero: string;
  /** «Interna» / «Externa». */
  tipo: string;
  /** «la estudiante» / «el estudiante» / «el/la estudiante». */
  articulo: string;
  institucion: { nombre: string; direccionTelefono: string };
  fecha: string;
  /** Destino elegido (valor de SADEX) y texto que se imprime junto a su casilla. */
  destino: { valor: string; texto: string };
  estudiante: {
    nombre: string;
    edad: string;
    fechaNacimiento: string;
    curso: string;
    genero: string;
    cedula: string;
    direccion: string;
    nacionalidad: string;
    /** Solo si la tiene registrada: el formato no trae esta fila. */
    discapacidad: string;
    representante: string;
    telefono: string;
  };
  situacionActual: string;
  antecedentes: string;
  acciones: string;
  atencion: string;
  observaciones: string;
  firmas: { elaboro: string; elaboroCargo: string; autorizo: string; autorizoCargo: string };
}

function edadNumero(nacimientoIso: string | null | undefined, refIso: string | null | undefined): string {
  const n = /^(\d{4})-(\d{2})-(\d{2})/.exec(nacimientoIso || "");
  if (!n) return "";
  const r = /^(\d{4})-(\d{2})-(\d{2})/.exec(refIso || "") || /^(\d{4})-(\d{2})-(\d{2})/.exec(new Date().toISOString());
  if (!r) return "";
  let edad = Number(r[1]) - Number(n[1]);
  if (Number(r[2]) < Number(n[2]) || (r[2] === n[2] && Number(r[3]) < Number(n[3]))) edad--;
  return edad >= 0 && edad < 120 ? String(edad) : "";
}

/** «17 años» / «17» → «17». */
function soloEdad(texto: string | null | undefined): string {
  const m = /\d{1,3}/.exec(texto || "");
  return m ? m[0] : "";
}

export function generoFormato(genero: string | null | undefined): string {
  const g = (genero || "").trim().toUpperCase();
  if (g.startsWith("F")) return "Femenino";
  if (g.startsWith("M")) return "Masculino";
  return (genero || "").trim();
}

/** Discapacidad registrada, o "" si no tiene («Ninguna», «No», «N/A»…). */
function discapacidadRegistrada(texto: string | null | undefined): string {
  const d = (texto || "").trim();
  return /^(ningun[ao]|no|no (aplica|presenta|tiene|registra)|n\/?a|sin discapacidad|-+)\.?$/i.test(d) ? "" : d;
}

/** «3ro BGU» y «B» → «3ro BGU “B”». */
export function cursoFormato(curso: string | null | undefined, paralelo: string | null | undefined): string {
  return [(curso || "").trim(), (paralelo || "").trim() ? `“${(paralelo || "").trim()}”` : ""].filter(Boolean).join(" ");
}

/** Texto junto a la casilla marcada: la entidad registrada o, si no hay, el nombre del destino. */
function textoDestino(referral: ReferralRow): string {
  const entidad = (referral.institution || "").trim();
  if (entidad) return entidad;
  const v = referral.destination_detail || "";
  if (v === "RECTORADO_VICERRECTORADO") return destinationLabel(v);
  return "";
}

export function armarDatosDerivacion(opts: {
  referral: ReferralRow;
  caseCode?: string | null;
  student: StudentRow;
  institution: InstitutionRow | null | undefined;
  elaboradoPor: Pick<UserRow, "name" | "job_title" | "title_prefix"> | null | undefined;
}): DatosDerivacionInstitucional {
  const { referral: r, student: s, institution: i, elaboradoPor: u } = opts;
  const grupo = destinationGroup(r.destination_detail);
  const tipo = grupo === "EXTERNA" ? "Externa" : grupo ? "Interna" : r.scope === "EXTERNA" ? "Externa" : r.scope === "INTERNA" ? "Interna" : "";
  const telefono = (i?.institution_phone || "").trim();
  const direccion = (i?.address || "").trim();
  const cedulaRep = (r.representative_document_id || s.representative_document_id || "").trim();
  const representante = (s.representative || s.legal_guardian || "").trim();
  const coordinacion = (i?.dece_coordinator_name || "").trim();
  // En las internas el formato no tiene dónde escribir la entidad, salvo en «Otro (indique)».
  const entidadInterna = grupo && grupo !== "EXTERNA" && !/^OTRO_|^RECTORADO/.test(r.destination_detail || "") ? (r.institution || "").trim() : "";
  const nombreElaboro = (r.elaborated_by_name || u?.name || "").trim();
  return {
    numero: referralFichaNumber(r, opts.caseCode),
    tipo: [tipo, entidadInterna].filter(Boolean).join(" — "),
    articulo: articuloEstudiante(s.gender),
    institucion: {
      nombre: (i?.name || "").trim().replace(/"([^"]*)"/g, "“$1”"),
      direccionTelefono: [direccion, telefono ? `Telf. ${telefono}` : ""].filter(Boolean).join(" — "),
    },
    fecha: fechaDmy(r.referral_date),
    destino: { valor: r.destination_detail || "", texto: textoDestino(r) },
    estudiante: {
      nombre: s.full_name || "",
      edad: soloEdad(r.student_age) || edadNumero(s.birth_date, r.referral_date),
      fechaNacimiento: fechaDmy(s.birth_date),
      curso: cursoFormato(s.course, s.parallel),
      genero: generoFormato(s.gender),
      cedula: s.document_id || "",
      direccion: s.address || "",
      nacionalidad: r.student_nationality || s.nationality || "",
      discapacidad: discapacidadRegistrada(r.student_disability || s.disability_card_detail),
      representante: [representante, cedulaRep ? `C.I. ${cedulaRep}` : ""].filter(Boolean).join(" — "),
      telefono: s.rep_phone || "",
    },
    situacionActual: (r.current_situation_history || r.reason || "").trim(),
    antecedentes: antecedentesPropios(r) || PLANTILLA_ANTECEDENTES,
    acciones: (r.actions_taken || "").trim(),
    atencion: (r.care_type_required || "").trim(),
    observaciones: (r.observations || "").trim(),
    firmas: {
      elaboro: [u?.title_prefix, nombreElaboro].filter(Boolean).join(" "),
      elaboroCargo: (u?.job_title || "").trim() || "Analista DECE",
      // Sin coordinación en «Mi institución», la autoridad escrita en la ficha.
      autorizo: coordinacion || (r.authority_name || "").trim(),
      autorizoCargo: coordinacion || !(r.authority_name || "").trim() ? "Coordinador/a DECE" : "Rector/a",
    },
  };
}

/** Casilla marcada o vacía. */
export function casilla(datos: Pick<DatosDerivacionInstitucional, "destino">, valores: string | string[]): string {
  const lista = Array.isArray(valores) ? valores : [valores];
  return lista.includes(datos.destino.valor) ? MARCADA : VACIA;
}

/** Texto para «Otro (indique)» de la derivación interna (a la institución o al Ministerio). */
export function textoOtroInterna(datos: Pick<DatosDerivacionInstitucional, "destino">): string {
  return [...OTROS_INTERNA_IE, "OTRO_INTERNA_MINEDUC"].includes(datos.destino.valor) ? datos.destino.texto : "";
}

/** Texto al lado de una casilla externa: solo en la marcada. */
export function textoExterna(datos: Pick<DatosDerivacionInstitucional, "destino">, valor: string): string {
  return datos.destino.valor === valor ? datos.destino.texto : "";
}

/** Párrafo inicial del formato, con el nombre del estudiante. */
export function textoIntroduccion(d: Pick<DatosDerivacionInstitucional, "articulo" | "estudiante">): string {
  return `El presente documento proporciona información relacionada de ${d.articulo} ${d.estudiante.nombre || "………………………"} recabada a través de abordajes y conversatorios. Los resultados aquí presentados son CONFIDENCIALES y la interpretación y conclusiones que deriven deberán ser hechas solamente por profesionales calificados para el efecto.`;
}
