import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { defaultLetterhead } from "./entrevistaPreguntas";
import { injectStandardsIntoDocx } from "./docxStandards";
import {
  decisionConsentimiento,
  generateConsentimientoDocx,
  type ConsentimientoDocData,
} from "./consentimientoPsicosocial";

const partText = (buf: Buffer, part: string) => new PizZip(buf).file(part)?.asText() || "";
const plain = (xml: string) => [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");

function data(over: Partial<ConsentimientoDocData> = {}): ConsentimientoDocData {
  return {
    letterhead: { ...defaultLetterhead("Unidad Educativa Ejemplo"), department: "Departamento de Consejería Estudiantil" },
    logoDataUri: null,
    schoolYear: "2026 - 2027",
    student: "Estudiante Ejemplo",
    course: "5.° de EGB “A”",
    jornada: "Matutina",
    phone: "0990000000",
    date: "15/12/2026",
    representative: "Representante Ejemplo",
    representativeDocument: "0000000001",
    decision: "PENDIENTE",
    reason: "",
    professional: "Lic. Profesional Ejemplo",
    professionalDocument: "0000000002",
    ...over,
  };
}

describe("consentimiento informado para la atención psicosocial", () => {
  it("lleva el texto de la Guía del Modelo DECE, los datos y las firmas", () => {
    const buf = injectStandardsIntoDocx(generateConsentimientoDocx(data()), "consentimiento_psicosocial");
    const body = plain(partText(buf, "word/document.xml"));
    for (const s of [
      "CONSENTIMIENTO INFORMADO PARA LA ATENCIÓN PSICOSOCIAL",
      "DATOS INFORMATIVOS GENERALES",
      "E.D3.C1.DE12",
      "Estudiante Ejemplo",
      "5.° de EGB “A”",
      "Matutina",
      "0990000000",
      "15/12/2026",
      "Representante Ejemplo",
      "AUTORIZO (   ) NO AUTORIZO (   )",
      "no consiste en un proceso de evaluación y/o terapia psicológica",
      "Profesional del DECE que brindará la atención",
      "Padre/madre/representante legal",
      "Lic. Profesional Ejemplo",
      "0000000002",
      "uso exclusivo del DECE",
      "informar mensualmente del acompañamiento psicológico externo",
      "activar inmediatamente la ruta por negligencia",
    ]) {
      expect(body).toContain(s);
    }
    expect(body).toMatch(/en razón de que _{70,}_{70,}/);
    expect(plain(partText(buf, "word/header1.xml"))).toContain("UNIDAD EDUCATIVA EJEMPLO");
    expect(new PizZip(buf).file("word/media/image3.png")).toBeTruthy();
  });

  it("marca la decisión y escribe el motivo", () => {
    const si = plain(partText(generateConsentimientoDocx(data({ decision: "AUTORIZO", reason: "desea apoyo" })), "word/document.xml"));
    expect(si).toContain("AUTORIZO ( X ) NO AUTORIZO (   )");
    expect(si).toContain("en razón de que desea apoyo.");
    const no = plain(partText(generateConsentimientoDocx(data({ decision: "NO_AUTORIZO" })), "word/document.xml"));
    expect(no).toContain("AUTORIZO (   ) NO AUTORIZO ( X )");
  });

  it("deja líneas para escribir a mano lo que falta", () => {
    const body = plain(partText(generateConsentimientoDocx(data({ representative: "", student: "" })), "word/document.xml"));
    expect(body).toMatch(/Yo, _{10,}/);
    expect(body).toMatch(/estudiante _{10,}/);
  });

  it("solo acepta decisiones conocidas", () => {
    expect(decisionConsentimiento("AUTORIZO")).toBe("AUTORIZO");
    expect(decisionConsentimiento("NO_AUTORIZO")).toBe("NO_AUTORIZO");
    expect(decisionConsentimiento("otra")).toBe("PENDIENTE");
    expect(decisionConsentimiento(null)).toBe("PENDIENTE");
  });
});
