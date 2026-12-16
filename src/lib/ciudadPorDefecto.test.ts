import { describe, expect, it } from "vitest";
import { formatOficioCityDate } from "./oficios";
import { buildCorresponsibilityAppearanceText } from "./corresponsibilityCatalog";

// Sin ciudad registrada, los documentos no deben inventar una (antes ponían "Ambato").
describe("ciudad por defecto en documentos", () => {
  it("el oficio marca [COMPLETAR] cuando falta la ciudad", () => {
    expect(formatOficioCityDate("", "2026-07-02")).toBe("[COMPLETAR], 02 de julio de 2026");
    expect(formatOficioCityDate(null, "2026-07-02")).toBe("[COMPLETAR], 02 de julio de 2026");
    expect(formatOficioCityDate("Latacunga", "2026-07-02")).toBe("Latacunga, 02 de julio de 2026");
  });

  it("el acta de corresponsabilidad marca [COMPLETAR] cuando falta la ciudad", () => {
    const base = { date: "2026-07-02", representativeName: "Representante Ficticio", studentName: "Estudiante Ficticio", studentGrade: "8vo" };
    expect(buildCorresponsibilityAppearanceText(base)).toMatch(/^En \[COMPLETAR\] a los: 2 días/);
    expect(buildCorresponsibilityAppearanceText({ ...base, city: "Latacunga" })).toMatch(/^En Latacunga a los/);
  });
});
