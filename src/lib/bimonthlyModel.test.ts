import { describe, it, expect } from "vitest";
import {
  leerDatosBimensuales,
  serializarDatosBimensuales,
  filasDeProceso,
  intervencionVacia,
  textoBeneficiarios,
  validarIntervencion,
  datosVacios,
  aIso,
  aDmy,
  claveDuplicado,
  DIRECTRICES_LLENADO,
  textoDirectriz,
  INTRO_ACOMPANAMIENTO_LEGAL,
  PROCESOS_BIMENSUALES,
  EJEMPLOS_REDACCION_BIMENSUAL,
  textoEjemplosRedaccion,
} from "./bimonthlyModel";
import { validarPropuestas, fechaDeDictado, leerRespuestaIA, intervencionDesdeFuente, type FuenteCandidata } from "./bimonthlyProposals";
import { parseProcessesData, getDefaultBimonthlyProcesses } from "./bimonthlyReport";

// Datos ficticios. Periodo Septiembre - Octubre 2026.
const RANGO = { desde: "2026-09-01", hasta: "2026-10-31" };
const FUENTES: FuenteCandidata[] = [
  { ref: "case_actions:a1", fecha: "2026-09-05", fuente: "Seguimiento: reunión con docente tutor", texto: "Coordinación pedagógica con el tutor." },
  { ref: "socialization_acts:s1", fecha: "2026-09-18", fuente: "Acta de socialización con docentes", texto: "Se socializan recomendaciones con Vicerrectorado." },
  { ref: "case_actions:a2", fecha: "2026-10-12", fuente: "Seguimiento", texto: "Seguimiento a los acuerdos pedagógicos con docentes." },
  { ref: "activities:t1", fecha: "2026-10-02", fuente: "Actividad institucional: Taller prevención VS", texto: "Participantes registrados: 800 estudiantes y 96 docentes", beneficiarios: { estudiantes: 800, docentes: 96 } },
  { ref: "activities:t2", fecha: "2026-10-20", fuente: "Actividad institucional: Taller EIS", texto: "35 estudiantes y 2 docentes" },
  { ref: "case_actions:viejo", fecha: "2026-08-31", fuente: "Seguimiento", texto: "Antes del periodo." },
];
const pedagogica = (ref: string, inicio: string, desc: string) => ({ proceso: "proc-7", fuentes: [ref], inicio, fin: inicio, estado: "ATENCION_CONFIRMADA", ejecutor: "DECE", descripcion: desc, tipo_hecho: "confirmado" });

