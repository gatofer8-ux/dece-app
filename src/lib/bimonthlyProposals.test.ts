import { describe, it, expect } from "vitest";
import { avisoPropuestasSinIncorporar } from "./bimonthlyProposals";

describe("avisoPropuestasSinIncorporar", () => {
  it("no avisa si no hay propuestas pendientes", () => {
    expect(avisoPropuestasSinIncorporar([])).toBeNull();
  });

  it("avisa con el número de propuestas elegidas sin incorporar", () => {
    const aviso = avisoPropuestasSinIncorporar([{ elegida: true }, { elegida: true }, { elegida: false }, { elegida: true, fueraDePeriodo: true }]);
    expect(aviso).toContain("Hay 2 propuesta(s)");
    expect(aviso).toContain("Incorporar seleccionadas");
  });

  it("también frena el guardado si solo quedan propuestas sin elegir en la vista previa", () => {
    expect(avisoPropuestasSinIncorporar([{ elegida: false }])).toContain("Descartar todas");
  });
});
