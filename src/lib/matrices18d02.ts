/**
 * Matrices E.D1.C1.DE2. del Distrito 18D02 (Excel del distrito, llenadas con datos de SADEX):
 * casos de riesgo psicosocial (RPS), socializaciones, tipologías (connotación sexual) y
 * VS y embarazos. Solo se escriben valores que existen en SADEX; en columnas con lista
 * desplegable solo se escribe un valor idéntico a una opción del catálogo del formato.
 * Lo demás queda vacío para elegirlo o completarlo en el Excel.
 */
import PizZip from "pizzip";
import fs from "fs";
import path from "path";
import { db } from "./db";
import { courseGradeKey } from "./registroAcumulativo";
import { parseJsonArray } from "./student";
import { noEsVictima } from "./studentRole";
import { llenarHoja, renombrarHoja, generarXlsx, type FilaXlsx } from "./xlsxRelleno";
import type { CaseFileRow, InstitutionRow, StudentRow, UserRow, ViolenceReportRow, RiskMatrixEntryRow, ActivityRow } from "./types";

const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const norm = (v: unknown) =>
  s(v)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");

/** Devuelve la opción del catálogo que coincide (sin tildes ni mayúsculas), o "". */
export function enCatalogo(valor: unknown, catalogo: readonly string[]): string {
  const n = norm(valor);
  if (!n) return "";
  return catalogo.find((c) => norm(c) === n) || "";
}

export const fechaTexto = (iso: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(iso));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/** Edad cumplida en una fecha (años y meses). */
export function edadEn(nacIso: string | null | undefined, enIso: string): { anios: number; meses: number } | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(nacIso));
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(enIso));
  if (!a || !b) return null;
  let meses = (Number(b[1]) - Number(a[1])) * 12 + (Number(b[2]) - Number(a[2]));
  if (Number(b[3]) < Number(a[3])) meses--;
  if (meses < 0) return null;
  return { anios: Math.floor(meses / 12), meses: meses % 12 };
}

/* ───────────── catálogos del formato (hoja «CATÁLOGO CASOS») ───────────── */

export const CAT_TIPO_CASO = [
  "Acoso escolar", "Desapariciones", "Embarazo", "Intentos autolíticos", "Maternidad", "Negligencia", "Paternidad", "Suicidio",
  "Trabajo Infantil", "Tráfico ilícito de migrantes", "Trata de personas",
  "Uso y consumo de drogas ilegales (marihuana, cocaína, heroína, LSD, éxtasis, anfetaminas, metanfetaminas)",
  "Uso y consumo de drogas legales (alcohol, tabaco, medicamentos psicotrópicos con receta, solventes industriales)",
  "Víctimas secundarias de femicidio", "Violencia física", "Violencia psicológica",
] as const;
export const CAT_GRADO = [
  "Inicial 1", "Inicial 2", "1er año Básica", "2do año Básica", "3er año Básica", "4to año Básica", "5to año Básica", "6to año Básica",
  "7mo año Básica", "8vo año Básica", "9no año Básica", "10mo año Básica", "1er Año Bachillerato", "2do Año Bachillerato", "3er Año Bachillerato",
] as const;
export const CAT_RELACION = [
  "Autoridad de la IE", "Choferes de transporte escolar", "Compañero/a de aula", "Conocido/a no pariente", "Conserjes/Personal de limpieza",
  "Desconocido/a", "Docente", "Enamorado/a-Novio/a", "Estudiantes del establecimiento", "Pariente", "Personal administrativo de la IE",
] as const;
export const CAT_ENTORNO = [
  "Aplicaciones mensajería (WhatsApp)", "Área de juegos dentro de la IE", "Auditorios dentro de la IE", "Aula dentro de la IE", "Baños dentro de la IE",
  "Bodegas dentro de la IE", "Cachas dentro de la IE", "Foros y comunidades en línea", "Fuera de la IE", "Hogar", "Pasillos dentro de la IE",
  "Patio dentro de la IE", "Plataformas de contenido (videos, transmisión en vivo)", "Redes sociales", "Videojuegos en línea",
] as const;
export const CAT_TEMA_SOCIALIZACION = [
  "Violencia física", "Violencia psicológica", "Violencia sexual", "Acoso escolar", "Uso y consumo de drogas", "Trabajo Infantil", "Desapariciones",
  "Embarazo", "Suicidio e Intentos autolíticos", "Maternidad o paternidad temprana", "Trata de personas", "Tráfico ilícito de migrantes", "Violencia digital",
] as const;