describe("modelo con varias intervenciones por apartado", () => {
  it("tres intervenciones pedagógicas en fechas distintas se conservan por separado", () => {
    const { aceptadas } = validarPropuestas({
      propuestas: [
        pedagogica("case_actions:a1", "05/09/2026", "Reunión de coordinación pedagógica."),
        pedagogica("socialization_acts:s1", "18/09/2026", "Socialización de recomendaciones educativas."),
        pedagogica("case_actions:a2", "12/10/2026", "Seguimiento a los acuerdos pedagógicos."),
      ],
      candidatos: FUENTES,
      rango: RANGO,
    });
    expect(aceptadas).toHaveLength(3);
    const d = datosVacios();
    d.procesos[6].intervenciones = aceptadas.map((a) => a.intervencion);
    const filas = filasDeProceso(d.procesos[6]);
    expect(filas.map((f) => f.inicio)).toEqual(["05/09/2026", "18/09/2026", "12/10/2026"]);
    // Se guarda y se vuelve a leer sin perder intervenciones ni fechas.
    const releido = leerDatosBimensuales(serializarDatosBimensuales(d));
    expect(releido.procesos[6].intervenciones.map((i) => i.inicio)).toEqual(["05/09/2026", "18/09/2026", "12/10/2026"]);
  });

  it("dos talleres preventivos conservan sus propios beneficiarios por categoría", () => {
    const { aceptadas } = validarPropuestas({
      propuestas: [
        { proceso: "proc-8", fuentes: ["activities:t1"], inicio: "02/10/2026", ejecutor: "DECE", descripcion: "Taller de prevención de violencia sexual.", beneficiarios: { estudiantes: 800, docentes: 96 }, tipo_hecho: "confirmado" },
        { proceso: "proc-8", fuentes: ["activities:t2"], inicio: "20/10/2026", ejecutor: "DECE", descripcion: "Taller de EIS.", beneficiarios: { estudiantes: 35, docentes: 2 }, tipo_hecho: "confirmado" },
      ],
      candidatos: FUENTES,
      rango: RANGO,
    });
    expect(aceptadas.map((a) => textoBeneficiarios(a.intervencion.beneficiarios))).toEqual(["800 estudiantes; 96 docentes", "35 estudiantes; 2 docentes"]);
  });

  it("no acepta cantidades sin respaldo; en los apartados de la víctima cuenta solo a la estudiante (1)", () => {
    const { aceptadas } = validarPropuestas({
      propuestas: [{ proceso: "proc-7", fuentes: ["case_actions:a1"], descripcion: "Reunión.", beneficiarios: { estudiantes: 1, docentes: 30 }, tipo_hecho: "confirmado" }],
      candidatos: FUENTES,
      rango: RANGO,
    });
    expect(aceptadas[0].intervencion.beneficiarios).toEqual({ estudiantes: 1 });
    expect(aceptadas[0].avisos.join(" ")).toMatch(/docentes \(30\) sin respaldo/);
  });

  it("descarta lo inventado, lo planificado, lo de otro periodo y los duplicados", () => {
    const { aceptadas, rechazadas } = validarPropuestas({
      propuestas: [
        { proceso: "proc-1", fuentes: ["no:existe"], descripcion: "Denuncia en Fiscalía.", tipo_hecho: "confirmado" },
        { proceso: "proc-8", fuentes: ["activities:t1"], descripcion: "Taller futuro.", tipo_hecho: "planificado" },
        { proceso: "proc-2", fuentes: ["case_actions:viejo"], descripcion: "Atención de agosto.", tipo_hecho: "confirmado" },
        pedagogica("case_actions:a1", "05/09/2026", "Reunión."),
        pedagogica("case_actions:a1", "05/09/2026", "Reunión (repetida)."),
        { proceso: "proc-7", fuentes: ["case_actions:a2"], inicio: "05/11/2026", descripcion: "Fecha posterior.", tipo_hecho: "confirmado" },
      ],
      candidatos: FUENTES,
      rango: RANGO,
    });
    expect(aceptadas).toHaveLength(1);
    expect(rechazadas.map((r) => r.motivo).join("\n")).toMatch(/inventada[\s\S]*planificada[\s\S]*dentro del periodo[\s\S]*Duplicada[\s\S]*posterior/);
  });

  it("proceso iniciado antes del periodo: solo con actuación documentada en el bimestre", () => {
    const con = validarPropuestas({ propuestas: [{ proceso: "proc-2", fuentes: ["case_actions:a1"], inicio: "10/06/2026", fin: "En proceso", descripcion: "Acompañamiento continuo.", tipo_hecho: "confirmado" }], candidatos: FUENTES, rango: RANGO });
    expect(con.aceptadas).toHaveLength(1);
    expect(con.aceptadas[0].intervencion.estado).toBe("EN_PROCESO");
    expect(con.aceptadas[0].avisos.join(" ")).toMatch(/antes del periodo/);
    const sin = validarPropuestas({ propuestas: [{ proceso: "proc-2", fuentes: ["case_actions:viejo"], inicio: "10/06/2026", descripcion: "Sin continuidad.", tipo_hecho: "confirmado" }], candidatos: FUENTES, rango: RANGO });
    expect(sin.aceptadas).toHaveLength(0);
  });

  it("regenerar un apartado no admite propuestas de otros apartados", () => {
    const { aceptadas, rechazadas } = validarPropuestas({
      propuestas: [pedagogica("case_actions:a1", "05/09/2026", "Pedagógica."), { proceso: "proc-1", fuentes: ["case_actions:a2"], descripcion: "Legal.", tipo_hecho: "confirmado" }],
      candidatos: FUENTES,
      rango: RANGO,
      procesos: ["proc-7"],
    });
    expect(aceptadas.map((a) => a.procesoId)).toEqual(["proc-7"]);
    expect(rechazadas[0].motivo).toMatch(/no solicitado/);
  });

  it("generar dos veces con las mismas fuentes no duplica", () => {
    const primera = validarPropuestas({ propuestas: [pedagogica("case_actions:a1", "05/09/2026", "Reunión.")], candidatos: FUENTES, rango: RANGO });
    const existentes = new Set(primera.aceptadas.map((a) => claveDuplicado(a.procesoId, a.intervencion)));
    const segunda = validarPropuestas({ propuestas: [pedagogica("case_actions:a1", "05/09/2026", "Reunión.")], candidatos: FUENTES, rango: RANGO, existentes });
    expect(segunda.aceptadas).toHaveLength(0);
  });

  it("la respuesta de la IA se interpreta aunque venga con texto alrededor", () => {
    expect(leerRespuestaIA('Claro: {"intervenciones":[{"proceso":"proc-7"}]} fin')).toHaveLength(1);
    expect(leerRespuestaIA("sin json")).toEqual([]);
  });

  it("incorporar una fuente sin IA conserva su fecha y su referencia", () => {
    const p = intervencionDesdeFuente(FUENTES[3], "proc-8");
    expect(p.intervencion.inicio).toBe("02/10/2026");
    expect(p.intervencion.fuentes[0].ref).toBe("activities:t1");
    expect(textoBeneficiarios(p.intervencion.beneficiarios)).toBe("800 estudiantes; 96 docentes");
  });
});

describe("validaciones y fechas", () => {
  it("bordes del bimestre y fechas inválidas", () => {
    expect(aIso("01/09/2026")).toBe("2026-09-01");
    expect(aIso("31/02/2026")).toBeNull();
    expect(aDmy("2026-10-31")).toBe("31/10/2026");
    const fuera = intervencionVacia({ descripcion: "x", inicio: "01/11/2026", origen: "ia" });
    expect(validarIntervencion(fuera, RANGO).join(" ")).toMatch(/posterior al periodo/);
    const planificada = intervencionVacia({ descripcion: "x", inicio: "05/09/2026", tipoHecho: "planificado", estado: "FINALIZADO" });
    expect(validarIntervencion(planificada, RANGO).join(" ")).toMatch(/planificada/);
  });

  it("dictado: año deducido del periodo, varias fechas y fecha fuera del periodo", () => {
    expect(fechaDeDictado(15, 10, null, RANGO)).toMatchObject({ iso: "2026-10-15", fueraDePeriodo: false });
    expect(fechaDeDictado(15, 10, null, RANGO).aviso).toMatch(/Confírmelo/);
    expect(fechaDeDictado(3, 9, 2026, RANGO)).toMatchObject({ iso: "2026-09-03", fueraDePeriodo: false });
    expect(fechaDeDictado(20, 11, null, RANGO)).toMatchObject({ iso: null, fueraDePeriodo: true });
    expect(fechaDeDictado(20, 11, 2026, RANGO).fueraDePeriodo).toBe(true);
    // Periodo que cruza el cambio de año.
    expect(fechaDeDictado(10, 1, null, { desde: "2026-12-01", hasta: "2027-01-31" }).iso).toBe("2027-01-10");
  });
});

