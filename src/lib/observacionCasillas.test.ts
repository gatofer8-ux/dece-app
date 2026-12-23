import { describe, it, expect } from "vitest";
import { leerComentarioObservacion, respuestaPorComentario, siNo } from "./ai";

describe("Ficha de observación: SÍ/NO según lo que concluye la IA", () => {
  it("lee la respuesta y el comentario del JSON", () => {
    expect(leerComentarioObservacion('{"respuesta":"NO","comentario":"Durante la observación no se evidencian conductas de agresividad."}')).toEqual({
      respuesta: "NO",
      comentario: "Durante la observación no se evidencian conductas de agresividad.",
    });
    expect(leerComentarioObservacion('```json\n{"respuesta":"Sí","comentario":"Presentó llanto contenido."}\n```')?.respuesta).toBe("SI");
  });

  it("si el modelo responde solo con texto, deduce el SÍ/NO del comentario", () => {
    expect(respuestaPorComentario("No se evidencian dificultades de relacionamiento con sus pares.")).toBe("NO");
    expect(respuestaPorComentario("El estudiante no presenta desmotivación; participa activamente.")).toBe("NO");
    expect(respuestaPorComentario("Sin evidencia de cambios bruscos de actitud.")).toBe("NO");
    expect(respuestaPorComentario("La estudiante presentó episodios de llanto contenido.")).toBe("SI");
    expect(leerComentarioObservacion("No se observa falta de adecuación al grupo.")?.respuesta).toBe("NO");
  });

  it("normaliza los SÍ/NO del análisis global", () => {
    expect(siNo("sí", "NO")).toBe("SI");
    expect(siNo("No", "SI")).toBe("NO");
    expect(siNo(false, "SI")).toBe("NO");
    expect(siNo(undefined, "SI")).toBe("SI");
  });
});
