import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { courseGradeKey, esBachilleratoTecnico, figuraProfesional, parseRegistro, registroVista } from "./registroAcumulativo";
import { ESCALAS, generateRegistroAcumulativoDocx, lineasExtra, nivelParaDosHojas } from "./registroAcumulativoDocx";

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

describe("Bachillerato Técnico", () => {
  it("reconoce el grado en las formas en que se escriben los cursos", () => {
    expect(courseGradeKey("2DO DE BACHILLERATO, TÉCNICO - SEGURIDAD INFORMÁTICA")).toBe("bgu2");
    expect(courseGradeKey("2DO BTC")).toBe("bgu2");
    expect(courseGradeKey("1RO  BTI")).toBe("bgu1");
    expect(courseGradeKey("1RO BACH")).toBe("bgu1");
    expect(courseGradeKey("3.° BGU")).toBe("bgu3");
    expect(courseGradeKey("8VO DE EGB")).toBe("egb8");
  });

  it("distingue técnico de BGU y saca la figura profesional", () => {
    expect(esBachilleratoTecnico("2DO BTI", null)).toBe(true);
    expect(esBachilleratoTecnico("1.° BGU", "Técnico en Informática")).toBe(true);
    expect(esBachilleratoTecnico("3RO DE BACHILLERATO, CIENCIAS", null)).toBe(false);
    expect(esBachilleratoTecnico("3RO BGU", "Ciencias")).toBe(false);
    expect(figuraProfesional("1RO DE BACHILLERATO, TÉCNICO - MECÁNICA INDUSTRIAL", null)).toBe("MECÁNICA INDUSTRIAL");
    expect(figuraProfesional("1.° BGU", "Técnico en Informática")).toBe("Informática");
  });

  it("la ficha dice BT y no repite la figura que ya está en el curso", () => {
    const v = registroVista({ ...student, course: "2DO DE BACHILLERATO, TÉCNICO - GESTIÓN FINANCIERA Y CONTABLE", registro_json: null }, "2026-2027");
    expect(v.tecnico).toBe(true);
    expect(v.gradeLabels.bgu2).toBe("2do BT");
    expect(v.grados.bgu2?.paralelo).toBe("B");
    expect(v.especialidadTexto).toBe("");
    const corto = registroVista({ ...student, course: "2DO BTI", bachillerato_specialty: "Técnico en Informática", registro_json: null }, "2026-2027");
    expect(corto.especialidadTexto).toBe("Bachillerato Técnico, figura profesional Informática");
    expect(registroVista(student, "2026-2027").gradeLabels.bgu3).toBe("3ro BGU");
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

describe("registro en dos hojas", () => {
  const conTexto = (extra: Record<string, unknown>) => ({
    ...student,
    registro_json: JSON.stringify({ ...JSON.parse(student.registro_json), ...extra }),
  });
  const vista = (s: any) => registroVista(s, "2025-2026");
  const largo = "Texto de prueba para medir cuánto ocupa un párrafo en el registro. ".repeat(20);

  it("estima las líneas que añade el contenido", () => {
    // "Vive con: Otros — Suegra" añade una línea.
    expect(lineasExtra(vista(student), student)).toBe(1);
    const s = conTexto({ observaciones: largo, familiares: Array.from({ length: 7 }, () => ({ nombre: "X" })) });
    // ~1340 caracteres a ancho completo (~126 por línea) = 11 líneas, 2 caben en el recuadro; 4 familiares más.
    expect(lineasExtra(vista(s), s)).toBe(1 + 9 + 6);
  });

  it("con más contenido usa letra y mapa más pequeños; con poco, el tamaño normal", () => {
    expect(nivelParaDosHojas(0, false)).toBe(0);
    expect(nivelParaDosHojas(0, true)).toBe(0);
    expect(nivelParaDosHojas(10, true)).toBe(1);
    expect(nivelParaDosHojas(30, true)).toBe(3);
    expect(nivelParaDosHojas(500, false)).toBe(ESCALAS.length - 1);
    for (let i = 1; i < ESCALAS.length; i++) {
      expect(ESCALAS[i].sz).toBeLessThan(ESCALAS[i - 1].sz);
      expect(ESCALAS[i].mapa).toBeLessThan(ESCALAS[i - 1].mapa);
    }
  });

  it("el Word lleva el tamaño de letra de la escala elegida", async () => {
    const institution = { id: "i1", name: "UE", amie_code: "X", seal_image: null } as any;
    const xmlDe = async (s: any) =>
      (await JSZip.loadAsync(await generateRegistroAcumulativoDocx({ student: s, institution }))).file("word/document.xml")!.async("string");
    const normal = await xmlDe(student);
    expect(normal).toContain(`<w:sz w:val="${ESCALAS[0].sz}"/>`);
    const s = conTexto({ observaciones: largo, antecedentes_academicos: largo, antecedentes_familiares: largo });
    const nivel = nivelParaDosHojas(lineasExtra(vista(s), s), false);
    expect(nivel).toBeGreaterThan(0);
    const chico = await xmlDe(s);
    expect(chico).toContain(`<w:sz w:val="${ESCALAS[nivel].sz}"/>`);
    const veces = (xml: string, sz: number) => xml.split(`<w:sz w:val="${sz}"/>`).length - 1;
    // Solo el membrete conserva su tamaño; el cuerpo pasa a la letra más pequeña.
    expect(veces(chico, ESCALAS[0].sz)).toBeLessThan(veces(normal, ESCALAS[0].sz) / 10);
  });
});
