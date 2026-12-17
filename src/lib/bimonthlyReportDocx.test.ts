import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { generateBimonthlyReportDocx } from "./bimonthlyReportDocx";
import { getDefaultBimonthlyProcesses } from "./bimonthlyReport";

// Datos ficticios.
const informe = {
  school_year_text: "2026-2027",
  period_months: "Septiembre – Octubre",
  institution_name: "Unidad Educativa Ficticia",
  amie_code: "00H00000",
  victim_initials: "A. B. C.",
  processes_data: JSON.stringify(getDefaultBimonthlyProcesses()),
  elaborated_by_name: "Profesional Ficticio",
  elaborated_by_role: "DECE institucional",
  reviewed_by_name: "Autoridad Ficticia",
  reviewed_by_role: "Autoridad educativa",
  approved_by_name: "Apoyo Ficticio",
  approved_by_role: "Profesional de apoyo DECE Distrital",
  signatures_json: null,
  signature_type: "FISICA",
  physical_file_ref: null,
  physical_evidence_url: null,
} as never;

describe("Seguimiento bimensual en formato del Ministerio", () => {
  it("genera A4 vertical, Cambria, con membrete y los 8 procesos", async () => {
    const zip = new PizZip(await generateBimonthlyReportDocx(informe));
    const xml = zip.file("word/document.xml")!.asText();
    expect(xml).toMatch(/<w:pgSz w:w="11906" w:h="16838"/);
    expect(xml).not.toContain('w:orient="landscape"');
    expect(xml).toContain("SEGUIMIENTO AL PLAN DE ACOMPAÑAMIENTO INSTITUCIONAL");
    expect(xml).toContain("Año lectivo 2026-2027 (Meses: Septiembre – Octubre)");
    expect(xml).toContain("Acciones preventivas a favor de la comunidad educativa");
    expect(xml).toContain('w:fill="BFBFBF"');
    expect(zip.file(/word\/media\//).length).toBe(2);
    const estilos = zip.file("word/styles.xml")!.asText();
    expect(estilos).toContain("Cambria");
  });
});
