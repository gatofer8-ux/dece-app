import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import fs from "fs";
import { generateReferralDocx } from "./docxExport";

// Datos ficticios. Las firmas del Word deben verse como en la vista previa.
const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function generar(signatures: unknown) {
  return generateReferralDocx({
    referral: {
      id: "r1",
      case_file_id: "c1",
      scope: "EXTERNA",
      institution: "SALUD_PUBLICA",
      reason: "Prueba",
      referral_date: "2026-12-08",
      received_by: "Representante Ficticio",
      signatures_json: JSON.stringify(signatures),
    },
    caseFile: { id: "c1", code: "C-1" },
    student: { id: "s1", full_name: "ESTUDIANTE DE PRUEBA" },
    institution: { id: "i1", name: "Unidad Educativa de Prueba", rector_name: "Autoridad Ficticia", rector_role: "Rector(a) de la unidad educativa" },
    user: { id: "u1", name: "Profesional Ficticio", job_title: "Analista DECE" },
  } as never);
}

async function texto(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml")!.async("string");
  return { zip, xml, text: (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("|") };
}

describe("firmas de la ficha de derivación en Word", () => {
  it("títulos, firma con nombre y cargo, y fecha en filas separadas, como la vista previa", async () => {
    const buf = await generar({});
    if (process.env.MUESTRA_DERIVACION) fs.writeFileSync(process.env.MUESTRA_DERIVACION, buf);
    const { text } = await texto(buf);
    expect(text).toContain("FICHA ELABORADA POR:|RECIBIDO POR|AUTORIDAD INSTITUCIONAL");
    expect(text).toContain("Profesional Ficticio|ANALISTA DECE");
    expect(text).toContain("Representante Ficticio|Representante legal");
    expect(text).toContain("Autoridad Ficticia|RECTOR(A) DE LA UNIDAD EDUCATIVA");
    expect(text.match(/Fecha: …/g)?.length).toBe(3);
  });

  it("incluye la firma digital registrada, la constancia de firma física y la fecha de firma", async () => {
    const { zip, text } = await texto(
      await generar({ dece: { tipo: "digital", firma_data_url: PNG_1PX, fecha: "2026-12-10" }, rep: { tipo: "fisica" } })
    );
    expect(text).toContain("Firma Digital Registrada");
    expect(text).toContain("Firma Física en Archivo");
    expect(text).toMatch(/Fecha: 10 dic/);
    expect(Object.keys(zip.files).some((n) => n.startsWith("word/media/"))).toBe(true);
  });
});

describe("leyenda final de la ficha de derivación", () => {
  it("sale al final, en dos líneas", async () => {
    const { text } = await texto(await generar({}));
    expect(text.endsWith(
      "ES RESPONSABILIDAD DEL REPRESENTANTE LEGAL AGENDAR LOS TURNOS NECESARIOS EN EL MSP 171 O IESS U OTRO PROFESIONAL EN SALUD Y/O SALUD MENTAL|TIENE 15 DIAS A PARTIR DE LA FECHA PARA PRESENTAR EL CERTIFICADO CORRESPONDIENTE O DOCUMENTO DE RESPALDO EN EL DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL PARA SEGUIMIENTO DEL CASO"
    )).toBe(true);
  });
});