const GRADO_POR_CLAVE: Record<string, string> = {
  i1: "Inicial 1", i2: "Inicial 2",
  egb1: "1er año Básica", egb2: "2do año Básica", egb3: "3er año Básica", egb4: "4to año Básica", egb5: "5to año Básica",
  egb6: "6to año Básica", egb7: "7mo año Básica", egb8: "8vo año Básica", egb9: "9no año Básica", egb10: "10mo año Básica",
  bgu1: "1er Año Bachillerato", bgu2: "2do Año Bachillerato", bgu3: "3er Año Bachillerato",
};
export const gradoCatalogo = (curso: string | null | undefined) => GRADO_POR_CLAVE[courseGradeKey(curso) || ""] || "";

export const sexoCatalogo = (g: string | null | undefined) => (/^f/i.test(s(g)) ? "Femenino" : /^m/i.test(s(g)) ? "Masculino" : "");

const ETNIA: Record<string, string> = {
  MESTIZO: "Mestizo/a", INDIGENA: "Indígena", AFRODESCENDIENTE: "Afroecuatoriano/a", AFROECUATORIANO: "Afroecuatoriano/a", NEGRO: "Afroecuatoriano/a",
  MONTUBIO: "Montubio/a", BLANCO: "Blanco/a",
};
export const etniaCatalogo = (e: string | null | undefined) =>
  ETNIA[norm(e).toUpperCase()] || enCatalogo(e, ["Indígena", "Afroecuatoriano/a", "Montubio/a", "Mestizo/a", "Blanco/a"]);

const NACIONALIDADES = ["Ecuatoriana", "Venezolana", "Colombiana", "Peruana", "China"] as const;
export const nacionalidadCatalogo = (n: string | null | undefined) => (s(n) ? enCatalogo(n, NACIONALIDADES) || "Otra" : "");

const DISCAPACIDAD: Record<string, string> = {
  FISICA: "Discapacidad Física", INTELECTUAL: "Discapacidad Intelectual", PSICOLOGICA: "Discapacidad Psicosocial",
  VISUAL: "Discapacidad Sensorial (visual y auditiva)", AUDITIVA: "Discapacidad Sensorial (visual y auditiva)", MULTIDISCAPACIDAD: "Multidiscapacidad",
};
export function discapacidad(st: Pick<StudentRow, "nee_types">): { tiene: string; tipo: string } {
  const tipos = parseJsonArray<string>(st.nee_types || "[]");
  if (!tipos.length) return { tiene: "", tipo: "" };
  const reales = tipos.filter((t) => t !== "NINGUNA");
  if (!reales.length) return { tiene: "No", tipo: "" };
  const cat = [...new Set(reales.map((t) => DISCAPACIDAD[t]).filter(Boolean))];
  return { tiene: "Si", tipo: reales.length > 1 && cat.length > 1 ? "Multidiscapacidad" : cat[0] || "" };
}

/** Tipo de caso del formato a partir del tipo de riesgo de SADEX (solo equivalencias exactas). */
export function tipoCasoCatalogo(c: Pick<CaseFileRow, "risk_type" | "risk_type_other">, violencia?: string[]): string {
  switch (c.risk_type) {
    case "VIOLENCIA_ESCOLAR_BULLYING":
      return "Acoso escolar";
    case "EMBARAZO_ADOLESCENTE":
      return "Embarazo";
    case "OTRO":
      return enCatalogo(c.risk_type_other, CAT_TIPO_CASO);
    case "VIOLENCIA_INTRAFAMILIAR": {
      // Solo si la ficha de hecho de violencia registra un único tipo (física o psicológica).
      const t = new Set((violencia || []).map((v) => norm(v)));
      const fis = [...t].some((v) => v.includes("fisic"));
      const psi = [...t].some((v) => v.includes("psicolog"));
      return fis && !psi ? "Violencia física" : psi && !fis ? "Violencia psicológica" : "";
    }
    default:
      return "";
  }
}

