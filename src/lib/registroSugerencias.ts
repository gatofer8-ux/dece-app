// Información que SADEX ya tiene de un estudiante y que sirve para precargar los
// párrafos del registro acumulativo general (antecedentes familiares y
// académicos, observaciones). El registro acumulativo es un documento general
// del estudiante que firma el representante, así que solo se toma información de
// expedientes de tipos en los que el relato no expone al estudiante (lista
// cerrada: un tipo nuevo queda fuera hasta que se agregue aquí). Todo expediente
// DECE se guarda como confidencial, por eso no se filtra por ese indicador.
import { db } from "./db";
import { isHeightenedRiskType, pseudonymize } from "./aiPrivacy";

/** Tipos de expediente cuya información puede pasar al registro acumulativo (siempre revisada por el profesional). */
export const RIESGOS_PERMITIDOS = new Set<string>([
  "DIFICULTAD_APRENDIZAJE",
  "CONFLICTO_FAMILIAR",
  "VIOLENCIA_ESCOLAR_BULLYING",
  "OTRO",
]);
import type { StudentRow } from "./types";

export type CampoSugerible = "antecedentes_familiares" | "antecedentes_academicos" | "observaciones";

export interface Sugerencia {
  texto: string;
  /** De dónde sale, para que el profesional lo revise: "Entrevista del 12/03/2026 (caso C-001)". */
  fuente: string;
  fecha: string;
}

export type Sugerencias = Partial<Record<CampoSugerible, Sugerencia[]>>;

const MAX_POR_CAMPO = 3;
const MAX_TEXTO = 2000;

function fechaCorta(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

function limpio(s: unknown): string {
  return typeof s === "string" ? s.replace(/\r\n/g, "\n").trim().slice(0, MAX_TEXTO) : "";
}

/** Expedientes del estudiante que se pueden usar como fuente. */
function casosUsables(studentId: string, institutionId: string): Map<string, string> {
  const rows = db
    .prepare("SELECT id, code, risk_type FROM case_files WHERE student_id = ? AND institution_id = ?")
    .all(studentId, institutionId) as { id: string; code: string | null; risk_type: string | null }[];
  const out = new Map<string, string>();
  for (const r of rows) {
    if (!r.risk_type || !RIESGOS_PERMITIDOS.has(r.risk_type) || isHeightenedRiskType(r.risk_type)) continue;
    out.set(r.id, r.code || "sin código");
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
export function registroSugerencias(studentId: string, institutionId: string): Sugerencias {
  const casos = casosUsables(studentId, institutionId);
  const ids = [...casos.keys()];
  const res: Record<CampoSugerible, Sugerencia[]> = {
    antecedentes_familiares: [],
    antecedentes_academicos: [],
    observaciones: [],
  };
  const add = (campo: CampoSugerible, texto: unknown, tipo: string, fecha: string | null, caseId?: string | null) => {
    const t = limpio(texto);
    if (t.length < 3) return;
    if (res[campo].some((s) => s.texto === t)) return;
    const f = fechaCorta(fecha);
    const caso = caseId ? casos.get(caseId) : null;
    res[campo].push({
      texto: t,
      fuente: `${tipo}${f ? ` del ${f}` : ""}${caso ? ` (caso ${caso})` : ""}`,
      fecha: fecha || "",
    });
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
      if (r.case_file_id && !casos.has(r.case_file_id)) continue;
      add("antecedentes_familiares", r.family_dynamics, "Visita domiciliaria", r.visit_date, r.case_file_id);
      add("observaciones", r.housing_conditions ? `Condiciones de vivienda: ${limpio(r.housing_conditions)}` : "", "Visita domiciliaria", r.visit_date, r.case_file_id);
    }
  });

  const out: Sugerencias = {};
  for (const campo of Object.keys(res) as CampoSugerible[]) {
    const lista = res[campo].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, MAX_POR_CAMPO);
    if (lista.length) out[campo] = lista;
  }
  return out;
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
