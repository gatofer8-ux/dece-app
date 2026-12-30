import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import os from "os";
import path from "path";

// Datos ficticios.
const tmpDb = path.join(os.tmpdir(), `dece-externos-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
let db: import("better-sqlite3").Database;
let m: typeof import("./informesExternos");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  ({ db } = await import("./db"));
  m = await import("./informesExternos");
  db.pragma("foreign_keys = OFF");
}, 30000);
afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

const consentir = (id: string, fecha: string, decision: string) =>
  db.prepare("INSERT INTO psychosocial_consents (id, case_file_id, institution_id, consent_date, decision) VALUES (?, 'c-1', 'i-1', ?, ?)").run(id, fecha, decision);
const informar = (mes: string) =>
  db.prepare("INSERT INTO external_care_reports (id, case_file_id, institution_id, report_month, received_date) VALUES (?, 'c-1', 'i-1', ?, '2027-03-01')").run(mes, mes);

describe("Informes mensuales del acompañamiento externo", () => {
  it("exige los meses completos posteriores a la negativa, y ninguno anterior al Acuerdo", () => {
    expect(m.mesesExigibles("2026-12-17", "2026-12-30")).toEqual([]);
    expect(m.mesesExigibles("2026-12-17", "2027-01-31")).toEqual([]);
    expect(m.mesesExigibles("2026-12-17", "2027-02-01")).toEqual(["2027-01"]);
    expect(m.mesesExigibles("2025-10-01", "2026-08-10")).toEqual(["2026-06", "2026-07"]);
  });

  it("otro NO AUTORIZO no reinicia la cuenta; un AUTORIZO sí", () => {
    const d = (decision: string, fecha: string) => ({ decision, fecha });
    expect(m.inicioNegativa([d("NO_AUTORIZO", "2026-10-01"), d("NO_AUTORIZO", "2026-12-01")])).toBe("2026-10-01");
    expect(m.inicioNegativa([d("NO_AUTORIZO", "2026-10-01"), d("AUTORIZO", "2026-11-01"), d("NO_AUTORIZO", "2026-12-01")])).toBe("2026-12-01");
    expect(m.inicioNegativa([d("NO_AUTORIZO", "2026-10-01"), d("AUTORIZO", "2026-11-01")])).toBeNull();
    expect(m.inicioNegativa([])).toBeNull();
  });

  it("señala lo que falta en el caso y en la institución, y deja de hacerlo al cerrarlo o autorizar", () => {
    const HOY = "2027-03-10";
    db.prepare("INSERT INTO case_files (id, code, student_id, institution_id, risk_type, detection_date, opened_by_id, description, status) VALUES ('c-1', 'X-1', 's-1', 'i-1', 'OTRO', '2026-12-01', 'u-1', 'Ficticio', 'ABIERTO')").run();
    expect(m.estadoInformesExternos("c-1", HOY)).toBeNull();
    consentir("a", "2026-12-17", "NO_AUTORIZO");
    expect(m.estadoInformesExternos("c-1", HOY)).toMatchObject({ faltan: ["2027-01", "2027-02"], pendienteEsteMes: true, hayActa: false });
    informar("2027-01");
    informar("2027-03");
    expect(m.estadoInformesExternos("c-1", HOY)).toMatchObject({ faltan: ["2027-02"], pendienteEsteMes: false });
    expect([...m.casosConInformesFaltantes("i-1", HOY)]).toEqual([["c-1", ["2027-02"]]]);
    expect(m.casosConInformesFaltantes("i-2", HOY).size).toBe(0);
    db.prepare("UPDATE case_files SET status = 'CERRADO'").run();
    expect(m.casosConInformesFaltantes("i-1", HOY).size).toBe(0);
    db.prepare("UPDATE case_files SET status = 'ABIERTO'").run();
    consentir("b", "2027-03-05", "AUTORIZO");
    expect(m.estadoInformesExternos("c-1", HOY)).toBeNull();
    expect(m.casosConInformesFaltantes("i-1", HOY).size).toBe(0);
  });
});
