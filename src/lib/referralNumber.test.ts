import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { referralFichaNumber } from "./referral";
import { generateReferralDocx } from "./docxExport";

async function documentText(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml")!.async("string");
  return (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("");
}

describe("número de la ficha de derivación", () => {
  it("usa el número registrado por el DECE", () => {
    expect(referralFichaNumber({ id: "abcdef", referral_number: " 011-CZ3-18D01-UER-DECE-ID-26/27 " }, "UER-1850845809-2026-01")).toBe(
      "011-CZ3-18D01-UER-DECE-ID-26/27"
    );
  });

  it("sin número propio conserva el comportamiento anterior", () => {
    expect(referralFichaNumber({ id: "abcdef", referral_number: null }, "UER-1850845809-2026-01")).toBe("601");
    expect(referralFichaNumber({ id: "abcdef1234" }, null)).toBe("ABCDE");
  });

  it("el Word imprime el número registrado", async () => {
    const buffer = await generateReferralDocx({
      referral: {
        id: "r1",
        case_file_id: "c1",
        scope: "EXTERNA",
        institution: "SALUD_PUBLICA",
        reason: "Prueba",
        referral_date: "2026-12-08",
        referral_number: "011-CZ3-18D01-UER-DECE-ID-26/27",
        signatures_json: "[]",
      },
      caseFile: { id: "c1", code: "UER-1850845809-2026-01" },
      student: { id: "s1", full_name: "ESTUDIANTE DE PRUEBA" },
      institution: { id: "i1", name: "Unidad Educativa de Prueba" },
    } as any);
    const text = await documentText(buffer);
    expect(text).toContain("Ficha No.: 011-CZ3-18D01-UER-DECE-ID-26/27");
  });
});
