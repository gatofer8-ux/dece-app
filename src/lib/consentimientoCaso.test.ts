import { describe, it, expect } from "vitest";
import { reglaNoAutorizacion, avisoNoAutorizacion, type ConsentimientoCaso } from "./consentimientoCaso";

const NO: ConsentimientoCaso = { decision: "NO_AUTORIZO", fecha: "2026-12-17", motivo: "prefiere atención particular" };

describe("Informe de cierre y no autorización", () => {
  it("la regla solo aparece si el representante no autoriza", () => {
    expect(reglaNoAutorizacion(null)).toBe("");
    expect(reglaNoAutorizacion({ decision: "AUTORIZO", fecha: "2026-12-17" })).toBe("");
    const r = reglaNoAutorizacion(NO);
    expect(r).toMatch(/17\/12\/2026/);
    expect(r).toMatch(/situación de riesgo o de crisis/);
  });

  it("avisa si el texto presenta atención directa del DECE y no si solo refiere la negativa o la crisis", () => {
    expect(avisoNoAutorizacion(NO, "Se recomienda continuar con sesiones de contención emocional y acompañamiento psicosocial.")).toMatch(/no autorizó/);
    expect(avisoNoAutorizacion(NO, "La representante refirió la decisión de no autorizar la atención. Se brindó contención emocional en situación de crisis.")).toBeUndefined();
    expect(avisoNoAutorizacion({ decision: "AUTORIZO", fecha: "2026-12-17" }, "Acompañamiento psicosocial.")).toBeUndefined();
  });
});

describe("Acta de corresponsabilidad sin autorización (Art. 21, Acuerdo 00044-A)", () => {
  it("el enunciado cita el acuerdo, la fecha y la ruta por negligencia", async () => {
    const { enunciadoNoAutorizacionActa } = await import("./consentimientoCaso");
    const e = enunciadoNoAutorizacionActa(NO, "la estudiante");
    expect(e).toMatch(/MINEDEC-MINEDEC-2026-00044-A/);
    expect(e).toMatch(/17\/12\/2026/);
    expect(e).toMatch(/informar, mensualmente, del acompañamiento psicológico externo/);
    expect(e).toMatch(/ruta por negligencia/);
  });

  it("garantiza el compromiso de informar mensualmente del acompañamiento externo", async () => {
    const { conCompromisoInformeMensual } = await import("./consentimientoCaso");
    expect(conCompromisoInformeMensual("1. Asistir a las convocatorias del DECE.\n2. Mantener comunicación con el docente tutor.", "la estudiante")).toBe(
      "1. Informar mensualmente al DECE del acompañamiento psicológico externo que recibe la estudiante, con el respaldo de la institución que lo brinda.\n2. Asistir a las convocatorias del DECE.\n3. Mantener comunicación con el docente tutor."
    );
    const ya = "1. Informar mensualmente al DECE de la atención psicológica externa.";
    expect(conCompromisoInformeMensual(ya)).toBe(ya);
  });
});
