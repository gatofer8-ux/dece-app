import { afterAll, beforeAll, expect, it, vi } from "vitest";
import os from "os";
import path from "path";

// Datos ficticios.
const tmpDb = path.join(os.tmpdir(), `dece-acercamiento-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
let db: import("better-sqlite3").Database;
let m: typeof import("./acercamientoEstudiante");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  ({ db } = await import("./db"));
  m = await import("./acercamientoEstudiante");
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

it("frena el acercamiento solo con negativa vigente y sin constancia de riesgo del día", () => {
  const HOY = "2026-12-30";
  expect(m.frenoAcercamiento("c-1", HOY)).toBeNull(); // sin consentimiento registrado
  consentir("a", "2026-12-01", "AUTORIZO");
  expect(m.frenoAcercamiento("c-1", HOY)).toBeNull();
  consentir("b", "2026-12-17", "NO_AUTORIZO");
  expect(m.frenoAcercamiento("c-1", HOY)?.fecha).toBe("2026-12-17");
  expect(m.frenoAcercamiento("c-2", HOY)).toBeNull(); // otro caso

  db.prepare("INSERT INTO case_actions (id, case_file_id, author_id, date, type, description) VALUES ('x', 'c-1', 'u-1', ?, ?, 'Riesgo ficticio')").run(HOY, m.TIPO_CONSTANCIA_RIESGO);
  expect(m.frenoAcercamiento("c-1", HOY)).toBeNull();
  expect(m.frenoAcercamiento("c-1", "2026-12-31")).not.toBeNull(); // al día siguiente vuelve a frenar
  expect(m.negativaVigente("c-1")).not.toBeNull(); // el aviso se mantiene

  consentir("d", "2026-12-31", "AUTORIZO"); // el representante cambia de decisión
  expect(m.frenoAcercamiento("c-1", "2026-12-31")).toBeNull();
});
