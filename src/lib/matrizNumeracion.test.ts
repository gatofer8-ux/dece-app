import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";

// Datos ficticios.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dece-matriz-"));
const INST = "inst-matriz-1";
const OTRA = "inst-matriz-2";

let db: import("better-sqlite3").Database;
let m: typeof import("./matrizNumeracion");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", path.join(dir, "dece.db"));
  vi.resetModules();
  ({ db } = await import("./db"));
  m = await import("./matrizNumeracion");
  const ins = (sql: string, ...p: unknown[]) => db.prepare(sql).run(...p);
  ins("INSERT INTO institutions (id, name, report_numbering_mode, report_type_codes) VALUES (?, 'U.E. Ficticia', 'EQUIPO_TIPO', ?)", INST, JSON.stringify({ CIERRE: "IT" }));
  ins("INSERT INTO institutions (id, name) VALUES (?, 'Otra ficticia')", OTRA);
  ins("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-m1','Profesional Uno','u1@ejemplo.test','h','DECE',?)", INST);
  ins("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-m2','Profesional Dos','u2@ejemplo.test','h','DECE',?)", INST);
  ins("INSERT INTO students (id, institution_id, full_name, course, parallel) VALUES ('s-m1', ?, 'Estudiante Ficticia Uno', '8vo', 'A')", INST);
  ins("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES ('c-m1', ?, 'C-1', 's-m1', 'u-m1', 'VIOLENCIA_SEXUAL', 'd')", INST);
  ins("INSERT INTO activity_reports (id, institution_id, report_number, tema) VALUES ('ar-1', ?, '011-CZ3-18D01-UER-DECE-IA-26/27', 'Taller ficticio de autocuidado')", INST);
  const emitido = (id: string, inst: string, clave: string, n: number, num: string, tipo: string, caso: string | null, prof: string, fecha: string) =>
    ins(
      "INSERT INTO dece_issued_reports (id, institution_id, school_year_code, sequence_number, report_number, report_type, case_file_id, professional_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      id, inst, clave, n, num, tipo, caso, prof, fecha
    );
  emitido("e1", INST, "2026/2027:IT", 25, "025-CZ3-18D01-UER-DECE-IT-26/27", "SITUACIONAL", "c-m1", "u-m1", "2026-12-18 15:00:00");
  // 02:30 UTC del 20/12 = 19/12 en Ecuador.
  emitido("e2", INST, "2026/2027:IT", 26, "026-CZ3-18D01-UER-DECE-IT-26/27", "CIERRE", "c-m1", "u-m2", "2026-12-20 02:30:00");
  emitido("e3", INST, "2026/2027:IA", 11, "011-CZ3-18D01-UER-DECE-IA-26/27", "INFORME_TALLER", null, "u-m1", "2026-12-19 14:00:00");
  emitido("e4", INST, "2025/2026:IT", 90, "090-CZ3-18D01-UER-DECE-IT-25/26", "SITUACIONAL", "c-m1", "u-m1", "2026-06-01 14:00:00");
  emitido("e5", OTRA, "2026/2027:IT", 1, "001-X-IT-26/27", "SITUACIONAL", null, "u-m1", "2026-12-18 14:00:00");
});

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

describe("matriz de numeración externa", () => {
  it("configuración por institución; el enlace solo admite https", () => {
    expect(m.getMatrizConfig(INST)).toEqual({ activa: false, enlace: "" });
    m.setMatrizConfig(INST, "u-m1", { activa: true, enlace: "javascript:alert(1)" });
    expect(m.getMatrizConfig(INST)).toEqual({ activa: true, enlace: "" });
    m.setMatrizConfig(INST, "u-m1", { activa: true, enlace: "https://docs.google.com/spreadsheets/d/ficticio" });
    expect(m.getMatrizConfig(INST).enlace).toBe("https://docs.google.com/spreadsheets/d/ficticio");
    expect(m.getMatrizConfig(OTRA).activa).toBe(false);
  });

  it("lista solo los números del año y de la institución, con fecha de Ecuador, estudiante, asunto y profesional", () => {
    const filas = m.filasMatriz(INST, { anio: "2026/2027" });
    expect(filas.map((f) => f.id).sort()).toEqual(["e1", "e2", "e3"]);
    const e1 = filas.find((f) => f.id === "e1")!;
    expect(e1).toMatchObject({ sigla: "IT", fecha: "18/12/2026", nombres: "Estudiante Ficticia Uno", profesional: "Profesional Uno", esActividad: false });
    expect(e1.asunto).toBe("INFORME TÉCNICO SITUACIONAL (VIOLENCIA SEXUAL)");
    expect(filas.find((f) => f.id === "e2")!.fecha).toBe("19/12/2026");
    const taller = filas.find((f) => f.id === "e3")!;
    expect(taller).toMatchObject({ sigla: "IA", nombres: "Taller ficticio de autocuidado", esActividad: true });
  });

  it("la fila copiada va separada por tabuladores con las columnas de la matriz", () => {
    const [e1, e3] = ["e1", "e3"].map((id) => m.filasMatriz(INST, { anio: "2026/2027" }).find((f) => f.id === id)!);
    expect(m.textoFila(e1).split("\t")).toEqual([
      "025-CZ3-18D01-UER-DECE-IT-26/27",
      "18/12/2026",
      "Estudiante Ficticia Uno",
      "INFORME TÉCNICO SITUACIONAL (VIOLENCIA SEXUAL)",
      "Profesional Uno",
    ]);
    expect(m.textoFila(e3).split("\t")).toEqual(["011-CZ3-18D01-UER-DECE-IA-26/27", "19/12/2026", "Taller ficticio de autocuidado", "Profesional Uno"]);
  });

  it("pendientes del profesional; al marcarlos dejan de estar pendientes; no marca números de otra institución", () => {
    const pend = () => m.filasMatriz(INST, { anio: "2026/2027", profesionalId: "u-m1", soloPendientes: true }).map((f) => f.id).sort();
    expect(pend()).toEqual(["e1", "e3"]);
    expect(m.marcarRegistradas(INST, "u-m1", ["e1", "e5"], true)).toBe(1);
    expect(pend()).toEqual(["e3"]);
    expect(db.prepare("SELECT COUNT(*) n FROM matriz_numeracion_registros WHERE issued_report_id = 'e5'").get()).toEqual({ n: 0 });
    m.marcarRegistradas(INST, "u-m1", ["e1"], false);
    expect(pend()).toEqual(["e1", "e3"]);
  });

  it("Excel: una hoja por sigla, ordenada, con el encabezado de la matriz", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await m.generarMatrizXlsx(m.filasMatriz(INST, { anio: "2026/2027" }))) as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["IA", "IT"]);
    const it = wb.getWorksheet("IT")!;
    expect((it.getRow(1).values as unknown[]).slice(1)).toEqual(m.ENCABEZADO_GENERAL);
    expect(it.getRow(2).getCell(1).value).toBe("025-CZ3-18D01-UER-DECE-IT-26/27");
    expect(it.getRow(3).getCell(1).value).toBe("026-CZ3-18D01-UER-DECE-IT-26/27");
    expect((wb.getWorksheet("IA")!.getRow(1).values as unknown[]).slice(1)).toEqual(m.ENCABEZADO_ACTIVIDADES);
  });
});
