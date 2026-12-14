import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { db } from "./db";
import { contextoIARegistro, registroSugerencias } from "./registroSugerencias";

const INST = "inst-test-reg";
const STU = "stu-test-reg";

function caso(id: string, riskType: string, confidential = 0) {
  db.prepare(
    `INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description, confidential)
     VALUES (?, ?, ?, ?, 'user-test-reg', ?, 'prueba', ?)`
  ).run(id, INST, `C-${id}`, STU, riskType, confidential);
}
function entrevista(id: string, caseId: string, fecha: string, familia: string, academico: string) {
  db.prepare(
    `INSERT INTO case_interviews (id, case_file_id, institution_id, application_date, family_relation, academic_history)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, caseId, INST, fecha, familia, academico);
}

describe("información existente para el registro acumulativo", () => {
  beforeEach(() => {
    db.prepare("INSERT OR IGNORE INTO institutions (id, name, amie_code) VALUES (?, 'Inst. registro', '000')").run(INST);
    db.prepare(
      "INSERT OR IGNORE INTO users (id, institution_id, name, email, password_hash, role) VALUES ('user-test-reg', ?, 'U', 'reg@dece.test', 'h', 'DECE')"
    ).run(INST);
    db.prepare("INSERT OR IGNORE INTO students (id, institution_id, full_name, course) VALUES (?, ?, 'Ana Pérez Loor', '8VO DE EGB')").run(STU, INST);
  });
  afterEach(() => {
    db.prepare("DELETE FROM case_interviews WHERE institution_id = ?").run(INST);
    db.prepare("DELETE FROM daily_attentions WHERE institution_id = ?").run(INST);
    db.prepare("DELETE FROM case_files WHERE institution_id = ?").run(INST);
    db.prepare("DELETE FROM students WHERE institution_id = ?").run(INST);
    db.prepare("DELETE FROM users WHERE id = 'user-test-reg'").run();
    db.prepare("DELETE FROM institutions WHERE id = ?").run(INST);
  });

  it("con detalle: toma las entrevistas, la más reciente primero, con su fuente", () => {
    caso("c1", "CONFLICTO_FAMILIAR", 1);
    entrevista("e1", "c1", "2026-03-12", "Vive con la abuela.", "Repitió 8vo de EGB.");
    entrevista("e2", "c1", "2026-06-01", "Mejoró la relación con la madre.", "");
    const { detalle } = registroSugerencias(STU, INST);
    expect(detalle.antecedentes_familiares?.map((x) => x.texto)).toEqual(["Mejoró la relación con la madre.", "Vive con la abuela."]);
    expect(detalle.antecedentes_familiares?.[0].fuente).toBe("Entrevista del 01/06/2026 (caso C-c1)");
    expect(detalle.antecedentes_academicos?.[0].texto).toBe("Repitió 8vo de EGB.");
    expect(detalle.antecedentes_familiares?.[0].sensible).toBeUndefined();
  });

  it("usa también los expedientes delicados, marcados como tales", () => {
    caso("c2", "VIOLENCIA_INTRAFAMILIAR");
    entrevista("e3", "c2", "2026-03-12", "Relato del caso.", "");
    const { detalle } = registroSugerencias(STU, INST);
    expect(detalle.antecedentes_familiares?.[0]).toMatchObject({ texto: "Relato del caso.", sensible: true });
  });

  it("mención general: solo el acompañamiento del DECE, sin relato, tipo ni código", () => {
    caso("c3", "VIOLENCIA_SEXUAL");
    caso("c4", "DIFICULTAD_APRENDIZAJE");
    entrevista("e4", "c3", "2026-03-12", "Relato delicado.", "Dato académico.");
    const { general } = registroSugerencias(STU, INST);
    expect(general.antecedentes_familiares).toBeUndefined();
    expect(general.antecedentes_academicos).toBeUndefined();
    expect(general.observaciones?.[0].texto).toMatch(/^Recibe acompañamiento del Departamento de Consejería Estudiantil \(DECE\)/);
    const todo = JSON.stringify(general);
    for (const s of ["Relato", "VIOLENCIA", "C-c3", "académico"]) expect(todo).not.toContain(s);
  });

  it("sin expedientes no hay nada que precargar", () => {
    expect(registroSugerencias(STU, INST)).toEqual({ detalle: {}, general: {} });
  });

  it("toma la atención diaria por el nombre escrito, solo con detalle", () => {
    db.prepare(
      "INSERT INTO daily_attentions (id, institution_id, professional_id, attendee_type, attention_date, student_name, reason, observations) VALUES (?, ?, 'user-test-reg', 'ESTUDIANTE', '2026-05-02', ?, ?, ?)"
    ).run("da1", INST, "ana perez", "Dificultad para concentrarse en clase.", "Se acuerda seguimiento.");
    caso("c6", "OTRO");
    const { detalle, general } = registroSugerencias(STU, INST);
    expect(detalle.observaciones?.[0]).toMatchObject({
      texto: "Dificultad para concentrarse en clase. Se acuerda seguimiento.",
      fuente: "Atención diaria del 02/05/2026",
    });
    expect(JSON.stringify(general)).not.toContain("concentrarse");
  });

  it("el contexto para la IA no lleva el nombre del estudiante", () => {
    caso("c5", "CONFLICTO_FAMILIAR");
    entrevista("e5", "c5", "2026-03-12", "Ana Pérez Loor vive con su abuela; teléfono 0991234567.", "");
    const ctx = contextoIARegistro(registroSugerencias(STU, INST).detalle, { id: STU, full_name: "Ana Pérez Loor" } as any);
    expect(ctx).not.toContain("Ana");
    expect(ctx).not.toContain("0991234567");
    expect(ctx).toContain("vive con su abuela");
  });
});
