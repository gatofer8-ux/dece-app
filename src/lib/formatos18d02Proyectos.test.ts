import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { rellenar18d02 } from "./formatos18d02";
import { datosInformeProyecto18d02, datosProyectoEje18d02, insertarFotos18d02, parrafos, parseCronograma, type DeceProjectRow } from "./formatos18d02Proyectos";
import type { ActivityReportRow } from "./types";

const texto = (buf: Buffer) => (new PizZip(buf).file("word/document.xml")!.asText().match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, "")).join("");

const informe = (extra: Partial<ActivityReportRow> = {}) =>
  ({
    report_date: "2026-12-15",
    report_number: "DECE-UE-003",
    responsible_name: "Profesional Prueba",
    responsible_role: "Analista DECE",
    tema: "Informe de prueba",
    legal_basis: "",
    scope_text: "Alcance uno.\n\nAlcance dos.",
    objective_general: "Objetivo general.",
    objectives_specific: "- Específico uno.\n- Específico dos.",
    development_analysis: "Desarrollo.",
    activity_name: "Taller de prueba",
    activity_date: "2026-12-14",
    activity_beneficiaries: "estudiantes de 10.º",
    participants_count: 30,
    advances: "Logro",
    critical_nodes: "Ninguno",
    conclusions: "- Conclusión uno.\n- Conclusión dos.",
    recommendations: "Autoridad institucional: continuar.",
    elaborated_by_name: "Profesional Prueba",
    elaborated_by_role: "Analista DECE",
    elaborated_date: "2026-12-15",
    approved_by_name: null,
    approved_by_role: null,
    approved_date: null,
    ...extra,
  }) as ActivityReportRow;

describe("informe de proyecto de prevención (18D02)", () => {
  it("cada línea es un párrafo y la tabla junta fecha, hora y beneficiarios", () => {
    const d = datosInformeProyecto18d02(informe(), "08:30");
    expect(d.alcance).toEqual([{ t: "Alcance uno." }, { t: "Alcance dos." }]);
    expect(d.objetivos).toEqual([{ t: "Objetivo general." }, { t: "- Específico uno." }, { t: "- Específico dos." }]);
    expect(d.actividades[0]).toEqual({ nombre: "Taller de prueba", fecha_hora: "14/12/2026 08h30", beneficiarios: "30 estudiantes de 10.º", logros: "Logro", dificultades: "Ninguno" });
    expect(d.elaborado).toBe("Profesional Prueba\nAnalista DECE");
    expect(d.aprobado).toBe("");
  });

  it("sin antecedentes en SADEX imprime los del formato del distrito; con antecedentes, solo los de SADEX", () => {
    const sin = texto(rellenar18d02("informe_proyecto", datosInformeProyecto18d02(informe())));
    expect(sin).toContain("Ley Orgánica de Educación Intercultural");
    const con = texto(rellenar18d02("informe_proyecto", datosInformeProyecto18d02(informe({ legal_basis: "Base legal escrita en SADEX." }))));
    expect(con).toContain("Base legal escrita en SADEX.");
    expect(con).not.toContain("Ley Orgánica de Educación Intercultural");
    expect(con).toContain("[[FOTOS]]");
  });

  it("las fotos reemplazan la marca de Anexos; sin fotos, la marca desaparece", async () => {
    const base = rellenar18d02("informe_proyecto", datosInformeProyecto18d02(informe()));
    const sinFotos = await insertarFotos18d02(base, []);
    expect(texto(sinFotos)).not.toContain("[[FOTOS]]");
    expect(texto(sinFotos)).toContain("ANEXOS");
    // PNG de 1×1 píxel
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const conFoto = await insertarFotos18d02(base, [{ buffer: png, caption: "Foto de prueba" }]);
    const zip = new PizZip(conFoto);
    expect(texto(conFoto)).toContain("Foto de prueba");
    expect(Object.keys(zip.files).some((n) => /^word\/media\/foto18d02_1\.png$/.test(n))).toBe(true);
    expect(zip.file("word/_rels/document.xml.rels")!.asText()).toContain("rIdFoto18d02_1");
  });
});

describe("proyecto por cada eje (18D02)", () => {
  const proyecto = (extra: Partial<DeceProjectRow> = {}) =>
    ({ id: "p", institution_id: "i", school_year_text: "2026-2027", axis: "Consejería", title: "Proyecto de vida", topic: "Tema", diagnosis: "Diagnóstico", delimitation: "Docentes\nEstudiantes", objective_general: "General", objectives_specific: "Uno\nDos\nTres", planning: "Plan", schedule_json: JSON.stringify([{ actividad: "Taller", recursos: "Proyector" }, { actividad: "" }]), expected_results: "Resultado", elaborated_by_name: "A", elaborated_by_role: "B", approved_by_name: null, approved_by_role: null, created_by: null, created_at: "", updated_at: "", ...extra }) as DeceProjectRow;

  it("completa la tabla hasta las filas del formato y pone en mayúsculas eje y título", () => {
    const d = datosProyectoEje18d02(proyecto());
    expect(d.eje).toBe("CONSEJERÍA");
    expect(d.titulo).toBe("PROYECTO DE VIDA");
    expect(d.cronograma).toHaveLength(7);
    expect(d.cronograma[0]).toEqual({ actividad: "Taller", recursos: "Proyector", responsables: "", tiempo: "", indicador: "" });
    expect(d.resultados).toEqual([{ t: "Resultado" }, { t: "" }, { t: "" }]);
    expect(d.delimitacion).toEqual([{ t: "Docentes" }, { t: "Estudiantes" }]);
  });

  it("descarta filas vacías y JSON inválido del cronograma", () => {
    expect(parseCronograma("no es json")).toEqual([]);
    expect(parseCronograma(JSON.stringify([{ actividad: " " }, { tiempo: "Mayo" }]))).toEqual([{ actividad: "", recursos: "", responsables: "", tiempo: "Mayo", indicador: "" }]);
    expect(parrafos("  \n a \n\n b ")).toEqual([{ t: "a" }, { t: "b" }]);
  });

  it("el Word se llena sin marcadores sueltos", () => {
    const t = texto(rellenar18d02("proyecto_eje", datosProyectoEje18d02(proyecto())));
    expect(t).toContain("PROYECTO: PROYECTO DE VIDA");
    expect(t).not.toMatch(/[{}]/);
    expect(t).not.toMatch(/160 casos|1425 estudiantes|Arco Iris/);
  });
});
