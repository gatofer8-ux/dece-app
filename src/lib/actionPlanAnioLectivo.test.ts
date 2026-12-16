import { describe, expect, it } from "vitest";
import { SCHOOL_YEAR_TOKEN, getDefaultActionPlanItems, planSchoolYear } from "./actionPlan";
import { currentSchoolYearText } from "./schoolYearText";

describe("año lectivo en la plantilla del plan de acción", () => {
  it("usa el año lectivo activo de la institución", () => {
    const items = getDefaultActionPlanItems(undefined, undefined, "2027 - 2028 Sierra");
    const plazos = items.map((i) => i.execution_term).join("\n");
    expect(plazos).toContain("Todo el año lectivo 2027-2028");
    expect(plazos).toContain("PERIODO LECTIVO 2027-2028");
    expect(plazos).not.toContain(SCHOOL_YEAR_TOKEN);
  });

  it("no deja años fijos de la plantilla original", () => {
    const plazos = getDefaultActionPlanItems(undefined, undefined, "2030-2031").map((i) => i.execution_term).join("\n");
    expect(plazos).not.toMatch(/2025|2026|GMT/);
  });

  it("sin año activo reconocible usa el año lectivo en curso", () => {
    expect(planSchoolYear("2026/2027")).toBe("2026-2027");
    expect(planSchoolYear("Periodo Sierra")).toBe(currentSchoolYearText());
    expect(planSchoolYear(null)).toBe(currentSchoolYearText());
  });
});
