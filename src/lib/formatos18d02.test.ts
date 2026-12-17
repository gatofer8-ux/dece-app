import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { createHash } from "crypto";
import {
  areaTexto,
  conTitulo,
  datosAlerta18d02,
  datosConsentimiento18d02,
  edadEn,
  fechaDmy,
  fechaLarga18d02,
  jornadaTexto,
  marcaParen,
  nombreArchivo18d02,
  rellenar18d02,
  type Plantilla18d02,
} from "./formatos18d02";
import { CATEGORIAS_ALERTA_18D02 } from "./formatos18d02Catalogo";

const textoDocx = (buf: Buffer) =>
  (new PizZip(buf).file("word/document.xml")!.asText().match(/<w:t[^>]*>[^<]*<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, ""))
    .join("");

describe("utilidades del formato 18D02", () => {
  it("formatea fechas", () => {
    expect(fechaDmy("2026-12-14")).toBe("14/12/2026");
    expect(fechaLarga18d02("2026-03-05")).toBe("5 de marzo de 2026");
    expect(fechaLarga18d02("")).toBe("");
  });

  it("calcula la edad cumplida", () => {
    expect(edadEn("2012-12-15", "2026-12-14")).toBe("13 años");
    expect(edadEn("2012-12-14", "2026-12-14")).toBe("14 años");
    expect(edadEn("", "2026-12-14")).toBe("");
  });

  it("antepone Psic. solo cuando el nombre no trae título y nunca a un nombre vacío", () => {
    expect(conTitulo("Ana Pérez")).toBe("Psic. Ana Pérez");
    expect(conTitulo("Mg. Ana Pérez")).toBe("Mg. Ana Pérez");
    expect(conTitulo("Psic. Cl. Ana")).toBe("Psic. Cl. Ana");
    expect(conTitulo("")).toBe("");
  });

  it("la marca entre paréntesis ocupa siempre dos espacios", () => {
    expect(marcaParen(true)).toBe("X");
    expect(marcaParen(false)).toBe("  ");
    expect(jornadaTexto("VESPERTINA")).toBe("Vespertina");
  });

  it("deja las líneas punteadas que sobran", () => {
    expect(areaTexto("", 5, 50).lineas).toHaveLength(4);
    expect(areaTexto("a".repeat(120), 5, 50).lineas).toHaveLength(2);
    expect(areaTexto("x".repeat(1000), 3, 50).lineas).toHaveLength(0);
  });

  it("nombre de archivo sin tildes ni símbolos", () => {
    expect(nombreArchivo18d02("Ficha", "José Núñez")).toBe("Ficha_Jose_Nunez.docx");
    expect(nombreArchivo18d02("Ficha", "")).toBe("Ficha_estudiante.docx");
  });
});

describe("consentimiento 18D02", () => {
  const base = {
    estudiante: "Est Prueba", cedulaEstudiante: "", curso: "8vo A", jornada: "MATUTINA", fechaIso: "2026-12-14",
    representante: "Rep Prueba", cedulaRepresentante: "", telefono: "", profesional: "Ana", institucion: null,
  };
  it("marca cada autorización en su casilla y deja en blanco las pendientes", () => {
    const d = datosConsentimiento18d02({ ...base, servicio: "AUTORIZO", circulos: "NO_AUTORIZO", imagen: "PENDIENTE" });
    expect([d.a1_si, d.a1_no]).toEqual(["X", "  "]);
    expect([d.a2_si, d.a2_no]).toEqual(["  ", "X"]);
    expect([d.a3_si, d.a3_no]).toEqual(["  ", "  "]);
    expect(d.fecha_larga).toBe("14 de diciembre de 2026");
  });
});

describe("alerta 18D02", () => {
  const alerta = {
    student_name: "Est Prueba", student_grade: "8vo", student_parallel: "A", jornada: "MATUTINA",
    alerta_inestabilidad_emocional: 1, alerta_adolescente_ppl: 1, alerta_riesgo_psicosocial: 1,
    especificar_alerta: "Detalle", lugar_hecho: "Patio", fecha_hecho: "2026-12-01", lugar_fecha_hechos: "Narración",
    fecha_entrega_dece: "2026-12-02",
  };

  it("marca las casillas del formato distrital y lleva las demás al detalle", () => {
    const d = datosAlerta18d02(alerta, { formato: "alerta_docentes", profesional: "Ana", institucion: null });
    expect(d.c_inestabilidad).toBe(" X ");
    expect(d.c_adolescente_ppl).toBe(" X ");
    expect(d.c_movilidad).toBe("");
    expect(String(d.especificar)).toContain("Otras dificultades señaladas: Riesgo psicosocial.");
    expect(d.lugar_fecha).toBe("Patio, 01/12/2026");
    expect(d.curso).toBe("8vo");
    expect(d.j_m).toBe("X");
  });

  it("la ficha general lleva curso con paralelo y dificultades del formato", () => {
    const d = datosAlerta18d02(alerta, { formato: "alerta_general", profesional: "Ana", institucion: null });
    expect(d.curso).toBe("8vo A");
    expect(d.dificultad).toBe("Inestabilidad socioemocional; Adolescentes PPL o con medidas socioeducativas");
    expect(d.profesional).toBe("Psic. Ana");
  });

  it("sin lugar ni fecha separados usa la narración", () => {
    const d = datosAlerta18d02({ ...alerta, lugar_hecho: null, fecha_hecho: null }, { formato: "alerta_docentes", profesional: "", institucion: null });
    expect(d.lugar_fecha).toBe("Narración");
    expect(String(d.especificar)).not.toContain("Narración");
  });

  it("las 12 casillas corresponden a columnas distintas", () => {
    expect(new Set(CATEGORIAS_ALERTA_18D02.map((c) => c.columna)).size).toBe(12);
  });
});

