import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";

// Datos ficticios. Guardar un documento escaneado fallaba con
// «table case_actions has no column named axis» y no se guardaba nada.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dece-carga-"));
const INST = "inst-carga-1";
const CASO = "caso-carga-1";

let db: import("better-sqlite3").Database;
let acciones: typeof import("./actions");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", path.join(dir, "dece.db"));
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
  vi.mock("@/lib/session", () => ({
    requireRole: vi.fn().mockResolvedValue({ user: { id: "u-carga", name: "Profesional Ficticio", role: "DECE", institution_id: INST } }),
    requireInstitutionId: vi.fn().mockReturnValue(INST),
  }));
  vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
  ({ db } = await import("@/lib/db"));
  acciones = await import("./actions");
  db.prepare("INSERT INTO institutions (id, name) VALUES (?, 'Unidad Educativa Ficticia')").run(INST);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-carga','Profesional Ficticio','pf@ejemplo.test','h','DECE',?)").run(INST);
  db.prepare("INSERT INTO students (id, institution_id, full_name, course, parallel) VALUES ('s-carga', ?, 'Estudiante Ficticio', '8vo', 'A')").run(INST);
  db.prepare("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES (?, ?, 'C-1', 's-carga', 'u-carga', 'OTRO', 'd')").run(CASO, INST);
});

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

const guardar = (documentType: "ACTA_CORRESPONSABILIDAD" | "FICHA_ALERTA" | "OTRO", data: Record<string, unknown>) =>
  acciones.confirmAndSaveOcrDocumentAction({
    caseId: CASO,
    documentType,
    presentedByRole: "DOCENTE_TUTOR",
    presentedByName: "Docente Ficticio",
    filename: `escaneo-${documentType.toLowerCase()}.pdf`,
    rawBase64File: Buffer.from("%PDF-1.4 ficticio").toString("base64"),
    updateCentralStudent: false,
    data,
  });

const accion = (tipo: string) =>
  db.prepare("SELECT * FROM case_actions WHERE case_file_id = ? AND type = ?").get(CASO, tipo) as Record<string, unknown> | undefined;

describe("carga inteligente: guardar documento escaneado", () => {
  it("acta de corresponsabilidad: se guarda, queda en la bitácora con la fecha del acta y con su adjunto", async () => {
    const r = await guardar("ACTA_CORRESPONSABILIDAD", { act_date: "2026-10-14" });
    expect(r).toMatchObject({ success: true });
    const a = accion("Acta de Corresponsabilidad (Documento Físico Digitalizado)");
    expect(a?.date).toBe("2026-10-14");
    expect(String(a?.description)).toMatch(/Acta de Corresponsabilidad/);
    const adj = db.prepare("SELECT case_action_id FROM attachments WHERE case_file_id = ? AND filename LIKE 'escaneo-acta%'").get(CASO) as { case_action_id: string };
    expect(adj.case_action_id).toBe(a?.id);
  });

  it("ficha de alerta: se guarda con la fecha de entrega", async () => {
    const r = await guardar("FICHA_ALERTA", { fecha_entrega_dece: "2026-10-20" });
    expect(r).toMatchObject({ success: true });
    expect(accion("Ficha de Notificación de Alerta (Documento Físico Digitalizado)")?.date).toBe("2026-10-20");
  });

  it("otro documento: se guarda; el adjunto no toma la fecha de carga como fecha de intervención", async () => {
    const r = await guardar("OTRO", {});
    expect(r).toMatchObject({ success: true });
    expect(accion("Documento Físico Digitalizado (Adjunto)")).toBeTruthy();
    const adj = db.prepare("SELECT case_action_id FROM attachments WHERE case_file_id = ? AND filename = 'escaneo-otro.pdf'").get(CASO) as { case_action_id: string | null };
    expect(adj.case_action_id).toBeNull();
  });
});
