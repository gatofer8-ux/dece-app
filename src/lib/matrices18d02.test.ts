import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { llenarHoja, renombrarHoja, rutaHoja, serialExcel, columnaANumero } from "./xlsxRelleno";
import {
  enCatalogo,
  edadEn,
  gradoCatalogo,
  etniaCatalogo,
  nacionalidadCatalogo,
  discapacidad,
  tipoCasoCatalogo,
  instanciasLegales,
  columnaActor,
  filaSocializacion,
  filaVsEmbarazo,
  CAT_TIPO_CASO,
  MATRICES_18D02,
} from "./matrices18d02";
import type { CaseFileRow, InstitutionRow, StudentRow } from "./types";

const plantilla = (n: string) => new PizZip(fs.readFileSync(path.join(process.cwd(), "templates", "estandares-18d02", n)));
const ie = { name: "UE Prueba", amie_code: "18H00000", district_code: "18D02", district: "Ambato 2" } as InstitutionRow;

describe("xlsxRelleno", () => {
  it("convierte fechas y columnas", () => {
    expect(serialExcel("2026-01-01")).toBe(46023);
    expect(serialExcel("x")).toBeNull();
    expect(columnaANumero("A")).toBe(1);
    expect(columnaANumero("AB")).toBe(28);
    expect(columnaANumero("BB")).toBe(54);
  });

  it("escribe en la fila del formato sin pisar fórmulas ni estilos", () => {
    const zip = plantilla("matriz_casos_rps.xlsx");
    llenarHoja(zip, "Casos_v2", 3, [{ A: "NO DEBE", F: "18H00000", N: { fecha: "2026-03-05" }, R: "Acoso escolar", X: "Estudiante <Prueba> & Cía" }]);
    const xml = zip.file(rutaHoja(zip, "Casos_v2"))!.asText();
    const fila = /<row r="3"[^>]*>[\s\S]*?<\/row>/.exec(xml)![0];
    expect(fila).toContain("MATCH($F3,AMIE!$A$2:$A$16823,0)"); // fórmula de la columna A intacta
    expect(fila).not.toContain("_xlfn.XLOOKUP");
    expect(fila).not.toContain("NO DEBE");
    expect(fila).toMatch(/<c r="F3" s="43" t="inlineStr"><is><t xml:space="preserve">18H00000<\/t><\/is><\/c>/);
    expect(fila).toMatch(/<c r="N3" s="44"><v>46086<\/v><\/c>/);
    expect(fila).toContain("Estudiante &lt;Prueba&gt; &amp; Cía");
  });

  it("clona la fila modelo cuando el formato no tiene más filas y renombra la hoja", () => {
    const zip = plantilla("matriz_tipologias.xlsx");
    llenarHoja(zip, "CONNOTACIÓN SEXUAL", 3, [{ G: "Uno" }, { G: "Dos" }, { G: "Tres" }], { filaModelo: 3 });
    const xml = zip.file(rutaHoja(zip, "CONNOTACIÓN SEXUAL"))!.asText();
    expect(xml).toContain('<dimension ref="A1:BL5"/>');
    const f5 = /<row r="5"[^>]*>[\s\S]*?<\/row>/.exec(xml)![0];
    expect(f5).toContain(">Tres<");
    expect(f5).toMatch(/<c r="A5" s="\d+"\/>/); // estilos clonados
    expect(xml.indexOf('<row r="3"')).toBeLessThan(xml.indexOf('<row r="4"'));

    const vs = plantilla("matriz_vs_embarazos.xlsx");
    renombrarHoja(vs, "ENERO 2025", "MARZO 2026");
    expect(vs.file("xl/workbook.xml")!.asText()).toContain('name="MARZO 2026"');
    expect(() => rutaHoja(vs, "MARZO 2026")).not.toThrow();
  });

  it("las plantillas no llevan vínculos externos ni autores personales", () => {
    for (const { plantilla: p } of Object.values(MATRICES_18D02)) {
      const zip = plantilla(p);
      const nombres = Object.keys(zip.files);
      expect(nombres.some((n) => n.includes("externalLink"))).toBe(false);
      expect(nombres).not.toContain("xl/calcChain.xml");
      const core = zip.file("docProps/core.xml")?.asText() || "";
      expect(core).not.toMatch(/<dc:creator>(?!SADEX)[^<]+<\/dc:creator>/);
      for (const n of nombres.filter((x) => /^xl\/comments\d*\.xml$/.test(x))) {
        expect([...zip.file(n)!.asText().matchAll(/<author>([^<]*)<\/author>/g)].every((m) => /^Autor \d+$/.test(m[1]))).toBe(true);
      }
      expect(zip.file("xl/workbook.xml")!.asText()).not.toMatch(/absPath|\[\d+\]/);
    }
  });
});