describe("plantillas Word 18D02", () => {
  const plantillas: Plantilla18d02[] = [
    "consentimiento", "seguimiento", "observacion", "alerta_general", "alerta_docentes",
    "derivacion", "oficio_derivacion", "plan_atencion", "plan_atencion_nee", "entrevista_libre",
    "entrevista_estudiantes", "entrevista_representantes", "acta_socializacion",
    "informe_victimas", "plan_restitucion", "seguimiento_bimensual", "circulo", "extramural",
    "agenda_ovp", "agenda_derechos", "agenda_socioemocional", "agenda_promocion", "registro_ovp", "registro_derechos",
    "registro_docentes_socioemocional", "registro_docentes_promocion", "registro_estudiantes_promocion", "registro_familias", "registro_lineamientos",
    "constancia_ovp", "asesoramiento_autoridad", "proyecto_eje", "informe_proyecto", "seguimiento_nee", "ficha_estudiantil",
    "verificables_horas",
  ];
  /** Texto del cuerpo, encabezados y pies. */
  const textoCompleto = (buf: Buffer) => {
    const zip = new PizZip(buf);
    return Object.keys(zip.files)
      .filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))
      .map((n) => (zip.file(n)!.asText().match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, "")).join(""))
      .join(" ");
  };
  it.each(plantillas)("%s se llena sin marcadores sueltos ni datos de la institución de origen", (p) => {
    const vacia = [{}];
    const texto = textoCompleto(
      rellenar18d02(p, {
        estudiante: "ZZPRUEBA", filas: [], detalle_lineas: vacia, especificar_lineas: vacia, acciones: vacia,
        resp_a: vacia, resp_b: vacia, resp_c: vacia, resp_d: vacia, docentes: vacia, recomendaciones: vacia, acuerdos: vacia,
        victimas: vacia, implicados: vacia, instancias: vacia, procesos: [{ lineas: [{ vineta: true, texto: "x" }] }], relato: [""], agenda: vacia,
        constancias: vacia, renglones: vacia, renglones2: vacia, compromisos: vacia, firmas: vacia,
        cronograma: vacia, resultados: vacia, actividades: vacia, hermanos: vacia, estructura: vacia,
      })
    );
    expect(texto).not.toMatch(/[{}]/);
    expect(texto).not.toMatch(/Picaihua|Cipreses/i);
    // Caso de ejemplo que traía el plan de restitución del distrito
    // Datos de ejemplo de las agendas y registros del distrito
    expect(texto).not.toMatch(/septiembre de 2026|Inicial 1|Eje Información|Rumiñahui|Pichincha Alta|abril de 2027|Minuto Cívico|Noveno EGB|160 casos|1425 estudiantes|Arco Iris/i);
    expect(texto).not.toMatch(/Celiano|UELAM|1111111|180101820100591|esposo de la hermana|Más Unidos|HOMBRE O MUJER|Se debe escribir/i);
  });

  it("ninguna plantilla trae el pie con la dirección de la institución de origen", () => {
    // Imagen del pie del registro de promoción original (Av. Rumiñahui y Pichincha Alta, Ambato).
    const PIE_INSTITUCION_ORIGEN = "9e029c87";
    for (const p of plantillas) {
      const zip = new PizZip(rellenar18d02(p, {}));
      for (const n of Object.keys(zip.files).filter((f) => f.startsWith("word/media/"))) {
        const md5 = createHash("md5").update(zip.file(n)!.asUint8Array()).digest("hex").slice(0, 8);
        expect(md5, `${p} ${n}`).not.toBe(PIE_INSTITUCION_ORIGEN);
      }
    }
  });

  it("las plantillas no guardan el autor del documento original", () => {
    for (const p of plantillas) {
      const core = new PizZip(rellenar18d02(p, {})).file("docProps/core.xml")?.asText() || "";
      expect(core).not.toMatch(/<dc:creator>(?!SADEX)/);
    }
  });
});
