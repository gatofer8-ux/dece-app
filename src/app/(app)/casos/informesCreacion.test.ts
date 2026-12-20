import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import path from "path";

// Datos ficticios. Crear un informe bimensual fallaba con
// «Missing named parameter "school_year_text"» y el de cierre con los cuatro
// parámetros de firma; cada intento fallido consumía un número de informe.
const tmpDb = path.join(os.tmpdir(), `dece-informes-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
const INST = "inst-informes-1";
const CASO = "caso-informes-1";

let db: import("better-sqlite3").Database;
let acciones: typeof import("./actions");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
  vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
  vi.mock("@/lib/session", () => ({
    requireRole: vi.fn().mockResolvedValue({ user: { id: "u-informes", name: "Profesional Ficticio", role: "DECE", institution_id: INST } }),
    requireInstitutionId: vi.fn().mockReturnValue(INST),
  }));
  vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

  ({ db } = await import("@/lib/db"));
  acciones = await import("./actions");
  db.prepare("INSERT INTO institutions (id, name) VALUES (?, 'Unidad Educativa Ficticia')").run(INST);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-informes','Profesional Ficticio','pf@ejemplo.test','h','DECE',?)").run(INST);
  db.prepare("INSERT INTO students (id, institution_id, full_name, course) VALUES ('s-informes', ?, 'Estudiante Ficticio', '8vo')").run(INST);
  db.prepare(
    "INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES (?, ?, 'C-1', 's-informes', 'u-informes', 'VIOLENCIA_SEXUAL', 'd')"
  ).run(CASO, INST);
});

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

const emitidos = (tipo: string) =>
  (db.prepare("SELECT COUNT(*) n FROM dece_issued_reports WHERE institution_id = ? AND report_type = ?").get(INST, tipo) as { n: number }).n;

describe("creación de informes del caso", () => {
  it("informe bimensual: se guarda con su número y año lectivo", async () => {
    const fd = new FormData();
    fd.append("school_year_text", "2026-2027");
    fd.append("period_months", "Septiembre - Octubre");
    fd.append("victim_initials", "E.F.");
    const res = await acciones.createBimonthlyReport(CASO, { error: null }, fd);
    expect(res).toBeUndefined();
    const fila = db.prepare("SELECT school_year_text, report_number FROM bimonthly_reports WHERE case_file_id = ?").get(CASO) as
      | { school_year_text: string; report_number: string }
      | undefined;
    expect(fila?.school_year_text).toBe("2026-2027");
    expect(fila?.report_number).toBeTruthy();
    expect(emitidos("BIMENSUAL")).toBe(1);
  });

  it("informe de cierre: se guarda con el tipo de firma", async () => {
    const fd = new FormData();
    fd.append("school_year_text", "2026 - 2027");
    fd.append("signature_type", "FISICA");
    fd.append("physical_file_ref", "Carpeta ficticia 3");
    const res = await acciones.createCaseClosureReport(CASO, { error: null }, fd);
    expect(res).toBeUndefined();
    const fila = db.prepare("SELECT report_number, signature_type, physical_file_ref FROM case_closure_reports WHERE case_file_id = ?").get(CASO) as
      | { report_number: string; signature_type: string; physical_file_ref: string }
      | undefined;
    expect(fila).toMatchObject({ signature_type: "FISICA", physical_file_ref: "Carpeta ficticia 3" });
    expect(fila?.report_number).toBeTruthy();
    expect(emitidos("CIERRE")).toBe(1);
  });

  it("si el informe no se puede guardar, el número de informe no se consume", async () => {
    const antes = emitidos("BIMENSUAL");
    const secuencia = () => db.prepare("SELECT COALESCE(SUM(last_number), 0) n FROM dece_report_sequences WHERE institution_id = ?").get(INST) as { n: number };
    const secAntes = secuencia().n;
    db.exec("CREATE TEMP TRIGGER falla_bimensual BEFORE INSERT ON bimonthly_reports BEGIN SELECT RAISE(ABORT, 'falla simulada'); END;");
    try {
      const fd = new FormData();
      fd.append("period_months", "Septiembre - Octubre");
      const res = await acciones.createBimonthlyReport(CASO, { error: null }, fd);
      expect(res).toEqual({ error: "falla simulada" });
    } finally {
      db.exec("DROP TRIGGER falla_bimensual");
    }
    expect(emitidos("BIMENSUAL")).toBe(antes);
    expect(secuencia().n).toBe(secAntes);
  });
});