describe("catálogos de las matrices", () => {
  it("solo acepta valores idénticos al catálogo (sin tildes ni mayúsculas)", () => {
    expect(enCatalogo("violencia fisica", CAT_TIPO_CASO)).toBe("Violencia física");
    expect(enCatalogo("Violencia sexual", CAT_TIPO_CASO)).toBe("");
    expect(enCatalogo("", CAT_TIPO_CASO)).toBe("");
  });

  it("traduce grado, etnia, nacionalidad y discapacidad", () => {
    expect(gradoCatalogo("8vo EGB")).toBe("8vo año Básica");
    expect(gradoCatalogo("1ro BGU")).toBe("1er Año Bachillerato");
    expect(etniaCatalogo("MESTIZO")).toBe("Mestizo/a");
    expect(etniaCatalogo("INDIGENA")).toBe("Indígena");
    expect(etniaCatalogo(null)).toBe("");
    expect(nacionalidadCatalogo("ECUATORIANA")).toBe("Ecuatoriana");
    expect(nacionalidadCatalogo("ARGENTINA")).toBe("Otra");
    expect(nacionalidadCatalogo("")).toBe("");
    expect(discapacidad({ nee_types: '["NINGUNA"]' })).toEqual({ tiene: "No", tipo: "" });
    expect(discapacidad({ nee_types: '["VISUAL"]' })).toEqual({ tiene: "Si", tipo: "Discapacidad Sensorial (visual y auditiva)" });
    expect(discapacidad({ nee_types: '["FISICA","INTELECTUAL"]' })).toEqual({ tiene: "Si", tipo: "Multidiscapacidad" });
    expect(discapacidad({ nee_types: "[]" })).toEqual({ tiene: "", tipo: "" });
  });

  it("tipo de caso: solo equivalencias exactas", () => {
    const c = (risk_type: string, risk_type_other: string | null = null) => ({ risk_type, risk_type_other }) as Pick<CaseFileRow, "risk_type" | "risk_type_other">;
    expect(tipoCasoCatalogo(c("VIOLENCIA_ESCOLAR_BULLYING"))).toBe("Acoso escolar");
    expect(tipoCasoCatalogo(c("EMBARAZO_ADOLESCENTE"))).toBe("Embarazo");
    expect(tipoCasoCatalogo(c("SALUD_MENTAL"))).toBe("");
    expect(tipoCasoCatalogo(c("OTRO", "Trabajo infantil"))).toBe("Trabajo Infantil");
    expect(tipoCasoCatalogo(c("VIOLENCIA_INTRAFAMILIAR"), ["Física"])).toBe("Violencia física");
    expect(tipoCasoCatalogo(c("VIOLENCIA_INTRAFAMILIAR"), ["Física", "Psicológica"])).toBe("");
  });

  it("instancias legales por código o texto libre", () => {
    const l = instanciasLegales(JSON.stringify([
      { instancia: "FISCALIA", fecha_denuncia: "2026-02-01", numero_denuncia: "123", medidas: "" },
      { instancia: "DECE / Distrito Educativo 18D02", medidas: "Medidas administrativas" },
    ]));
    expect(l.fiscalia?.numero_denuncia).toBe("123");
    expect(l.junta).toBeUndefined();
    expect(l.medidas).toBe(false); // las medidas administrativas del DECE no cuentan
    expect(instanciasLegales(JSON.stringify([{ instancia: "JUNTA_CANTONAL", medidas: "Boleta de auxilio" }])).medidas).toBe(true);
  });

  it("edad cumplida en años y meses", () => {
    expect(edadEn("2012-05-20", "2026-05-19")).toEqual({ anios: 13, meses: 11 });
    expect(edadEn("2012-05-20", "2026-05-20")).toEqual({ anios: 14, meses: 0 });
    expect(edadEn(null, "2026-05-20")).toBeNull();
  });
});

describe("filas de las matrices", () => {
  it("socialización: participantes en la columna del actor o en observaciones", () => {
    expect(columnaActor("Estudiantes de básica superior")).toBe("I");
    expect(columnaActor("Docentes y padres de familia")).toBe("");
    const f = filaSocializacion({ title: "Rutas de violencia", prevention_theme: "DROGAS", date: "2026-03-10", target_audience: "Estudiantes", participants_count: 30 }, ie);
    expect(f).toMatchObject({ C: "18H00000", E: "Uso y consumo de drogas", F: "Rutas de violencia", I: 30, H: { fecha: "2026-03-10" } });
    const g = filaSocializacion({ title: "Taller", prevention_theme: "VIOLENCIA", date: "2026-03-10", target_audience: "Comunidad", participants_count: 12 }, ie);
    expect(g.E).toBe("");
    expect(String(g.R)).toContain("Participantes: 12");
  });

  it("VS y embarazos: solo mujeres menores de 14 años", () => {
    const est = (birth_date: string, gender = "FEMENINO") =>
      ({ full_name: "Estudiante Prueba", document_id: "1800000000", birth_date, gender, course: "8vo EGB", address: "Calle 1", rep_phone: "0990000000" }) as StudentRow;
    const caso = { risk_type: "EMBARAZO_ADOLESCENTE", detection_date: "2026-03-01", created_at: "2026-03-01" } as CaseFileRow;
    const der = [{ institution: "Centro de Salud Tipo C", referral_date: "2026-03-02" }];
    const fila = filaVsEmbarazo({ caso, est: est("2012-06-01") }, ie, "2026-03-31", der)!;
    expect(fila).toMatchObject({ H: "13 años 9 meses", L: "SI", K: "", N: "SI", O: "02/03/2026", P: "Centro de Salud Tipo C", J: "8vo año Básica", F: "CÉDULA" });
    expect(filaVsEmbarazo({ caso, est: est("2012-03-01") }, ie, "2026-03-31", der)).toBeNull();
    expect(filaVsEmbarazo({ caso, est: est("2013-01-01", "MASCULINO") }, ie, "2026-03-31", der)).toBeNull();
  });
});