/** Instancias legales del plan de restitución (código FISCALIA/JUNTA_CANTONAL… o texto libre). */
export function instanciasLegales(json: string | null | undefined) {
  const lista = parseJsonArray<{ instancia?: string; fecha_denuncia?: string; numero_denuncia?: string; medidas?: string }>(json || "[]");
  const busca = (re: RegExp) => lista.find((i) => re.test(norm(i.instancia)));
  return {
    fiscalia: busca(/fiscal/),
    junta: busca(/junta[ _]cantonal|jcpd|jmpd/),
    jdrc: busca(/jdrc|junta distrital|resolucion de conflictos/),
    // Medidas de protección dictadas por Fiscalía o Junta (no las administrativas del DECE).
    medidas: lista.some((i) => s(i.medidas) && /fiscal|junta[ _]cantonal|jcpd|jdrc|junta distrital/.test(norm(i.instancia))),
  };
}

const entero = (v: unknown) => {
  const m = /\d{1,3}/.exec(s(v));
  return m ? Number(m[0]) : null;
};

/* ───────────── carga de datos ───────────── */

export interface CasoCompleto {
  caso: CaseFileRow;
  est: StudentRow;
  abre?: UserRow;
  asignado?: UserRow;
  vr?: ViolenceReportRow;
  entrada?: RiskMatrixEntryRow;
  restitucion?: { elaboration_date: string | null; legal_instances: string | null; accompaniment_actions: string | null };
  planAtencion?: { plan_date: string | null };
  atenciones: string[];
}

function cargarCasos(institutionId: string, desde: string, hasta: string, tipos?: string[]): CasoCompleto[] {
  const filtroTipo = tipos?.length ? `AND c.risk_type IN (${tipos.map(() => "?").join(",")})` : "";
  const casos = db
    .prepare(
      `SELECT c.* FROM case_files c
       WHERE c.institution_id = ? AND date(COALESCE(c.detection_date, c.created_at)) <= date(?)
         AND (c.closed_at IS NULL OR date(c.closed_at) >= date(?)) ${filtroTipo}
       ORDER BY date(COALESCE(c.detection_date, c.created_at)), c.code`
    )
    .all(institutionId, hasta, desde, ...(tipos || [])) as CaseFileRow[];
  return casos.map(completarCaso).filter((c) => !!c.est);
}

/** Un expediente de la institución con todo lo que usan las matrices. */
export function cargarCaso(caseId: string, institutionId: string): CasoCompleto | null {
  const caso = db.prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as CaseFileRow | undefined;
  const c = caso ? completarCaso(caso) : null;
  return c?.est ? c : null;
}

function completarCaso(caso: CaseFileRow): CasoCompleto {
    const usuario = db.prepare("SELECT * FROM users WHERE id = ?");
    const est = db.prepare("SELECT * FROM students WHERE id = ?").get(caso.student_id) as StudentRow;
    return {
      caso,
      est,
      abre: caso.opened_by_id ? (usuario.get(caso.opened_by_id) as UserRow | undefined) : undefined,
      asignado: caso.assigned_to_id ? (usuario.get(caso.assigned_to_id) as UserRow | undefined) : undefined,
      vr: db.prepare("SELECT * FROM violence_reports WHERE case_file_id = ? ORDER BY report_date DESC, created_at DESC LIMIT 1").get(caso.id) as ViolenceReportRow | undefined,
      entrada: db.prepare("SELECT * FROM case_risk_matrix_entries WHERE case_file_id = ? ORDER BY report_month DESC, updated_at DESC LIMIT 1").get(caso.id) as RiskMatrixEntryRow | undefined,
      restitucion: db
        .prepare("SELECT elaboration_date, legal_instances, accompaniment_actions FROM case_restitution_plans WHERE case_file_id = ? ORDER BY elaboration_date DESC, created_at DESC LIMIT 1")
        .get(caso.id) as CasoCompleto["restitucion"],
      planAtencion: db.prepare("SELECT plan_date FROM case_care_plans WHERE case_file_id = ? ORDER BY plan_date DESC, created_at DESC LIMIT 1").get(caso.id) as CasoCompleto["planAtencion"],
      atenciones: (db.prepare("SELECT DISTINCT intervention_type t FROM case_care_followups WHERE case_file_id = ?").all(caso.id) as { t: string }[]).map((r) => s(r.t).toUpperCase()),
    };
}

