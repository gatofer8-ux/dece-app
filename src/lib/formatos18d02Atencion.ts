/**
 * Formatos 18D02 del eje de atención (lote B): ficha y oficio de derivación,
 * plan de atención (general y NEE), entrevistas (libre relato y
 * semiestructuradas) y acta de socialización.
 *
 * Cada función arma los datos de su plantilla a partir de lo registrado en
 * SADEX. Lo que SADEX no registra queda en blanco (o con la línea punteada del
 * formato) para completarlo a mano: nunca se rellena con supuestos.
 */
import { conTitulo, datosInstitucion18d02, edadEn, fechaDmy, fechaLarga18d02, jornadaTexto, marca } from "./formatos18d02";
import { formatStudentCourseFull } from "./studentCourse";
import { destinationGroup, destinationLabel } from "./referral";
import { parseCarePlanActions, parseStringList } from "./carePlan";
import { parseJsonArray, type TeacherSignatureEntry } from "./socializationAct";
import { currentSchoolYearText } from "./schoolYearText";
import { listSchoolYears } from "./schoolYear";
import type { Answers, InterviewStructure } from "./entrevistaPreguntas";
import type {
  CaseCarePlanRow,
  CaseInterviewRow,
  InstitutionRow,
  ReferralRow,
  SocializationActRow,
  StudentRow,
  UserRow,
} from "./types";

const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const sinTildes = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "");
const mismoNombre = (a: unknown, b: unknown) => {
  const n = (v: unknown) => sinTildes(s(v)).toLowerCase().replace(/\s+/g, " ");
  return Boolean(n(a)) && n(a) === n(b);
};

/* ───────────────────────── utilidades ───────────────────────── */

export type Genero = "F" | "M" | null;

export function generoDe(g: string | null | undefined): Genero {
  const v = sinTildes(s(g)).toLowerCase();
  if (["f", "femenino", "femenina", "mujer"].includes(v)) return "F";
  if (["m", "masculino", "hombre", "varon"].includes(v)) return "M";
  return null;
}

const segun = (g: Genero, f: string, m: string, x: string) => (g === "F" ? f : g === "M" ? m : x);

/** Nombre con su título registrado ("Mg. Ana Pérez"); sin título, tal cual. */
function nombreConPrefijo(prefijo: string | null | undefined, nombre: string | null | undefined): string {
  const n = s(nombre);
  if (!n) return "";
  const p = s(prefijo);
  return p && !n.toLowerCase().startsWith(p.toLowerCase()) ? `${p} ${n}` : n;
}

/** Cargo del profesional DECE como lo usan los demás documentos de SADEX. */
export function cargoDece(u: Pick<UserRow, "role" | "job_title"> | null | undefined): string {
  if (!u) return "ANALISTA DECE";
  return u.role === "ADMIN" || /coord/i.test(u.job_title || "") ? "COORDINADOR/A DECE" : s(u.job_title) || "ANALISTA DECE";
}

/** Iniciales para el cuadro "Elaborado / Revisado" (sin títulos académicos). */
export function iniciales(nombre: string | null | undefined): string {
  return sinTildes(s(nombre))
    .replace(/^((psic|ps|lic|mg|msc|dr|dra|ing|abg|econ|tsl)\.?\s+)+/i, "")
    .split(/\s+/)
    .filter((p) => /^[a-z]/i.test(p))
    .map((p) => p[0].toUpperCase())
    .join("");
}

/** Año lectivo de la fecha del documento: el configurado en la institución; si no hay, el calculado. */
export function anioLectivo18d02(institutionId: string | null | undefined, fechaIso: string | null | undefined): string {
  const f = s(fechaIso).slice(0, 10);
  if (institutionId && /^\d{4}-\d{2}-\d{2}$/.test(f)) {
    try {
      const y = listSchoolYears(institutionId).find((r) => s(r.start_date) <= f && f <= s(r.end_date));
      if (y?.name) return s(y.name);
    } catch {
      // sin años configurados: se calcula
    }
  }
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(f) ? new Date(`${f}T12:00:00`) : new Date();
  return currentSchoolYearText(undefined, fecha);
}

/**
 * Reparte un texto en `total` renglones de unos `ancho` caracteres (los
 * renglones del formato). Si sobra texto, va completo en el último renglón,
 * que crece: nunca se corta.
 */