describe("compatibilidad y ausencia de datos de ejemplo", () => {
  it("un informe vacío no trae ningún texto de la plantilla de ejemplo", () => {
    const d = leerDatosBimensuales("");
    expect(d.procesos).toHaveLength(8);
    expect(d.procesos.every((p) => p.intervenciones.length === 0)).toBe(true);
    const json = JSON.stringify(parseProcessesData(""));
    expect(json).not.toMatch(/Junta Distrital|Viceministerio|Mi cuerpo se cuida|100 estudiantes/);
  });

  it("los informes guardados con el formato antiguo se leen como una intervención por proceso", () => {
    const d = leerDatosBimensuales(JSON.stringify(getDefaultBimonthlyProcesses()));
    expect(d.procesos[0].intervenciones).toHaveLength(1);
    expect(d.procesos[0].intervenciones[0].origen).toBe("anterior");
    expect(d.procesos[7].intervenciones[0].beneficiarios).toEqual({ estudiantes: 100 });
  });

  it("apartado sin intervenciones con estado confirmado sale como una fila con ese estado", () => {
    const d = datosVacios();
    d.procesos[5].estado = "NO_APLICA";
    d.procesos[5].nota = "Según lo referido por la representante.";
    const fila = filasDeProceso(d.procesos[5])[0];
    expect(fila.texto).toMatch(/^NO APLICA\n[\s\S]*representante/);
    expect([fila.personas, fila.inicio, fila.fin]).toEqual(["NO APLICA", "NO APLICA", "NO APLICA"]);
    // Apartado vacío y sin estado: en el informe se marca para completar, no queda en blanco.
    expect(filasDeProceso(d.procesos[4], { marcarVacios: true })[0].texto).toMatch(/^\[COMPLETAR\]/);
    expect(filasDeProceso(d.procesos[4])[0].texto).toBe("");
  });
});

describe("respuestas de la IA cortadas", () => {
  it("conserva las intervenciones completas de un JSON truncado y avisa si no hay JSON", async () => {
    const { leerRespuestaIAConEstado } = await import("./bimonthlyProposals");
    const cortado = '{"intervenciones":[{"proceso":"proc-7","descripcion":"Uno {con llaves}"},{"proceso":"proc-8","descripcion":"Dos"},{"proceso":"proc-1","descr';
    const r = leerRespuestaIAConEstado(cortado);
    expect(r.propuestas.map((p) => p.proceso)).toEqual(["proc-7", "proc-8"]);
    expect(r.interpretable).toBe(true);
    expect(leerRespuestaIAConEstado("Lo siento, no puedo.").interpretable).toBe(false);
    expect(leerRespuestaIAConEstado('```json\n{"intervenciones":[]}\n```').interpretable).toBe(true);
  });
});

describe("respaldo de cantidades", () => {
  it("solo un número unido a una categoría respalda la cantidad", async () => {
    const { cantidadesEnTexto } = await import("./bimonthlyModel");
    const c = cantidadesEnTexto("Reunión del 18/09/2025 (caso C-1) con la estudiante; taller con 35 estudiantes y 2 docentes; luego 120 estudiantes de básica superior");
    expect(Array.from(c.estudiantes || [])).toEqual([35, 120]);
    expect(Array.from(c.docentes || [])).toEqual([2]);
    const { aceptadas } = validarPropuestas({
      propuestas: [{ proceso: "proc-3", fuentes: ["case_actions:a1"], descripcion: "Entrevista.", beneficiarios: { representantes: 1 }, tipo_hecho: "confirmado" }],
      candidatos: [{ ref: "case_actions:a1", fecha: "2026-09-01", fuente: "Entrevista 1", texto: "Entrevista del 01/09/2026 a la representante" }],
      rango: RANGO,
    });
    expect(aceptadas[0].intervencion.beneficiarios).toEqual({});
    // Apartado de la víctima con servicio no recibido: sin personas (sale «NO APLICA»).
    const sin = validarPropuestas({
      propuestas: [{ proceso: "proc-5", fuentes: ["case_actions:a1"], descripcion: "La estudiante refiere que no recibe atención médica.", estado: "SERVICIO_NO_RECIBIDO", beneficiarios: { estudiantes: 1 }, tipo_hecho: "declaracion" }],
      candidatos: [{ ref: "case_actions:a1", fecha: "2026-09-01", fuente: "Entrevista 1", texto: "Entrevista del 01/09/2026 a la estudiante" }],
      rango: RANGO,
    });
    expect(sin.aceptadas[0].intervencion.beneficiarios).toEqual({});
  });
});

describe("actividades sin informe de ejecución", () => {
  it("con fecha ya cumplida se proponen como pendientes de verificación, no se omiten", () => {
    const fuente = { ref: "activities:x", fecha: "2026-10-02", fuente: "Actividad institucional", texto: "Población: 120 estudiantes. Sin informe de ejecución registrado", tipoHecho: "pendiente" as const };
    const { aceptadas } = validarPropuestas({
      propuestas: [{ proceso: "proc-8", fuentes: ["activities:x"], descripcion: "Taller programado.", estado: "FINALIZADO", tipo_hecho: "planificado", beneficiarios: { estudiantes: 120 } }],
      candidatos: [fuente],
      rango: RANGO,
    });
    expect(aceptadas).toHaveLength(1);
    expect(aceptadas[0].intervencion.estado).toBe("PENDIENTE_VERIFICACION");
    expect(aceptadas[0].avisos.join(" ")).toMatch(/No consta informe/);
  });
});