const cargo = (u?: UserRow) => (!u ? "" : u.role === "AUTORIDAD" ? "Rector/a" : u.role === "DECE" || u.role === "ADMIN" ? "DECE Institucional" : "");

/* ───────────── matriz de casos RPS (hoja «Casos_v2», datos desde la fila 3) ───────────── */

export function filaCasoRps(c: Omit<CasoCompleto, "atenciones"> & { atenciones: string[] }, ie: InstitutionRow): FilaXlsx {
  const { caso, est, vr, entrada } = c;
  const violencia = vr ? parseJsonArray<string>(vr.violence_types || "[]") : [];
  const tipo = enCatalogo(entrada?.case_type, CAT_TIPO_CASO) || tipoCasoCatalogo(caso, violencia);
  const disc = discapacidad(est);
  const plan = c.restitucion && c.planAtencion ? "Ambos" : c.restitucion ? "Plan de acompañamiento y restitución de derechos" : c.planAtencion ? "Plan de atención y seguimiento psicosocial" : "Ninguno";
  const verificable = [
    c.restitucion ? `Plan de acompañamiento y restitución ${fechaTexto(c.restitucion.elaboration_date)}`.trim() : "",
    c.planAtencion ? `Plan de atención y seguimiento ${fechaTexto(c.planAtencion.plan_date)}`.trim() : "",
  ].filter(Boolean).join("; ");
  const ind = c.atenciones.includes("INDIVIDUAL");
  const fam = c.atenciones.includes("FAMILIAR");
  const atencion = ind && fam ? "Individual y familiar" : ind ? "Individual" : fam ? "Familiar" : "";
  const legal = instanciasLegales(c.restitucion?.legal_instances);
  // El formato pide los datos de la persona infractora solo en violencia física, psicológica y acoso escolar.
  const conInfractor = ["Violencia física", "Violencia psicológica", "Acoso escolar"].includes(tipo) && !!vr;
  const registra = c.abre;
  // Estudiante = presunta persona agresora: sus datos van en las columnas de la persona infractora
  // y las de la víctima quedan vacías para completarlas.
  const agresora = caso.student_role === "PRESUNTA_AGRESORA";
  const edadAgresora = agresora ? edadEn(est.birth_date, s(vr?.incident_date) || s(caso.detection_date) || s(caso.created_at)) : null;
  const fila: FilaXlsx = {
    F: s(ie.amie_code),
    N: { fecha: s(entrada?.knowledge_date) || s(caso.detection_date) || s(caso.created_at).slice(0, 10) },
    O: s(entrada?.registered_by_name) || s(registra?.name),
    P: s(registra?.document_id),
    Q: enCatalogo(entrada?.registered_by_role, ["DECE Institucional", "Rector/a", "DECE Distrital", "Analista zonal"]) || cargo(registra),
    R: tipo,
    T: vr ? enCatalogo(vr.incident_place, CAT_ENTORNO) : "",
    U: s(est.document_id),
    V: est.birth_date ? { fecha: est.birth_date } : null,
    X: s(est.full_name),
    Y: gradoCatalogo(est.course),
    AA: sexoCatalogo(est.gender),
    AB: etniaCatalogo(entrada?.student_ethnicity || est.ethnicity),
    AC: nacionalidadCatalogo(entrada?.student_nationality || est.nationality),
    AE: enCatalogo(entrada?.student_has_disability, ["Si", "No"]) || disc.tiene,
    AF: disc.tipo,
    AG: plan,
    AH: verificable,
    AL: atencion,
    AM: conInfractor ? s(vr!.perpetrator_document_id) : "",
    AN: conInfractor ? s(vr!.perpetrator_name) : "",
    AO: conInfractor ? entero(vr!.perpetrator_age) : null,
    AP: conInfractor ? sexoCatalogo(vr!.perpetrator_gender) : "",
    AQ: conInfractor ? enCatalogo(vr!.perpetrator_relationship, CAT_RELACION) : "",
    AX: legal.fiscalia || /^s/i.test(s(entrada?.fiscalia_complaint)) ? "Si" : "",
    AY: legal.junta || /^s/i.test(s(entrada?.jcpdna_complaint)) ? "Si" : "",
    AZ: legal.jdrc ? "Si" : "",
    BA: legal.medidas || s(entrada?.protection_measures_description) ? "Si" : "",
    BB: s(entrada?.observations),
  };
  if (!agresora) return fila;
  return {
    ...fila,
    U: "", V: null, X: "", Y: "", AA: "", AB: "", AC: "", AE: "", AF: "",
    AM: s(est.document_id),
    AN: s(est.full_name),
    AO: edadAgresora ? edadAgresora.anios : null,
    AP: sexoCatalogo(est.gender),
    AQ: enCatalogo(vr?.perpetrator_relationship, CAT_RELACION),
  };
}

