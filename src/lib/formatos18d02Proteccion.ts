/**
 * Formatos 18D02 del eje de protección (lote C): informe de acompañamiento a
 * víctimas, plan de acompañamiento y restitución, seguimiento bimensual,
 * ficha de círculo restaurativo y ficha de acompañamiento extramural.
 *
 * Igual que en los lotes anteriores: cada función arma los datos de su
 * plantilla con lo registrado en SADEX y lo que no está registrado queda en
 * blanco (o con la línea del formato) para completarlo a mano.
 */
import { datosInstitucion18d02, edadEn, fechaDmy, jornadaTexto, marca, marcaParen } from "./formatos18d02";
import { generoDe, anioLectivo18d02 } from "./formatos18d02Atencion";
import { institucionPorAmie } from "./catalogoAmie";
import { formatStudentCourseFull } from "./studentCourse";
import {
  EXT_REFERRAL_INSTANCES,
  PSYCHOSOCIAL_REFERRAL_OPTIONS,
  parseExtReferral,
  parseIndicators,
  parsePsychosocialReferral,
  parseRiskProtection,
} from "./accompanimentReport";
import {
  legalInstanceLabel,
  parseJsonArray,
  type AccompanimentActionEntry,
  type LegalInstanceEntry,
  type PerpetratorEntry,
  type VictimEntry,
} from "./restitutionPlan";
import { parseProcessesData } from "./bimonthlyReport";
import type {
  BimonthlyReportRow,
  CaseAccompanimentReportRow,
  CaseRestitutionPlanRow,
  InstitutionRow,
  RestorativeCircleFichaRow,
  StudentRow,
} from "./types";

const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const titulo = (t: string) => t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

/** Texto en párrafos (uno por línea no vacía); sin texto, un renglón en blanco para escribir a mano. */
export function parrafos(texto: string | null | undefined): string[] {
  const l = s(texto).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  return l.length ? l : [""];
}

/** "14" → "14 años"; un texto que ya trae unidad queda igual. */
export function conAnios(edad: unknown): string {
  const e = s(edad);
  return /^\d{1,3}$/.test(e) ? `${e} años` : e;
}

