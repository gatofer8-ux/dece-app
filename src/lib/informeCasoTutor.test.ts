import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";
import JSZip from "jszip";

// Datos ficticios.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dece-infcaso-"));
const INST = "inst-ic-1";
const CASO = "caso-ic-1";

let db: import("better-sqlite3").Database;
let lib: typeof import("./informeCasoTutor");
let acciones: typeof import("@/app/(app)/casos/[id]/informe-caso/actions");

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  notFound: vi.fn(),
}));
vi.mock("@/lib/session", () => ({
  requireRole: vi.fn().mockResolvedValue({ user: { id: "u-ic", name: "Profesional Ficticia", role: "DECE", institution_id: "inst-ic-1" } }),
  requireInstitutionId: vi.fn().mockReturnValue("inst-ic-1"),
}));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const formulario = (extra: Record<string, string> = {}) => {
  const fd = new FormData();
  const base: Record<string, string> = {
    ciudad: "Ciudad Ficticia",
    fecha: "2026-12-18",
    docentesDe: "8vo “A”",
    asunto: "Vulnerabilidad",
    duracion: "Un quimestre",
    "estudiante.nombre": "Estudiante Ficticia",
    situacionActual: "Situación ficticia.\nSegunda línea.",
    recomendaciones: "Solicitar al docente tutor convocar a junta extraordinaria.",
    "firmas.analista": "Profesional Ficticia",
    "firmas.analistaCargo": "Analista DECE",
    cursoActa: "8vo, paralelo “A”, jornada matutina",
    ...extra,
  };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  return fd;
};

const crear = async (fd: FormData) => {
  try {
    await acciones.crearInformeCaso(CASO, fd);
  } catch (e) {
    const m = /^REDIRECT:(.*)$/.exec((e as Error).message);
    if (m) return m[1];
    throw e;
  }
  return "";
};

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", path.join(dir, "dece.db"));
  vi.resetModules();
  ({ db } = await import("./db"));
  lib = await import("./informeCasoTutor");
  acciones = await import("@/app/(app)/casos/[id]/informe-caso/actions");
  const ins = (sql: string, ...p: unknown[]) => db.prepare(sql).run(...p);
  ins(
    "INSERT INTO institutions (id, name, rector_title, rector_name, rector_role, dece_coordinator_name, report_numbering_mode, zone_code, district_code, acronym) VALUES (?, 'Unidad Educativa \"Ficticia\"', 'Mg.', 'Autoridad Ficticia', 'Rector', 'Coordinación Ficticia', 'EQUIPO_TIPO', 'CZ0', '00D00', 'UEF')",
    INST
  );
  ins("INSERT INTO school_years (id, institution_id, name, start_date, end_date, is_active) VALUES ('sy-ic', ?, '2026-2027', '2026-09-01', '2027-07-31', 1)", INST);
  ins("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-ic','Profesional Ficticia','pf@ejemplo.test','h','DECE',?)", INST);
  ins(
    "INSERT INTO students (id, institution_id, full_name, course, parallel, jornada, gender, birth_date, document_id, nationality, representative, rep_phone, address) VALUES ('s-ic', ?, 'Estudiante Ficticia', '8vo', 'A', 'MATUTINA', 'FEMENINO', '2013-05-04', '0000000000', 'Ecuatoriana', 'Representante Ficticio', '000', 'Dirección ficticia')",
    INST
  );
  ins("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES (?, ?, 'C-1', 's-ic', 'u-ic', 'OTRO', 'd')", CASO, INST);
});

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

