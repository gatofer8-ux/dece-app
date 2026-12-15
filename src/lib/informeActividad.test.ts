import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import {
  actividadDelInforme,
  bloques,
  ejeYDimension,
  fechaLarga,
  informeVacio,
  lista,
  parseBorrador,
  parseInforme,
  promptInforme,
  totalEstudiantes,
} from "./informeActividad";
import { generateInformeActividadDocx } from "./informeActividadDocx";
import { textoDeDocx } from "./guionTexto";

describe("informe de actividad – comunidad educativa", () => {
  it("parseInforme tolera datos vacíos o dañados y conserva lo válido", () => {
    const v = parseInforme("{no es json", "UE Ejemplo");
    expect(v.estandar).toBe("E.D2.C2.DE9");
    expect(v.objetivos.ENEIS).toContain("UE Ejemplo");
    const g = parseInforme(JSON.stringify({ proyecto: "DROGAS", cursos: [{ curso: "1ro A", estudiantes: "25" }], asistentes: { docentes: 2 } }), "X");
    expect(g.proyecto).toBe("DROGAS");
    expect(totalEstudiantes(g.cursos)).toBe(25);
    expect(g.asistentes.docentes).toBe(2);
    expect(parseInforme(JSON.stringify({ proyecto: "OTRO" }), "X").proyecto).toBe("");
  });

  it("separa párrafos, viñetas y subtítulos", () => {
    const b = bloques("Se desarrolló el taller.\n- Inicio: dinámica\n• Cierre: reflexión\nMomentos:");
    expect(b.map((x) => x.tipo)).toEqual(["parrafo", "vineta", "vineta", "subtitulo"]);
    expect(lista("- uno\n\n2do sin guion")).toEqual(["uno", "2do sin guion"]);
  });

  it("deduce eje, dimensión y eje de la actividad desde el estándar", () => {
    expect(ejeYDimension("E.D2.C2.DE9")).toEqual({ eje: "PROMOCION_PREVENCION", dimension: "ACOMPANAMIENTO" });
    expect(ejeYDimension("E.D2.C1.DE6")).toEqual({ eje: "CONSEJERIA", dimension: "ACOMPANAMIENTO" });
    expect(ejeYDimension("E.D4.C1.DE14").dimension).toBe("CONVIVENCIA");
    const inf = informeVacio("X");
    inf.proyecto = "VIOLENCIA";
    expect(actividadDelInforme(inf)).toEqual({ axis: "PREVENCION", theme: "VIOLENCIA" });
    expect(fechaLarga("2026-12-08")).toBe("08 de diciembre de 2026");
  });

  it("el prompt incluye el guion y prohíbe inventar; la respuesta se interpreta", () => {
    const p = promptInforme({ tema: "", proyecto: "Drogas", objetivo: "", cursos: "1ro A: 25", fecha: "", guion: "Momento 1: dinámica", descripcion: "" });
    expect(p).toContain("Momento 1: dinámica");
    expect(p).toContain("No inventes");
    const b = parseBorrador('```json\n{"tema":"“Mi plan”","contenidos":"Se hizo.\\n- Cierre: x","acuerdos":["a","b"],"compromisos":"c","logros":"d"}\n```');
    expect(b?.tema).toBe("Mi plan");
    expect(b?.acuerdos).toBe("a\nb");
    expect(parseBorrador("sin json")).toBeNull();
  });

  it("genera el Word con encabezado, tablas, marcas y firmas, sin marcadores sueltos", async () => {
    const inf = informeVacio("UE Ejemplo");
    Object.assign(inf, {
      proyecto: "ENEIS",
      fecha: "08 de diciembre de 2026",
      cursos: [{ curso: "Tercero BGU B", estudiantes: 30 }],
      contenidos: "Se desarrolló el taller.\n- Cierre: reflexión final",
      acuerdos: "Respetar los límites",
      logros: "Identificaron señales de alerta",
      revisado_nombre: "Revisora Ejemplo",
    });
    inf.asistentes.estudiantes = 30;
    const buf = await generateInformeActividadDocx({
      institucion: "UE Ejemplo",
      amie: "00H00000",
      anioLectivo: "2026-2027",
      numero: "001-DECE-IA-26/27",
      tema: "Taller & prueba <1>",
      informe: inf,
      elaborado: { nombre: "Analista Ejemplo", cargo: "Analista DECE" },
      aprobado: { nombre: "Rector Ejemplo", cargo: "Rector" },
      fotos: [{ buffer: Buffer.from("no es imagen") }],
    });
    const zip = new PizZip(buf);
    const texto = textoDeDocx(buf);
    expect(texto).toContain("ACTIVIDADES - COMUNIDAD EDUCATIVA N° 001-DECE-IA-26/27");
    expect(texto).toContain("E.D2.C2.DE9.");
    expect(texto).toContain("Taller & prueba <1>");
    expect(texto).toContain("Tercero BGU B: 30 estudiantes");
    expect(texto).toContain("Cierre: reflexión final");
    expect(texto).toContain("Revisora Ejemplo");
    expect(texto).toContain("[Adjuntar registro fotográfico]"); // la "foto" inválida se omite
    const header = zip.file("word/header2.xml")!.asText();
    expect(header).toContain("UE EJEMPLO");
    expect(header).toContain("00H00000");
    expect(zip.file("word/document.xml")!.asText()).not.toMatch(/@@|\{\{/);
    expect(header).not.toMatch(/\{\{/);
  });
});
