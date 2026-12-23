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
