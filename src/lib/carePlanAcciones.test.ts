import { describe, it, expect } from "vitest";
import { leerAccionesPlan, mesAnio, rangoMeses, textoHitos } from "./carePlanAcciones";

const OPTS = { numerosValidos: ["001-CZ3-18D01-UER-DECE-MJ-26/27"], profesionalPorDefecto: "Profesional DECE", tiempoPorDefecto: "Diciembre 2026 - Junio 2027" };

describe("Acciones del plan de atención generadas con IA", () => {
  it("meses y rangos", () => {
    expect(mesAnio("2026-11-06")).toBe("Noviembre 2026");
    expect(rangoMeses("2026-11-06", "2027-06-30")).toBe("Noviembre 2026 - Junio 2027");
    expect(rangoMeses("2026-12-01", "2026-12-20")).toBe("Diciembre 2026");
  });

  it("lee las acciones, completa columnas y quita duplicados", () => {
    const r = leerAccionesPlan(
      '```json\n{"acciones":[{"accion":"Recepción y registro de la alerta del caso","profesional":"","tiempo":"Noviembre 2026","observaciones":"Aplicación del anexo Modelo DECE."},{"accion":"Recepción y registro de la alerta del caso.","observaciones":"x"},{"accion":"","observaciones":"sin acción"},{"accion":"Seguimiento y acompañamiento psicosocial al caso.","observaciones":"Monitoreo de asistencia."}]}\n```',
      OPTS
    );
    expect(r).toEqual([
      { accion: "Recepción y registro de la alerta del caso.", profesional: "Profesional DECE", tiempo: "Noviembre 2026", observaciones: "Aplicación del anexo Modelo DECE." },
      { accion: "Seguimiento y acompañamiento psicosocial al caso.", profesional: "Profesional DECE", tiempo: "Diciembre 2026 - Junio 2027", observaciones: "Monitoreo de asistencia." },
    ]);
  });

  it("no deja números de documento que no constan en el expediente", () => {
    const [a, b] = leerAccionesPlan(
      JSON.stringify({ acciones: [
        { accion: "Derivación del caso al MSP.", observaciones: "Ficha de Derivación Nro. 001-CZ3-18D01-UER-DECE-MJ-26/27 al MSP." },
        { accion: "Socialización del caso con docentes.", observaciones: "Entrega del Informe de Caso Nro. 099-CZ3-18D01-UER-DECE-IC-26/27 a la docente tutora." },
      ] }),
      OPTS
    );
    expect(a.observaciones).toContain("001-CZ3-18D01-UER-DECE-MJ-26/27");
    expect(b.observaciones).toBe("Entrega del Informe de Caso a la docente tutora.");
  });

  it("lista de hitos ordenada por fecha", () => {
    expect(textoHitos([{ fecha: "2026-12-10", tipo: "Ficha de derivación", numero: "001" }, { fecha: "2026-11-20", tipo: "Detección del caso" }])).toBe(
      "• 2026-11-20 (Noviembre 2026) · Detección del caso\n• 2026-12-10 (Diciembre 2026) · Ficha de derivación · Nro. 001"
    );
  });
});

describe("Acciones alcanzables y dentro de las competencias del DECE", () => {
  it("quita frecuencias insostenibles y descarta lo que no compete al DECE", () => {
    const r = leerAccionesPlan(
      JSON.stringify({ acciones: [
        { accion: "Psicoterapia individual para el manejo de la tristeza.", profesional: "Profesional DECE", observaciones: "Sesiones semanales." },
        { accion: "Derivación al MSP para tratamiento psicológico.", profesional: "Profesional DECE", observaciones: "Seguimiento de certificados de asistencia." },
        { accion: "Contención emocional y orientación psicosocial.", profesional: "Profesional DECE", observaciones: "Sesiones semanales con técnicas de regulación emocional." },
        { accion: "Registro de asistencia e información de novedades al DECE.", profesional: "Docente tutor/a", observaciones: "Control diario en la planilla de asistencia." },
      ] }),
      OPTS
    );
    expect(r.map((a) => a.accion)).toEqual([
      "Derivación al MSP para tratamiento psicológico.",
      "Contención emocional y orientación psicosocial.",
      "Registro de asistencia e información de novedades al DECE.",
    ]);
    expect(r[1].observaciones).toBe("Sesiones con técnicas de regulación emocional.");
    expect(r[2].observaciones).toBe("Control en la planilla de asistencia.");
  });
});

describe("Plan sin autorización del representante", () => {
  it("quita la atención psicosocial directa y conserva registro, derivación, seguimiento y protección", () => {
    const r = leerAccionesPlan(
      JSON.stringify({ acciones: [
        { accion: "Registro de la no autorización de la atención psicosocial y su motivo." },
        { accion: "Actividades de contención emocional y fortalecimiento socioemocional." },
        { accion: "Intervención familiar y acta de compromiso con la representante legal." },
        { accion: "Orientación en proyecto de vida y orientación vocacional." },
        { accion: "Derivación a atención psicológica externa, si el representante lo acepta." },
        { accion: "Activación del protocolo y notificación a la autoridad institucional." },
        { accion: "Seguimiento institucional de asistencia y convivencia con el docente tutor." },
      ] }),
      { ...OPTS, sinAutorizacion: true }
    );
    expect(r.map((a) => a.accion)).toEqual([
      "Registro de la no autorización de la atención psicosocial y su motivo.",
      "Derivación a atención psicológica externa, si el representante lo acepta.",
      "Activación del protocolo y notificación a la autoridad institucional.",
      "Seguimiento institucional de asistencia y convivencia con el docente tutor.",
    ]);
  });

  it("con autorización no se quita nada de eso", () => {
    const r = leerAccionesPlan(JSON.stringify({ acciones: [{ accion: "Actividades de contención emocional." }] }), OPTS);
    expect(r).toHaveLength(1);
  });
});

it("las fechas ISO pasan a dd/mm/aaaa", () => {
  expect(leerAccionesPlan(JSON.stringify({ acciones: [{ accion: "Entrevista.", observaciones: "Documentada el 2026-12-22." }] }), OPTS)[0].observaciones).toBe("Documentada el 22/12/2026.");
});

it("sin autorización se conserva la contención en situación de crisis", () => {
  const r = leerAccionesPlan(
    JSON.stringify({ acciones: [
      { accion: "Contención emocional en situación de crisis, cuando se presente." },
      { accion: "Actividades de contención emocional y fortalecimiento socioemocional." },
    ] }),
    { ...OPTS, sinAutorizacion: true }
  );
  expect(r.map((a) => a.accion)).toEqual(["Contención emocional en situación de crisis, cuando se presente."]);
});

it("sin autorización no programa entrevistas ni diálogos con el estudiante, salvo riesgo", () => {
  const permitidas = [
    "Entrevista con la representante legal de la estudiante.",
    "Reunión con docentes sobre el estudiante.",
    "Diálogo con la estudiante en situación de riesgo.",
    "Entrevista al estudiante realizada antes de la negativa.",
  ];
  const r = leerAccionesPlan(
    JSON.stringify({ acciones: [
      { accion: "Entrevista semiestructurada a la estudiante." },
      { accion: "Diálogo con el estudiante para conocer su situación." },
      ...permitidas.map((accion) => ({ accion })),
    ] }),
    { ...OPTS, sinAutorizacion: true }
  );
  expect(r.map((a) => a.accion)).toEqual(permitidas);
});
