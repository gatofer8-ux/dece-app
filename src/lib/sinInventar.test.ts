import { describe, it, expect } from "vitest";
import { quitarPlazosInventados, cargosNoRegistrados, controlarInventos } from "./sinInventar";

const CTX = "Alerta del tutor el 18/11/2026; entrevista el 22/11/2026; derivación el 05/12/2026. Docente tutor y autoridad institucional informados.";

describe("Sin plazos ni cargos inventados", () => {
  it("quita los plazos con fechas que no constan y conserva las registradas", () => {
    const r = quitarPlazosInventados(
      "1. El DECE enviará a la familia un resumen de recursos externos antes del 31/12/2026, respetando su decisión.\n2. Se reforzará la prevención hasta el 15 de febrero de 2027.\n3. La derivación del 05/12/2026 queda pendiente.",
      CTX
    );
    expect(r.texto).toBe("1. El DECE enviará a la familia un resumen de recursos externos, respetando su decisión.\n2. Se reforzará la prevención.\n3. La derivación del 05/12/2026 queda pendiente.");
    expect(r.quitadas).toEqual(["31/12/2026", "15/02/2027"]);
    expect(r.sinRegistro).toEqual([]);
  });

  it("avisa las fechas no registradas que no son plazos", () => {
    expect(quitarPlazosInventados("La reunión del 10/01/2027 se realizará.", CTX).sinRegistro).toEqual(["10/01/2027"]);
  });

  it("detecta cargos que no constan en el expediente", () => {
    expect(cargosNoRegistrados("con reporte mensual al Coordinador de Convivencia y al Equipo Pedagógico; el docente tutor informa", CTX)).toEqual([
      "Coordinador de Convivencia",
      "Equipo Pedagógico",
    ]);
    expect(cargosNoRegistrados("La Inspección General registra la asistencia.", CTX + " Inspección General")).toEqual([]);
  });

  it("controlarInventos arma el aviso", () => {
    const r = controlarInventos("Informar al Coordinador de Convivencia antes del 31/12/2026.", CTX);
    expect(r.texto).toBe("Informar al Coordinador de Convivencia.");
    expect(r.aviso).toMatch(/31\/12\/2026/);
    expect(r.aviso).toMatch(/Coordinador de Convivencia/);
    expect(controlarInventos("El docente tutor dará seguimiento durante el año lectivo.", CTX).aviso).toBeUndefined();
  });
});

it("reconoce fechas del expediente escritas sin año («25/11 y 02/12/2026»)", () => {
  expect(quitarPlazosInventados("Sesiones del 25/11/2026 y del 02/12/2026.", "Sesiones el 25/11 y 02/12/2026.").sinRegistro).toEqual([]);
});

it("los controles aplican al informe de cierre y al técnico situacional", async () => {
  const { esInformeControlado } = await import("./sinInventar");
  expect(esInformeControlado("Recomendaciones del informe técnico situacional, dirigidas a autoridad institucional")).toBe(true);
  expect(esInformeControlado("Eje de Consejería en informe de cierre")).toBe(true);
  expect(esInformeControlado("Tema de la entrevista")).toBe(false);
});

it("no avisa palabras genéricas como «Equipo docente»", () => {
  expect(cargosNoRegistrados("Equipo docente (tutor y docentes de aula)", CTX)).toEqual([]);
});

describe("Hechos registrados: sin crisis inventada y fechas dd/mm/aaaa", () => {
  it("quita «en situación de crisis» de un hecho con fecha si el expediente no habla de crisis", async () => {
    const { controlarInventos } = await import("./sinInventar");
    const ctx = "• [Fecha: 2026-11-25] Contención emocional a la estudiante.";
    const r = controlarInventos("4. 2026-11-25: Se brindó contención emocional a la estudiante en situación de crisis, con apoyo inmediato.", ctx);
    expect(r.texto).toBe("4. 25/11/2026: Se brindó contención emocional a la estudiante, con apoyo inmediato.");
    expect(r.aviso).toMatch(/crisis/);
  });

  it("conserva la crisis si el expediente la registra o si es una recomendación sin fecha", async () => {
    const { controlarInventos } = await import("./sinInventar");
    expect(controlarInventos("El 25/11/2026 se brindó contención en situación de crisis.", "25/11/2026 contención en crisis").texto).toMatch(/crisis/);
    expect(controlarInventos("Brindar contención emocional en situación de crisis, cuando se presente.", "sin datos").texto).toMatch(/crisis/);
  });
});
