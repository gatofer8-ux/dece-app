import { describe, it, expect } from "vitest";
import { validarPropuestas, separarPorApartado, quitarFechasDelTexto, fechasEnTexto, instanciaLegal } from "./bimonthlyProposals";
import { filasDeProceso, PROCESOS_BIMENSUALES } from "./bimonthlyModel";

// Datos ficticios. Periodo noviembre-diciembre.
const RANGO = { desde: "2026-11-01", hasta: "2026-12-31" };
const C = [
  { ref: "case_actions:s1", fecha: "2026-12-04", fuente: "Seguimiento", texto: "Seguimiento ficticio a la estudiante." },
  { ref: "case_actions:r1", fecha: "2026-11-06", fuente: "Entrevista a representante", texto: "Entrevista ficticia." },
  { ref: "case_actions:j1", fecha: "2026-12-07", fuente: "Junta de curso", texto: "Junta ficticia." },
];
const validar = (propuestas: Record<string, unknown>[]) => validarPropuestas({ propuestas: propuestas as never, candidatos: C, rango: RANGO });

describe("Pureza de apartados del informe bimensual", () => {
  it("parte una frase mixta: lo emocional se queda y las notas pasan a lo pedagógico", () => {
    const partes = separarPorApartado("proc-2", "El estudiante refiere que tiene notas superiores a 7, recibe calificaciones sobresalientes y percibe a la institución como un lugar seguro.");
    expect(partes).toEqual([
      { procesoId: "proc-2", descripcion: "El estudiante refiere que percibe a la institución como un lugar seguro.", docente: false },
      { procesoId: "proc-7", descripcion: "El estudiante refiere que tiene notas superiores a 7 y recibe calificaciones sobresalientes.", docente: false },
    ]);
  });

  it("lo que informan docentes o la junta de curso va a lo pedagógico", () => {
    const { aceptadas } = validar([
      { proceso: "proc-2", fuentes: ["case_actions:j1"], ejecutor: "Juntas de Curso", descripcion: "El personal docente informa que el estudiante se muestra estable a nivel emocional.", tipo_hecho: "declaracion" },
    ]);
    expect(aceptadas.map((a) => a.procesoId)).toEqual(["proc-7"]);
    expect(aceptadas[0].intervencion.ejecutor).toBe("Docente");
  });

  it("rechaza lo que relata un hecho de fuera del periodo y quita las fechas del texto", () => {
    const { aceptadas, rechazadas } = validar([
      { proceso: "proc-3", fuentes: ["case_actions:r1"], ejecutor: "Representante", descripcion: "Con fecha 23/10/2026 la representante legal refiere que no asiste a terapia psicológica.", tipo_hecho: "declaracion" },
      { proceso: "proc-2", fuentes: ["case_actions:s1"], ejecutor: "DECE", descripcion: "La estudiante refiere, en seguimiento del 04/12/2026, no presentar dificultades a nivel emocional.", tipo_hecho: "declaracion" },
    ]);
    expect(rechazadas[0].motivo).toMatch(/fuera del periodo \(23\/10\/2026\)/);
    expect(aceptadas[0].intervencion.descripcion).toBe("La estudiante refiere no presentar dificultades a nivel emocional.");
  });

  it("un conversatorio con representantes no es apoyo psicológico a la familia", () => {
    const { aceptadas, rechazadas } = validar([
      { proceso: "proc-3", fuentes: ["case_actions:r1"], ejecutor: "DECE", descripcion: "Mediante conversatorio con los representantes se brindó psicoeducación sobre rutas y protocolos.", tipo_hecho: "confirmado" },
    ]);
    expect(aceptadas).toHaveLength(0);
    expect(rechazadas[0].motivo).toMatch(/grupal/);
  });

  it("médico sin atención: «NO APLICA» en personas y la fecha de lo referido", () => {
    const { aceptadas } = validar([
      { proceso: "proc-5", fuentes: ["case_actions:s1"], ejecutor: "Estudiante", descripcion: "La estudiante indica que no mantiene atención médica debido a que actualmente no es necesario.", tipo_hecho: "declaracion", estado: "ATENCION_CONFIRMADA" },
    ]);
    const i = aceptadas[0].intervencion;
    expect(i.estado).toBe("SERVICIO_NO_RECIBIDO");
    const f = filasDeProceso({ ...PROCESOS_BIMENSUALES[4], intervenciones: [i] })[0];
    expect(f.personas).toBe("NO APLICA");
    expect(f.inicio).toBe("04/12/2026");
  });

  it("acompañamiento legal: solo el nombre de la instancia, sin relato", () => {
    expect(instanciaLegal("Fiscalía\nInforma que el proceso fue archivado")).toBe("Fiscalía");
    expect(instanciaLegal("Junta Cantonal: la representante comunica…")).toBe("Junta Cantonal de Protección de Derechos");
  });

  it("apartados de la víctima: la persona acompañada es solo la estudiante", () => {
    const { aceptadas } = validar([
      { proceso: "proc-2", fuentes: ["case_actions:s1"], ejecutor: "DECE", descripcion: "La estudiante refiere al DECE que se encuentra bien.", tipo_hecho: "declaracion", beneficiarios: { otros: 1 } },
    ]);
    expect(aceptadas[0].intervencion.beneficiarios).toEqual({ estudiantes: 1 });
  });

  it("utilidades de fechas", () => {
    expect(fechasEnTexto("el 4/12/26 y el 31/02/2026")).toEqual(["2026-12-04"]);
    expect(quitarFechasDelTexto("Representante comunica que acudirá a la Junta (17/12/2026).")).toBe("Representante comunica que acudirá a la Junta.");
    expect(quitarFechasDelTexto("04/12/2026. La estudiante refiere estar bien.")).toBe("La estudiante refiere estar bien.");
  });
});