describe("informe de caso al docente tutor", () => {
  it("utilidades: fecha larga, artículo, curso del acta y normalización", () => {
    expect(lib.fechaLarga("2026-12-20")).toBe("20 de diciembre de 2026");
    expect(lib.fechaLarga("x")).toBe("");
    expect(lib.articuloEstudiante("FEMENINO")).toBe("la estudiante");
    expect(lib.articuloEstudiante("MASCULINO")).toBe("el estudiante");
    expect(lib.articuloEstudiante(null)).toBe("el/la estudiante");
    expect(lib.cursoParaActa("3er BGU Ciencias", "A", "VESPERTINA")).toBe("3er BGU Ciencias, paralelo “A”, jornada vespertina");
    const n = lib.normalizarContenido({ asunto: 5, fecha: "20/12/2026", estudiante: { nombre: "  X  " }, extra: "ignorar" });
    expect(n.asunto).toBe("");
    expect(n.fecha).toBe("");
    expect(n.estudiante.nombre).toBe("X");
    expect("extra" in n).toBe(false);
  });

  it("valores iniciales desde el registro de la estudiante y la institución", () => {
    const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ?").get(CASO) as never;
    const student = db.prepare("SELECT * FROM students WHERE id = 's-ic'").get() as never;
    const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(INST) as never;
    const c = lib.contenidoInicial({ institution, caseFile, student, usuarioActualId: "u-ic", hoy: new Date("2026-12-20T15:00:00Z") });
    expect(c.fecha).toBe("2026-12-20");
    expect(c.docentesDe).toBe("8vo “A”");
    expect(c.estudiante).toMatchObject({ nombre: "Estudiante Ficticia", fechaNacimiento: "04/05/2013", nacionalidad: "Ecuatoriana", representante: "Representante Ficticio" });
    expect(c.firmas).toMatchObject({ analista: "Profesional Ficticia", coordinador: "Coordinación Ficticia", autoridad: "Mg. Autoridad Ficticia", autoridadCargo: "Rector" });
    expect(c.cursoActa).toBe("8vo, paralelo “A”, jornada matutina");
    // Sin datos inventados: lo que no consta queda vacío.
    expect(c.asunto).toBe("");
    expect(c.situacionActual).toBe("");
  });

  it("no se crea si la institución no lo activó", async () => {
    await expect(crear(formulario())).rejects.toThrow(/no está activado/);
    expect(db.prepare("SELECT COUNT(*) n FROM case_tutor_reports").get()).toEqual({ n: 0 });
  });

  it("al crearlo asigna el número con la sigla IC y lo registra para la matriz con CURSO y asunto", async () => {
    lib.setInformeCasoActivo(INST, "u-ic", true);
    const url = await crear(formulario());
    const r = db.prepare("SELECT * FROM case_tutor_reports WHERE case_file_id = ?").get(CASO) as { id: string; report_number: string; report_date: string; content_json: string };
    expect(url).toBe(`/casos/${CASO}/informe-caso/${r.id}/imprimir`);
    expect(r.report_number).toMatch(/^001-.*-IC-26\/27$/);
    expect(r.report_date).toBe("2026-12-18");
    expect(lib.leerContenido(r.content_json).situacionActual).toBe("Situación ficticia.\nSegunda línea.");

    const { filasMatriz, textoFila } = await import("./matrizNumeracion");
    const [fila] = filasMatriz(INST, { anio: "2026/2027" });
    expect(fila).toMatchObject({ sigla: "IC", esCaso: true, curso: "8vo A", nombres: "Estudiante Ficticia", asunto: "Vulnerabilidad" });
    expect(textoFila(fila).split("\t")).toEqual([r.report_number, fila.fecha, "8vo A", "Estudiante Ficticia", "Vulnerabilidad", "Profesional Ficticia"]);
  });

  it("el Word lleva el informe, las firmas y el acta de socialización", async () => {
    const { generateInformeCasoDocx } = await import("./informeCasoTutorDocx");
    const r = db.prepare("SELECT * FROM case_tutor_reports WHERE case_file_id = ?").get(CASO) as { report_number: string; content_json: string };
    const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(INST) as never;
    const buf = await generateInformeCasoDocx({
      contenido: lib.leerContenido(r.content_json),
      membrete: lib.membreteDe(institution),
      numero: r.report_number,
      articulo: "la estudiante",
    });
    const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
    const texto = xml.replace(/<[^>]+>/g, "");
    for (const s of [
      "INFORME DE CASO",
      "Ciudad Ficticia, 18 de diciembre de 2026",
      "DATOS PERSONALES DEL/LA ESTUDIANTE",
      r.report_number,
      "DESARROLLO DEL DOCUMENTO",
      "APROBACIÓN DEL DOCUMENTO",
      "Reserve la confidencialidad",
      "ACTA DE SOCIALIZACIÓN DE CASO",
      "el informe de caso de la estudiante Estudiante Ficticia fue recibido y socializado firman los docentes de 8vo, paralelo “A”, jornada matutina.",
    ]) {
      expect(texto).toContain(s);
    }
    expect(texto).not.toMatch(/undefined|null/);
    expect(xml).toContain('w:fill="BFBFBF"');
  });

  it("al editar conserva el número; al borrar el número no se reutiliza", async () => {
    const r = db.prepare("SELECT id, report_number FROM case_tutor_reports WHERE case_file_id = ?").get(CASO) as { id: string; report_number: string };
    await expect(acciones.actualizarInformeCaso(CASO, r.id, formulario({ asunto: "Vulnerabilidad (actualizado)" }))).rejects.toThrow(/REDIRECT/);
    const editado = db.prepare("SELECT report_number, content_json FROM case_tutor_reports WHERE id = ?").get(r.id) as { report_number: string; content_json: string };
    expect(editado.report_number).toBe(r.report_number);
    expect(lib.leerContenido(editado.content_json).asunto).toBe("Vulnerabilidad (actualizado)");
    await acciones.borrarInformeCaso(CASO, r.id);
    await crear(formulario());
    const nuevo = db.prepare("SELECT report_number FROM case_tutor_reports WHERE case_file_id = ?").get(CASO) as { report_number: string };
    expect(nuevo.report_number).toMatch(/^002-/);
  });
});
