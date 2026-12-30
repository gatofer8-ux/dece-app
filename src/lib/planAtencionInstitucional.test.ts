import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import PizZip from "pizzip";
import type { CaseCarePlanRow, InstitutionRow, StudentRow } from "./types";

// Datos ficticios.
const tmpDb = path.join(os.tmpdir(), `dece-plan-inst-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
let db: import("better-sqlite3").Database;
let mod: typeof import("./planAtencionInstitucional");
let docx: typeof import("./planAtencionInstitucionalDocx");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  ({ db } = await import("./db"));
  mod = await import("./planAtencionInstitucional");
  docx = await import("./planAtencionInstitucionalDocx");
  db.prepare("INSERT INTO institutions (id, name) VALUES ('i-1', 'UE Ficticia'), ('i-2', 'UE Otra')").run();
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-1','Analista Inventado','ai@ejemplo.test','h','DECE','i-1')").run();
}, 30000);

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

const institution = { id: "i-1", name: 'Unidad Educativa "Ficticia"', seal_image: null } as unknown as InstitutionRow;
const student = { full_name: "Pruebas Ficticia Zoila", course: "3ro BGU", parallel: "B", education_level: "BACHILLERATO", jornada: "Matutina" } as unknown as StudentRow;
const accion = (n: number) => ({ accion: `Acción ficticia ${n} para el acompañamiento.`, profesional: "Profesional DECE", tiempo: "Noviembre 2026 - Junio 2027", observaciones: "Observación inventada con texto suficiente para varias líneas." });
const plan = (extra: object = {}) =>
  ({
    plan_date: "2026-12-11",
    jornada: null,
    tutor_name: "Lcda. Tutora Inventada",
    diagnosis_summary: "Diagnóstico ficticio & de prueba.\nSegundo párrafo.",
    intervention_types: '["INDIVIDUAL","FAMILIAR"]',
    actions: JSON.stringify([accion(1), accion(2)]),
    signatures_json: null,
    ...extra,
  }) as unknown as CaseCarePlanRow;
const professional = { name: "Analista Inventado", title_prefix: "Mg." };
const armar = (extra: object = {}) => mod.armarDatosPlan({ plan: plan(extra), student, institution, professional });

describe("plan de atención en el formato de la institución", () => {
  it("se activa solo para la institución que lo elige", () => {
    expect(mod.planAtencionInstitucionalActivo("i-1")).toBe(false);
    mod.setPlanAtencionInstitucionalActivo("i-1", "u-1", true);
    expect(mod.planAtencionInstitucionalActivo("i-1")).toBe(true);
    expect(mod.planAtencionInstitucionalActivo("i-2")).toBe(false);
    expect(mod.planAtencionInstitucionalActivo(null)).toBe(false);
    mod.setPlanAtencionInstitucionalActivo("i-1", "u-1", false);
    expect(mod.planAtencionInstitucionalActivo("i-1")).toBe(false);
  });

  it("arma los datos como los escribe el formato", () => {
    expect(armar()).toMatchObject({
      membrete: { nombre: "Unidad Educativa “Ficticia”", anioLectivo: "2026-2027" },
      curso: "3ro de Bachillerato General Unificado, paralelo “B”",
      jornada: "Matutina",
      fecha: "11/12/2026",
      tipos: ["Individual ( X )", "Familiar ( X )", "Grupal (   )"],
      profesional: "Mg. Analista Inventado",
      firma: null,
    });
  });

  it("el Word es una sola tabla con las filas y medidas del formato", async () => {
    const buf = await docx.generatePlanAtencionInstitucionalDocx(armar());
    if (process.env.MUESTRA_PLAN) fs.writeFileSync(process.env.MUESTRA_PLAN, await docx.generatePlanAtencionInstitucionalDocx(armar({ diagnosis_summary: "Diagnóstico ficticio de prueba con extensión parecida a la real. ".repeat(14), actions: JSON.stringify(Array.from({ length: 13 }, (_, i) => accion(i + 1))) })));
    const zip = new PizZip(buf);
    const xml = zip.file("word/document.xml")!.asText();
    expect(xml.match(/<w:tbl>/g)).toHaveLength(1);
    // El estándar de calidad va una vez, entre el membrete y la tabla.
    const antesDeLaTabla = xml.slice(0, xml.indexOf("<w:tbl>")).replace(/<[^>]+>/g, "");
    expect(antesDeLaTabla).toContain("E.D3.C1.DE12. Realiza la intervención de estudiantes que requieren atención psicosocial.");
    expect(xml.match(/E\.D3\.C1\.DE12/g)).toHaveLength(1);
    expect([...xml.matchAll(/<w:gridCol w:w="(\d+)"/g)].map((m) => Number(m[1]))).toEqual([2363, 1034, 709, 709, 1276, 3402]);
    const filas = [...xml.matchAll(/<w:tr>[\s\S]*?<\/w:tr>|<w:tr [\s\S]*?<\/w:tr>/g)].map((f) =>
      [...f[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => [...c[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)/g)].map((x) => x[1]).join(""))
    );
    expect(filas).toEqual([
      ["PLAN DE ATENCIÓN PSICOSOCIAL Y SEGUIMIENTO"],
      ["DATOS INFORMATIVOS GENERALES"],
      ["Nombre de estudiante a atender:", "Pruebas Ficticia Zoila"],
      ["Grado/curso: 3ro de Bachillerato General Unificado, paralelo “B”", "Jornada: Matutina"],
      ["Nombre docente tutor/a: Lcda. Tutora Inventada", "Fecha de elaboración del plan: 11/12/2026"],
      ["Resumen del diagnóstico situacional: Diagnóstico ficticio &amp; de prueba.Segundo párrafo."],
      ["Tipo o tipos de intervención psicosocial a realizar:     Individual ( X )     Familiar ( X )     Grupal (   )"],
      ["Acciones para implementar para la atención psicosocial"],
      ["Acciones para implementar", "Profesional que ejecutará la acción", "Tiempo en que se ejecutará la acción", "Observaciones"],
      ...[1, 2].map((n) => Object.values(accion(n))),
      ["Firma profesional del Departamento de Consejería Estudiantil que elabora el plan"],
      ["Nombre profesional DECE: Mg. Analista Inventado"],
      ["*La información registrada en este documento es confidencial y de uso exclusivo del DECE."],
    ]);
    const encabezado = Object.keys(zip.files).filter((n) => /word\/header\d*\.xml$/.test(n)).map((n) => zip.file(n)!.asText()).join("");
    expect(encabezado).toContain("Año Lectivo 2026-2027");
  }, 30000);

  it("incluye la firma digital registrada en el plan", async () => {
    const png = fs.readFileSync(path.join(process.cwd(), "public", "institution-logo-default.png")).toString("base64");
    const d = armar({ signatures_json: JSON.stringify([{ tipo: "digital", firma_data_url: `data:image/png;base64,${png}` }]) });
    expect(new PizZip(await docx.generatePlanAtencionInstitucionalDocx(d)).file("word/document.xml")!.asText()).toContain("<w:drawing>");
    expect(armar({ signatures_json: '[{"tipo":"fisica"}]' }).firma).toBeNull();
  }, 30000);
});
