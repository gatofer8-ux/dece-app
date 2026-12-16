import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { rutaHoja } from "./xlsxRelleno";
import {
  diasHabilesDelMes,
  semanasDelMes,
  fechaLarga,
  periodoTexto,
  parseDiasHoras,
  columnasDia,
  generarHorasComplementarias18d02,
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
