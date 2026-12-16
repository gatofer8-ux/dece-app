import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { rutaHoja } from "./xlsxRelleno";
import { rellenar18d02 } from "./formatos18d02";
import {
  diasHabilesDelMes,
  semanasDelMes,
  fechaLarga,
  periodoTexto,
  parseDiasHoras,
  columnasDia,
  generarHorasComplementarias18d02,
  datosVerificables18d02,
  minutosDeFranja,
  fechaVerificables,
  JORNADA_PRESENCIAL,
  type HorasComplementariasRow,
} from "./formatos18d02HorasComplementarias";

const PLANTILLA = path.join(process.cwd(), "templates", "estandares-18d02", "horas_complementarias.xlsx");

function celda(zip: PizZip, ref: string): string {
  const xml = zip.file(rutaHoja(zip, "PLANIFICACIÓN"))!.asText();
  const m = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`).exec(xml);
  if (!m || !m[2]) return "";
  const textos = (frag: string) => [...frag.matchAll(/<t(?: [^>]*)?>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("");
  if (/t="inlineStr"/.test(m[1])) return textos(m[2]);
  const v = /<v>([\s\S]*?)<\/v>/.exec(m[2])?.[1] ?? "";
  if (/t="s"/.test(m[1])) return textos([...zip.file("xl/sharedStrings.xml")!.asText().matchAll(/<si>([\s\S]*?)<\/si>/g)][Number(v)][1]);
  return v;
}

const plan = (mes: string, dias: unknown[]): HorasComplementariasRow =>
  ({
    id: "h1",
    institution_id: "i1",
    user_id: "u1",
    month: mes,
    default_entry: "7H00",
    default_exit: "15H30",
    default_complementary: "13H30 - 15H30",
    days_json: JSON.stringify(dias),
    reviewed_by_name: "Persona C",
    reviewed_by_role: "COORDINACIÓN DECE",
    approved_by_name: "Persona D",
    approved_by_role: null,
    received_by_name: null,
    received_by_role: "INSPECCIÓN GENERAL",
  }) as unknown as HorasComplementariasRow;

describe("calendario del mes", () => {
  it("toma solo los días hábiles y los agrupa por semana", () => {
    expect(diasHabilesDelMes("2026-09")).toHaveLength(22);
    expect(semanasDelMes("2026-09").map((s) => s.length)).toEqual([4, 5, 5, 5, 3]);
    // Julio de 2026 empieza en miércoles: la quinta semana tiene 5 días (el formato solo traía 4 filas).
    expect(semanasDelMes("2026-07").map((s) => s.length)).toEqual([3, 5, 5, 5, 5]);
    expect(diasHabilesDelMes("2026-13")).toEqual([]);
  });

  it("escribe fechas y período como el formato", () => {
    expect(fechaLarga("2026-09-14")).toBe("14 de septiembre de 2026");
    expect(periodoTexto("2026-02")).toBe("Del 01 al 28 de febrero de 2026");
  });
});

describe("días", () => {
  it("descarta acciones vacías y datos mal formados", () => {
    expect(parseDiasHoras("no es json")).toEqual([]);
    const d = parseDiasHoras(JSON.stringify([{ fecha: "2026-09-01", acciones: [{ funcion: "", accion: "", verificable: "" }, { accion: "Algo" }] }, { x: 1 }]));
    expect(d).toHaveLength(1);
    expect(d[0].acciones).toEqual([{ funcion: "", accion: "Algo", verificable: "" }]);
  });

  it("usa la jornada habitual y no inventa horas complementarias en días sin acciones", () => {
    const p = plan("2026-09", []);
    const vacio = columnasDia(undefined, "2026-09-01", p);
    expect(vacio).toMatchObject({ A: "Martes", B: "1 de septiembre de 2026", C: "7H00", D: "15H30", E: "", F: "", I: "" });
    const presencial = columnasDia({ fecha: "2026-09-02", presencial: true, acciones: [] }, "2026-09-02", p);
    expect(presencial).toMatchObject({ E: "-", G: JORNADA_PRESENCIAL.accion, H: "Registro biométrico", I: "Institución educativa" });
    const dos = columnasDia(
      { fecha: "2026-09-03", acciones: [{ funcion: "F1", accion: "A1", verificable: "" }, { funcion: "F2", accion: "A2", verificable: "V2" }] },
      "2026-09-03",
      p
    );
    expect(dos.E).toBe("13H30 - 15H30");
    expect(dos.G).toBe("A1\n\nA2");
    expect(dos.H).toBe("—\n\nV2"); // las filas de cada acción quedan alineadas
  });
});

describe("Excel del distrito", () => {
  it("la plantilla no trae el ejemplo, la lista rota ni la autoría original", () => {
    const zip = new PizZip(fs.readFileSync(PLANTILLA));
    const todo = Object.keys(zip.files).filter((k) => k.endsWith(".xml")).map((k) => zip.file(k)!.asText()).join("\n");
    expect(todo).not.toMatch(/Huachi|Me Capacito|EJEMPLO|#REF!|Jimena/);
  });

  it("arma las semanas del mes con sus días, firmas y lista de lugares", () => {
    const zip = new PizZip(
      generarHorasComplementarias18d02(
        plan("2026-07", [
          { fecha: "2026-07-01", acciones: [{ funcion: "Articulación territorial.", accion: "Reunión <interinstitucional> & seguimiento", verificable: "Oficio" }], lugar: "Fuera de la institución educativa" },
        ]),
        { institucion: "UE Prueba", circuito: "C01", profesional: { nombre: "Profesional Uno", cargo: "Analista DECE" } }
      )
    );
    expect(celda(zip, "A1")).toBe("UE PRUEBA");
    expect(celda(zip, "A2")).toBe("DISTRITO / CIRCUITO: Distrito 18D02 / C01");
    expect(celda(zip, "A5")).toBe("PERÍODO DE EJECUCIÓN: Del 01 al 31 de julio de 2026");
    expect(celda(zip, "A6")).toBe("PROFESIONAL DECE: Profesional Uno — Analista DECE");
    expect(celda(zip, "A7")).toBe("SEMANA 1");
    expect(celda(zip, "A8")).toBe("DÍA");
    expect(celda(zip, "A9")).toBe("Miércoles");
    expect(celda(zip, "G9")).toBe("Reunión &lt;interinstitucional&gt; &amp; seguimiento");
    // 5 semanas × 2 filas de títulos + 23 días = 33 filas, 7–39 (el formato traía 34: 7–40).
    expect(celda(zip, "A33")).toBe("SEMANA 5");
    expect(celda(zip, "A39")).toBe("Viernes");
    expect(celda(zip, "B39")).toBe("31 de julio de 2026");
    expect(celda(zip, "E40")).toBe("Revisado por:");
    expect(celda(zip, "E45")).toBe("Persona C");
    expect(celda(zip, "G45")).toBe("Persona D");
    expect(celda(zip, "G46")).toBe("RECTORADO"); // cargo del formato cuando no se indica otro
    const xml = zip.file(rutaHoja(zip, "PLANIFICACIÓN"))!.asText();
    expect(xml).toContain('<mergeCell ref="A33:I33"/>');
    expect(xml).toMatch(/<dataValidation type="list"[^>]*sqref="I9 I10 I11 /);
    expect(zip.file("xl/workbook.xml")!.asText()).toContain("$A$1:$I$46");
    // Las líneas de firma (dibujos) suben una fila con la tabla.
    const dibujo = zip.file("xl/drawings/drawing1.xml")!.asText();
    expect(dibujo).toContain("<xdr:row>42</xdr:row>");
    expect(dibujo).toMatch(/<xdr:from><xdr:col>7<\/xdr:col><xdr:colOff>\d+<\/xdr:colOff><xdr:row>0<\/xdr:row>/); // el logo no se mueve
  });
});

describe("informe de verificables (cumplimiento)", () => {
  // Datos ficticios. Septiembre de 2026: semana 1 = martes 1 a viernes 4.
  const dias = [
    {
      fecha: "2026-09-01",
      acciones: [{ funcion: "Articulación territorial.", accion: "Reunión ficticia A", verificable: "Oficio ficticio" }],
      lugar: "Fuera de la institución educativa",
      almuerzo: "13H00 - 13H30",
      tiempo: "120",
      observacion: "Los archivos reposan en la carpeta ficticia 1",
      anexos: ["Oficio ficticio entregado", "Hoja de ruta ficticia"],
    },
    { fecha: "2026-09-03", presencial: true, tiempo: "120" },
    { fecha: "2026-09-08", acciones: [{ funcion: "F", accion: "Acción semana 2", verificable: "V" }], anexos: ["Captura ficticia"] },
  ];
  const base = { circuito: "C01", ciudad: "Ambato", profesional: { nombre: "Profesional Ficticio", cargo: "Analista DECE" }, entrega: "2026-09-07" };

  it("lee minutos de la franja y escribe la fecha como el formato", () => {
    expect(minutosDeFranja("13H30 - 15H30")).toBe(120);
    expect(minutosDeFranja("7:00-8:15")).toBe(75);
    expect(minutosDeFranja("15H30 - 13H30")).toBeNull();
    expect(minutosDeFranja("tarde")).toBeNull();
    expect(fechaVerificables("2026-09-01")).toBe("01 de septiembre, 2026");
  });

  it("conserva los campos de cumplimiento al leer los días", () => {
    const [d] = parseDiasHoras(JSON.stringify([{ ...dias[0], anexos: ["  x ", "", 3] }]));
    expect(d).toMatchObject({ almuerzo: "13H00 - 13H30", tiempo: "120", observacion: "Los archivos reposan en la carpeta ficticia 1", anexos: ["x"] });
  });

  it("informe de una semana: solo sus días, período y anexos numerados con su fecha", () => {
    const d = datosVerificables18d02(plan("2026-09", dias), { ...base, semana: 1 });
    expect(d.periodo).toBe("Del 01 al 04 de septiembre de 2026");
    expect(d.semanas).toHaveLength(1);
    expect(d.semanas[0].titulo).toBe("SEMANA 1");
    expect(d.semanas[0].dias.map((x) => x.dia)).toEqual(["Martes", "Miércoles", "Jueves", "Viernes"]);
    expect(d.semanas[0].dias[0]).toMatchObject({
      fecha: "01 de septiembre, 2026",
      almuerzo: "13H00 - 13H30",
      complementarias: "13H30 - 15H30",
      accion: "Reunión ficticia A",
      tiempo: "120",
      observaciones: "Los archivos reposan en la carpeta ficticia 1",
    });
    expect(d.semanas[0].dias[2]).toMatchObject({ accion: JORNADA_PRESENCIAL.accion, verificable: JORNADA_PRESENCIAL.verificable, tiempo: "120" });
    // Día sin datos: no se inventa nada.
    expect(d.semanas[0].dias[1]).toMatchObject({ accion: "", tiempo: "", observaciones: "", complementarias: "" });
    expect(d.anexos).toEqual([
      { titulo: "Anexo 1: Oficio ficticio entregado", fecha: "01/09/2026" },
      { titulo: "Anexo 2: Hoja de ruta ficticia", fecha: "01/09/2026" },
    ]);
    expect(d.hayAnexos).toBe(true);
    expect(d.lugar_fecha_entrega).toBe("AMBATO, 07 de septiembre del 2026");
    expect(d.distrito_circuito).toBe("Distrito 18D02 / C01");
    expect(d.firma_dece).toBe("Profesional Ficticio\nAnalista DECE");
    expect(d.firma_aprobado).toBe("Persona D");
    expect(d.firma_recibido).toBe("INSPECCIÓN GENERAL");
  });

  it("informe del mes: todas las semanas y numeración continua de anexos", () => {
    const d = datosVerificables18d02(plan("2026-09", dias), { ...base, semana: null });
    expect(d.periodo).toBe("Del 01 al 30 de septiembre de 2026");
    expect(d.semanas.map((x) => x.dias.length)).toEqual([4, 5, 5, 5, 3]);
    expect(d.anexos.map((a) => a.titulo)).toEqual(["Anexo 1: Oficio ficticio entregado", "Anexo 2: Hoja de ruta ficticia", "Anexo 3: Captura ficticia"]);
    expect(d.anexos[2].fecha).toBe("08/09/2026");
  });

  it("el Word repite tabla por semana, fila por día y fila por anexo", () => {
    const buf = rellenar18d02("verificables_horas", datosVerificables18d02(plan("2026-09", dias), { ...base, semana: null }));
    const xml = new PizZip(buf).file("word/document.xml")!.asText();
    const texto = (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, "")).join("|");
    expect(texto).not.toMatch(/[{}]/);
    // 1 encabezado + 5 semanas + firmas + anexos
    expect((xml.match(/<w:tbl>/g) || []).length).toBe(8);
    for (let n = 1; n <= 5; n++) expect(texto).toContain(`SEMANA ${n}`);
    expect(texto.match(/de septiembre, 2026/g)).toHaveLength(22);
    expect(texto).toContain("Anexo 3: Captura ficticia");
    expect(texto).toContain("AMBATO, 07 de septiembre del 2026");
    expect(texto).not.toContain("No se registraron anexos");
    // Las tablas de semanas quedan separadas (Word une tablas contiguas).
    expect(xml).not.toMatch(/<\/w:tbl><w:tbl>/);
  });

  it("sin anexos lo indica en lugar de dejar una tabla vacía", () => {
    const buf = rellenar18d02("verificables_horas", datosVerificables18d02(plan("2026-09", [dias[1]]), { ...base, semana: 1 }));
    const xml = new PizZip(buf).file("word/document.xml")!.asText();
    expect(xml).toContain("No se registraron anexos en este período.");
    expect((xml.match(/<w:tbl>/g) || []).length).toBe(3);
  });
});
