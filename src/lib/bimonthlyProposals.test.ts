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

describe("refinar con IA", () => {
  it("acepta la versión corta y rechaza cifras nuevas, negaciones perdidas o filas faltantes", async () => {
    const { leerRefinado } = await import("./bimonthlyProposals");
    const orig = [
      { id: "a", descripcion: "En la entrevista realizada, la representante legal manifestó y refirió que no asiste a terapia psicológica." },
      { id: "b", descripcion: "La docente indica que cumple con las tareas." },
      { id: "c", descripcion: "No recibe atención médica según refiere la madre." },
      { id: "d", descripcion: "Texto sin respuesta." },
    ];
    const r = leerRefinado(
      JSON.stringify({ filas: [
        { id: "a", descripcion: "Representante legal refiere que no asiste a terapia psicológica." },
        { id: "b", descripcion: "La docente refiere que cumple con 3 tareas." },
        { id: "c", descripcion: "Madre refiere que recibe atención médica." },
      ] }),
      orig
    );
    expect(r[0].propuesta).toBe("Representante legal refiere que no asiste a terapia psicológica.");
    expect(r[1].propuesta).toBeNull();
    expect(r[1].motivo).toMatch(/cifras/);
    expect(r[2].propuesta).toBeNull();
    expect(r[2].motivo).toMatch(/negación/);
    expect(r[3].propuesta).toBeNull();
    expect(leerRefinado("sin json", orig).every((x) => x.propuesta === null)).toBe(true);
  });
});
