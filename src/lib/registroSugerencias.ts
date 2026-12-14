// Información que SADEX ya tiene de un estudiante y que sirve para precargar los
// párrafos del registro acumulativo general (antecedentes familiares y
// académicos, observaciones). Se usan todos los expedientes del estudiante, en
// dos versiones que el profesional elige en el formulario:
//  - "detalle": lo redactado en entrevistas, informes y visitas;
//  - "general": solo una mención de que recibe acompañamiento del DECE, sin el
//    relato ni el tipo de caso (el registro lo firma el representante).
// Los expedientes de tipos delicados se marcan como "sensible" para avisarlo.
import { db } from "./db";
import { isHeightenedRiskType, pseudonymize } from "./aiPrivacy";
import type { StudentRow } from "./types";
import { nombreCoincide } from "./studentNameMatch";

/** Tipos de expediente cuyo relato expone especialmente al estudiante: se avisa antes de usarlo con detalle. */
export const RIESGOS_SENSIBLES = new Set<string>([
  "VIOLENCIA_SEXUAL",
  "VIOLENCIA_INTRAFAMILIAR",
  "SALUD_MENTAL",
  "CONSUMO_SUSTANCIAS",
  "EMBARAZO_ADOLESCENTE",
  "VULNERACION_DERECHOS",
]);

export function esRiesgoSensible(riskType: string | null | undefined): boolean {
  return Boolean(riskType) && (RIESGOS_SENSIBLES.has(riskType as string) || isHeightenedRiskType(riskType));
}

export type ModoExpedientes = "GENERAL" | "DETALLE";

export type CampoSugerible = "antecedentes_familiares" | "antecedentes_academicos" | "observaciones";

export interface Sugerencia {
  texto: string;
  /** De dónde sale, para que el profesional lo revise: "Entrevista del 12/03/2026 (caso C-001)". */
  fuente: string;
  fecha: string;
  /** Viene de un expediente de tipo delicado. */
  sensible?: boolean;
}

export type Sugerencias = Partial<Record<CampoSugerible, Sugerencia[]>>;

/** Las dos versiones de la información existente, según cómo se quiera mencionar los casos. */
export interface InfoExistente {
  detalle: Sugerencias;
  general: Sugerencias;
}

const MAX_POR_CAMPO = 3;
const MAX_TEXTO = 2000;