describe("texto legible de las fuentes", () => {
  it("los campos guardados como JSON no llegan crudos al informe", async () => {
    const { legible } = await import("./bimonthlyContext");
    expect(legible('[{"instancia":"Distrito ficticio","fecha":"2026-09-18"}]')).toBe("instancia: Distrito ficticio, fecha: 18/09/2026");
    expect(legible('["INDIVIDUAL","FAMILIAR"]')).toBe("INDIVIDUAL; FAMILIAR");
    expect(legible("texto normal")).toBe("texto normal");
    expect(legible("[no json")).toBe("[no json");
  });
});

describe("actividades exclusivas del curso de la estudiante (apartado 4)", () => {
  it("interpreta cursos escritos de distintas formas", async () => {
    const { leerCurso } = await import("./bimonthlyModel");
    expect(leerCurso("10.° EGB", "A")).toEqual({ grado: 10, nivel: "EGB", paralelo: "A" });
    expect(leerCurso("8vo B")).toEqual({ grado: 8, nivel: "EGB", paralelo: "B" });
    expect(leerCurso("Primero de Bachillerato C")).toEqual({ grado: 1, nivel: "BGU", paralelo: "C" });
    expect(leerCurso("Décimo año de EGB paralelo D")).toEqual({ grado: 10, nivel: "EGB", paralelo: "D" });
    expect(leerCurso("sin curso")).toBeNull();
  });

  it("solo es exclusiva si es únicamente su grado, nivel y paralelo", async () => {
    const { esCursoExclusivo } = await import("./bimonthlyModel");
    const ok = (t: string) => esCursoExclusivo(t, "9.° EGB", "A");
    expect(ok("9no A")).toBe(true);
    expect(ok("Noveno EGB paralelo A")).toBe(true);
    expect(ok("9no A, 9no B")).toBe(false);
    expect(ok("9no A y 10mo A")).toBe(false);
    expect(ok("9no B")).toBe(false);
    expect(ok("9no")).toBe(false); // todo el grado, no solo su paralelo
    expect(ok("de 8vo a 10mo")).toBe(false);
    expect(ok("Todos los cursos")).toBe(false);
    expect(ok("")).toBe(false);
    expect(esCursoExclusivo("1ro A", "1.° BGU", "A")).toBe(false); // nivel ambiguo (EGB o BGU)
    expect(esCursoExclusivo("1ro BGU A", "1.° BGU", "A")).toBe(true);
    expect(esCursoExclusivo("9no A", "9.° EGB", null)).toBe(false); // paralelo de la estudiante desconocido
  });

  it("la IA no puede poner actividades institucionales generales en el apartado 4", () => {
    const fuentes = [
      { ref: "activities:gen", fecha: "2026-10-02", fuente: "Actividad institucional", texto: "Taller para toda la institución", alcance: "institucional" as const },
      { ref: "activities:cur", fecha: "2026-10-05", fuente: "Actividad del curso de la estudiante", texto: "Taller en 9no A", alcance: "curso" as const },
    ];
    const propuestas = [
      { proceso: "proc-4", fuentes: ["activities:gen"], descripcion: "Taller general.", tipo_hecho: "confirmado" },
      { proceso: "proc-4", fuentes: ["activities:cur"], descripcion: "Taller en el curso.", tipo_hecho: "confirmado" },
    ];
    const todos = validarPropuestas({ propuestas, candidatos: fuentes, rango: RANGO });
    expect(todos.aceptadas.map((a) => a.procesoId).sort()).toEqual(["proc-4", "proc-8"]);
    expect(todos.aceptadas.find((a) => a.procesoId === "proc-8")!.avisos.join(" ")).toMatch(/trasladada/);
    const soloCuatro = validarPropuestas({ propuestas, candidatos: fuentes, rango: RANGO, procesos: ["proc-4"] });
    expect(soloCuatro.aceptadas.map((a) => a.intervencion.fuentes[0].ref)).toEqual(["activities:cur"]);
    expect(soloCuatro.rechazadas[0].motivo).toMatch(/no es exclusiva del curso/);
  });

  describe("cada actuación en su apartado según el alcance de la fuente", () => {
    const fuentes = [
      { ref: "activities:gen", fecha: "2026-10-02", fuente: "Actividad institucional", texto: "Taller para toda la institución", alcance: "institucional" as const },
      { ref: "activities:cur", fecha: "2026-10-05", fuente: "Actividad del curso de la estudiante", texto: "Taller en 9no A", alcance: "curso" as const },
      { ref: "case_actions:ind", fecha: "2026-10-07", fuente: "Seguimiento", texto: "Entrevista con la representante legal.", alcance: "individual" as const },
    ];
    const prop = (proceso: string, refs: string[]) => ({ proceso, fuentes: refs, descripcion: "Se realizó la actividad.", tipo_hecho: "confirmado" });

    it("una actividad exclusiva del curso propuesta en «Acciones preventivas» pasa al apartado 4", () => {
      const r = validarPropuestas({ propuestas: [prop("proc-8", ["activities:cur"])], candidatos: fuentes, rango: RANGO });
      expect(r.aceptadas.map((a) => a.procesoId)).toEqual(["proc-4"]);
      expect(r.aceptadas[0].avisos.join(" ")).toMatch(/trasladada.*exclusiva del curso/);
    });

    it("un taller institucional propuesto en un apartado individual pasa a «Acciones preventivas»", () => {
      const r = validarPropuestas({ propuestas: [prop("proc-2", ["activities:gen"])], candidatos: fuentes, rango: RANGO });
      expect(r.aceptadas.map((a) => a.procesoId)).toEqual(["proc-8"]);
    });

    it("un registro individual del expediente no entra en «Acciones preventivas»", () => {
      const r = validarPropuestas({ propuestas: [prop("proc-8", ["case_actions:ind"])], candidatos: fuentes, rango: RANGO });
      expect(r.aceptadas).toHaveLength(0);
      expect(r.rechazadas[0].motivo).toMatch(/Registro individual del expediente/);
    });

    it("si mezcla expediente y taller, cada apartado se queda solo con sus fuentes", () => {
      const individual = validarPropuestas({ propuestas: [prop("proc-3", ["case_actions:ind", "activities:gen"])], candidatos: fuentes, rango: RANGO });
      expect(individual.aceptadas[0].procesoId).toBe("proc-3");
      expect(individual.aceptadas[0].intervencion.fuentes.map((f) => f.ref)).toEqual(["case_actions:ind"]);
      const colectivo = validarPropuestas({ propuestas: [prop("proc-8", ["case_actions:ind", "activities:gen"])], candidatos: fuentes, rango: RANGO });
      expect(colectivo.aceptadas[0].procesoId).toBe("proc-8");
      expect(colectivo.aceptadas[0].intervencion.fuentes.map((f) => f.ref)).toEqual(["activities:gen"]);
    });

    it("al regenerar solo «Acciones preventivas» no admite actividades exclusivas del curso", () => {
      const r = validarPropuestas({ propuestas: [prop("proc-8", ["activities:cur"])], candidatos: fuentes, rango: RANGO, procesos: ["proc-8"] });
      expect(r.aceptadas).toHaveLength(0);
      expect(r.rechazadas[0].motivo).toMatch(/exclusiva del curso/);
    });

    it("avisa si se pone a mano una actividad del curso en «Acciones preventivas»", () => {
      const i = intervencionVacia({ descripcion: "Taller", inicio: "05/10/2026", fuentes: [{ ref: "activities:cur", modulo: "x", fecha: "2026-10-05", alcance: "curso" }] });
      expect(validarIntervencion(i, RANGO, "proc-8").join(" ")).toMatch(/exclusiva del curso/);
    });
  });

  it("avisa si se traslada a mano una actividad institucional al apartado 4", () => {
    const i = intervencionVacia({ descripcion: "Taller", inicio: "02/10/2026", fuentes: [{ ref: "activities:gen", modulo: "x", fecha: "2026-10-02", alcance: "institucional" }] });
    expect(validarIntervencion(i, RANGO, "proc-4").join(" ")).toMatch(/no es exclusiva del curso/);
    expect(validarIntervencion(i, RANGO, "proc-8").join(" ")).not.toMatch(/no es exclusiva/);
  });
});