describe("Modelos para el informe bimensual", () => {
  it("descarta los pequeños y prioriza los que razonan", async () => {
    const { esModeloPequeno, ordenarPorPrecision } = await import("./ai");
    expect(esModeloPequeno("llama-3.1-8b-instant")).toBe(true);
    expect(esModeloPequeno("gemini-3.5-flash-lite")).toBe(true);
    expect(esModeloPequeno("llama-3.3-70b-versatile")).toBe(false);
    expect(esModeloPequeno("openai/gpt-oss-120b")).toBe(false);
    expect(ordenarPorPrecision(["llama-3.3-70b-versatile", "openai/gpt-oss-120b"])).toEqual(["openai/gpt-oss-120b", "llama-3.3-70b-versatile"]);
  });
});

describe("Acciones preventivas vinculadas a la violencia sexual", () => {
  it("conserva las de prevención y descarta conmemoraciones sin vínculo", async () => {
    const { vinculadaAPrevencionViolenciaSexual: v } = await import("./bimonthlyModel");
    for (const t of [
      "Taller «Relaciones sanas y señales de control en el noviazgo» dirigido a la comunidad educativa.",
      "Minuto Cívico: Día internacional de la eliminación de la violencia contra la mujer.",
      "Minuto Cívico: Día de los derechos humanos",
      "Replica del taller del programa Educando en Familia",
      'ENEIS "Difusión de manga "No eres mi propiedad"',
      'ENEIS: Difusión de información "Redes sociales con responsabilidad".',
      "Taller de Prevención de Riesgos Psicosociales, Violencia, Uso y Consumo",
      "Temática: ACOSO_CIBERACOSO",
    ])
      expect(v(t), t).toBe(true);
    for (const t of [
      "Minuto Cívico: Día internacional de las personas con discapacidad.",
      "Minuto cívico: derechos de las personas con discapacidad",
      "Campaña de reciclaje",
      "Simulacro de evacuación por sismo",
      "Feria de ciencias",
    ])
      expect(v(t), t).toBe(false);
  });

  it("la IA no puede poner en «Acciones preventivas» una actividad sin vínculo", () => {
    const C2 = [{ ref: "activities:d1", fecha: "2026-11-30", fuente: "Actividad institucional: Minuto Cívico día de las personas con discapacidad", texto: "745 estudiantes", alcance: "institucional" as const }];
    const { aceptadas, rechazadas } = validarPropuestas({
      propuestas: [{ proceso: "proc-8", fuentes: ["activities:d1"], ejecutor: "DECE", descripcion: "Minuto Cívico: Día internacional de las personas con discapacidad.", tipo_hecho: "confirmado" }] as never,
      candidatos: C2,
      rango: RANGO,
    });
    expect(aceptadas).toHaveLength(0);
    expect(rechazadas[0].motivo).toMatch(/violencia sexual/);
  });
});

describe("Representante que no autoriza la atención psicosocial", () => {
  const sinAut = (propuestas: Record<string, unknown>[]) =>
    validarPropuestas({ propuestas: propuestas as never, candidatos: C, rango: RANGO, sinAutorizacionDesde: "2026-11-20" });

  it("no registra atención psicosocial brindada por el DECE después de la negativa", () => {
    const r = sinAut([{ proceso: "proc-2", ejecutor: "DECE", descripcion: "Sesiones de contención emocional y acompañamiento psicosocial a la estudiante.", fuentes: ["case_actions:s1"], tipo_hecho: "confirmado" }]);
    expect(r.aceptadas).toHaveLength(0);
    expect(r.rechazadas[0].motivo).toMatch(/no autorizó/);
  });

  it("conserva la contención en crisis, la decisión del representante y lo previo a la negativa", () => {
    const r = sinAut([
      { proceso: "proc-2", ejecutor: "DECE", descripcion: "Contención emocional en situación de crisis en el aula.", fuentes: ["case_actions:s1"], tipo_hecho: "confirmado" },
      { proceso: "proc-3", ejecutor: "DECE", descripcion: "Representante legal refirió al DECE la decisión de no otorgar autorización para la intervención psicosocial.", fuentes: ["case_actions:j1"], tipo_hecho: "declaracion" },
      { proceso: "proc-3", ejecutor: "DECE", descripcion: "Intervención familiar con la representante.", fuentes: ["case_actions:r1"], tipo_hecho: "confirmado" },
    ]);
    expect(r.aceptadas).toHaveLength(3);
  });

  it("sin negativa registrada no cambia nada", () => {
    expect(validar([{ proceso: "proc-2", ejecutor: "DECE", descripcion: "Sesiones de contención emocional a la estudiante.", fuentes: ["case_actions:s1"], tipo_hecho: "confirmado" }]).aceptadas).toHaveLength(1);
  });
});