function fechaCorta(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

function limpio(s: unknown): string {
  return typeof s === "string" ? s.replace(/\r\n/g, "\n").trim().slice(0, MAX_TEXTO) : "";
}

interface Caso {
  code: string;
  fecha: string;
  sensible: boolean;
}

/** Todos los expedientes del estudiante. */
function casosDelEstudiante(studentId: string, institutionId: string): Map<string, Caso> {
  const rows = db
    .prepare("SELECT id, code, risk_type, detection_date, created_at FROM case_files WHERE student_id = ? AND institution_id = ?")
    .all(studentId, institutionId) as { id: string; code: string | null; risk_type: string | null; detection_date: string | null; created_at: string | null }[];
  const out = new Map<string, Caso>();
  for (const r of rows) {
    out.set(r.id, { code: r.code || "sin código", fecha: r.detection_date || r.created_at || "", sensible: esRiesgoSensible(r.risk_type) });
  }
  return out;
}

function placeholders(n: number) {
  return Array.from({ length: n }, () => "?").join(",");
}

/**
 * Sugerencias por campo, de la más reciente a la más antigua (máximo 3 por campo).
 * Nunca lanza: si una tabla no existe o falla, se omite esa fuente.
 */
export function registroSugerencias(studentId: string, institutionId: string): InfoExistente {
  const casos = casosDelEstudiante(studentId, institutionId);
  const ids = [...casos.keys()];
  const res: Record<CampoSugerible, Sugerencia[]> = {
    antecedentes_familiares: [],
    antecedentes_academicos: [],
    observaciones: [],
  };
  const general: Record<CampoSugerible, Sugerencia[]> = {
    antecedentes_familiares: [],
    antecedentes_academicos: [],
    observaciones: [],
  };
  const add = (campo: CampoSugerible, texto: unknown, tipo: string, fecha: string | null, caseId?: string | null, soloDetalle = false) => {
    const t = limpio(texto);
    if (t.length < 3) return;
    if (res[campo].some((s) => s.texto === t)) return;
    const f = fechaCorta(fecha);
    const caso = caseId ? casos.get(caseId) : null;
    const sug: Sugerencia = {
      texto: t,
      fuente: `${tipo}${f ? ` del ${f}` : ""}${caso ? ` (caso ${caso.code})` : ""}`,
      fecha: fecha || "",
      ...(caso?.sensible ? { sensible: true } : {}),
    };
    res[campo].push(sug);
    // Lo que no viene de un expediente (visita domiciliaria suelta) vale también para la mención general.
    if (!caso && !soloDetalle) general[campo].push(sug);
  };
  const safe = (fn: () => void) => {
    try {
      fn();
    } catch {
      /* fuente no disponible */
    }
  };

  if (ids.length > 0) {
    const inIds = placeholders(ids.length);
    safe(() => {
      const rows = db
        .prepare(
          `SELECT case_file_id, application_date, family_relation, academic_history FROM case_interviews
           WHERE institution_id = ? AND case_file_id IN (${inIds})`
        )
        .all(institutionId, ...ids) as { case_file_id: string; application_date: string | null; family_relation: string | null; academic_history: string | null }[];
      for (const r of rows) {
        add("antecedentes_familiares", r.family_relation, "Entrevista", r.application_date, r.case_file_id);
        add("antecedentes_academicos", r.academic_history, "Entrevista", r.application_date, r.case_file_id);
      }
    });
    safe(() => {
      const rows = db
        .prepare(
          `SELECT case_file_id, report_date, family_situation, academic_performance FROM case_accompaniment_reports
           WHERE institution_id = ? AND case_file_id IN (${inIds})`
        )
        .all(institutionId, ...ids) as { case_file_id: string; report_date: string | null; family_situation: string | null; academic_performance: string | null }[];
      for (const r of rows) {
        add("antecedentes_familiares", r.family_situation, "Informe de acompañamiento", r.report_date, r.case_file_id);
        add("antecedentes_academicos", r.academic_performance, "Informe de acompañamiento", r.report_date, r.case_file_id);
      }
    });
    safe(() => {
      const rows = db
        .prepare(
          `SELECT case_file_id, report_date, eje_diagnostico_familiar FROM situational_reports
           WHERE institution_id = ? AND case_file_id IN (${inIds})`
        )
        .all(institutionId, ...ids) as { case_file_id: string; report_date: string | null; eje_diagnostico_familiar: string | null }[];
      for (const r of rows) add("antecedentes_familiares", r.eje_diagnostico_familiar, "Informe situacional", r.report_date, r.case_file_id);
    });
  }

  // Visitas domiciliarias: pueden no estar ligadas a un caso.
  safe(() => {
    const rows = db
      .prepare(
        `SELECT case_file_id, visit_date, family_dynamics, housing_conditions FROM home_visits
         WHERE institution_id = ? AND student_id = ?`
      )
      .all(institutionId, studentId) as { case_file_id: string | null; visit_date: string | null; family_dynamics: string | null; housing_conditions: string | null }[];
    for (const r of rows) {
      add("antecedentes_familiares", r.family_dynamics, "Visita domiciliaria", r.visit_date, r.case_file_id);
      add("observaciones", r.housing_conditions ? `Condiciones de vivienda: ${limpio(r.housing_conditions)}` : "", "Visita domiciliaria", r.visit_date, r.case_file_id);
    }
  });

  // Atención diaria: el estudiante se anota con su nombre escrito; solo en "detalle".
  safe(() => {
    const st = db.prepare("SELECT full_name FROM students WHERE id = ? AND institution_id = ?").get(studentId, institutionId) as
      | { full_name: string }
      | undefined;
    if (!st) return;
    const rows = db
      .prepare(
        `SELECT attention_date, reason, observations, case_file_id, student_name FROM daily_attentions
         WHERE institution_id = ? AND student_name IS NOT NULL AND attendee_type IN ('ESTUDIANTE', 'REPRESENTANTE')
         ORDER BY attention_date DESC LIMIT 2000`
      )
      .all(institutionId) as { attention_date: string | null; reason: string | null; observations: string | null; case_file_id: string | null; student_name: string }[];
    for (const r of rows) {
      if (!nombreCoincide(r.student_name, st.full_name)) continue;
      const texto = [limpio(r.reason), limpio(r.observations)].filter(Boolean).join(" ");
      add("observaciones", texto, "Atención diaria", r.attention_date, r.case_file_id, true);
    }
  });

  // Mención general: que recibe acompañamiento del DECE, sin relato, tipo de caso ni código.
  if (casos.size > 0) {
    const desde = [...casos.values()].map((c) => c.fecha).filter(Boolean).sort()[0] || "";
    const f = fechaCorta(desde);
    general.observaciones.unshift({
      texto: `Recibe acompañamiento del Departamento de Consejería Estudiantil (DECE)${f ? ` desde el ${f}` : ""}.`,
      fuente: `Expedientes del DECE (${casos.size})`,
      fecha: desde,
    });
  }

  const ordenar = (src: Record<CampoSugerible, Sugerencia[]>, porFecha: boolean): Sugerencias => {
    const out: Sugerencias = {};
    for (const campo of Object.keys(src) as CampoSugerible[]) {
      const lista = (porFecha ? [...src[campo]].sort((a, b) => b.fecha.localeCompare(a.fecha)) : src[campo]).slice(0, MAX_POR_CAMPO);
      if (lista.length) out[campo] = lista;
    }
    return out;
  };
  return { detalle: ordenar(res, true), general: ordenar(general, false) };
}

/**
 * Contexto para la ayuda de IA del registro: la información existente, con los
 * datos identificativos del estudiante y su familia ya reemplazados por su rol
 * (el proveedor externo no recibe nombres, cédulas, direcciones ni teléfonos).
 */
export function contextoIARegistro(sug: Sugerencias, student: StudentRow): string {
  const texto = (Object.keys(sug) as CampoSugerible[])
    .flatMap((c) => (sug[c] || []).map((s) => `[${s.fuente}] ${s.texto}`))
    .join("\n\n");
  if (!texto) return "";
  return pseudonymize(texto, {
    studentName: student.full_name,
    representativeName: student.representative,
    fatherName: student.father_name,
    motherName: student.mother_name,
    studentDocument: student.document_id,
    addresses: [student.address, student.father_address, student.mother_address, student.representative_address].filter(Boolean) as string[],
    phones: [student.rep_phone, student.father_phone, student.mother_phone].filter(Boolean) as string[],
    emails: [student.rep_email].filter(Boolean) as string[],
  });
}