// Directrices del ejemplo de llenado (E.D3.C1.DE13). Datos ficticios.
describe("llenado por actores de la comunidad educativa", () => {
  it("cada apartado tiene su directriz: actores, qué describir y qué fechas", () => {
    for (const p of PROCESOS_BIMENSUALES) {
      const d = DIRECTRICES_LLENADO[p.id];
      expect(d && d.actores && d.describir && d.fechas).toBeTruthy();
    }
    expect(textoDirectriz("proc-4")).toMatch(/MICRO/);
    expect(textoDirectriz("proc-8")).toMatch(/MACRO/);
    expect(textoDirectriz("proc-7")).toMatch(/Docente[\s\S]*Vicerrector[\s\S]*DAI[\s\S]*Representante legal/);
    expect(textoDirectriz("proc-1")).toMatch(/En proceso/);
  });

  it("una misma fuente da una intervención por actor; el mismo actor repetido es duplicado", () => {
    const actor = (ejecutor: string, desc: string) => ({ ...pedagogica("case_actions:a1", "05/09/2026", desc), ejecutor, tipo_hecho: "declaracion" });
    const { aceptadas, rechazadas } = validarPropuestas({
      propuestas: [
        pedagogica("case_actions:a1", "05/09/2026", "Se coordinó con el docente tutor el seguimiento académico."),
        actor("Docente tutor/a", "La docente tutora refiere que la estudiante cumple con sus tareas."),
        actor("Representante legal", "La representante legal refiere que acompaña las tareas en casa."),
        actor("Docente  Tutor/a", "Repetida con otro espaciado."),
      ],
      candidatos: FUENTES,
      rango: RANGO,
    });
    expect(aceptadas.map((a) => a.intervencion.ejecutor)).toEqual(["DECE", "Docente tutor/a", "Representante legal"]);
    expect(rechazadas.map((r) => r.motivo).join(" ")).toMatch(/Duplicada/);
    const d = datosVacios();
    d.procesos[6].intervenciones = aceptadas.map((a) => a.intervencion);
    expect(filasDeProceso(d.procesos[6]).map((f) => f.texto.split("\n")[0])).toEqual(["• DECE", "• Docente tutor/a", "• Representante legal"]);
  });

  it("los ejemplos de redacción cubren los actores del apartado pedagógico y solo son de estilo", () => {
    const pedagogicos = EJEMPLOS_REDACCION_BIMENSUAL.filter((e) => e.proceso === "proc-7").map((e) => e.ejecutor);
    expect(pedagogicos).toEqual(["DECE", "Docente", "Vicerrector/a", "Representante legal"]);
    expect(EJEMPLOS_REDACCION_BIMENSUAL.every((e) => PROCESOS_BIMENSUALES.some((p) => p.id === e.proceso))).toBe(true);
    expect(textoEjemplosRedaccion()).toMatch(/refiere que/);
  });

  it("el acompañamiento legal con instancias externas se abre con la frase del ejemplo", () => {
    const d = datosVacios();
    d.procesos[0].intervenciones = [
      { ...intervencionVacia(), ejecutor: "Fiscalía", descripcion: "Se mantiene la investigación previa.", inicio: "01/09/2026", fin: "En proceso" },
      { ...intervencionVacia(), ejecutor: "Junta Cantonal de Protección de Derechos", descripcion: "Se mantienen las medidas de protección.", inicio: "01/09/2026", fin: "En proceso" },
    ];
    d.procesos[0].intervenciones.push({ ...intervencionVacia(), ejecutor: "DECE", descripcion: "Se envió oficio a la Fiscalía.", inicio: "15/09/2026" });
    const filas = filasDeProceso(d.procesos[0]);
    // Como el formato: una fila con la frase, una viñeta por instancia, 1, inicio y «En proceso».
    expect(filas[0]).toMatchObject({
      texto: `${INTRO_ACOMPANAMIENTO_LEGAL}\n• Fiscalía\n• Junta Cantonal de Protección de Derechos`,
      personas: "1",
      inicio: "01/09/2026",
      fin: "En proceso",
    });
    // Lo que hace el propio DECE queda en su fila.
    expect(filas).toHaveLength(2);
    expect(filas[1].texto).toMatch(/^• DECE\nSe envió oficio/);
    d.procesos[0].intervenciones = [{ ...intervencionVacia(), ejecutor: "DECE", descripcion: "Se envió oficio a la Fiscalía." }];
    expect(filasDeProceso(d.procesos[0])[0].texto).not.toContain(INTRO_ACOMPANAMIENTO_LEGAL);
  });
});