/* ───────────── matriz de socializaciones (hoja «SOCIALIZACIONES», desde la fila 3) ───────────── */

const TEMA_SOCIALIZACION: Record<string, string> = {
  DROGAS: "Uso y consumo de drogas",
  ACOSO_CIBERACOSO: "Acoso escolar",
  SUICIDIO: "Suicidio e Intentos autolíticos",
  EMBARAZO_ADOLESCENTE: "Embarazo",
  VIOLENCIA: "", // física, psicológica y sexual: el DECE elige en la lista
};
export const TEMAS_SOCIALIZACION_SADEX = Object.keys(TEMA_SOCIALIZACION);

/** Columna del actor si el público nombra a uno solo (I estudiantes … O externos). */
export function columnaActor(publico: string | null | undefined): string {
  const t = norm(publico);
  const hay = {
    I: /estudiant|alumn/.test(t),
    J: /padre|madre|represent|famil/.test(t),
    K: /docent|profesor|tutor/.test(t),
    L: /\bdece\b|profesional(es)? dece/.test(t),
    M: /autoridad|rector|vicerrector|inspector/.test(t),
    N: /administrativ/.test(t),
  };
  const cols = Object.entries(hay).filter(([, v]) => v).map(([k]) => k);
  return cols.length === 1 ? cols[0] : "";
}

export function filaSocializacion(a: Pick<ActivityRow, "title" | "prevention_theme" | "date" | "target_audience" | "participants_count">, ie: InstitutionRow): FilaXlsx {
  const col = columnaActor(a.target_audience);
  const n = typeof a.participants_count === "number" && a.participants_count > 0 ? a.participants_count : null;
  const fila: FilaXlsx = {
    C: s(ie.amie_code),
    E: TEMA_SOCIALIZACION[s(a.prevention_theme)] || "",
    F: s(a.title),
    // La columna G del formato no trae formato de fecha: se usa el de H (dd/mm/aaaa).
    G: s(a.date) ? { fecha: s(a.date), estilo: "17" } : null,
    H: s(a.date) ? { fecha: s(a.date) } : null,
  };
  if (n && col) fila[col] = n;
  else if (n) fila.R = `Participantes: ${n}${s(a.target_audience) ? ` (${s(a.target_audience)})` : ""}. Desglosar por actor.`;
  return fila;
}

/* ───────────── matriz de tipologías: connotación sexual (desde la fila 3) ───────────── */