export function repartirRenglones(texto: string | null | undefined, total: number, ancho: number): string[] {
  const out: string[] = [];
  for (const parrafo of s(texto).split(/\n+/)) {
    let linea = "";
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      if (linea && `${linea} ${palabra}`.length > ancho) {
        out.push(linea);
        linea = palabra;
      } else linea = linea ? `${linea} ${palabra}` : palabra;
    }
    if (linea) out.push(linea);
  }
  if (out.length > total) out.push(out.splice(total - 1).join(" "));
  while (out.length < total) out.push("");
  return out;
}

/** Lista "a) …, b) …" a partir de líneas sueltas (quita viñetas o numeración previas). */
export function listaConLetras(lineas: string[]): { texto: string }[] {
  const limpias = lineas.map((l) => s(l).replace(/^([a-z]\)|\d+[.)-]|[•*-])\s*/i, "").trim()).filter(Boolean);
  if (!limpias.length) return [{ texto: "" }];
  return limpias.map((t, i) => ({ texto: `${String.fromCharCode(97 + (i % 26))}) ${t}` }));
}

const cursoCompleto = (st: StudentRow, conJornada = true) =>
  formatStudentCourseFull(st, { includeJornada: conJornada }) || [s(st.course), s(st.parallel)].filter(Boolean).join(" ");

/* ─────────────────────── ficha de derivación ─────────────────────── */

/** La ficha y el oficio del distrito son de derivación EXTERNA al Ministerio de Educación. */
export function esDerivacionExterna18d02(r: Pick<ReferralRow, "destination_detail">): boolean {
  return destinationGroup(r.destination_detail) === "EXTERNA";
}

export function datosDerivacion18d02(d: {
  referral: ReferralRow;
  student: StudentRow;
  institution: InstitutionRow | null | undefined;
  user: UserRow | null | undefined;
}) {
  const { referral: r, student: st, institution: ie, user: u } = d;
  const sel = r.destination_detail;
  const g = generoDe(st.gender);
  const edad = s(r.student_age)
    ? s(r.student_age).includes("año") ? s(r.student_age) : `${s(r.student_age)} años`
    : edadEn(st.birth_date, s(r.referral_date) || new Date().toISOString().slice(0, 10));
  const ieDatos = datosInstitucion18d02(ie);
  return {
    institucion: s(ie?.name),
    direccion_ie: ieDatos.direccion_ie,
    telefono_ie: s(ie?.institution_phone),
    fecha: fechaDmy(r.referral_date),
    x_policia: sel === "POLICIA_ESPECIALIZADA" ? "X" : "",
    x_mies: sel === "MIES" ? "X" : "",
    x_salud_publica: sel === "SALUD_PUBLICA" ? "X" : "",
    x_mujer: sel === "MINISTERIO_MUJER_DDHH" ? "X" : "",
    x_salud_privada: sel === "SALUD_PRIVADA" ? "X" : "",
    otros: sel === "OTRO_EXTERNA" ? `X ${s(r.institution)}`.trim() : "",
    estudiante: s(st.full_name).toUpperCase(),
    edad,
    fecha_nacimiento: fechaDmy(st.birth_date),
    curso: cursoCompleto(st),
    genero: segun(g, "Femenino", "Masculino", s(st.gender)),
    cedula: s(st.document_id),
    nacionalidad: s(r.student_nationality) || s(st.nationality),
    discapacidad: s(r.student_disability) || s(st.disability_card_detail),
    direccion: s(st.address),
    telefono: s(st.rep_phone),
    representante: s(st.representative),
    cedula_representante: s(r.representative_document_id) || s(st.representative_document_id),
    motivo: s(r.reason),
    historia: [...new Set([s(r.background_summary), s(r.current_situation_history)].filter(Boolean))].join("\n"),
    acciones: s(r.actions_taken),
    tipo_atencion: s(r.care_type_required),
    observaciones: s(r.observations),
    elaborado: conTitulo(nombreConPrefijo(u?.title_prefix, s(r.elaborated_by_name) || u?.name)),
    cargo_prof: cargoDece(u),
    tel_prof: s(u?.phone),
    correo_prof: s(u?.email),
    autoridad: nombreConPrefijo(ie?.rector_title, s(ie?.rector_name)) || s(r.authority_name),
    // "Datos de la cita" los anota quien agenda la atención: SADEX no los registra.
    datos_cita: "",
  };
}

/* ─────────────────────── oficio de derivación ─────────────────────── */