// Agrupación por temática en «Acciones preventivas». Datos ficticios.
describe("acciones preventivas agrupadas por temática", () => {
  const TALLERES: FuenteCandidata[] = [
    { ref: "activities:curso", fecha: "2026-09-10", fuente: "Taller Relaciones sanas (2do EGB «A», curso de la estudiante)", texto: "35 estudiantes", beneficiarios: { estudiantes: 35 }, alcance: "curso" },
    { ref: "activities:otro1", fecha: "2026-09-12", fuente: "Taller Relaciones sanas (3ro EGB «B»)", texto: "40 estudiantes", beneficiarios: { estudiantes: 40 }, alcance: "institucional" },
    { ref: "activities:otro2", fecha: "2026-09-20", fuente: "Taller Relaciones sanas (4to EGB «A»)", texto: "38 estudiantes", beneficiarios: { estudiantes: 38 }, alcance: "institucional" },
  ];
  const taller = (proceso: string, fuentes: string[], estudiantes: number, inicio: string, fin: string) => ({
    proceso,
    fuentes,
    inicio,
    fin,
    estado: "FINALIZADO",
    ejecutor: "DECE",
    descripcion: "Taller «Relaciones sanas».",
    beneficiarios: { estudiantes },
    tipo_hecho: "confirmado",
  });

  it("el tema del curso va en el apartado 4 y, sumado a los demás cursos, una sola vez en el 8", () => {
    const { aceptadas, rechazadas } = validarPropuestas({
      propuestas: [
        taller("proc-4", ["activities:curso"], 35, "10/09/2026", "10/09/2026"),
        taller("proc-8", ["activities:curso", "activities:otro1", "activities:otro2"], 113, "10/09/2026", "20/09/2026"),
      ],
      candidatos: TALLERES,
      rango: RANGO,
    });
    expect(rechazadas).toEqual([]);
    expect(aceptadas.map((a) => [a.procesoId, a.intervencion.beneficiarios.estudiantes])).toEqual([
      ["proc-4", 35],
      ["proc-8", 113],
    ]);
    expect(aceptadas[1].intervencion.fin).toBe("20/09/2026");
  });

  it("no acepta un total que no sea la suma de los cursos ni una entrada del 8 solo con el curso de la estudiante", () => {
    const { aceptadas } = validarPropuestas({
      propuestas: [taller("proc-8", ["activities:curso", "activities:otro1", "activities:otro2"], 120, "10/09/2026", "20/09/2026")],
      candidatos: TALLERES,
      rango: RANGO,
    });
    expect(aceptadas[0].intervencion.beneficiarios).toEqual({});
    expect(aceptadas[0].avisos.join(" ")).toMatch(/sin respaldo/);

    const solo = validarPropuestas({ propuestas: [taller("proc-8", ["activities:curso"], 35, "10/09/2026", "10/09/2026")], candidatos: TALLERES, rango: RANGO });
    expect(solo.aceptadas.map((a) => a.procesoId)).toEqual(["proc-4"]);
  });
});

describe("la IA olvida el taller del curso en la temática agrupada", () => {
  it("se añade la actividad del curso con el mismo título, se suman sus participantes y se amplían las fechas", () => {
    const C: FuenteCandidata[] = [
      { ref: "activities:c", fecha: "2026-09-08", fuente: "Actividad del curso de la estudiante: Taller Relaciones sanas", texto: "35 estudiantes", beneficiarios: { estudiantes: 35 }, alcance: "curso" },
      { ref: "activities:o1", fecha: "2026-09-10", fuente: "Actividad institucional: Taller Relaciones sanas", texto: "40 estudiantes", beneficiarios: { estudiantes: 40 }, alcance: "institucional" },
      { ref: "activities:o2", fecha: "2026-09-15", fuente: "Actividad institucional: Taller Relaciones sanas", texto: "38 estudiantes", beneficiarios: { estudiantes: 38 }, alcance: "institucional" },
      { ref: "activities:x", fecha: "2026-09-09", fuente: "Actividad del curso de la estudiante: Otro taller", texto: "35 estudiantes", beneficiarios: { estudiantes: 35 }, alcance: "curso" },
    ];
    const { aceptadas } = validarPropuestas({
      propuestas: [{ proceso: "proc-8", fuentes: ["activities:o1", "activities:o2"], inicio: "10/09/2026", fin: "15/09/2026", ejecutor: "DECE", descripcion: "Taller «Relaciones sanas» en varios cursos de la institución.", beneficiarios: { estudiantes: 78 }, tipo_hecho: "confirmado" }],
      candidatos: C,
      rango: RANGO,
    });
    const i = aceptadas[0].intervencion;
    expect(i.fuentes.map((f) => f.ref).sort()).toEqual(["activities:c", "activities:o1", "activities:o2"]);
    expect(i.beneficiarios).toEqual({ estudiantes: 113 });
    expect([i.inicio, i.fin]).toEqual(["08/09/2026", "15/09/2026"]);
    expect(aceptadas[0].avisos.join(" ")).toMatch(/misma temática/);
  });
});

