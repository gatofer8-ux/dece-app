import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { generateStudentFichaDocx } from "./studentFichaDocx";
import { institutionHeaderName, studentFichaData } from "./studentFicha";

async function documentText(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml")!.async("string");
  return (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("|");
}

const student = {
  id: "s1",
  full_name: "ESTUDIANTE DE PRUEBA",
  course: "3RO DE BACHILLERATO GENERAL UNIFICADO",
  parallel: "B",
  jornada: "MATUTINA",
  birth_date: "2009-05-17",
  document_id: "0000000000",
  nationality: "Ecuatoriana",
  lives_with: "OTRO",
  lives_with_other: "Suegra",
  legal_guardian: "REPRESENTANTE",
  representative: "Representante de Prueba",
  representative_document_id: "1111111111",
  rep_phone: "0999000000",
  nee_types: "[]",
  leaves_alone_authorized: 1,
} as any;

describe("Word de la ficha personal del estudiante", () => {
  it("toma la fecha tal cual, sin correrla por la zona horaria", () => {
    expect(studentFichaData(student).birthDate).toBe("17/05/2009");
  });

  it("usa el AMIE de la institución en el membrete", () => {
    expect(institutionHeaderName('Unidad Educativa "Rumiñahui"', "18H00001")).toBe('Unidad Educativa "Rumiñahui" - 18H00001');
    expect(institutionHeaderName("UE X - 18H00001", "18H00001")).toBe("UE X - 18H00001");
  });

  it("reproduce las secciones y los datos de la vista previa", async () => {
    const buffer = await generateStudentFichaDocx({
      student,
      institution: { id: "i1", name: 'Unidad Educativa "Rumiñahui"', amie_code: "18H00001", seal_image: null } as any,
    });
    const text = await documentText(buffer);
    for (const s of [
      "FICHA PERSONAL DEL ESTUDIANTE",
      "E.D1.C1.DE1",
      "1.- DATOS DEL ESTUDIANTE",
      "2.- DATOS FAMILIARES DEL ESTUDIANTE",
      "3.- NECESIDAD EDUCATIVA ESPECÍFICA DEL ESTUDIANTE",
      "4.- DATOS MÉDICOS DEL ESTUDIANTE",
      "AUTORIZACIÓN",
      "ESTUDIANTE DE PRUEBA",
      "17/05/2009",
      "Representante de Prueba",
      "18H00001",
      " — Suegra",
    ]) {
      expect(text).toContain(s);
    }
    expect(text).not.toContain("18H00313");
  });
});

describe("membrete oficial de la ficha (franjas del Ministerio)", () => {
  it("lleva la franja superior en el encabezado y la de la dirección en el pie", async () => {
    const buffer = await generateStudentFichaDocx({
      student,
      institution: { id: "i1", name: 'Unidad Educativa "Rumiñahui"', amie_code: "18H00001", seal_image: null } as any,
    });
    const zip = await JSZip.loadAsync(buffer);
    const names = Object.keys(zip.files);
    const header = names.find((n) => /^word\/header\d*\.xml$/.test(n));
    const footer = names.find((n) => /^word\/footer\d*\.xml$/.test(n));
    expect(header).toBeTruthy();
    expect(footer).toBeTruthy();
    expect(await zip.file(header!)!.async("string")).toContain("<wp:anchor");
    expect(await zip.file(footer!)!.async("string")).toContain("<wp:anchor");
  });
});
