import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { parseRegistro, registroVista } from "./registroAcumulativo";
import { generateRegistroAcumulativoDocx } from "./registroAcumulativoDocx";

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
  leaves_alone_authorized: 1,
  registro_json: JSON.stringify({
    grados: { egb10: { paralelo: "A", jornada: "M", anio: "2023-2024" }, bgu9: { paralelo: "X" } },
    madre: { edad: "40", estado_civil: "Casado/a" },
    padres_situacion: ["SEPARADOS", "NO_VALIDO"],
    estructura: "AMPLIADA",
    familiares: [{ nombre: "Tía de Prueba", parentesco: "Tía" }, { nombre: "" }],
    servicios: ["LUZ", "AGUA"],
    parto: "CESAREA",
    antecedentes_academicos: "Ingresó en 2020.",
  }),
} as any;

describe("datos del registro acumulativo", () => {
  it("limpia lo que llega del formulario", () => {
    const r = parseRegistro(student.registro_json);
    expect(r.padres_situacion).toEqual(["SEPARADOS"]);
    expect(r.familiares).toHaveLength(1);
    expect(Object.keys(r.grados)).toEqual(["egb10"]);
    expect(r.madre.estado_civil).toBe("Casado/a");
    expect(parseRegistro("no es json").familiares).toEqual([]);
  });

  it("completa el grado actual con el curso, paralelo y jornada vigentes", () => {
    const v = registroVista(student, "2026-2027");
    expect(v.grados.bgu3).toEqual({ paralelo: "B", jornada: "M", anio: "2026-2027" });
    expect(v.grados.egb10?.anio).toBe("2023-2024");
  });

  it("marca al representante legal y llena su fila solo si no es padre ni madre", () => {
    const v = registroVista(student, "2026-2027");
    const rep = v.personas.find((p) => p.rol === "Representante")!;
    expect(rep.esRepresentante).toBe(true);
    expect(rep.nombre).toBe("Representante de Prueba");
    const conMadre = registroVista({ ...student, legal_guardian: "MADRE" }, "2026-2027");
    expect(conMadre.personas.find((p) => p.rol === "Representante")!.nombre).toBe("");
    expect(conMadre.personas.find((p) => p.rol === "Madre")!.esRepresentante).toBe(true);
  });
});

describe("Word del registro acumulativo", () => {
  it("lleva el membrete del Ministerio, el estándar y los datos de ambas fichas", async () => {
    const buffer = await generateRegistroAcumulativoDocx({
      student,
      institution: { id: "i1", name: 'Unidad Educativa "Rumiñahui"', amie_code: "18H00001", seal_image: null } as any,
    });
    const zip = await JSZip.loadAsync(buffer);
    const xml = await zip.file("word/document.xml")!.async("string");
    const text = (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("|");
    for (const s of [
      "REGISTRO ACUMULATIVO GENERAL",
      "E.D1.C1.DE1",
      "ESTUDIANTE DE PRUEBA",
      "18H00001",
      "3ro BGU “B”",
      "2023-2024",
      "Tía de Prueba",
      "Ingresó en 2020.",
      "Casado/a",
      "Intolerancia a medicamentos",
      "AUTORIZO que mi representado/a",
      "Modelo de Gestión del DECE",
    ]) {
      expect(text).toContain(s);
    }
    const names = Object.keys(zip.files);
    expect(names.some((n) => /^word\/header\d*\.xml$/.test(n))).toBe(true);
    expect(names.some((n) => /^word\/footer\d*\.xml$/.test(n))).toBe(true);
  });
});