describe("fechas del acompañamiento legal", () => {
  it("inicio del año lectivo (o detección posterior) y «En proceso»; fin del año lectivo en el último bimestre", async () => {
    const { fechasAcompanamientoLegal } = await import("./bimonthlyModel");
    const sep = { desde: "2026-09-01", hasta: "2026-10-31" };
    expect(fechasAcompanamientoLegal({ inicioAnio: "2026-09-08", finAnio: "2027-06-30", rango: sep })).toEqual({ inicio: "08/09/2026", fin: "En proceso" });
    expect(fechasAcompanamientoLegal({ inicioAnio: "2026-09-08", finAnio: "2027-06-30", deteccion: "2026-10-05", rango: sep })).toEqual({ inicio: "05/10/2026", fin: "En proceso" });
    expect(fechasAcompanamientoLegal({ inicioAnio: "2026-09-08", finAnio: "2027-06-30", deteccion: "2025-03-01", rango: sep }).inicio).toBe("08/09/2026");
    const ultimo = { desde: "2027-05-01", hasta: "2027-06-30" };
    expect(fechasAcompanamientoLegal({ inicioAnio: "2026-09-08", finAnio: "2027-06-30", rango: ultimo }).fin).toBe("30/06/2027");
    expect(fechasAcompanamientoLegal({ rango: sep })).toEqual({ inicio: null, fin: "En proceso" });
  });
});

// Declaraciones de que no hay acompañamiento (datos ficticios).
describe("declaraciones de que no hay acompañamiento", () => {
  it("solo lo referido, con la fecha en que se refirió; «NO APLICA» o 1 según el estado", async () => {
    const { declaracionesDelInformeAnterior } = await import("./bimonthlyModel");
    const d = datosVacios();
    d.procesos[2].intervenciones = [
      { ...intervencionVacia(), ejecutor: "Representante legal", estado: "SERVICIO_NO_RECIBIDO", inicio: "23/10/2026", descripcion: "Representante legal refiere que no asiste a terapia psicológica." },
    ];
    d.procesos[4].intervenciones = [
      { ...intervencionVacia(), ejecutor: "Representante legal", estado: "NO_APLICA", inicio: "23/10/2026", descripcion: "Madre refiere que su hija no recibe/no requiere acompañamiento médico." },
    ];
    expect(filasDeProceso(d.procesos[2])[0]).toMatchObject({ texto: "Representante legal refiere que no asiste a terapia psicológica.", personas: "1", inicio: "23/10/2026", fin: "23/10/2026" });
    expect(filasDeProceso(d.procesos[4])[0]).toMatchObject({ texto: "Madre refiere que su hija no recibe/no requiere acompañamiento médico.", personas: "NO APLICA", inicio: "23/10/2026", fin: "23/10/2026" });

    // El informe siguiente las trae con la misma fecha; lo demás no se arrastra.
    d.procesos[6].intervenciones = [{ ...intervencionVacia(), ejecutor: "Docente tutor/a", estado: "ATENCION_CONFIRMADA", inicio: "20/10/2026", descripcion: "Refiere que cumple tareas." }];
    const sig = declaracionesDelInformeAnterior(JSON.stringify(d))!;
    expect(sig.total).toBe(2);
    expect(sig.datos.procesos[6].intervenciones).toHaveLength(0);
    const traida = sig.datos.procesos[4].intervenciones[0];
    expect([traida.origen, traida.inicio, traida.fin, traida.estado]).toEqual(["anterior", "23/10/2026", "23/10/2026", "NO_APLICA"]);
    // Y del siguiente al otro, la misma fecha.
    expect(declaracionesDelInformeAnterior(JSON.stringify(sig.datos))!.datos.procesos[2].intervenciones[0].inicio).toBe("23/10/2026");
    expect(declaracionesDelInformeAnterior(JSON.stringify(datosVacios()))).toBeNull();
  });
});

describe("personas como en el formato", () => {
  it("la estudiante sola o el/la representante solo/a se escriben «1»", async () => {
    const { personasDe } = await import("./bimonthlyModel");
    expect(personasDe("proc-2", { estudiantes: 1 })).toBe("1");
    expect(personasDe("proc-3", { representantes: 1 })).toBe("1");
    expect(personasDe("proc-8", { estudiantes: 35, docentes: 2 })).toMatch(/35 estudiantes/);
  });
});

describe("lo académico no va en los apartados psicológicos", () => {
  it("se traslada a «Acompañamiento pedagógico»; lo psicológico se queda", async () => {
    const { esAcademico } = await import("./bimonthlyProposals");
    expect(esAcademico("La docente refiere que cumple con sus tareas y mejoró sus calificaciones.")).toBe(true);
    expect(esAcademico("Refiere que asiste a terapia psicológica una vez al mes.")).toBe(false);
    const C = [{ ref: "case_actions:a1", fecha: "2026-09-10", fuente: "Entrevista", texto: "Entrevista del 10/09/2026" }];
    const { aceptadas } = validarPropuestas({
      propuestas: [
        { proceso: "proc-2", fuentes: ["case_actions:a1"], ejecutor: "Docente tutor/a", descripcion: "La docente tutora refiere que el estudiante cumple con sus tareas.", tipo_hecho: "declaracion" },
        { proceso: "proc-2", fuentes: ["case_actions:a1"], ejecutor: "Centro de Salud N.º 1", descripcion: "El estudiante refiere que asiste a terapia psicológica.", tipo_hecho: "declaracion" },
      ],
      candidatos: C,
      rango: RANGO,
    });
    expect(aceptadas.map((a) => a.procesoId).sort()).toEqual(["proc-2", "proc-7"]);
    expect(aceptadas.find((a) => a.procesoId === "proc-7")!.avisos.join(" ")).toMatch(/información académica/);
  });
});

