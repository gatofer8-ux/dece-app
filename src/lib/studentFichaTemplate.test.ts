import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import {
  buildFichaTemplateData,
  courseGradeKey,
  fillFichaTemplate,
  syncCheckboxStates,
  validateFichaTemplate,
} from "./studentFichaTemplate";

const student = {
  id: "s1",
  full_name: "ESTUDIANTE DE PRUEBA",
  course: "3RO DE BACHILLERATO GENERAL UNIFICADO",
  parallel: "B",
  jornada: "MATUTINA",
  birth_date: "2009-05-17",
  document_id: "0000000000",
  ethnicity: "MESTIZO",
  lives_with: "OTRO",
  lives_with_other: "Suegra",
  legal_guardian: "REPRESENTANTE",
  representative: "Representante de Prueba",
  representative_document_id: "1111111111",
  mother_name: "Madre de Prueba",
  rep_phone: "0999000000",
  nee_types: '["NINGUNA"]',
  medical_condition: "Ninguna",
  medical_allergies: "Polen",
} as any;
const institution = { name: 'Unidad Educativa "Rumiñahui"', amie_code: "18H00001" } as any;

/** .docx mínimo con el texto dado (cada elemento, un párrafo). */
function docxWith(paragraphsXml: string[]): Buffer {
  const zip = new PizZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"><w:body>${paragraphsXml.join("")}</w:body></w:document>`
  );
  return zip.generate({ type: "nodebuffer" }) as Buffer;
}
const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const docXml = (b: Buffer) => new PizZip(b).file("word/document.xml")!.asText();
const text = (xml: string) => (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("|");

describe("grado del registro acumulativo", () => {
  it.each([
    ["8VO DE EGB", "egb8"],
    ["10MO DE EGB", "egb10"],
    ["10° EGB", "egb10"],
    ["DÉCIMO DE EGB", "egb10"],
    ["3RO DE BACHILLERATO GENERAL UNIFICADO", "bgu3"],
    ["1RO DE BACHILLERATO, TÉCNICO - SEGURIDAD INFORMÁTICA", "bgu1"],
    ["GRUPO DE 3 AÑOS", "i1"],
    ["GRUPO DE 4 AÑOS", "i2"],
    ["Inicial 2", "i2"],
    ["", null],
    ["CURSO RARO", null],
  ])("%s → %s", (course, key) => {
    expect(courseGradeKey(course)).toBe(key);
  });
});

describe("datos para la plantilla propia de la ficha", () => {
  const d = buildFichaTemplateData(student, institution);

  it("marca solo el grado, la jornada y el año del curso actual", () => {
    expect(d.g_bgu3_par).toBe("B");
    expect(d.g_bgu3_m).toBe("X");
    expect(d.g_bgu3_v).toBe("");
    expect(d.g_bgu3_anio).toMatch(/^\d{4}-\d{4}$/);
    expect(d.g_egb8_par).toBe("");
  });

  it("marca las casillas según los datos y deja vacías las que no constan", () => {
    expect(d.x_etnia_mestizo).toBe("☒");
    expect(d.x_etnia_indigena).toBe("☐");
    expect(d.x_vive_otros).toBe("☒");
    expect(d.x_disc_no).toBe("X");
    expect(d.x_enf_no).toBe("☒");
    expect(d.x_enf_si).toBe("☐");
    expect(d.enfermedad).toBe("");
    expect(d.x_alergia_si).toBe("☒");
    expect(d.alergias).toBe("Polen");
  });

  it("solo llena el representante «otro» cuando no es el padre ni la madre", () => {
    expect(d.otro_rep_nombre).toBe("Representante de Prueba");
    expect(d.rep_nombre).toBe("Representante de Prueba");
    const conMadre = buildFichaTemplateData({ ...student, legal_guardian: "MADRE" }, institution);
    expect(conMadre.otro_rep_nombre).toBe("");
    expect(conMadre.rep_nombre).toBe("Madre de Prueba");
  });

  it("incluye el estándar de la ficha", () => {
    expect(d.estandar_codigo).toBe("E.D1.C1.DE1.");
  });
});

describe("llenado de la plantilla propia", () => {
  it("escribe los datos, usa los puntos de relleno cuando no hay dato y agrega el estándar", () => {
    const tpl = docxWith([p("{{est_nombres}}"), p("C.C.: {{padre_cedula|……………}}"), p("Etnia {{x_etnia_mestizo}}")]);
    expect(validateFichaTemplate(tpl)).toBeNull();
    const out = text(docXml(fillFichaTemplate(tpl, buildFichaTemplateData(student, institution))));
    expect(out).toContain("ESTUDIANTE DE PRUEBA");
    expect(out).toContain("C.C.: ……………");
    expect(out).toContain("Etnia ☒");
    expect(out).toContain("E.D1.C1.DE1");
  });

  it("no duplica el estándar si la plantilla ya lo ubica", () => {
    const tpl = docxWith([p("{{estandar_codigo}} {{estandar_texto}}"), p("{{est_cedula}}")]);
    const xml = docXml(fillFichaTemplate(tpl, buildFichaTemplateData(student, institution)));
    expect(xml.split("E.D1.C1.DE1").length - 1).toBe(1);
  });

  it("avisa cuando un marcador está mal cerrado", () => {
    expect(validateFichaTemplate(docxWith([p("{{est_nombres")]))).toMatch(/marcador/);
  });

  it("iguala el estado de las casillas de Word al símbolo mostrado", () => {
    const box = (glyph: string, val: string) =>
      `<w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="${val}"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>${glyph}</w:t></w:r></w:sdtContent></w:sdt>`;
    const xml = syncCheckboxStates(box("☒", "0") + box("☐", "1"));
    expect(xml).toContain('<w14:checked w14:val="1"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>☒');
    expect(xml).toContain('<w14:checked w14:val="0"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>☐');
  });
});