export function filaTipologia(c: CasoCompleto, ie: InstitutionRow, rector: { nombre: string; cargo: string }): FilaXlsx {
  const { caso, est, vr, entrada } = c;
  const legal = instanciasLegales(c.restitucion?.legal_instances);
  const prof = c.asignado || c.abre;
  const edad = vr?.incident_date ? edadEn(est.birth_date, vr.incident_date) : null;
  const fila: FilaXlsx = {
    A: s(ie.zona),
    E: s(ie.district_code) || s(ie.district),
    F: s(ie.amie_code),
    G: s(ie.name),
    I: "SI",
    K: rector.nombre,
    M: s(vr?.perpetrator_name),
    N: s(vr?.perpetrator_document_id),
    O: entero(vr?.perpetrator_age),
    P: vr ? sexoCatalogo(vr.perpetrator_gender) : "",
    Q: s(vr?.perpetrator_relationship),
    R: s(entrada?.district_case_number),
    V: { fecha: s(caso.detection_date) || s(caso.created_at).slice(0, 10) },
    X: vr?.incident_date ? { fecha: vr.incident_date } : null,
    AD: legal.fiscalia ? "SI" : "",
    AE: legal.fiscalia?.fecha_denuncia ? { fecha: legal.fiscalia.fecha_denuncia } : null,
    AF: s(legal.fiscalia?.numero_denuncia),
    AW: 1,
    AX: s(est.full_name),
    AY: s(est.document_id),
    AZ: edad ? edad.anios : null,
    BA: sexoCatalogo(est.gender),
    BB: discapacidad(est).tiene.toUpperCase(),
    BC: gradoCatalogo(est.course),
    BD: s(prof?.name),
    BE: s(prof?.job_title) || (prof ? cargo(prof) : ""),
    BF: s(ie.institution_phone),
    BG: s(prof?.phone),
    BH: s(prof?.email),
    BI: rector.nombre,
    BJ: rector.cargo,
    BK: s(entrada?.observations),
  };
  if (!noEsVictima(caso.student_role)) return fila;
  const sinVictima: FilaXlsx = { ...fila, AW: null, AX: "", AY: "", AZ: null, BA: "", BB: "", BC: "" };
  if (caso.student_role !== "PRESUNTA_AGRESORA") return sinVictima;
  return { ...sinVictima, M: s(est.full_name), N: s(est.document_id), O: edad ? edad.anios : null, P: sexoCatalogo(est.gender) };
}

/* ───────────── matriz VS y embarazos (menores de 14 años, por mes) ───────────── */

export function filaVsEmbarazo(c: Pick<CasoCompleto, "caso" | "est" | "abre" | "asignado" | "restitucion" | "vr">, ie: InstitutionRow, finMes: string, derivaciones: { institution: string | null; referral_date: string | null }[]): FilaXlsx | null {
  const { caso, est } = c;
  // Matriz de víctimas menores de 14 años: no incluye a presuntas personas agresoras ni testigos.
  if (noEsVictima(caso.student_role)) return null;
  const edad = edadEn(est.birth_date, finMes);
  if (!edad || edad.anios >= 14 || sexoCatalogo(est.gender) !== "Femenino") return null;
  const der = (re: RegExp) => derivaciones.find((d) => re.test(norm(d.institution)));
  const salud = der(/salud|msp|hospital|subcentro|centro de salud/);
  const mies = der(/mies|inclusion economica/);
  const mujer = der(/mujer|derechos humanos|mmdh/);
  const legal = instanciasLegales(c.restitucion?.legal_instances);
  const fiscalia = legal.fiscalia || der(/fiscal/);
  const prof = c.asignado || c.abre;
  const tipoDoc = s(est.document_type).toUpperCase();
  return {
    A: s(ie.district_code) || s(ie.district),
    C: s(ie.name),
    D: s(ie.amie_code),
    E: s(est.full_name),
    F: tipoDoc === "PASAPORTE" ? "PASAPORTE" : tipoDoc === "OTRO" ? "OTRO" : est.document_id ? "CÉDULA" : "",
    G: s(est.document_id),
    H: `${edad.anios} años ${edad.meses} meses`,
    I: est.birth_date ? { fecha: est.birth_date } : null,
    J: gradoCatalogo(est.course),
    K: caso.risk_type === "VIOLENCIA_SEXUAL" ? "SI" : "",
    L: caso.risk_type === "EMBARAZO_ADOLESCENTE" ? "SI" : "",
    N: salud ? "SI" : "",
    O: fechaTexto(salud?.referral_date),
    P: s(salud?.institution),
    Q: mies ? "SI" : "",
    S: mujer ? "SI" : "",
    T: fechaTexto(mujer?.referral_date),
    U: fiscalia ? "SI" : "",
    V: fechaTexto(legal.fiscalia?.fecha_denuncia || (fiscalia as { referral_date?: string | null } | undefined)?.referral_date),
    W: fechaTexto(c.vr?.report_date),
    X: s(prof?.name),
    Y: s(prof?.phone),
    AA: [s(est.address), s(est.rep_phone)].filter(Boolean).join(" — "),
  };
}

/* ───────────── armado de los archivos ───────────── */

export type Matriz18d02 = "casos" | "socializaciones" | "tipologias" | "vs";

