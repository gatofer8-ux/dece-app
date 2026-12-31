import { beforeAll, describe, expect, it, vi } from "vitest";
import os from "os";
import path from "path";
import PizZip from "pizzip";
import type { CaseRestitutionPlanRow, InstitutionRow, StudentRow } from "./types";

const plan = {
  elaboration_date: "2026-12-15",
  risk_factors: "Factores de riesgo individual:\n- Baja autoestima\n\nFactores de riesgo escolar:\n- Normalización de la violencia\n\nFactores de riesgo comunitario:\n- Escasas redes de apoyo",
  violence_types: '["NEGLIGENCIA"]',
  violence_modality: '["INTRAFAMILIAR"]',
  perpetrator_relation: "Familiar directo",
  victims: '[{"iniciales":"P.F.","edad":"14","genero":"Masculino","nivel_instruccion":"Octavo EGB"}]',
  perpetrators: '[{"nombre":"Persona Inventada","edad":"40","sexo":"Femenino","cargo_funcion":"Familiar"}]',
  legal_instances: '[{"instancia":"FISCALIA","fecha_denuncia":"2026-12-10","numero_denuncia":"FIC-01","medidas":"","estado":""}]',
  accompaniment_actions: JSON.stringify([
    { categoria: "LEGAL", ejecutor: "* Entidad A * Entidad B", estrategias: "- Seguimiento.\r\n- Coordinación.", num_personas: "1", fecha_inicio: "Marzo 2026", fecha_fin: "Julio 2026" },
  ]),
  prepared_by_name: "Analista Inventado",
  prepared_by_role: "Analista DECE",
  reviewed_authority_name: "Autoridad Inventada",
} as unknown as CaseRestitutionPlanRow;
const estudiante = { full_name: "Prueba Ficticia", gender: "Masculino" } as unknown as StudentRow;
const institucion = { id: "i", name: 'Unidad Educativa "Ficticia"', address: "Calle Inventada", district: "99D99" } as unknown as InstitutionRow;

let mod: typeof import("./planRestitucionInstitucional");
let word: typeof import("./planRestitucionInstitucionalDocx");

describe("plan de restitución de la institución", () => {
  beforeAll(async () => {
    vi.stubEnv("DATABASE_FILE", path.join(os.tmpdir(), `plan-rest-${process.pid}-${Date.now()}.db`));
    mod = await import("./planRestitucionInstitucional");
    word = await import("./planRestitucionInstitucionalDocx");
  }, 60000);

  it("cada fila ocupa las once columnas y lleva los datos del plan", () => {
    const filas = mod.filasPlan({ plan, student: estudiante, institution: institucion });
    for (const f of filas) if (f.celdas) expect(f.celdas.reduce((n, c) => n + c.span, 0)).toBe(mod.COLUMNAS.length);
    const texto = filas.map((f) => (f.celdas || []).map((c) => c.parrafos.map((p) => p.map((t) => t.t).join("")).join("\n")).join(" | ")).join("\n");
    for (const x of ["Negligencia X", "Intrafamiliar X", "Personales: Baja autoestima", "Normalización de la violencia; Escasas redes de apoyo", "FIC-01", "- Entidad A\n- Entidad B", "- Seguimiento.\n- Coordinación.", "Distrital 99D99"])
      expect(texto).toContain(x);
    // Los procesos quitados del plan no salen.
    expect(texto).not.toContain("Acompañamiento médico");
  });

  it("genera el Word con los colores del formato", async () => {
    const buf = await word.generatePlanRestitucionInstitucionalDocx(mod.filasPlan({ plan, student: estudiante, institution: institucion }), {
      nombre: "UNIDAD EDUCATIVA “FICTICIA”",
      lema: "",
      anioLectivo: "2026 - 2027",
      sello: null,
    });
    const xml = new PizZip(buf).file("word/document.xml")!.asText();
    for (const color of ["948A54", "C4BC96", "D9D9D9", "F2F2F2"]) expect(xml).toContain(`w:fill="${color}"`);
    expect(xml).toContain("Persona Inventada");
    expect(xml).toContain("E.D3.C1.DE13");
  });
});