export function datosOficioDerivacion18d02(d: {
  referral: ReferralRow;
  student: StudentRow;
  institution: InstitutionRow | null | undefined;
  user: UserRow | null | undefined;
}) {
  const { referral: r, student: st, institution: ie, user: u } = d;
  const g = generoDe(st.gender);
  const destino = s(r.institution) || (r.destination_detail ? destinationLabel(r.destination_detail) : "");
  const curso = [s(st.course), s(st.parallel) ? `paralelo ${s(st.parallel)}` : ""].filter(Boolean).join(" ");
  return {
    numero: s(r.referral_number),
    anio_lectivo: anioLectivo18d02(ie?.id, r.referral_date),
    ciudad: datosInstitucion18d02(ie).ciudad || "……………",
    fecha_larga: fechaLarga18d02(r.referral_date),
    destino,
    institucion: s(ie?.name),
    al_estudiante: segun(g, "a la estudiante", "al estudiante", "al/la estudiante"),
    estudiante: s(st.full_name).toUpperCase(),
    curso,
    jornada: jornadaTexto(st.jornada).toLowerCase(),
    nuestro_estudiante: segun(g, "nuestra estudiante", "nuestro estudiante", "nuestro/a estudiante"),
    autoridad: nombreConPrefijo(ie?.rector_title, s(ie?.rector_name)) || s(r.authority_name),
    cargo_autoridad: s(ie?.rector_role) || "Rector/a",
    // Si el cargo registrado ya nombra la institución ("Rector de la Unidad Educativa…"), no se repite.
    institucion_corta: /unidad educativa|instituci[oó]n|colegio|escuela/i.test(s(ie?.rector_role)) ? "" : s(ie?.acronym) || s(ie?.name),
    iniciales_elaborado: iniciales(s(r.elaborated_by_name) || u?.name),
    // Quien revisa el oficio lo pone a mano.
    iniciales_revisado: "",
  };
}

/* ─────────────────────── plan de atención ─────────────────────── */

export function datosPlanAtencion18d02(d: {
  plan: CaseCarePlanRow;
  student: StudentRow;
  institution: InstitutionRow | null | undefined;
  professional: UserRow | null | undefined;
}) {
  const { plan, student: st, professional: p } = d;
  const tipos = parseStringList(plan.intervention_types || "[]").map((t) => s(t).toUpperCase());
  const acciones = parseCarePlanActions(plan.actions || "[]")
    .map((a) => ({ accion: s(a.accion), profesional: s(a.profesional), tiempo: s(a.tiempo), observaciones: s(a.observaciones) }))
    .filter((a) => a.accion || a.profesional || a.tiempo || a.observaciones);
  // El formato trae cinco filas de acciones: se completan en blanco si hay menos.
  while (acciones.length < 5) acciones.push({ accion: "", profesional: "", tiempo: "", observaciones: "" });
  const ie = datosInstitucion18d02(d.institution);
  const cursoBase = cursoCompleto(st, false);
  const jornada = jornadaTexto(plan.jornada || st.jornada);
  return {
    estudiante: s(st.full_name),
    curso: [cursoBase, jornada ? `jornada ${jornada.toLowerCase()}` : ""].filter(Boolean).join(", "),
    tutor: s(plan.tutor_name),
    fecha: fechaDmy(plan.plan_date),
    diagnostico: s(plan.diagnosis_summary),
    x_individual: marca(tipos.includes("INDIVIDUAL")),
    x_familiar: marca(tipos.includes("FAMILIAR")),
    x_grupal: marca(tipos.includes("GRUPAL")),
    acciones,
    profesional_plan: conTitulo(nombreConPrefijo(p?.title_prefix, p?.name)),
    correo: s(p?.email),
    direccion_ie: ie.direccion_ie,
    ciudad_ie: ie.ciudad,
  };
}

/* ─────────────────── entrevista de libre relato ─────────────────── */

const ANCHO_RENGLON_LIBRE = 48;
// Casillas impresas en el formato (las mismas opciones del formulario de SADEX).
const OPC_FAMILIA = ["Buena", "Regular", "Mala", "Ausentes"];
const OPC_EMOCION = ["Estable", "Inestable", "Llanto fácil", "Triste", "Alegre", "Agresivo", "Evasivo"];
const OPC_SOCIAL = ["Sociable", "Aislado"];
const OPC_ACADEMICO = ["Bueno", "Regular", "Malo"];

