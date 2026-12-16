import { beforeEach, describe, expect, it, vi } from "vitest";
import PizZip from "pizzip";

// Datos ficticios. Reproduce el fallo de descarga con texto pegado desde Word
// (tabulación vertical U+000B y otros controles que el XML de Word no admite).
const sesion = vi.hoisted(() => ({
  user: { id: "u1", name: "Profesional Ficticio", role: "ADMIN", institution_id: "i1" as string | null },
}));
vi.mock("@/lib/session", async (original) => ({
  ...(await original<typeof import("@/lib/session")>()),
  getSession: async () => sesion,
}));
vi.mock("@/lib/audit", () => ({ logAudit: () => {} }));

import { db } from "@/lib/db";
import { DEFAULT_STRUCTURE } from "@/lib/entrevistaPreguntas";
import { GET as exportarLibre } from "./route";
import { GET as exportarSemi } from "../../../entrevistas-preguntas/[interviewId]/export-word/route";

const PEGADO_DE_WORD = "Primera línea\u000Bsegunda línea\u000C con \u0001 controles\u001F";
const PROHIBIDOS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;

function preparar(distrito: string) {
  db.exec(
    "DELETE FROM student_question_interviews; DELETE FROM case_interviews; DELETE FROM case_files; DELETE FROM students; DELETE FROM users; DELETE FROM institutions;"
  );
  db.prepare("INSERT INTO institutions (id, name, district) VALUES ('i1', 'Unidad Educativa Ficticia Ñandú', ?)").run(distrito);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u1','Profesional Ficticio','p@ejemplo.test','h','ADMIN','i1')").run();
  db.prepare("INSERT INTO students (id, institution_id, full_name, course) VALUES ('s1','i1','Estudiante Peña Muñoz','8vo')").run();
  db.prepare(
    "INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES ('c1','i1','C-1','s1','u1','SALUD_MENTAL','d')"
  ).run();
  db.prepare("INSERT INTO case_interviews (id, case_file_id, institution_id, summary, recommendations, commitment) VALUES ('e1','c1','i1',?,?,?)").run(
    PEGADO_DE_WORD,
    PEGADO_DE_WORD,
    PEGADO_DE_WORD
  );
  const pregunta = DEFAULT_STRUCTURE.sections[0].questions[0].id;
  db.prepare(
    "INSERT INTO student_question_interviews (id, case_file_id, institution_id, interviewee_name, structure_json, answers_json, application_date) VALUES ('q1','c1','i1','Estudiante Peña Muñoz',?,?,'2026-11-03')"
  ).run(JSON.stringify(DEFAULT_STRUCTURE), JSON.stringify({ [pregunta]: PEGADO_DE_WORD }));
}

async function documentoXml(res: Response): Promise<string> {
  expect(res.status).toBe(200);
  const zip = new PizZip(Buffer.from(await res.arrayBuffer()));
  return zip.file("word/document.xml")!.asText();
}

describe.each(["18D01", "18D02"])("descarga en Word de entrevistas (distrito %s)", (distrito) => {
  beforeEach(() => {
    sesion.user.role = "ADMIN";
    sesion.user.institution_id = "i1";
    preparar(distrito);
  });

  // La ficha del caso deja entrar a SUPERADMIN (requireRole + requireInstitutionId);
  // la descarga respondía {"error":"No autorizado"} porque exigía ADMIN/DECE con institución propia.
  it("entrevista semiestructurada: SUPERADMIN sin institución propia también puede descargarla", async () => {
    sesion.user.role = "SUPERADMIN";
    sesion.user.institution_id = null;
    const res = (await exportarSemi({} as never, { params: { id: "c1", interviewId: "q1" } })) as Response;
    await documentoXml(res);
  });

  it("entrevista semiestructurada: un rol sin acceso a la ficha sigue recibiendo 403", async () => {
    sesion.user.role = "DOCENTE";
    const res = (await exportarSemi({} as never, { params: { id: "c1", interviewId: "q1" } })) as Response;
    expect(res.status).toBe(403);
  });

  it("entrevista de libre relato: genera un Word válido aunque el texto traiga caracteres de control", async () => {
    const res = (await exportarLibre({} as never, { params: { id: "c1", interviewId: "e1" } })) as Response;
    const xml = await documentoXml(res);
    expect(xml).not.toMatch(PROHIBIDOS);
    expect(xml).toContain("segunda línea");
    expect(res.headers.get("content-disposition")).toMatch(/filename="Entrevista[A-Za-z_]*_Estudiante_Pena_Munoz\.docx"/);
  });

  it("entrevista semiestructurada: genera un Word válido aunque la respuesta traiga caracteres de control", async () => {
    const res = (await exportarSemi({} as never, { params: { id: "c1", interviewId: "q1" } })) as Response;
    const xml = await documentoXml(res);
    expect(xml).not.toMatch(PROHIBIDOS);
    expect(xml).toContain("segunda línea");
  });
});
