import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { revisarFila, leerFecha, leerEje, leerTematica, leerRespuestaActividad, actividadPorEtiquetas } from "./actividadesImportacionReglas";

// Datos ficticios.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dece-act-carga-"));
const INST = "inst-act-1";
let db: import("better-sqlite3").Database;
let m: typeof import("./actividadesImportacion");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", path.join(dir, "dece.db"));
  vi.resetModules();
  ({ db } = await import("./db"));
  m = await import("./actividadesImportacion");
  db.prepare("INSERT INTO institutions (id, name) VALUES (?, 'U.E. Ficticia')").run(INST);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-a1','Profesional Carga','c1@ejemplo.test','h','DECE',?)").run(INST);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-a2','Ana Ficticia Pérez','c2@ejemplo.test','h','DECE',?)").run(INST);
  db.prepare(
    "INSERT INTO activities (id, institution_id, title, axis, date, responsible_id) VALUES ('a-0', ?, 'Taller de autocuidado', 'PREVENCION', '2026-11-10', 'u-a1')"
  ).run(INST);
});

describe("Carga de actividades — reglas", () => {
  it("lee fechas en varios formatos y rechaza las imposibles", () => {
    expect(leerFecha("05/11/2026")).toBe("2026-11-05");
    expect(leerFecha("5-11-26")).toBe("2026-11-05");
    expect(leerFecha("2026-11-05")).toBe("2026-11-05");
    expect(leerFecha(new Date(Date.UTC(2026, 10, 5)))).toBe("2026-11-05");
    expect(leerFecha("31/02/2026")).toBe("");
    expect(leerFecha("ayer")).toBe("");
  });

  it("reconoce eje y temática aunque vengan escritos a mano", () => {
    expect(leerEje("prevencion de riesgos")).toBe("PREVENCION");
    expect(leerEje("Promoción")).toBe("PROMOCION");
    expect(leerEje("otro")).toBeNull();
    expect(leerTematica("Prevención del uso y consumo de drogas")).toBe("DROGAS");
    expect(leerTematica("")).toBe("");
    expect(leerTematica("tema inventado")).toBeNull();
  });

  it("marca errores y advertencias sin inventar datos", () => {
    const r = revisarFila({ fecha: "40/40/2026", titulo: "", eje: "x", participantes: "unos 30" }, 3, "2026-12-20");
    expect(r.errores).toHaveLength(3);
    expect(r.eje).toBe("PREVENCION");
    expect(r.participantes).toBeNull();
    expect(revisarFila({ fecha: "21/12/2026", titulo: "T" }, 2, "2026-12-20").errores[0]).toMatch(/futura/);
    const ok = revisarFila({ fecha: "10/12/2026", titulo: "Charla", eje: "Convivencia armónica", participantes: 28, responsable: "X" }, 2, "2026-12-20");
    expect(ok.errores).toEqual([]);
    expect(ok.participantes).toBe(28);
  });

  it("interpreta la respuesta de la IA y la lectura por etiquetas", () => {
    expect(leerRespuestaActividad('Aquí está: {"titulo":"Taller","participantes":20} fin')).toEqual({ titulo: "Taller", participantes: 20 });
    expect(leerRespuestaActividad("sin json")).toBeNull();
    const e = actividadPorEtiquetas("TEMA: Prevención del ciberacoso\nFecha de la actividad: 03/12/2026\nN.º de participantes: 32\nCurso: 9no B");
    expect(e.titulo).toBe("Prevención del ciberacoso");
    expect(e.fecha).toBe("03/12/2026");
    expect(e.participantes).toBe("32");
    expect(e.cursos).toBe("9no B");
  });
});

describe("Carga de actividades — plantilla y guardado", () => {
  it("la plantilla generada se puede llenar, leer y guardar; marca repetidas", async () => {
    const plantilla = await m.generarPlantillaXlsx();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(plantilla as unknown as ArrayBuffer);
    const hoja = wb.getWorksheet("Actividades")!;
    hoja.addRow(["03/12/2026", "Prevención del ciberacoso", "Prevención de riesgos", "Prevención del acoso escolar y ciberacoso", "Charla", "Estudiantes", "9no B", 32, "Profesional Externo Ficticio", "Registro de asistencia"]);
    hoja.addRow(["10/11/2026", "Taller de autocuidado", "Prevención de riesgos", "", "", "", "", 20, "", ""]);
    hoja.addRow(["", "Sin fecha", "", "", "", "", "", "", "", ""]);
    hoja.addRow(["04/12/2026", "Feria de convivencia", "Convivencia", "", "", "Comunidad", "", 100, "ana ficticia perez", ""]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const r = await m.leerPlantillaXlsx(buf);
    if ("error" in r) throw new Error(r.error);
    const filas = m.marcarDuplicadas(INST, r.filas);
    expect(filas).toHaveLength(4);
    expect(filas[0].tematica).toBe("ACOSO_CIBERACOSO");
    expect(filas[1].duplicada).toBe(true);
    expect(filas[2].errores.length).toBeGreaterThan(0);

    const g = m.guardarActividades({ institutionId: INST, userId: "u-a1", filas, origen: "EXCEL" });
    expect(g.ids).toHaveLength(2);
    expect(g.omitidas).toBe(2);
    const externa = db.prepare("SELECT * FROM activities WHERE id = ?").get(g.ids[0]) as Record<string, unknown>;
    expect(externa).toMatchObject({ responsible_id: "u-a1", responsible_name: "Profesional Externo Ficticio", import_source: "EXCEL", courses: "9no B", participants_count: 32, date: "2026-12-03" });
    // Responsable con cuenta (nombre sin tildes ni mayúsculas): queda a su nombre.
    const interna = db.prepare("SELECT responsible_id, responsible_name FROM activities WHERE id = ?").get(g.ids[1]);
    expect(interna).toEqual({ responsible_id: "u-a2", responsible_name: null });
  });

  it("detecta la misma actividad aunque el título varíe un poco", () => {
    expect(m.mismaActividad("Taller de educación socioemocional (ficticio)", "TALLER DE EDUCACION SOCIOEMOCIONAL")).toBe(true);
    expect(m.mismaActividad("Taller de autocuidado", "Taller de autocuidado 8vo A")).toBe(true);
    expect(m.mismaActividad("Charla", "Charla de drogas")).toBe(false);
    expect(m.mismaActividad("Prevención del ciberacoso", "Prevención del consumo de drogas")).toBe(false);
  });

  it("rechaza un archivo que no es la plantilla", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Hoja1").addRow(["Nombre", "Edad"]);
    const r = await m.leerPlantillaXlsx(Buffer.from(await wb.xlsx.writeBuffer()));
    expect("error" in r).toBe(true);
  });
});
