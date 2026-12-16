import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { rellenar18d02 } from "./formatos18d02";
import { datosFichaEstudiantil18d02, nivelInstruccion } from "./formatos18d02Ficha";
import type { StudentRow } from "./types";

const texto = (buf: Buffer) => (new PizZip(buf).file("word/document.xml")!.asText().match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, "")).join("");

const est = (extra: Partial<StudentRow> = {}) =>
  ({
    id: "e",
    institution_id: "i",
    full_name: "ESTUDIANTE DE PRUEBA",
    document_id: "0000000000",
    birth_date: "2014-05-10",
    course: "OCTAVO",
    parallel: "A",
    jornada: "MATUTINA",
    representative: "Madre Prueba",
    rep_phone: "0990000000",
    mother_name: "Madre Prueba",
    mother_education: "Bachillerato",
    father_name: "Padre Prueba",
    father_education: "Primaria",
    lives_with: "PADRES",
    nee_types: '["NINGUNA"]',
    birth_canton: "Ambato",
    registro_json: JSON.stringify({ servicios: ["LUZ", "COMPUTADORA_INTERNET"], vivienda_tenencia: "ANTICRESIS", vivienda_tipo: ["CASA"], estructura: "NUCLEAR", padres_situacion: ["JUNTOS"], familiares: [{ nombre: "Hermano Prueba", parentesco: "Hermano", edad: "16", lugar: "U.E. Prueba", instruccion: "2.º BGU" }, { nombre: "Abuela", parentesco: "Abuela" }] }),
    ...extra,
  }) as StudentRow;

describe("ficha estudiantil 18D02", () => {
  it("marca solo lo registrado y no repite al representante que es la madre", () => {
    const d = datosFichaEstudiantil18d02(est(), { anioLectivo: "2026 - 2027", profesional: "Profesional Prueba" });
    expect(d.nacimiento).toBe("Ambato, 10/05/2014");
    expect([d.m_sec, d.m_pri, d.p_pri]).toEqual(["X", "", "X"]);
    expect(d).not.toHaveProperty("r_nombre");
    expect([d.vive_madre, d.vive_padre, d.vive_hermanos]).toEqual(["X", "X", ""]);
    expect([d.disc_si, d.disc_no]).toEqual(["", "X"]);
    expect([d.s_luz, d.s_computador, d.s_internet, d.s_agua]).toEqual(["X", "X", "X", ""]);
    expect([d.tenencia_propia, d.tenencia_otra]).toEqual(["", "Anticresis"]);
    expect(d.hermanos).toHaveLength(7);
    expect(d.hermanos[0]).toEqual({ n: "1", nombre: "Hermano Prueba", edad: "16", lugar: "U.E. Prueba", curso: "2.º BGU" });
    expect(d.estructura).toEqual([{ t: "Familia nuclear. Padres: juntos." }]);
    expect(d.profesional).toBe("Psic. Profesional Prueba");
  });

  it("sin datos de discapacidad no marca SÍ ni NO; un representante distinto llena su columna", () => {
    const d = datosFichaEstudiantil18d02(est({ nee_types: "[]", representative: "Tía Prueba", lives_with: "OTRO", lives_with_other: "Tía" }), { anioLectivo: "" });
    expect([d.disc_si, d.disc_no]).toEqual(["", ""]);
    expect(d.r_nombre).toBe("Tía Prueba");
    expect([d.vive_otros, d.vive_quien]).toEqual(["X", "Tía"]);
  });

  it("clasifica la instrucción y llena el Word sin marcadores sueltos", () => {
    expect([nivelInstruccion("Educación básica"), nivelInstruccion("Bachiller"), nivelInstruccion("Tercer nivel"), nivelInstruccion("")]).toEqual(["pri", "sec", "otr", ""]);
    const t = texto(rellenar18d02("ficha_estudiantil", datosFichaEstudiantil18d02(est(), { anioLectivo: "2026 - 2027", profesional: "Profesional Prueba" })));
    expect(t).toContain("ESTUDIANTE DE PRUEBA");
    expect(t).toContain("Familia nuclear. Padres: juntos.");
    expect(t).not.toMatch(/[{}]|Psic\. xxx/);
  });
});
