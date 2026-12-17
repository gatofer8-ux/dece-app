import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import path from "path";
import PizZip from "pizzip";

// Datos ficticios.
const tmpDb = path.join(os.tmpdir(), `dece-seguimiento-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
const INST = "inst-seg-1";

let db: import("better-sqlite3").Database;
let mod: typeof import("./seguimientoInstitucional");
let docx: typeof import("./seguimientoInstitucionalDocx");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  ({ db } = await import("./db"));
  mod = await import("./seguimientoInstitucional");
  docx = await import("./seguimientoInstitucionalDocx");
  db.prepare(`INSERT INTO institutions (id, name) VALUES (?, 'Unidad Educativa "Ficticia"')`).run(INST);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id, job_title, phone) VALUES ('u-a','Profesional Asignado','pa@ejemplo.test','h','DECE',?,'Analista DECE','0990000000')").run(INST);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-b','Quien Descarga','qd@ejemplo.test','h','DECE',?)").run(INST);
});

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

describe("formato de la ficha de seguimiento por institución", () => {
  it("por defecto usa el de SADEX y guarda el formato institucional con su lema", () => {
    expect(mod.getSeguimientoFormat(INST)).toEqual({ modelo: "SISTEMA", lema: "" });
    mod.setSeguimientoFormat(INST, "u-a", { modelo: "INSTITUCIONAL", lema: "  Lema ficticio  " });
    expect(mod.getSeguimientoFormat(INST)).toEqual({ modelo: "INSTITUCIONAL", lema: "Lema ficticio" });
    mod.setSeguimientoFormat(INST, "u-a", { modelo: "SISTEMA", lema: "Lema ficticio" });
    expect(mod.getSeguimientoFormat(INST).modelo).toBe("SISTEMA");
  });
});

describe("tipo de intervención", () => {
  it("usa el tipo registrado y, si falta, solo palabras explícitas", () => {
    expect(mod.tipoDeIntervencion({ intervention_type: "GRUPAL", type: "Entrevista individual" }).tipo).toBe("GRUPAL");
    expect(mod.tipoDeIntervencion({ intervention_type: null, type: "Entrevista individual" }).tipo).toBe("INDIVIDUAL");
    expect(mod.tipoDeIntervencion({ intervention_type: null, type: "Entrevista a representante legal" }).tipo).toBe("FAMILIAR");
    expect(mod.tipoDeIntervencion({ intervention_type: null, type: "Intervención en crisis" }).tipo).toBe("CRISIS");
    expect(mod.tipoDeIntervencion({ intervention_type: null, type: "Derivación" })).toEqual({ tipo: "OTRA", otra: "Derivación" });
  });
});

describe("datos y Word de la ficha", () => {
  const caso = { id: "c1", assigned_to_id: "u-a", risk_type: "OTRO", risk_type_other: "Dificultad ficticia" } as never;
  const estudiante = {
    full_name: "Estudiante Ficticio",
    document_id: "0000000000",
    course: "Décimo EGB",
    parallel: "A",
    jornada: "Matutina",
    address: "Calle Ficticia",
    birth_date: "2012-02-01",
    representative: "Representante Ficticio",
    representative_document_id: null,
    rep_phone: "0990000001",
  } as never;
  const acciones = [
    { id: "a1", type: "Entrevista a representante legal", intervention_type: null, description: "Diálogo con la representante.", observations: "Sin novedad.", date: "2026-09-15" },
  ] as never;

  it("toma el profesional asignado al caso, no quien descarga", () => {
    expect(mod.profesionalDelCaso(caso, "u-b")).toEqual({ nombre: "Profesional Asignado", cargo: "Analista DECE", correo: "pa@ejemplo.test", telefono: "0990000000" });
    expect(mod.profesionalDelCaso({ ...(caso as object), assigned_to_id: null } as never, "u-b").nombre).toBe("Quien Descarga");
  });

  it("arma los datos y genera A4 vertical con la casilla marcada", async () => {
    const institucion = db.prepare("SELECT * FROM institutions WHERE id = ?").get(INST) as never;
    const datos = mod.armarDatosSeguimiento({
      institution: institucion,
      lema: "Lema ficticio",
      caseFile: caso,
      student: estudiante,
      profesional: mod.profesionalDelCaso(caso, "u-b"),
      actions: acciones,
      hoy: new Date(2026, 11, 17),
    });
    expect(datos.institucion.nombre).toBe("UNIDAD EDUCATIVA “FICTICIA”");
    expect(datos.estudiante).toMatchObject({ fechaNacimiento: "01/02/2012", edad: "14 años", dificultad: "Dificultad ficticia" });
    expect(datos.filas[0]).toMatchObject({ tipo: "FAMILIAR", fecha: "15/09/2026" });

    const zip = new PizZip(await docx.generateSeguimientoInstitucionalDocx(datos, { filasEnBlanco: 1, hoja: 1 }));
    const xml = zip.file("word/document.xml")!.asText();
    expect(xml).toMatch(/<w:pgSz w:w="11906" w:h="16838"/);
    expect(xml).toContain("SEGUIMIENTO DE LA ATENCIÓN PSICOSOCIAL");
    expect(xml).toContain("Estudiante Ficticio");
    expect(xml).toContain("Profesional Asignado");
    expect(xml).toContain("☒");
    const encabezado = Object.keys(zip.files).filter((n) => /word\/header\d*\.xml$/.test(n)).map((n) => zip.file(n)!.asText()).join("");
    expect(encabezado).toContain("UNIDAD EDUCATIVA “FICTICIA”");
    expect(encabezado).toContain("Lema ficticio");
  });
});
