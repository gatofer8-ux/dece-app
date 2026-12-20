import { describe, it, expect } from "vitest";
import { generoDe, lineaGeneroEstudiante, generoEnTexto, corregirGeneroEstudiante } from "./generoEstudiante";

describe("Género del estudiante en textos de IA", () => {
  it("lee el género de la ficha", () => {
    expect(generoDe("Femenino")).toBe("F");
    expect(generoDe("masculino")).toBe("M");
    expect(generoDe("Otro")).toBeNull();
    expect(generoDe(null)).toBeNull();
  });

  it("la línea del contexto se reconoce en el prompt", () => {
    expect(lineaGeneroEstudiante("Otro")).toBe("");
    expect(generoEnTexto(`Contexto\n${lineaGeneroEstudiante("Femenino")}\nMás`)).toBe("F");
    expect(generoEnTexto(lineaGeneroEstudiante("Masculino"))).toBe("M");
    expect(generoEnTexto("sin marca")).toBeNull();
  });

  it("corrige a femenino sin tocar a otras personas", () => {
    const t = corregirGeneroEstudiante(
      "El estudiante asiste. Se conversó con el/la estudiante y del estudiante se observa avance; se citó al estudiante. Él/ella mostró interés. El/la docente tutor/a apoyará. El estudiante agresor fue derivado.",
      "F"
    );
    expect(t).toBe(
      "La estudiante asiste. Se conversó con la estudiante y de la estudiante se observa avance; se citó a la estudiante. Ella mostró interés. El/la docente tutor/a apoyará. El estudiante agresor fue derivado."
    );
  });

  it("corrige a masculino", () => {
    const t = corregirGeneroEstudiante("La estudiante refiere. Se informó a la adolescente y al representante de la estudiante. El alumno/a.", "M");
    expect(t).toBe("El estudiante refiere. Se informó al adolescente y al representante del estudiante. El alumno.");
  });

  it("no cambia nada sin género o con plurales", () => {
    expect(corregirGeneroEstudiante("el estudiante", null)).toBe("el estudiante");
    expect(corregirGeneroEstudiante("los estudiantes del curso", "F")).toBe("los estudiantes del curso");
  });
});