export function datosEntrevistaLibre18d02(d: {
  interview: CaseInterviewRow;
  student: StudentRow;
  institutionId: string | null | undefined;
  professionalName: string;
}) {
  const { interview: it, student: st } = d;
  const fechaIso = s(it.application_date).slice(0, 10) || null;
  const emociones = s(it.emotional_state).split(",").map((x) => s(x));
  const social = s(it.social_relations).split(",").map((x) => s(x));
  const familia = s(it.family_relation);
  const academico = s(it.academic_history);
  // Lo que no corresponde a una casilla del formato (texto libre) no se pierde: va al resumen con su rótulo.
  const fueraDeCasillas = [
    !familia || OPC_FAMILIA.includes(familia) ? "" : `Relación familiar: ${familia}`,
    !s(it.emotional_state) || emociones.every((e) => OPC_EMOCION.includes(e)) ? "" : `Estado emocional: ${s(it.emotional_state)}`,
    !s(it.social_relations) || social.every((e) => OPC_SOCIAL.includes(e)) ? "" : `Relaciones sociales: ${s(it.social_relations)}`,
    !academico || OPC_ACADEMICO.includes(academico) ? "" : `Antecedentes académicos: ${academico}`,
  ].filter(Boolean);
  const x = (v: boolean) => (v ? "X" : " ");
  const out: Record<string, unknown> = {
    anio_lectivo: anioLectivo18d02(d.institutionId, fechaIso).replace("-", " – "),
    nombre: s(it.interviewee_full_name) || s(st.full_name),
    ci: s(it.interviewee_cedula),
    curso: s(st.course),
    paralelo: s(st.parallel),
    jornada: jornadaTexto(st.jornada),
    edad: s(it.age) ? (s(it.age).includes("año") ? s(it.age) : `${s(it.age)} años`) : fechaIso ? edadEn(st.birth_date, fechaIso) : "",
    fecha: fechaDmy(fechaIso),
    f_buena: x(familia === "Buena"),
    f_regular: x(familia === "Regular"),
    f_mala: x(familia === "Mala"),
    f_ausentes: x(familia === "Ausentes"),
    e_estable: x(emociones.includes("Estable")),
    e_inestable: x(emociones.includes("Inestable")),
    e_llanto: x(emociones.includes("Llanto fácil")),
    e_triste: x(emociones.includes("Triste")),
    e_alegre: x(emociones.includes("Alegre")),
    e_agresivo: x(emociones.includes("Agresivo")),
    e_evasivo: x(emociones.includes("Evasivo")),
    s_sociable: x(social.includes("Sociable")),
    s_aislado: x(social.includes("Aislado")),
    acoso: x(Number(it.bullying_history) === 1),
    a_bueno: x(academico === "Bueno"),
    a_regular: x(academico === "Regular"),
    a_malo: x(academico === "Malo"),
    profesional: conTitulo(d.professionalName),
  };
  repartirRenglones([s(it.summary), ...fueraDeCasillas].filter(Boolean).join("\n"), 24, ANCHO_RENGLON_LIBRE).forEach((l, i) => (out[`r${i + 1}`] = l));
  repartirRenglones(it.recommendations, 6, ANCHO_RENGLON_LIBRE).forEach((l, i) => (out[`rec${i + 1}`] = l));
  repartirRenglones(it.commitment, 3, ANCHO_RENGLON_LIBRE).forEach((l, i) => (out[`com${i + 1}`] = l));
  // Firma del representante: cédula y teléfono solo si es el representante registrado del estudiante.
  const rep = s(it.representative_name);
  out.firma_nombre = rep;
  const esRepresentante = mismoNombre(rep, st.representative);
  out.firma_ci = esRepresentante ? s(st.representative_document_id) : "";
  out.firma_tel = esRepresentante ? s(st.rep_phone) : "";
  return out;
}

/* ─────────────────── entrevistas semiestructuradas ─────────────────── */

type Columna = "a" | "b" | "c" | "d";
type Respuesta = { pregunta: string; respuesta: string };

/** Respuestas bajo la columna de su sección (A Motivo, B Adaptación, C Familia, D Otros). */
export function respuestasPorColumna(structure: InterviewStructure, answers: Answers): Record<Columna, Respuesta[]> {
  const cols: Record<Columna, Respuesta[]> = { a: [], b: [], c: [], d: [] };
  const letras: Columna[] = ["a", "b", "c", "d"];
  structure.sections
    .filter((sec) => sec.visible !== false)
    .forEach((sec, i) => {
      const id = s(sec.id).toLowerCase() as Columna;
      const col: Columna = letras.includes(id) ? id : letras[Math.min(i, 3)];
      for (const q of sec.questions) {
        const r = s(answers[q.id]);
        if (r) cols[col].push({ pregunta: s(q.text), respuesta: r });
      }
    });
  // Sin respuestas, la columna conserva renglones en blanco para escribir a mano.
  for (const c of letras) if (!cols[c].length) cols[c] = Array.from({ length: 4 }, () => ({ pregunta: "", respuesta: "" }));
  return cols;
}