describe("«NO APLICA» en personas y fechas", () => {
  it("se imprime en las tres columnas cuando se marca en la fila", () => {
    const p = { ...PROCESOS_BIMENSUALES[4], intervenciones: [intervencionVacia({ ejecutor: "Centro de Salud", descripcion: "No requiere atención médica.", estado: "ATENCION_CONFIRMADA", personasNoAplica: true, inicio: "no aplica", fin: "NO APLICA" })] };
    const leida = leerDatosBimensuales(serializarDatosBimensuales({ ...datosVacios(), procesos: datosVacios().procesos.map((x) => (x.id === p.id ? p : x)) }));
    const i = leida.procesos.find((x) => x.id === p.id)!.intervenciones[0];
    expect(i.personasNoAplica).toBe(true);
    expect(i.inicio).toBe("NO APLICA");
    const f = filasDeProceso(leida.procesos.find((x) => x.id === p.id)!)[0];
    expect([f.personas, f.inicio, f.fin]).toEqual(["NO APLICA", "NO APLICA", "NO APLICA"]);
    expect(validarIntervencion(i, null, p.id).join(" ")).not.toMatch(/no es válida/);
  });
  it("en una declaración, la fecha de fin «NO APLICA» se respeta", () => {
    const p = { ...PROCESOS_BIMENSUALES[5], intervenciones: [intervencionVacia({ descripcion: "Representante legal refiere que no requiere atención.", estado: "NO_APLICA", inicio: "23/10/2026", fin: "NO APLICA" })] };
    const f = filasDeProceso(p)[0];
    expect([f.personas, f.inicio, f.fin]).toEqual(["NO APLICA", "23/10/2026", "NO APLICA"]);
  });
});

describe("fila solo con «NO APLICA»", () => {
  it("se imprime aunque no tenga texto", () => {
    const p = { ...PROCESOS_BIMENSUALES[4], intervenciones: [intervencionVacia({ personasNoAplica: true, inicio: "NO APLICA", fin: "NO APLICA" })] };
    const f = filasDeProceso(p);
    expect(f).toHaveLength(1);
    expect([f[0].texto, f[0].personas, f[0].inicio, f[0].fin]).toEqual(["NO APLICA", "NO APLICA", "NO APLICA", "NO APLICA"]);
  });
});

describe("«Acciones preventivas» en un solo recuadro", () => {
  const prev = PROCESOS_BIMENSUALES.find((p) => p.id === "proc-8")!;
  it("una fila: «• DECE», una línea por acción, personas una vez y una fecha por acción", () => {
    const p = {
      ...prev,
      intervenciones: [
        intervencionVacia({ ejecutor: "DECE", descripcion: "Minuto Cívico: Día internacional de la no Violencia", beneficiarios: { estudiantes: 800, docentes: 96 }, inicio: "05/10/2026", fin: "05/10/2026" }),
        intervencionVacia({ ejecutor: "DECE", descripcion: "Minuto Cívico Día de la Salud mental", beneficiarios: { estudiantes: 800, docentes: 96 }, inicio: "12/10/2026", fin: "12/10/2026" }),
      ],
    };
    const f = filasDeProceso(p);
    expect(f).toHaveLength(1);
    expect(f[0].texto).toBe("• DECE\n- Minuto Cívico: Día internacional de la no Violencia\n- Minuto Cívico Día de la Salud mental");
    expect(f[0].personas).toBe("800 estudiantes\n96 docentes");
    expect(f[0].inicio).toBe("05/10/2026\n12/10/2026");
    expect(f[0].fin).toBe("05/10/2026\n12/10/2026");
  });
  it("si las personas difieren, una línea por acción", () => {
    const p = {
      ...prev,
      intervenciones: [
        intervencionVacia({ ejecutor: "DECE", descripcion: "Taller A", beneficiarios: { estudiantes: 35 }, inicio: "05/10/2026", fin: "05/10/2026" }),
        intervencionVacia({ ejecutor: "DECE", descripcion: "Taller B", beneficiarios: { estudiantes: 70 }, inicio: "12/10/2026", fin: "12/10/2026" }),
      ],
    };
    expect(filasDeProceso(p)[0].personas).toBe("35 estudiantes\n70 estudiantes");
  });
});

describe("acciones preventivas de otro informe del periodo", () => {
  it("copia solo lo del formato, sin fuentes ni observaciones", async () => {
    const { preventivasCopiables } = await import("./bimonthlyModel");
    const d = datosVacios();
    d.procesos.find((p) => p.id === "proc-8")!.intervenciones = [
      intervencionVacia({ ejecutor: "DECE", descripcion: "Minuto Cívico", beneficiarios: { estudiantes: 800, docentes: 96 }, inicio: "05/10/2026", fin: "05/10/2026", observaciones: "nota interna", fuentes: [{ ref: "case_actions:x", modulo: "Expediente", fecha: "2026-10-05" }] }),
    ];
    const c = preventivasCopiables(serializarDatosBimensuales(d));
    expect(c).toHaveLength(1);
    expect(c[0].descripcion).toBe("Minuto Cívico");
    expect(c[0].beneficiarios).toEqual({ estudiantes: 800, docentes: 96 });
    expect(c[0].fuentes).toEqual([]);
    expect(c[0].observaciones).toBe("");
    expect(preventivasCopiables(null)).toEqual([]);
  });
});