/** Fecha ISO → dd-mm-aaaa (como la escriben los cuadros de los planes); otro texto queda igual. */
export function fechaGuiones(v: string | null | undefined): string {
  const m = s(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s(v);
}

/** Nombre con su título registrado ("Mg. Ana Pérez"); sin título, tal cual. */
function conPrefijo(prefijo: string | null | undefined, nombre: string | null | undefined): string {
  const n = s(nombre);
  if (!n) return "";
  const p = s(prefijo);
  return p && !n.toLowerCase().startsWith(p.toLowerCase()) ? `${p} ${n}` : n;
}

type Institucion = Pick<InstitutionRow, "name" | "amie_code" | "address"> &
  Partial<Pick<InstitutionRow, "rector_title" | "rector_name" | "institution_phone" | "dece_coordinator_title" | "dece_coordinator_name">>;

/* ─────────────── informe de acompañamiento a víctimas ─────────────── */

const CLAVES_EXT = ["fiscalia", "juzgados", "jdrc", "junta_cantonal", "centro_salud", "organizacion"];
const CLAVES_PSICO = ["mies", "centros_salud", "hospitales", "universidades", "privada", "fundaciones", "otro"];

/** Viñetas marcadas; sin ninguna, dos viñetas vacías como en el formato. */
const vinetas = (xs: string[], otros?: string) => {
  const l = [...xs.map(s).filter(Boolean), ...(s(otros) ? [`Otros: ${s(otros)}`] : [])];
  return l.length ? l : ["", ""];
};

export function datosInformeVictimas18d02(d: { report: CaseAccompanimentReportRow; institution: Pick<InstitutionRow, "name" | "amie_code"> | null }) {
  const r = d.report;
  const ind = parseIndicators(r.indicators_json);
  const rp = parseRiskProtection(r.risk_protection_json);
  const ext = parseExtReferral(r.ext_referral_json);
  const psico = new Map(parsePsychosocialReferral(r.psychosocial_referral_json).entries.map((e) => [e.option, s(e.name)]));
  const datos: Record<string, unknown> = {
    institucion: s(d.institution?.name),
    amie: s(d.institution?.amie_code),
    numero: s(r.report_number),
    fecha: fechaDmy(r.report_date),
    profesional_caso: s(r.professional_managing),
    estudiante: s(r.student_full_name),
    nac_dia: s(r.student_birth_day),
    nac_mes: s(r.student_birth_month),
    nac_anio: s(r.student_birth_year),
    edad: conAnios(r.student_age),
    nacionalidad: s(r.student_nationality),
    cedula: s(r.student_document_id),
    curso: s(r.student_grade),
    jornada: jornadaTexto(r.student_jornada),
    rep_nombre: s(r.rep_full_name),
    rep_cedula: s(r.rep_document_id),
    rep_vinculo: s(r.rep_relationship),
    rep_direccion: s(r.rep_address),
    rep_cel: s(r.rep_phone_cell),
    rep_conv: s(r.rep_phone_landline),
    situacion_familiar: s(r.family_situation),
    // Indicadores: solo los «otros» propios del indicador van en su viñeta «Otros».
    fisicos: vinetas(ind.signos_fisicos),
    fisicos_otros: s(ind.signos_fisicos_otros),
    comportamiento: vinetas(ind.signos_comportamiento),
    comportamiento_otros: s(ind.signos_comportamiento_otros),
    conductas: vinetas(ind.conductas_ie),
    conductas_otros: s(ind.conductas_ie_otros),
    // Factores: el formato tiene «Otros» solo para el riesgo; los «otros» de protección se suman a su lista.
    per_riesgo: vinetas(rp.personales_riesgo),
    per_riesgo_otros: s(rp.personales_riesgo_otros),
    per_proteccion: vinetas(rp.personales_proteccion, rp.personales_proteccion_otros),
    fam_riesgo: vinetas(rp.familiares_riesgo),
    fam_riesgo_otros: s(rp.familiares_riesgo_otros),
    fam_proteccion: vinetas(rp.familiares_proteccion, rp.familiares_proteccion_otros),
    sit_riesgo: vinetas(rp.situacionales_riesgo),
    sit_riesgo_otros: s(rp.situacionales_riesgo_otros),
    sit_proteccion: vinetas(rp.situacionales_proteccion, rp.situacionales_proteccion_otros),
    rendimiento: s(r.academic_performance),
    acciones: s(r.accompaniment_actions),
    fecha_firma: fechaDmy(r.signing_date || r.report_date),
    profesional_firma: s(r.professional_signing),
  };
  EXT_REFERRAL_INSTANCES.forEach((inst, i) => (datos[`x_${CLAVES_EXT[i]}`] = marca(ext.selected.includes(inst))));
  PSYCHOSOCIAL_REFERRAL_OPTIONS.forEach((op, i) => {
    datos[`x_${CLAVES_PSICO[i]}`] = marca(psico.has(op));
    datos[`n_${CLAVES_PSICO[i]}`] = psico.get(op) || "";
  });
  return datos;
}

/* ─────────────── plan de acompañamiento y restitución ─────────────── */

/**
 * Reparte el texto de factores de riesgo en las líneas del formato
 * (individual, familiar, escolar). El comunitario y el texto sin rótulo van
 * en líneas aparte para no perderlos.
 */
export function factoresDeRiesgo(texto: string | null | undefined) {
  const bloques: Record<string, string[]> = {};
  const sueltas: string[] = [];
  let actual: string | null = null;
  for (const linea of s(texto).split(/\r?\n/)) {
    const m = linea.match(/^\s*factor(?:es)?\s+de\s+riesgo\s+(individual|familiar|escolar|comunitario)\s*:\s*(.*)$/i);
    if (m) {
      actual = m[1].toLowerCase();
      bloques[actual] = s(m[2]) ? [s(m[2])] : [];
      continue;
    }
    const l = linea.trim().replace(/^[-•·*]\s*/, "").trim();
    if (!l) continue;
    if (actual) bloques[actual].push(l);
    else sueltas.push(l);
  }
  const une = (k: string) => (bloques[k] || []).join("; ");
  const otros = [...(une("comunitario") ? [`Factores de riesgo comunitario: ${une("comunitario")}`] : []), ...sueltas];
  return { riesgo_individual: une("individual"), riesgo_familiar: une("familiar"), riesgo_escolar: une("escolar"), riesgo_otros: otros };
}

/** Títulos de los procesos tal como los escribe el formato del distrito. */
export const TITULO_PROCESO_18D02: Record<string, string> = {
  LEGAL: "Acompañamiento legal",
  PSICOLOGICO_VICTIMA: "Acompañamiento psicológico a la o a las víctimas",
  PSICOLOGICO_FAMILIA: "Apoyo psicológico a familiares de la o las víctimas",
  PSICOLOGICO_COMUNIDAD: "Apoyo psicológico a la comunidad educativa",
  MEDICO_VICTIMA: "Acompañamiento médico a la o a las víctimas",
  MEDICO_FAMILIA: "Acompañamiento médico a familiares de la o las víctimas",
  PEDAGOGICO_VICTIMA: "Acompañamiento pedagógico a la o a las víctimas",
  PREVENTIVAS_COMUNIDAD: "Acciones preventivas a favor de la comunidad educativa",
};

/** "* A * B" (forma en que SADEX guarda varios ejecutores) → una línea por ejecutor. */
const ejecutores = (v: string | null | undefined) =>
  s(v).includes("*") ? s(v).split("*").map((x) => x.trim()).filter(Boolean).join("\n") : s(v);

/** Las cuatro instancias del formato, en su orden; las demás registradas se agregan al final. */
const INSTANCIAS_FORMATO: [string, string][] = [
  ["DISTRITO_EDUCATIVO", "Distrito Educativo (JDRC)"],
  ["FISCALIA", "Fiscalía"],
  ["JUNTA_CANTONAL", "Junta Cantonal de Protección de Derechos"],
  ["OTRAS_INSTANCIAS", "Otras Instancias Judiciales"],
];

const estadoTexto = (v: string | null | undefined) => {
  const e = s(v);
  if (!/^[A-ZÁÉÍÓÚÑ_]+$/.test(e)) return e;
  const t = e.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function instanciasLegales18d02(lista: LegalInstanceEntry[]) {
  const fila = (instancia: string, e?: LegalInstanceEntry) => ({
    instancia,
    fecha_denuncia: e ? fechaDmy(e.fecha_denuncia) : "",
    numero_denuncia: s(e?.numero_denuncia),
    medidas: s(e?.medidas),
    estado: estadoTexto(e?.estado),
    total: s(e?.total),
  });
  const filas = INSTANCIAS_FORMATO.map(([, label]) => fila(label));
  const usadas = new Set<number>();
  const extra: ReturnType<typeof fila>[] = [];
  for (const e of lista) {
    const k = INSTANCIAS_FORMATO.findIndex(([v]) => v === e.instancia);
    if (k >= 0 && !usadas.has(k)) {
      usadas.add(k);
      filas[k] = fila(INSTANCIAS_FORMATO[k][1], e);
    } else {
      extra.push(fila(k >= 0 ? INSTANCIAS_FORMATO[k][1] : legalInstanceLabel(e.instancia), e));
    }
  }
  return [...filas, ...extra];
}

const sexoTexto = (g: string | null | undefined) => {
  const v = generoDe(g);
  return v === "F" ? "Mujer" : v === "M" ? "Hombre" : s(g);
};

export function datosPlanRestitucion18d02(d: {
  plan: CaseRestitutionPlanRow;
  student: StudentRow;
  institution: (Institucion & { id?: string }) | null;
}) {
  const { plan, student } = d;
  const ie = d.institution;
  const cat = institucionPorAmie(ie?.amie_code);
  const curso = `${formatStudentCourseFull(student)}${student.jornada ? `, jornada ${jornadaTexto(student.jornada).toLowerCase()}` : ""}`;
  let victimas = parseJsonArray<VictimEntry>(plan.victims).map((v) => ({
    iniciales: s(v.iniciales),
    cedula: s(v.cedula),
    edad: conAnios(v.edad),
    genero: sexoTexto(v.genero),
    // Planes anteriores no guardaban el nivel: si la víctima es el o la estudiante del caso (misma cédula), su curso.
    nivel: s(v.nivel_instruccion) || (s(v.cedula) && s(v.cedula) === s(student.document_id) ? curso : ""),
  }));
  // Sin víctimas registradas en el plan, la del caso (el formato pide solo sus iniciales).
  if (!victimas.length) {
    victimas = [{
      iniciales: s(student.full_name).split(/\s+/).filter(Boolean).map((w) => `${w[0].toUpperCase()}.`).join(""),
      cedula: s(student.document_id),
      edad: edadEn(student.birth_date, s(plan.elaboration_date) || new Date().toISOString().slice(0, 10)),
      genero: sexoTexto(student.gender),
      nivel: curso,
    }];
  }
  const implicados = parseJsonArray<PerpetratorEntry>(plan.perpetrators).map((p) => ({
    nombre: s(p.nombre),
    edad: conAnios(p.edad),
    sexo: sexoTexto(p.sexo),
    cargo: s(p.cargo_funcion),
  }));
  const tipos = parseJsonArray<string>(plan.violence_types);
  const modalidad = parseJsonArray<string>(plan.violence_modality);
  const acciones = parseJsonArray<AccompanimentActionEntry>(plan.accompaniment_actions).map((a) => ({
    // El formato del distrito no tiene columna de estrategias: van bajo el proceso («describir brevemente…»).
    titulo: [TITULO_PROCESO_18D02[a.categoria] || s(a.categoria), s(a.estrategias)].filter(Boolean).join("\n"),
    ejecutor: ejecutores(a.ejecutor),
    personas: s(a.num_personas),
    inicio: fechaGuiones(a.fecha_inicio),
    fin: fechaGuiones(a.fecha_fin),
  }));
  const ubicacion = cat ? [cat.provincia, cat.canton, cat.parroquia].filter(Boolean).map(titulo).join(" / ") : "";
  return {
    anio_lectivo: s(plan.school_year) || anioLectivo18d02(ie?.id, plan.elaboration_date),
    fecha: fechaDmy(plan.elaboration_date),
    institucion: s(ie?.name),
    amie: s(ie?.amie_code),
    sostenimiento: cat?.sostenimiento ? titulo(cat.sostenimiento) : "",
    direccion_ie: datosInstitucion18d02(ie).direccion_ie,
    ubicacion,
    telefono_ie: s(ie?.institution_phone),
    autoridad: conPrefijo(ie?.rector_title, ie?.rector_name),
    telefono_autoridad: "",
    correo_ie: "",
    ...factoresDeRiesgo(plan.risk_factors),
    x_fisica: marcaParen(tipos.includes("FISICA")),
    x_psicologica: marcaParen(tipos.includes("PSICOLOGICA")),
    x_sexual: marcaParen(tipos.includes("SEXUAL")),
    x_negligencia: marcaParen(tipos.includes("NEGLIGENCIA")),
    x_virtual: marcaParen(tipos.includes("VIRTUAL")),
    x_m_institucional: marcaParen(modalidad.includes("INSTITUCIONAL")),
    x_m_intrafamiliar: marcaParen(modalidad.includes("INTRAFAMILIAR")),
    x_m_entre_pares: marcaParen(modalidad.includes("ENTRE_PARES")),
    x_m_otros: marcaParen(modalidad.includes("OTROS") || s(plan.violence_modality_other)),
    modalidad_otros: s(plan.violence_modality_other),
    relacion_agresor: s(plan.perpetrator_relation),
    total_victimas: String(victimas.length),
    relato: parrafos(plan.report_narrative),
    victimas,
    implicados: implicados.length ? implicados : [{}],
    instancias: instanciasLegales18d02(parseJsonArray<LegalInstanceEntry>(plan.legal_instances)),
    acciones: acciones.length ? acciones : [{ titulo: "" }],
    firma_elaborado: s(plan.prepared_by_name),
    fecha_elaborado: fechaGuiones(plan.prepared_date),
    firma_coordinador: s(plan.reviewed_coordinator_name),
    fecha_coordinador: fechaGuiones(plan.reviewed_coordinator_date),
    firma_autoridad: s(plan.reviewed_authority_name),
    fecha_autoridad: fechaGuiones(plan.reviewed_authority_date),
    firma_aprobado: s(plan.approved_by_name),
    fecha_aprobado: fechaGuiones(plan.approved_date),
  };
}

/* ─────────────── seguimiento bimensual ─────────────── */

/** Líneas de «¿Quiénes ejecutarán?»: las que empiezan con «•» usan la viñeta del formato. */
export function lineasEjecutor(texto: string | null | undefined) {
  const l = s(texto).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (!l.length) return [{ vineta: false, texto: "" }];
  return l.map((x) => (/^[•·]/.test(x) ? { vineta: true, texto: x.replace(/^[•·]\s*/, "") } : { vineta: false, texto: x }));
}

export function datosSeguimientoBimensual18d02(d: { report: BimonthlyReportRow }) {
  const r = d.report;
  const procesos = parseProcessesData(r.processes_data).map((p) => ({
    titulo: s(p.process_name),
    lineas: lineasEjecutor(p.executed_by),
    personas: s(p.beneficiaries_count),
    inicio: fechaDmy(p.start_date),
    fin: fechaDmy(p.end_date),
  }));
  return {
    anio_lectivo: s(r.school_year_text),
    meses: s(r.period_months),
    institucion: s(r.institution_name),
    amie: s(r.amie_code),
    victimas: s(r.victim_initials),
    procesos,
    elaborado: s(r.elaborated_by_name),
    revisado: s(r.reviewed_by_name),
    aprobado: s(r.approved_by_name),
  };
}

/* ─────────────── ficha de círculo restaurativo ─────────────── */

export function datosCirculo18d02(d: {
  ficha: RestorativeCircleFichaRow;
  institution: Pick<InstitutionRow, "name"> & Partial<Pick<InstitutionRow, "dece_coordinator_title" | "dece_coordinator_name">> | null;
}) {
  const f = d.ficha;
  const modalidad = s(f.circle_modality);
  return {
    centro: s(f.center_name) || s(d.institution?.name),
    distrito: s(f.district_name),
    coordinador: conPrefijo(d.institution?.dece_coordinator_title, d.institution?.dece_coordinator_name),
    tipo: [s(f.circle_type), modalidad ? `(${modalidad})` : ""].filter(Boolean).join(" "),
    participantes: s(f.participants_count),
    problematica: s(f.problematica),
    fecha: fechaDmy(f.circle_date),
    horario: s(f.circle_time),
    facilitador: s(f.facilitator_name),
    diagnostico: parrafos(f.diagnostico),
    // SADEX no registra antecedentes de círculos anteriores: queda para escribir a mano.
    antecedentes: [""],
    objetivo: parrafos(f.objetivos),
    declaracion: parrafos(f.declaracion_inicial),
    participantes_detalle: parrafos(f.participant_type),
    q_hielo: parrafos(f.q_icebreaker),
    q_intro: parrafos(f.q_intro),
    q_desarrollo: parrafos(f.q_develop),
    q_acciones: parrafos(f.q_actions),
    cierre: parrafos(f.declaracion_cierre),
    informe: parrafos(f.informe_circulo),
    conclusion: parrafos(f.conclusion),
    profesional: s(f.facilitator_name),
  };
}

/* ─────────────── ficha de acompañamiento extramural ─────────────── */

export interface VisitaExtramural {
  visit_date: string;
  address: string | null;
  housing_conditions: string | null;
  family_dynamics: string | null;
  travel_minutes?: number | null;
  duration_minutes?: number | null;
  professionals?: string | null;
  reason?: string | null;
  diag_done?: string | null;
  diag_summary?: string | null;
  rep_interview_done?: string | null;
  rep_interview_summary?: string | null;
  student_interview_done?: string | null;
  student_interview_summary?: string | null;
  intervention_types?: string | null;
  commitments_json?: string | null;
  observed_behaviors?: string | null;
  identified_alerts?: string | null;
  observations?: string | null;
}

export type GrupoCompromiso = "prof" | "est" | "rep";
export interface Compromiso {
  compromiso: string;
  plazo: string;
}
export const TIPOS_INTERVENCION = [
  { value: "INDIVIDUAL", label: "Individual" },
  { value: "FAMILIAR", label: "Familiar" },
  { value: "GRUPAL", label: "Grupal" },
  { value: "CRISIS", label: "Intervención en crisis" },
] as const;

export function parseCompromisos(json: string | null | undefined): Record<GrupoCompromiso, Compromiso[]> {
  const vacio = { prof: [], est: [], rep: [] } as Record<GrupoCompromiso, Compromiso[]>;
  try {
    const o = JSON.parse(s(json) || "{}") as Partial<Record<GrupoCompromiso, Compromiso[]>>;
    for (const g of ["prof", "est", "rep"] as GrupoCompromiso[]) {
      vacio[g] = (Array.isArray(o[g]) ? o[g]! : [])
        .map((c) => ({ compromiso: s(c?.compromiso), plazo: s(c?.plazo) }))
        .filter((c) => c.compromiso || c.plazo)
        .slice(0, 3);
    }
  } catch {
    // JSON dañado: sin compromisos
  }
  return vacio;
}

/** 75 → "1 hora 15 minutos"; 40 → "0 horas 40 minutos" (el formato pide horas y minutos). */
export function horasMinutos(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(Number(min)) || Number(min) < 0) return "";
  const h = Math.floor(Number(min) / 60);
  const m = Math.round(Number(min) % 60);
  return `${h} ${h === 1 ? "hora" : "horas"} ${m} ${m === 1 ? "minuto" : "minutos"}`;
}

/** Edad en años y meses cumplidos a la fecha de la visita. */
export function edadAniosMeses(nacimiento: string | null | undefined, referencia: string): { anios: string; meses: string } {
  const n = s(nacimiento).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const r = s(referencia).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!n || !r) return { anios: "", meses: "" };
  let meses = (Number(r[1]) - Number(n[1])) * 12 + (Number(r[2]) - Number(n[2]));
  if (Number(r[3]) < Number(n[3])) meses--;
  if (meses < 0 || meses > 1440) return { anios: "", meses: "" };
  return { anios: String(Math.floor(meses / 12)), meses: String(meses % 12) };
}

