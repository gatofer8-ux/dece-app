import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import path from "path";

// Datos ficticios. El informe bimensual debe usar solo los registros del periodo.
const tmpDb = path.join(os.tmpdir(), `dece-bimctx-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
const INST = "inst-bimctx";
const CASO = "caso-bimctx";

let db: import("better-sqlite3").Database;
let mod: typeof import("./bimonthlyContext");
let ctx: typeof import("./caseContext");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  ({ db } = await import("./db"));
  mod = await import("./bimonthlyContext");
  ctx = await import("./caseContext");
  db.prepare("INSERT INTO institutions (id, name) VALUES (?, 'Unidad Educativa Ficticia')").run(INST);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-bim','Profesional Ficticio','pf@ejemplo.test','h','DECE',?)").run(INST);
  db.prepare("INSERT INTO students (id, institution_id, full_name, course) VALUES ('s-bim', ?, 'Zoila Ficticia Prueba', '8vo')").run(INST);
  db.prepare(
    "INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES (?, ?, 'C-9', 's-bim', 'u-bim', 'VIOLENCIA_INTRAFAMILIAR', 'Caso ficticio')"
  ).run(CASO, INST);
  const accion = db.prepare("INSERT INTO case_actions (id, case_file_id, author_id, date, type, description, observations) VALUES (?, ?, 'u-bim', ?, ?, ?, ?)");
  accion.run("a-antes", CASO, "2026-08-31", "Entrevista individual", "ANTES DEL PERIODO", null);
  accion.run("a-dentro", CASO, "2026-09-15", "Entrevista a representante legal", "Zoila Ficticia Prueba asiste con su madre; se coordina con la Junta Cantonal.", "Se acuerda nueva cita.");
  accion.run("a-dentro-2", CASO, "2026-10-31", "Seguimiento", "ÚLTIMO DÍA DEL PERIODO", null);
  accion.run("a-despues", CASO, "2026-11-01", "Seguimiento", "DESPUÉS DEL PERIODO", null);
  db.prepare(
    "INSERT INTO referrals (id, case_file_id, created_by_id, scope, institution, reason, referral_date, destination_detail, care_type_required) VALUES ('r-bim', ?, 'u-bim', 'EXTERNA', 'SALUD_PUBLICA', 'Atención', '2026-10-02', 'Centro de Salud ficticio', 'Valoración psicológica')"
  ).run(CASO);
});

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

describe("rango del periodo bimensual", () => {
  it("convierte los meses del bimestre en fechas del año lectivo", () => {
    expect(mod.rangoDelPeriodo("Septiembre - Octubre", "2026-2027")).toEqual({ desde: "2026-09-01", hasta: "2026-10-31" });
    expect(mod.rangoDelPeriodo("Noviembre – Diciembre", "2026-2027")).toEqual({ desde: "2026-11-01", hasta: "2026-12-31" });
    expect(mod.rangoDelPeriodo("Enero - Febrero", "2026-2027")).toEqual({ desde: "2027-01-01", hasta: "2027-02-28" });
    // Régimen Costa (inicia en mayo): «Mayo - Junio» es del primer año.
    expect(mod.rangoDelPeriodo("Mayo - Junio", "2026-2027", 5)).toEqual({ desde: "2026-05-01", hasta: "2026-06-30" });
    expect(mod.rangoDelPeriodo("", "2026-2027")).toBeNull();
  });
});

describe("contexto del informe bimensual", () => {
  it("incluye solo los registros con fecha dentro del periodo, seudonimizados", () => {
    const r = mod.buildBimonthlyContext(CASO, INST, "Septiembre - Octubre", "2026-2027");
    expect(r.registros).toBe(3);
    expect(r.texto).toContain("15/09/2026");
    expect(r.texto).toContain("Junta Cantonal");
    expect(r.texto).toContain("Centro de Salud ficticio");
    expect(r.texto).toContain("ÚLTIMO DÍA DEL PERIODO");
    expect(r.texto).not.toContain("ANTES DEL PERIODO");
    expect(r.texto).not.toContain("DESPUÉS DEL PERIODO");
    expect(r.texto).not.toContain("Zoila");
  });

  it("avisa cuando no hay registros en el periodo", () => {
    const r = mod.buildBimonthlyContext(CASO, INST, "Enero - Febrero", "2026-2027");
    expect(r.registros).toBe(0);
    expect(r.texto).toContain("REGISTROS DEL PERIODO: ninguno");
  });

  it("no lee casos de otra institución", () => {
    expect(mod.buildBimonthlyContext(CASO, "otra-inst", "Septiembre - Octubre", "2026-2027")).toEqual({ texto: "", rango: null, registros: 0 });
  });
});

describe("contexto general del caso para la IA", () => {
  it("incluye el historial de seguimiento y las derivaciones (antes se omitía por una columna inexistente)", () => {
    const texto = ctx.buildCaseContext(CASO, INST);
    expect(texto).toContain("HISTORIAL DE SEGUIMIENTO DEL CASO");
    expect(texto).toContain("Se acuerda nueva cita.");
    expect(texto).toContain("DERIVACIONES DEL CASO");
  });
});

describe("elección del periodo del informe", () => {
  it("ordena los bimestres según el inicio del año lectivo y cuenta los registros de cada uno", () => {
    const r = mod.resumenPeriodosBimensuales(CASO, INST, "2026-2027");
    expect(r.map((x) => x.periodo)[0]).toBe("Septiembre - Octubre");
    expect(r.find((x) => x.periodo === "Septiembre - Octubre")?.registros).toBe(3);
    expect(r.find((x) => x.periodo === "Mayo - Junio")?.desde).toBe("2027-05-01");
    expect(mod.resumenPeriodosBimensuales(CASO, "otra-inst", "2026-2027")).toEqual([]);
  });

  it("sugiere el último bimestre ya iniciado con registros, no «Mayo - Junio» por defecto", () => {
    const r = mod.resumenPeriodosBimensuales(CASO, INST, "2026-2027");
    // Hay un registro el 01/11/2026: el último bimestre con registros es Noviembre - Diciembre.
    expect(mod.periodoSugerido(r, "2026-12-17")).toBe("Noviembre - Diciembre");
    expect(mod.periodoSugerido(r, "2026-10-20")).toBe("Septiembre - Octubre");
    // Mayo - Junio de 2027 aún no empieza: nunca se sugiere.
    expect(mod.periodoSugerido(r, "2027-01-10")).toBe("Noviembre - Diciembre");
    // Sin registros: el bimestre en curso.
    const vacio = r.map((x) => ({ ...x, registros: 0 }));
    expect(mod.periodoSugerido(vacio, "2027-01-10")).toBe("Enero - Febrero");
  });

  it("un informe nuevo empieza con la matriz sin texto de plantilla", async () => {
    const { getEmptyBimonthlyProcesses } = await import("./bimonthlyReport");
    const m = getEmptyBimonthlyProcesses();
    expect(m).toHaveLength(8);
    expect(m.every((p) => p.executed_by === "" && p.process_name.length > 0)).toBe(true);
  });
});

describe("todas las fuentes de documentos del caso", () => {
  it("consulta cada tipo de documento sin errores (ninguna fuente se omite en silencio)", async () => {
    const { logger } = await import("./logger");
    const espia = vi.spyOn(logger, "warn");
    mod.registrosDelPeriodo(CASO, { desde: "2026-09-01", hasta: "2026-10-31" });
    expect(espia.mock.calls.map((c) => String(c[1]))).toEqual([]);
    espia.mockRestore();
  });

  it("incluye documentos de otros módulos dentro del periodo (asesoría, oficios, esquelas)", () => {
    db.prepare("INSERT INTO case_advisory_logs (id, case_file_id, institution_id, professional_id, tutor_name, log_date, difficulty_detected, advice_given) VALUES ('adv-1', ?, ?, 'u-bim', 'Docente Ficticio', '2026-10-05', 'Baja atención en clase', 'ASESORIA AL TUTOR EN EL PERIODO')").run(CASO, INST);
    const r = mod.buildBimonthlyContext(CASO, INST, "Septiembre - Octubre", "2026-2027");
    expect(r.texto).toContain("ASESORIA AL TUTOR EN EL PERIODO");
    expect(r.texto).toContain("05/10/2026");
  });
});
