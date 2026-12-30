import { describe, expect, it } from "vitest";
import { REGLA_IA_ART21, conAccionesArt21 } from "./articulo21";
import { reglaNoAutorizacion } from "./consentimientoCaso";

const a = (accion: string) => ({ accion, profesional: "Profesional DECE", tiempo: "Enero 2027", observaciones: "" });

describe("Art. 21 del Acuerdo 00044-A: representante que no autoriza", () => {
  it("añade al plan el acta de compromiso y la verificación del informe mensual", () => {
    const r = conAccionesArt21([a("Seguimiento institucional.")], "Enero 2027 - Junio 2027", "Enero 2027");
    expect(r).toHaveLength(3);
    expect(r[1].accion).toMatch(/acta de compromiso/);
    expect(r[2].accion).toMatch(/informe mensual.*externo/);
    expect(r[2].observaciones).toMatch(/reporte de hecho de violencia.*ruta por negligencia/);
  });

  it("no repite lo que la IA ya incluyó", () => {
    const ya = [a("Suscripción del acta de compromiso."), a("Verificación mensual del acompañamiento psicológico externo.")];
    expect(conAccionesArt21(ya, "x", "y")).toEqual(ya);
  });

  it("la regla llega a los informes solo si no autoriza, sin dar nada por ocurrido", () => {
    expect(reglaNoAutorizacion({ decision: "NO_AUTORIZO", fecha: "2026-12-17" })).toContain(REGLA_IA_ART21);
    expect(reglaNoAutorizacion({ decision: "AUTORIZO", fecha: "2026-12-17" })).toBe("");
    expect(REGLA_IA_ART21).toMatch(/salvo que conste en el expediente/);
  });
});
