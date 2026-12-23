import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { generateCorresponsibilityDocxBuffer } from "./corresponsibilityDocx";
import { sinFrecuenciasExigentes } from "./carePlanAcciones";

const textoWord = async (buf: Buffer) => {
  const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
  return (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("");
};

describe("Acta de corresponsabilidad calcada del formato facilitado", () => {
  it("conserva las firmas del formato y llena los datos en su lugar", async () => {
    const t = await textoWord(
      await generateCorresponsibilityDocxBuffer(
        { city: "Ambato", representative_name: "Representante Ficticia", representative_id_num: "0000000000", representative_phone: "0990000000", agreements_and_commitments: "1. Uno.\n2. Dos." } as never,
        { full_name: "Estudiante Ficticio" } as never
      )
    );
    expect(t).toContain("En Ambato a los:");
    expect(t).toContain("PROFESIONAL");
    expect(t).toContain("TUTOR  /");
    expect(t).toContain("Nombres completos: REPRESENTANTE FICTICIA");
    expect(t).toContain("Cédula: 0000000000");
    expect(t).toContain("Teléfono: 0990000000");
    expect(t).toContain("E.D3.C1.DE12."); // el estándar se mantiene
    expect(t).not.toMatch(/\{[a-z_]+\}/); // sin marcadores sin llenar
  });

  it("sin ciudad no pone «Ambato» por defecto", async () => {
    const t = await textoWord(await generateCorresponsibilityDocxBuffer({ representative_name: "R" } as never, {} as never));
    expect(t).not.toContain("Ambato");
  });
});

describe("Compromisos alcanzables", () => {
  it("quita frecuencias que nadie puede sostener y conserva las líneas", () => {
    expect(sinFrecuenciasExigentes("1. Revisar diariamente las tareas.\n2. Seguimiento semanal del DECE.\n3. Acudir a los llamados cada 15 días.")).toBe(
      "1. Revisar las tareas.\n2. Seguimiento del DECE.\n3. Acudir a los llamados."
    );
  });
});
