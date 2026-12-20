import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";

// Datos ficticios y anonimizados. Periodo: Septiembre - Octubre 2026 (Sierra).
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dece-bimevid-"));
const tmpDb = path.join(dir, "dece.db");
const INST = "inst-ev";
const OTRA = "inst-otra";
const CASO = "caso-vs";
const CASO2 = "caso-otro-mismo-est";
const AJENO = "caso-ajeno";

let db: import("better-sqlite3").Database;
let ev: typeof import("./bimonthlyEvidence");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  ({ db } = await import("./db"));
  ev = await import("./bimonthlyEvidence");
  db.prepare("INSERT INTO institutions (id, name) VALUES (?, 'UE Ficticia'), (?, 'UE Otra')").run(INST, OTRA);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-ev','Prof Ficticio','p@ej.test','h','DECE',?)").run(INST);
  db.prepare("INSERT INTO students (id, institution_id, full_name, course) VALUES ('s-ev', ?, 'Estudiante Ficticia Uno', '9no'), ('s-aj', ?, 'Estudiante Ficticio Dos', '9no')").run(INST, INST);
  const caso = db.prepare("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES (?, ?, ?, ?, 'u-ev', ?, 'Caso ficticio')");
  caso.run(CASO, INST, "C-VS", "s-ev", "VIOLENCIA_SEXUAL");
  caso.run(CASO2, INST, "C-OTRO", "s-ev", "CONFLICTO_FAMILIAR");
  caso.run(AJENO, INST, "C-AJ", "s-aj", "VIOLENCIA_SEXUAL");
  const accion = db.prepare("INSERT INTO case_actions (id, case_file_id, author_id, date, type, description) VALUES (?, ?, 'u-ev', ?, 'Seguimiento', ?)");
  accion.run("a-ped-1", CASO, "2026-09-05", "Reunión de coordinación pedagógica con el tutor");
  accion.run("a-ped-2", CASO, "2026-10-12", "Seguimiento a los acuerdos pedagógicos");
  accion.run("a-fuera", CASO, "2026-08-31", "FUERA DEL PERIODO");
  accion.run("a-ambigua", CASO, "15/10/2026", "FECHA EN OTRO FORMATO");
  accion.run("a-otro-exp", CASO2, "2026-09-20", "OTRO EXPEDIENTE DEL MISMO ESTUDIANTE");
  accion.run("a-ajena", AJENO, "2026-09-20", "OTRO ESTUDIANTE");
  const act = db.prepare("INSERT INTO activities (id, institution_id, title, axis, date, responsible_id, participants_count, target_audience) VALUES (?, ?, ?, 'PREVENCION', ?, 'u-ev', ?, ?)");
  act.run("t-1", INST, "Taller de prevención de violencia sexual", "2026-10-02", 800, "800 estudiantes y 96 docentes");
  act.run("t-2", INST, "Taller de EIS", "2026-10-20", 37, "35 estudiantes y 2 docentes");
  act.run("t-otra", OTRA, "ACTIVIDAD DE OTRA INSTITUCION", "2026-10-05", 50, "50 estudiantes");
  // Adjunto cargado en noviembre pero vinculado a una actuación de octubre: vale la fecha de la actuación.
  const { Document, Packer, Paragraph } = await import("docx");
  const buf = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph("Certificado de atención psicológica externa del 12/10/2026.")] }] }));
  fs.mkdirSync(path.join(dir, "uploads", CASO), { recursive: true });
  fs.writeFileSync(path.join(dir, "uploads", CASO, "cert.docx"), buf);
  const adj = db.prepare("INSERT INTO attachments (id, case_file_id, case_action_id, filename, path, mime_type, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
  adj.run("adj-ok", CASO, "a-ped-2", "cert.docx", `${CASO}/cert.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "2026-11-15 10:00:00");
  adj.run("adj-ilegible", CASO, "a-ped-1", "escaneo.pdf", `${CASO}/no-existe.pdf`, "application/pdf", "2026-11-15 10:00:00");
  adj.run("adj-suelto", CASO, null, "suelto.docx", `${CASO}/cert.docx`, "application/pdf", "2026-10-01 10:00:00");
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  try {
    db?.close();
  } catch {}
});

describe("evidencias del periodo para el informe bimensual", () => {
  it("el módulo es exclusivo de casos VS y de la propia institución", () => {
    expect(ev.esCasoVS(CASO, INST)).toBe(true);
    expect(ev.esCasoVS(CASO2, INST)).toBe(false);
    expect(ev.esCasoVS(CASO, OTRA)).toBe(false);
  });

  it("recupera el expediente y las actividades institucionales del periodo, sin mezclar", async () => {
    const a = await ev.analizarPeriodoBimensual(CASO, INST, "Septiembre - Octubre", "2026-2027");
    expect(a.rango).toEqual({ desde: "2026-09-01", hasta: "2026-10-31" });
    const refs = a.candidatos.map((c) => c.ref);
    expect(refs).toEqual(expect.arrayContaining(["case_actions:a-ped-1", "case_actions:a-ped-2", "activities:t-1", "activities:t-2", "attachments:adj-ok"]));
    const todo = JSON.stringify(a.candidatos);
    expect(todo).not.toMatch(/FUERA DEL PERIODO|OTRO EXPEDIENTE|OTRO ESTUDIANTE|OTRA INSTITUCION/);
    // Actividades colectivas: alcance institucional y beneficiarios por categoría, sin vincular a la estudiante.
    const t1 = a.candidatos.find((c) => c.ref === "activities:t-1")!;
    expect(t1.alcance).toBe("institucional");
    expect(t1.beneficiarios).toEqual({ estudiantes: 800, docentes: 96 });
    expect(a.candidatos.find((c) => c.ref === "activities:t-2")!.beneficiarios).toEqual({ estudiantes: 35, docentes: 2 });
    // Adjunto: texto extraído del Word y fecha de la actuación (octubre), no de la carga (noviembre).
    const adj = a.candidatos.find((c) => c.ref === "attachments:adj-ok")!;
    expect(adj.fecha).toBe("2026-10-12");
    expect(adj.texto).toMatch(/Certificado de atención psicológica externa/);
  });

  it("cuenta y muestra lo descartado: fuera del periodo, fechas ambiguas y documentos ilegibles", async () => {
    const a = await ev.analizarPeriodoBimensual(CASO, INST, "Septiembre - Octubre", "2026-2027");
    expect(a.fueraDePeriodo).toBeGreaterThanOrEqual(1);
    expect(a.fechasAmbiguas.map((d) => d.ref)).toEqual(expect.arrayContaining(["case_actions:a-ambigua", "attachments:adj-suelto"]));
    expect(a.noProcesados.map((d) => d.ref)).toContain("attachments:adj-ilegible");
  });

  it("las actividades con fecha futura son planificadas y no se proponen como ejecutadas", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-10T15:00:00Z"));
    const a = await ev.analizarPeriodoBimensual(CASO, INST, "Septiembre - Octubre", "2026-2027");
    vi.useRealTimers();
    // Hoy simulado: 10/10/2026. El taller del 02/10 ya ocurrió; el del 20/10 y el seguimiento del 12/10 aún no.
    expect(a.planificadas.map((d) => d.ref)).toEqual(expect.arrayContaining(["activities:t-2", "case_actions:a-ped-2"]));
    expect(a.candidatos.map((c) => c.ref)).toContain("activities:t-1");
    expect(a.candidatos.map((c) => c.ref)).not.toContain("activities:t-2");
  });

  it("sin documentación en el periodo: ningún candidato", async () => {
    const a = await ev.analizarPeriodoBimensual(CASO, INST, "Enero - Febrero", "2026-2027");
    expect(a.rango).toEqual({ desde: "2027-01-01", hasta: "2027-02-28" });
    expect(a.candidatos).toEqual([]);
  });

  it("exporta a Word una fila por intervención con la celda del proceso combinada", async () => {
    const { generateBimonthlyReportDocx } = await import("./bimonthlyReportDocx");
    const { datosVacios, intervencionVacia, serializarDatosBimensuales } = await import("./bimonthlyModel");
    const JSZip = (await import("jszip")).default;
    const d = datosVacios();
    d.procesos[6].intervenciones = ["05/09/2026", "18/09/2026", "12/10/2026"].map((f, i) => intervencionVacia({ inicio: f, fin: f, ejecutor: "DECE", descripcion: `Actuación pedagógica ${i + 1}`, beneficiarios: { estudiantes: 1 } }));
    d.procesos[7].intervenciones = Array.from({ length: 30 }, (_, i) => intervencionVacia({ inicio: "02/10/2026", ejecutor: "DECE", descripcion: `Actividad preventiva ${i + 1} con texto largo `.repeat(6) }));
    const buf = await generateBimonthlyReportDocx({
      id: "r", case_file_id: CASO, institution_id: INST, school_year_id: null, school_year_text: "2026-2027", period_months: "Septiembre - Octubre",
      institution_name: "UE Ficticia", amie_code: "00H00000", victim_initials: "E.F.U.", processes_data: serializarDatosBimensuales(d),
      elaborated_by_name: null, elaborated_by_role: "DECE", reviewed_by_name: null, reviewed_by_role: "Autoridad", approved_by_name: null, approved_by_role: "Distrito",
      created_by: null, created_at: "", updated_at: "",
    });
    const xml = (await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string")).replace(/<[^>]+>/g, (t) => (t.startsWith("<w:vMerge") || t.startsWith("<w:tblHeader") ? t : " "));
    for (const f of ["05/09/2026", "18/09/2026", "12/10/2026", "Actuación pedagógica 3", "Actividad preventiva 30"]) expect(xml).toContain(f);
    const crudo = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
    expect(crudo).toMatch(/<w:vMerge w:val="restart"\/>/);
    expect(crudo).toMatch(/<w:tblHeader\/>/);
    expect(crudo).not.toMatch(/Junta Distrital de Resolución|Mi cuerpo se cuida/);
  });
});
