import { describe, expect, it } from "vitest";
import { MAX_ANSWER, mergeAnswers, parseDistribution, splitNarrative } from "./entrevistaPreguntas";

const oracion = (n: number) => `Refiere que el día ${n} conversó con su tutor sobre lo ocurrido en el aula.`;

describe("relato largo repartido por partes", () => {
  it("un relato corto va en una sola parte, sin cambios", () => {
    expect(splitNarrative("  Hola, este es un relato corto.  ")).toEqual(["Hola, este es un relato corto."]);
    expect(splitNarrative("   ")).toEqual([]);
  });

  it("un relato de más de 8000 caracteres se divide sin perder texto ni cortar oraciones", () => {
    const parrafos = Array.from({ length: 30 }, (_, p) => Array.from({ length: 6 }, (_, i) => oracion(p * 6 + i)).join(" "));
    const relato = parrafos.join("\n\n");
    expect(relato.length).toBeGreaterThan(8000);

    const partes = splitNarrative(relato, 3000);
    expect(partes.length).toBeGreaterThan(1);
    for (const parte of partes) {
      expect(parte.length).toBeLessThanOrEqual(3000);
      expect(parte.trim().endsWith(".")).toBe(true);
    }
    expect(partes.join("\n\n")).toBe(relato);
  });

  it("un párrafo enorme sin saltos se corta por oraciones y, si hace falta, por palabras", () => {
    const sinPuntos = "palabra ".repeat(2000).trim();
    const partes = splitNarrative(sinPuntos, 1000);
    expect(partes.every((p) => p.length <= 1000)).toBe(true);
    expect(partes.join(" ")).toBe(sinPuntos);
  });

  it("junta las respuestas de cada parte en orden y respeta el máximo por respuesta", () => {
    expect(mergeAnswers([{ a1: "Primero.", b1: "" }, { a1: "Después.", c1: "Otro tema." }])).toEqual({
      a1: "Primero.\nDespués.",
      c1: "Otro tema.",
    });
    const largo = "x".repeat(MAX_ANSWER);
    expect(mergeAnswers([{ a1: largo }, { a1: largo }]).a1.length).toBe(MAX_ANSWER);
  });

  it("acepta respuestas de la IA de más de 2000 caracteres", () => {
    const larga = "Refiere que ".concat("a".repeat(4000), ".");
    expect(parseDistribution(JSON.stringify({ a1: larga }), ["a1"]).a1).toBe(larga);
  });
});
