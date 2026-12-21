import { describe, it, expect } from "vitest";
import { buildAccompanimentAiContext, accompanimentTextForAi, ageFromBirthDate } from "./accompanimentAiContext";
import type { CaseFileRow, StudentRow } from "./types";

// Datos ficticios.
const caseFile = {
  id: "c1",
  code: "CASO-PRUEBA-001",
  risk_type: "VIOLENCIA_ESCOLAR_BULLYING",
  status: "ABIERTO",
  priority: "MEDIA",
  student_id: "s1",
  description: "Zoila Ficticia Pruebas relata burlas; su madre Marta Inventada llamó al 0987654321.",
  detection_date: "2026-10-01",
} as unknown as CaseFileRow;

const student = {
  id: "s1",
  full_name: "Zoila Ficticia Pruebas",
  document_id: "1799999999",
  birth_date: "2012-03-15",
  gender: "F",
  course: "8vo EGB",
  parallel: "A",
  jornada: "Matutina",
  representative: "Marta Inventada",
  rep_phone: "0987654321",
  mother_name: "Marta Inventada",
  address: "Calle Imaginaria N12-34",
  lives_with: "su madre Marta Inventada",
} as unknown as StudentRow;

const PROHIBIDOS = ["Zoila", "Ficticia", "Pruebas", "Marta", "Inventada", "1799999999", "0987654321", "Calle Imaginaria", "2012-03-15"];

describe("buildAccompanimentAiContext", () => {
  it("no envía nombres, cédula, teléfono, domicilio ni fecha de nacimiento", () => {
    const ctx = buildAccompanimentAiContext({
      caseFile,
      student,
      actionItems: ["• [Fecha: 2026-10-02] Entrevista: con Marta Inventada en Calle Imaginaria N12-34"],
      today: new Date("2026-12-20T00:00:00Z"),
    });
    for (const p of PROHIBIDOS) expect(ctx).not.toContain(p);
    expect(ctx).toContain("CASO-PRUEBA-001");
    expect(ctx).toContain("14 años");
    expect(ctx).toContain("[estudiante]");
    expect(ctx).toContain("2026-10-02");
    expect(ctx).toContain("GÉNERO DEL ESTUDIANTE SEGÚN LA FICHA: FEMENINO");
  });

  it("seudonimiza el texto que ya escribió el usuario", () => {
    const out = accompanimentTextForAi("Zoila Ficticia vive con Marta Inventada (C.I. 1799999999).", caseFile, student);
    for (const p of PROHIBIDOS) expect(out).not.toContain(p);
  });

  it("calcula la edad sin exponer la fecha", () => {
    expect(ageFromBirthDate("2012-03-15", new Date("2026-12-20T00:00:00Z"))).toBe("14 años");
    expect(ageFromBirthDate("no-fecha")).toBe("");
  });
});
