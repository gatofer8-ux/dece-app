import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { generateSituationalReportDocx } from "./docxExport";

async function documentXml(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  return zip.file("word/document.xml")!.async("string");
}

function paragraphsText(xml: string): string[] {
  return (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []).map((p) =>
    (p.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("")
  );
}

describe("Word del informe técnico situacional", () => {
  it("imprime los contactos reales, la valoración institucional y un párrafo por línea", async () => {
    const buffer = await generateSituationalReportDocx({
      report: {
        id: "r1",
        report_number: "024-CZ3-18D01-UER-DECE-IT-26/27",
        report_date: "2026-12-11",
        responsible_name: "Responsable DECE",
        responsible_role: "ANALISTA DECE",
        responsible_phone: "0911111111",
        responsible_email: "responsable@example.edu.ec",
        addressed_to_name: "Autoridad",
        addressed_to_role: "RECTOR",
        addressed_to_phone: "0922222222",
        addressed_to_email: "autoridad.real@example.edu.ec",
        situation_type: "Prueba",
        eje_deteccion: "Primer párrafo de detección.\n\nSegundo párrafo de detección.",
        eje_diagnostico_institucional: "Matriculada en tercero de bachillerato.",
        methodology: "[]",
      },
      caseFile: { id: "c1", code: "UER-0000000000-2026-01" },
      student: { id: "s1", full_name: "ESTUDIANTE DE PRUEBA", course: "3RO", parallel: "B" },
      institution: { id: "i1", name: "Unidad Educativa de Prueba" },
      activeYear: { name: "2026-2027" },
    } as any);
    const xml = await documentXml(buffer);
    const paragraphs = paragraphsText(xml);
    const all = paragraphs.join("\n");

    expect(all).toContain("0911111111");
    expect(all).toContain("responsable@example.edu.ec");
    expect(all).toContain("0922222222");
    expect(all).toContain("autoridad.real@example.edu.ec");
    expect(all).not.toContain("0999999999");
    expect(all).not.toContain("autoridad@educacion.gob.ec");

    expect(paragraphs).toContain("Valoración Institucional:");
    expect(paragraphs).toContain("Matriculada en tercero de bachillerato.");
    expect(paragraphs).toContain("Primer párrafo de detección.");
    expect(paragraphs).toContain("Segundo párrafo de detección.");
  });
});