/** Parentesco con el estudiante, solo si el nombre coincide con uno registrado en su ficha. */
export function parentescoDe(nombre: string, st: StudentRow): string {
  if (mismoNombre(nombre, st.mother_name)) return "Madre";
  if (mismoNombre(nombre, st.father_name)) return "Padre";
  if (mismoNombre(nombre, st.representative)) return "Representante legal";
  return "";
}

export function datosEntrevistaSemi18d02(d: {
  tipo: "ESTUDIANTE" | "REPRESENTANTE";
  structure: InterviewStructure;
  answers: Answers;
  entrevistado: string;
  student: StudentRow;
  fechaIso: string | null;
}) {
  const { student: st } = d;
  const cols = respuestasPorColumna(d.structure, d.answers);
  const referencia = s(d.fechaIso).slice(0, 10) || new Date().toISOString().slice(0, 10);
  const base = {
    curso: cursoCompleto(st),
    fecha_nacimiento: fechaDmy(st.birth_date),
    edad: edadEn(st.birth_date, referencia),
    resp_a: cols.a,
    resp_b: cols.b,
    resp_c: cols.c,
    resp_d: cols.d,
  };
  if (d.tipo === "ESTUDIANTE") {
    return {
      ...base,
      nombre: s(d.entrevistado) || s(st.full_name),
      cedula: s(st.document_id),
      parentesco: "",
      representante: "",
      cedula_firma: "",
    };
  }
  const nombre = s(d.entrevistado);
  const esRepresentante = mismoNombre(nombre, st.representative);
  const cedula = esRepresentante
    ? s(st.representative_document_id)
    : mismoNombre(nombre, st.mother_name)
      ? s(st.mother_document_id)
      : mismoNombre(nombre, st.father_name)
        ? s(st.father_document_id)
        : "";
  return {
    ...base,
    nombre,
    parentesco: parentescoDe(nombre, st),
    cedula,
    representante: esRepresentante ? nombre : "",
    cedula_firma: esRepresentante ? cedula : "",
  };
}

/* ─────────────────────── acta de socialización ─────────────────────── */

export function datosActaSocializacion18d02(d: {
  act: SocializationActRow;
  student: StudentRow;
  institution: InstitutionRow | null | undefined;
  user: UserRow | null | undefined;
}) {
  const { act, student: st, institution: ie, user: u } = d;
  const g = generoDe(st.gender);
  const docentes = parseJsonArray<TeacherSignatureEntry>(act.teacher_signatures || "[]")
    .map((t) => ({ docente: s(t?.docente), asignatura: s(t?.asignatura) }))
    .filter((t) => t.docente || t.asignatura);
  const primero = docentes.shift();
  // El formato trae filas en blanco para que firmen los docentes que no se registraron.
  while (docentes.length < 4) docentes.push({ docente: "", asignatura: "" });
  const ajuste = s(act.curricular_adaptation_grade);
  return {
    fecha: fechaDmy(act.act_date),
    fecha_larga: fechaLarga18d02(act.act_date),
    codigo: "",
    fecha_proxima: "",
    responsable: s(act.prepared_by_name),
    correo: s(u?.email),
    extension: s(u?.phone_ext),
    cargo: s(act.prepared_by_name) ? cargoDece(u) : "",
    estudiante: s(st.full_name).toUpperCase(),
    curso: cursoCompleto(st),
    institucion: s(ie?.name),
    lugar: s(act.act_place),
    tutor: /tutor/i.test(s(act.received_by_role)) ? s(act.received_by_name) : "",
    dece: s(act.prepared_by_name),
    docente1: primero?.docente ?? "",
    asignatura1: primero?.asignatura ?? "",
    docentes,
    de_estudiante: segun(g, "de la estudiante", "del estudiante", "del/la estudiante"),
    anio_lectivo: anioLectivo18d02(ie?.id, act.act_date),
    riesgo: s(act.vulnerability_type),
    base_legal: s(act.normative_text),
    ajuste: !ajuste || /^ninguna$/i.test(ajuste) ? "NO REQUIERE" : ajuste,
    recomendaciones: listaConLetras(s(act.psychosocial_strategies).split(/\n+/)),
    acuerdos: listaConLetras(parseJsonArray<string>(act.agreements || "[]").map((a) => s(a))),
  };
}
