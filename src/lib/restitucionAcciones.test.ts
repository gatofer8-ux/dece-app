import { describe, expect, it } from "vitest";
import { aplicarPropuesta, armarAcciones, catalogoEstrategias, edadNumero, ejecutoresPorCategoria, leerEstrategias, orientacionPorEdad } from "./restitucionAcciones";
import { ACCOMPANIMENT_ACTION_CATEGORIES, DEFAULT_ACCOMPANIMENT_ACTIONS, procesosDelPlan } from "./restitutionPlan";

const json = (e: Record<string, string[]>) => "```json\n" + JSON.stringify({ estrategias: e }) + "\n```";

describe("estrategias del plan de restitución", () => {
  it("la orientación depende de la edad", () => {
    expect(edadNumero("14 años")).toBe(14);
    expect(edadNumero("Desconoce")).toBeNull();
    expect(orientacionPorEdad(5)).toContain("juego");
    expect(orientacionPorEdad(9)).toContain("NO: proyecto de vida");
    expect(orientacionPorEdad(14)).toContain("inicio del proyecto de vida");
    expect(orientacionPorEdad(null)).toContain("no registrada");
  });

  it("limpia la lista y quita lo que no corresponde al caso, a la edad o al DECE", () => {
    const e = { PSICOLOGICO_VICTIMA: ["- psicoeducación", "Psicoterapia individual", "Derivación externa a psicoterapia", "Proyecto de vida", "Mediación con la persona agresora", "Contención emocional semanal", "Evaluación de lesiones"] };
    expect(leerEstrategias(json(e), { edades: [8] }).PSICOLOGICO_VICTIMA).toBe("- Psicoeducación.\n- Derivación externa a psicoterapia.\n- Contención emocional.");
    expect(leerEstrategias(json(e), { edades: [14] }).PSICOLOGICO_VICTIMA).toContain("Proyecto de vida");
    // Legal y médico no los redacta la IA.
    expect(leerEstrategias(json(e), { edades: [8] }).LEGAL).toContain("Notificación");
    expect(leerEstrategias(json(e), { edades: [8], instancias: ["FISCALIA"] }).LEGAL).not.toContain("Notificación");
    expect(leerEstrategias("sin json", { edades: [14] })).toEqual({});
  });

  it("todo el catálogo del formato pasa los filtros para su edad", () => {
    for (const edad of [5, 9, 14, 17, null]) {
      const cat = catalogoEstrategias(edad);
      for (const [proceso, lista] of Object.entries(cat))
        for (const x of lista) expect(leerEstrategias(json({ [proceso]: [x] }), { edades: [edad] })[proceso], `${edad} ${x}`).toBe(`- ${x}.`);
    }
  });

  it("sin autorización del representante no programa atención del DECE", () => {
    const r = leerEstrategias(
      json({ PSICOLOGICO_VICTIMA: ["Descarga emocional"], PEDAGOGICO_VICTIMA: ["Entrevistas con el estudiante", "Ajustes razonables"] }),
      { edades: [14], sinAutorizacion: true }
    );
    expect(r.PSICOLOGICO_VICTIMA).not.toContain("Descarga");
    expect(r.PSICOLOGICO_VICTIMA).toContain("riesgo o de crisis");
    expect(r.PSICOLOGICO_FAMILIA).toContain("informe mensual");
    expect(r.PEDAGOGICO_VICTIMA).toBe("- Ajustes razonables.");
  });

  it("la tabla lleva solo los procesos que quedan, y la IA no devuelve los quitados", () => {
    expect(procesosDelPlan([])).toEqual(ACCOMPANIMENT_ACTION_CATEGORIES);
    const quedan = [DEFAULT_ACCOMPANIMENT_ACTIONS[1], DEFAULT_ACCOMPANIMENT_ACTIONS[0]];
    expect(procesosDelPlan(quedan).map((c) => c.value)).toEqual(["LEGAL", "PSICOLOGICO_VICTIMA"]);
    const propuesta = DEFAULT_ACCOMPANIMENT_ACTIONS.map((a) => ({ ...a, estrategias: "- Ficticia." }));
    expect(aplicarPropuesta(quedan, propuesta)).toHaveLength(2);
  });

  it("completa los textos iniciales y conserva lo que escribió el profesional", () => {
    const ejecutores = ejecutoresPorCategoria({ instancias: ["FISCALIA"], provincia: "Provincia Ficticia", canton: "Cantón Ficticio" });
    expect(ejecutores.LEGAL).toContain("- Fiscalía Provincial de Provincia Ficticia – Cantón Ficticio\n");
    expect(ejecutores.LEGAL).toContain("Junta Cantonal de Protección de Derechos de Cantón Ficticio (en caso de ser requerido)");
    const propuesta = armarAcciones({ estrategias: { LEGAL: "- Seguimiento.", MEDICO_VICTIMA: "- Asesoramiento." }, ejecutores, numVictimas: 1, inicio: "Marzo 2026", fin: "Julio 2026" });
    const actuales = DEFAULT_ACCOMPANIMENT_ACTIONS.map((a) => (a.categoria === "LEGAL" ? { ...a, ejecutor: "Texto propio" } : a));
    const r = aplicarPropuesta(actuales, propuesta);
    expect(r[0]).toMatchObject({ ejecutor: "Texto propio", estrategias: "- Seguimiento.", fecha_inicio: "Marzo 2026", fecha_fin: "Julio 2026" });
    expect(r.find((a) => a.categoria === "MEDICO_VICTIMA")).toMatchObject({ num_personas: "1", fecha_inicio: "Marzo 2026" });
    expect(r[1]).toEqual(actuales[1]);
  });
});