export const MATRICES_18D02: Record<Matriz18d02, { plantilla: string; hoja: string; titulo: string; archivo: string }> = {
  casos: { plantilla: "matriz_casos_rps.xlsx", hoja: "Casos_v2", titulo: "Matriz de casos de riesgo psicosocial (RPS)", archivo: "Matriz_Casos_RPS" },
  socializaciones: { plantilla: "matriz_socializaciones.xlsx", hoja: "SOCIALIZACIONES", titulo: "Matriz de socializaciones de rutas y protocolos", archivo: "Matriz_Socializaciones" },
  tipologias: { plantilla: "matriz_tipologias.xlsx", hoja: "CONNOTACIÓN SEXUAL", titulo: "Matriz de tipologías (connotación sexual)", archivo: "Matriz_Tipologias" },
  vs: { plantilla: "matriz_vs_embarazos.xlsx", hoja: "ENERO 2025", titulo: "Matriz de violencia sexual y embarazos (menores de 14 años)", archivo: "Matriz_VS_Embarazos" },
};

const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

function abrirPlantilla(nombre: string): PizZip {
  return new PizZip(fs.readFileSync(path.join(process.cwd(), "templates", "estandares-18d02", nombre)));
}

/** Genera el Excel. `desde`/`hasta` en ISO (para «vs», el mes de `hasta`). Devuelve el archivo y cuántas filas se llenaron. */
export function generarMatriz18d02(tipo: Matriz18d02, institutionId: string, desde: string, hasta: string): { buffer: Buffer; filas: number } {
  const def = MATRICES_18D02[tipo];
  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  const zip = abrirPlantilla(def.plantilla);
  let filas: FilaXlsx[] = [];
  if (tipo === "casos") {
    // La violencia sexual se reporta en las matrices de tipologías y de VS (el catálogo de casos no la incluye).
    filas = cargarCasos(institutionId, desde, hasta)
      .filter((c) => c.caso.risk_type !== "VIOLENCIA_SEXUAL")
      .map((c) => filaCasoRps(c, ie));
    llenarHoja(zip, def.hoja, 3, filas);
  } else if (tipo === "socializaciones") {
    const acts = db
      .prepare(
        `SELECT * FROM activities WHERE institution_id = ? AND date(date) BETWEEN date(?) AND date(?)
           AND prevention_theme IN (${TEMAS_SOCIALIZACION_SADEX.map(() => "?").join(",")}) ORDER BY date, title`
      )
      .all(institutionId, desde, hasta, ...TEMAS_SOCIALIZACION_SADEX) as ActivityRow[];
    filas = acts.map((a) => filaSocializacion(a, ie));
    llenarHoja(zip, def.hoja, 3, filas);
  } else if (tipo === "tipologias") {
    const rector = { nombre: [s(ie.rector_title), s(ie.rector_name)].filter(Boolean).join(" "), cargo: s(ie.rector_role) || (ie.rector_name ? "Rector/a" : "") };
    filas = cargarCasos(institutionId, desde, hasta, ["VIOLENCIA_SEXUAL"]).map((c) => filaTipologia(c, ie, rector));
    llenarHoja(zip, def.hoja, 3, filas, { filaModelo: 3 });
  } else {
    const [y, m] = hasta.slice(0, 7).split("-").map(Number);
    const inicioMes = `${y}-${String(m).padStart(2, "0")}-01`;
    const finMes = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const derivaciones = db.prepare("SELECT institution, referral_date FROM referrals WHERE case_file_id = ? AND scope = 'EXTERNA' ORDER BY referral_date");
    filas = cargarCasos(institutionId, inicioMes, finMes, ["VIOLENCIA_SEXUAL", "EMBARAZO_ADOLESCENTE"])
      .map((c) => filaVsEmbarazo(c, ie, finMes, derivaciones.all(c.caso.id) as { institution: string | null; referral_date: string | null }[]))
      .filter((f): f is FilaXlsx => !!f);
    llenarHoja(zip, def.hoja, 3, filas, { filaModelo: 3 });
    renombrarHoja(zip, def.hoja, `${MESES[m - 1]} ${y}`);
  }
  return { buffer: generarXlsx(zip), filas: filas.length };
}
