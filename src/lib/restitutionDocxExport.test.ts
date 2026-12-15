import { describe, it, expect } from "vitest";
import { createHash } from "crypto";
import JSZip from "jszip";
import { generateRestitutionPlanDocx } from "./restitutionDocxExport";
import type { CaseRestitutionPlanRow, CaseFileRow, StudentRow } from "@/lib/types";

/** Texto visible de todas las partes XML de Word (cuerpo, encabezados y pies). */
async function docxText(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const parts = Object.keys(zip.files).filter((n) => /^word\/.*\.xml$/.test(n));
  let text = "";
  for (const name of parts) {
    const xml = await zip.file(name)!.async("string");
    text += (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? [])
      .map((m) => m.replace(/<[^>]+>/g, ""))
      .join("");
    text += "\n";
  }
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .normalize("NFC");
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** ¿Alguna subcadena del texto tiene la longitud y la huella SHA-256 indicadas? */
function containsFingerprint(text: string, [length, hash]: readonly [number, string]): boolean {
  for (let i = 0; i + length <= text.length; i++) {
    if (sha256(text.slice(i, i + length)) === hash) return true;
  }
  return false;
}

/**
 * Datos personales e institucionales reales que el generador usaba como relleno
 * (nombres de autoridades y profesionales, correo, dirección y teléfonos). Se guardan
 * como [longitud, SHA-256] para no volver a publicarlos en este repositorio público.
 */
const REMOVED_PERSONAL_DATA: ReadonlyArray<readonly [number, string]> = [
  [31, "fd66079f07e3cfb2ebe8627806e730f7a72a60cc202d2e664fef45b98b588074"],
  [17, "e3e837bba435b225371432143c5904bddae6f6ae28030dd4a886b26e76037241"],
  [18, "f6eaa0e7d571f1320aa9ccbf14b3a613a40bd71cc0deac7f1bc48964668e1efa"],
  [23, "0a494129e3b94e4f408ae0e244a7cbd3b9762f5270ba22f575c11b93c05d935d"],
  [20, "3f1fa8835493a9a9266337eac42f1a9ecfa534bfc602e977f6e7455f7bcc1dde"],
  [30, "3a9f7174311ff340f07977a79c2e4a4b55caeab65950b9dc401c09ec95d9de22"],
  [37, "22f106ffcf266770cffc81be38d0ac9d4bdf3b7e5055cfeae01b70b50f9ec14c"],
  [27, "cc817603890a0e471410d0ecf2579e6a369b542862ce3d054dd304bc6c227769"],
  [21, "bde683a8dad860595450f99ea988b3cb4e9a24ad3df7c9d14729af3a624ae450"],
  [9, "b43bd8a6ef93deaddc533cd482b185797e6ced69903acf5c99dc9ad9a3c00e7f"],
  [7, "8af1c327dfe36be9e381f7bd723689797a6142c666576ff9ea3931853c932374"],
  [6, "5770a410d29a1b56f4e729ccb4d6cfda2b81634ad7c93316f153014aa46855b4"],
  [6, "08e97022d3c4c25a060d48f181957c4471a43be2c28e45def5b55aaf52bc017e"],
  [10, "a2061786965ff7dd68777d9bd9e56e1c86d992df90385e93917345a0601341c1"],
];

/** Valores inventados que se usaban cuando el campo venía vacío. */
const INVENTED_DEFAULTS = [
  "Desconoce",
  "Docente",
  "Masculino",
  "Femenino",
  "Matutina",
  "Tungurahua",
  "Ambato",
  "Santa Rosa",
  // "Fiscal" solo como valor del campo: el catálogo legal menciona legítimamente la "Fiscalía".
  "sostenimiento de la IE: Fiscal",
  "16 años",
  "20/02/2026",
  "20-02-2026",
];

function emptyPlan(): CaseRestitutionPlanRow {
  return {
    id: "p1",
    case_file_id: "c1",
    institution_id: "i1",
    school_year: null,
    elaboration_date: "",
    risk_factors: null,
    violence_types: "[]",
    violence_modality: "[]",
    violence_modality_other: null,
    perpetrator_relation: null,
    victims: "[]",
    perpetrators: "[]",
    report_narrative: null,
    legal_instances: "[]",
    accompaniment_actions: "[]",
    prepared_by_name: null,
    prepared_by_email: null,
    prepared_by_role: null,
    prepared_date: null,
    reviewed_coordinator_name: null,
    reviewed_coordinator_date: null,
    reviewed_authority_name: null,
    reviewed_authority_date: null,
    approved_by_name: null,
    approved_date: null,
    created_at: "",
    updated_at: "",
  };
}

const student = { id: "s1", full_name: "ESTUDIANTE DE PRUEBA", course: "8VO DE EGB" } as unknown as StudentRow;
const caseFile = { id: "c1" } as unknown as CaseFileRow;

describe("generateRestitutionPlanDocx sin datos de relleno", () => {
  it("el detector de huellas encuentra un texto conocido del documento", async () => {
    const text = await docxText(await generateRestitutionPlanDocx({ plan: emptyPlan(), caseFile, student, institution: null }));
    const known = "PLAN DE ACOMPAÑAMIENTO Y RESTITUCIÓN".normalize("NFC");
    expect(containsFingerprint(text, [known.length, sha256(known)])).toBe(true);
  });

  for (const [label, institution] of [
    ["sin institución", null],
    ["con institución de campos vacíos", { id: "i1", name: "", address: null, rector_name: null, email: null }],
  ] as const) {
    it(`no imprime datos reales ni valores inventados (${label})`, async () => {
      const text = await docxText(
        await generateRestitutionPlanDocx({ plan: emptyPlan(), caseFile, student, institution })
      );
      for (const value of INVENTED_DEFAULTS) {
        expect(text, `contiene "${value}"`).not.toContain(value);
      }
      REMOVED_PERSONAL_DATA.forEach((fp, i) => {
        expect(containsFingerprint(text, fp), `contiene el dato personal #${i + 1}`).toBe(false);
      });
    });
  }

  it("usa los datos de la institución y del plan cuando existen", async () => {
    const plan = { ...emptyPlan(), prepared_by_name: "Nombre Elabora", approved_by_name: "Nombre Aprueba" };
    const text = await docxText(
      await generateRestitutionPlanDocx({
        plan,
        caseFile,
        student,
        institution: { id: "i1", name: "U.E. Prueba", rector_name: "Autoridad Prueba", email: "ie@example.test" },
      })
    );
    for (const value of ["U.E. Prueba", "Autoridad Prueba", "ie@example.test", "Nombre Elabora", "Nombre Aprueba"]) {
      expect(text).toContain(value);
    }
  });
});
