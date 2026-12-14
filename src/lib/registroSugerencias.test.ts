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
    db.prepare("DELETE FROM case_files WHERE institution_id = ?").run(INST);
    db.prepare("DELETE FROM students WHERE institution_id = ?").run(INST);
    db.prepare("DELETE FROM users WHERE id = 'user-test-reg'").run();
    db.prepare("DELETE FROM institutions WHERE id = ?").run(INST);
  });

  it("toma entrevistas de casos comunes (aunque estén marcados como confidenciales), la más reciente primero", () => {
    caso("c1", "CONFLICTO_FAMILIAR", 1);
    entrevista("e1", "c1", "2026-03-12", "Vive con la abuela.", "Repitió 8vo de EGB.");
    entrevista("e2", "c1", "2026-06-01", "Mejoró la relación con la madre.", "");
    const s = registroSugerencias(STU, INST);
    expect(s.antecedentes_familiares?.map((x) => x.texto)).toEqual(["Mejoró la relación con la madre.", "Vive con la abuela."]);
    expect(s.antecedentes_familiares?.[0].fuente).toBe("Entrevista del 01/06/2026 (caso C-c1)");
    expect(s.antecedentes_academicos?.[0].texto).toBe("Repitió 8vo de EGB.");
  });

  it("no usa expedientes de tipos delicados", () => {
    caso("c2", "VIOLENCIA_SEXUAL");
    caso("c3", "VIOLENCIA_INTRAFAMILIAR");
    entrevista("e3", "c2", "2026-03-12", "Relato delicado.", "x académico");
    entrevista("e4", "c3", "2026-03-12", "Relato confidencial.", "y académico");
    expect(registroSugerencias(STU, INST)).toEqual({});
  });

  it("el contexto para la IA no lleva el nombre del estudiante", () => {
    caso("c4", "CONFLICTO_FAMILIAR");
    entrevista("e5", "c4", "2026-03-12", "Ana Pérez Loor vive con su abuela; teléfono 0991234567.", "");
    const ctx = contextoIARegistro(registroSugerencias(STU, INST), { id: STU, full_name: "Ana Pérez Loor" } as any);
    expect(ctx).not.toContain("Ana");
    expect(ctx).not.toContain("0991234567");
    expect(ctx).toContain("vive con su abuela");
  });
});
