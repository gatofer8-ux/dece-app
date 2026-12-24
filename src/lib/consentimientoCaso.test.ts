import { describe, it, expect } from "vitest";
import { reglaNoAutorizacion, avisoNoAutorizacion, type ConsentimientoCaso } from "./consentimientoCaso";

const NO: ConsentimientoCaso = { decision: "NO_AUTORIZO", fecha: "2026-12-17", motivo: "prefiere atención particular" };

describe("Informe de cierre y no autorización", () => {
  it("la regla solo aparece si el representante no autoriza", () => {
    expect(reglaNoAutorizacion(null)).toBe("");
    expect(reglaNoAutorizacion({ decision: "AUTORIZO", fecha: "2026-12-17" })).toBe("");
    const r = reglaNoAutorizacion(NO);
    expect(r).toMatch(/17\/12\/2026/);
    expect(r).toMatch(/situación de crisis/);
  });

  it("avisa si el texto presenta atención directa del DECE y no si solo refiere la negativa o la crisis", () => {
    expect(avisoNoAutorizacion(NO, "Se recomienda continuar con sesiones de contención emocional y acompañamiento psicosocial.")).toMatch(/no autorizó/);
    expect(avisoNoAutorizacion(NO, "La representante refirió la decisión de no autorizar la atención. Se brindó contención emocional en situación de crisis.")).toBeUndefined();
    expect(avisoNoAutorizacion({ decision: "AUTORIZO", fecha: "2026-12-17" }, "Acompañamiento psicosocial.")).toBeUndefined();
  });
});