const siNo = (v: string | null | undefined) => ({ si: marca(s(v).toUpperCase() === "SI"), no: marca(s(v).toUpperCase() === "NO") });

export function datosExtramural18d02(d: {
  visit: VisitaExtramural;
  student: StudentRow;
  institution: Pick<InstitutionRow, "name" | "amie_code"> | null;
  profesional: string;
}) {
  const v = d.visit;
  const st = d.student;
  const fechaIso = s(v.visit_date).slice(0, 10);
  const edad = edadAniosMeses(st.birth_date, fechaIso);
  const tipos = parseJsonArray<string>(s(v.intervention_types) || "[]");
  const comp = parseCompromisos(v.commitments_json);
  // Vivienda y dinámica familiar no tienen casilla en el formato: van en «Observaciones» con su rótulo.
  const observaciones = [
    s(v.observations),
    s(v.housing_conditions) ? `Condiciones de vivienda: ${s(v.housing_conditions)}` : "",
    s(v.family_dynamics) ? `Dinámica familiar: ${s(v.family_dynamics)}` : "",
  ].filter(Boolean).join("\n");
  const diag = siNo(v.diag_done);
  const rep = siNo(v.rep_interview_done);
  const est = siNo(v.student_interview_done);
  const datos: Record<string, unknown> = {
    estudiante: s(st.full_name),
    cedula: s(st.document_id),
    fecha_nacimiento: fechaDmy(st.birth_date),
    edad_anios: edad.anios,
    edad_meses: edad.meses,
    institucion: s(d.institution?.name),
    amie: s(d.institution?.amie_code),
    curso: formatStudentCourseFull(st),
    jornada: jornadaTexto(st.jornada),
    representante: s(st.representative),
    telefono: s(st.rep_phone),
    lugar: s(v.address),
    fecha: fechaDmy(fechaIso),
    movilizacion: horasMinutos(v.travel_minutes),
    duracion: horasMinutos(v.duration_minutes),
    profesionales: s(v.professionals),
    motivo: s(v.reason),
    x_diag_si: diag.si, x_diag_no: diag.no, resumen_diag: s(v.diag_summary),
    x_rep_si: rep.si, x_rep_no: rep.no, resumen_rep: s(v.rep_interview_summary),
    x_est_si: est.si, x_est_no: est.no, resumen_est: s(v.student_interview_summary),
    x_individual: marca(tipos.includes("INDIVIDUAL")),
    x_familiar: marca(tipos.includes("FAMILIAR")),
    x_grupal: marca(tipos.includes("GRUPAL")),
    x_crisis: marca(tipos.includes("CRISIS")),
    conductas: s(v.observed_behaviors),
    alertas: s(v.identified_alerts),
    observaciones,
    profesional: s(d.profesional),
  };
  for (const g of ["prof", "est", "rep"] as GrupoCompromiso[]) {
    for (let n = 0; n < 3; n++) {
      datos[`${g}${n + 1}`] = comp[g][n]?.compromiso || "";
      datos[`${g}${n + 1}_plazo`] = comp[g][n]?.plazo || "";
    }
  }
  return datos;
}
