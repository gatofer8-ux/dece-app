import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import { CAMPOS_RPS, UBICACION_RPS, buscarEstudiantesRps, construirExcelRpsEis, datosDelFormulario, filaRpsEis, generarMatrizRpsEis, lugarDesdeTexto, relacionDesdeTexto } from "./matrizRpsEis";
import { nivelEducativo } from "./nivelEducativoRps";
import { CAT_GRADO, type CasoCompleto } from "./matrices18d02";
import { columnaANumero } from "./xlsxRelleno";
import { db } from "./db";
import type { InstitutionRow } from "./types";

const ruta = path.join(process.cwd(), "templates", "matriz_rps_eis.xlsx");
const zip = (b: Buffer) => new PizZip(b);
const hoja = (b: Buffer) => zip(b).file("xl/worksheets/sheet1.xml")!.asText();
const ie = { name: "UE Ficticia", amie_code: "18H00000" } as InstitutionRow;
const caso = (extra: object = {}, entrada: object = {}) =>
  ({
    caso: { risk_type: "VIOLENCIA_ESCOLAR_BULLYING", detection_date: "2026-10-01", created_at: "2026-10-01", ...extra },
    est: { full_name: "Estudiante Ficticia", document_id: "0000000000", gender: "Femenino", birth_date: "2014-01-01", course: "8VO EGB", ethnicity: "MESTIZO", nationality: "ECUATORIANA", nee_types: "[]" },
    entrada,
    planAtencion: { plan_date: "2026-10-05" },
    atenciones: ["INDIVIDUAL"],
  }) as unknown as CasoCompleto;

describe("Matriz RPS-EIS", () => {
  it("cada campo usa exactamente la lista desplegable de su columna en el formato", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(ruta);
    const lista = wb.getWorksheet("LISTA DE DATOS")!;
    const xml = hoja(fs.readFileSync(ruta));
    const porColumna = new Map<string, string[]>();
    for (const m of xml.matchAll(/<xm:f>'LISTA DE DATOS'!\$([A-Z]+)\$(\d+):\$[A-Z]+\$(\d+)<\/xm:f><\/x14:formula1><xm:sqref>([^<]+)</g)) {
      const opciones: string[] = [];
      for (let r = Number(m[2]); r <= Number(m[3]); r++) opciones.push(String(lista.getCell(r, columnaANumero(m[1])).value));
      for (const rango of m[4].split(" ")) {
        const r = /^([A-Z]+)(\d+):([A-Z]+)/.exec(rango)!;
        if (Number(r[2]) !== 4) continue;
        for (const c of CAMPOS_RPS) {
          const n = columnaANumero(c.columna);
          if (n >= columnaANumero(r[1]) && n <= columnaANumero(r[3])) porColumna.set(c.columna, opciones);
        }
      }
    }
    for (const c of CAMPOS_RPS) expect([c.columna, porColumna.get(c.columna) ?? []]).toEqual([c.columna, [...c.opciones]]);
    const casos = wb.getWorksheet("CASOS")!;
    for (const c of CAMPOS_RPS) expect(casos.getCell(`${c.columna}3`).text.replace(/\s+/g, " ").trim()).toBe(c.etiqueta);
  });

  it("la plantilla no trae datos personales ni vínculos a otros archivos", () => {
    const z = zip(fs.readFileSync(ruta));
    expect(Object.keys(z.files).some((n) => /externalLink|calcChain/.test(n))).toBe(false);
    const todo = Object.keys(z.files).map((n) => z.files[n].asText()).join("");
    expect(todo).not.toMatch(/\b1[0-9]\d{8}\b(?=<\/t>)|\[1\]|absPath/);
    const casos = z.file("xl/worksheets/sheet1.xml")!.asText();
    expect(casos + z.file("xl/sharedStrings.xml")!.asText()).not.toMatch(/UNIDAD EDUCATIVA RUMI/);
    // Sin la fila «Ejemplo»: la primera fila está en blanco.
    for (const c of ["A4", "G4", "O4", "Y4"]) expect(casos).toMatch(new RegExp(`<c r="${c}"[^>]*/>`));
  });

  it("solo cambian las celdas llenadas: el resto del archivo es el formato", () => {
    const a = zip(fs.readFileSync(ruta));
    const b = zip(construirExcelRpsEis([filaRpsEis(caso(), ie)]));
    for (const n of Object.keys(a.files)) if (n !== "xl/worksheets/sheet1.xml") expect(b.files[n].asText()).toBe(a.files[n].asText());
    const resto = (x: string) => x.replace(/<row [^>]*?r="4"[\s\S]*?<\/row>/, "").replace(/<dimension[^>]*>/, "");
    expect(resto(b.file("xl/worksheets/sheet1.xml")!.asText())).toBe(resto(a.file("xl/worksheets/sheet1.xml")!.asText()));
  });

  it("llena la fila 4 con opciones de lista, fecha con formato y nivel educativo", async () => {
    const f = filaRpsEis(caso({}, { rps_data: JSON.stringify({ derivacion_medica: "No", espacio_interaccion: "inventado" }) }), ie);
    expect(f).toMatchObject({ G: "18H00000", S: "Acoso escolar", T: "", Y: "Estudiante Ficticia", Z: "8vo año Básica", AB: "Femenino", AC: "Mestizo/a", AD: "Ecuatoriana", AH: "Plan de atención y seguimiento psicosocial", AL: "No", AM: "Individual" });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(construirExcelRpsEis([f]) as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("CASOS")!;
    expect(ws.getCell("O4").value).toBeInstanceOf(Date);
    expect((ws.getCell("AA4").value as ExcelJS.CellFormulaValue).result).toBe("Básica Superior");
    expect(ws.getCell("A4").value).toBeNull();
    expect((ws.getCell("X4").value as ExcelJS.CellFormulaValue).formula).toBe('IF(W4="","",DATEDIF(W4,TODAY(),"Y"))');
    expect(CAT_GRADO.map(nivelEducativo)).toEqual(["Inicial", "Inicial", "Preparatoria", ...Array(3).fill("Básica elemental"), ...Array(3).fill("Básica media"), ...Array(3).fill("Básica Superior"), ...Array(3).fill("Bachillerato")]);
  });

  it("la ubicación sale del AMIE con funciones, también en las filas vacías", async () => {
    const f = filaRpsEis(caso(), { name: "Nombre en SADEX", amie_code: "18h00905" } as InstitutionRow);
    const sinCatalogo = filaRpsEis(caso(), { name: "UE «A & B»", amie_code: "18H99999" } as InstitutionRow);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(construirExcelRpsEis([f, f, sinCatalogo]) as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("CASOS")!;
    const amie = wb.getWorksheet("AMIE")!;
    expect(amie.state).toBe("hidden");
    const n = amie.rowCount;
    const celda = (c: string) => ws.getCell(c).value as ExcelJS.CellFormulaValue;
    for (const [col, o] of Object.entries(UBICACION_RPS)) {
      for (const r of [4, 5, 7, 519]) expect(celda(`${col}${r}`).formula).toBe(`IF($G${r}="","",IFERROR(INDEX(AMIE!$${o}$2:$${o}$${n},MATCH($G${r},AMIE!$A$2:$A$${n},0))&"",""))`);
    }
    const esperado = { B: "ZONA 3", C: "TUNGURAHUA", D: "AMBATO", F: "18D01 Ambato 1", H: "CENTRO DE EDUCACION INICIAL TIA TITY", I: "Particular", J: "Educación Regular", K: "Particular", L: "Sierra", M: "Intercultural", N: "Presencial" };
    for (const r of [4, 5]) for (const [col, v] of Object.entries(esperado)) expect(celda(`${col}${r}`).result).toBe(v);
    expect(ws.getCell("H6").value).toBe("UE «A & B»");
  }, 30000);

  it("si el estudiante es la presunta persona agresora, va en las columnas de infractora", () => {
    const f = filaRpsEis(caso({ student_role: "PRESUNTA_AGRESORA" }, { student_ethnicity: "Mestizo/a" }), ie);
    expect(f).toMatchObject({ Y: "", V: "", Z: "", AC: "", AH: "", AO: "Estudiante Ficticia", AS: "Plan de atención y seguimiento psicosocial", AX: "Individual" });
  });

  const leer = (o: Record<string, string>) => (k: string) => o[k] ?? null;
  it("rechaza valores que no están en la lista", () => {
    expect(() => datosDelFormulario(caso(), ie, leer({ case_type: "Otra cosa" }))).toThrow(/no es un valor válido/);
    expect(() => datosDelFormulario(caso(), ie, leer({ infractor_edad: "abc" }))).toThrow(/no es un valor válido/);
  });

  it("guarda solo lo que difiere del expediente, y lo dejado en blanco queda en blanco", () => {
    const c = caso();
    const { tabla, rps } = datosDelFormulario(c, ie, leer({ case_type: "Acoso escolar", sexo: "Femenino", student_ethnicity: "", pedagogico: "Otro", grado: "", victima_nombre: "Otra persona" }));
    expect(rps).toEqual({ modo: "victima", student_ethnicity: "", pedagogico: "Otro", grado: "" });
    expect(tabla).toEqual({ case_type: "Acoso escolar", student_ethnicity: null });
    const f = filaRpsEis({ ...c, entrada: { ...tabla, rps_data: JSON.stringify(rps) } } as unknown as CasoCompleto, ie);
    expect(f).toMatchObject({ S: "Acoso escolar", Y: "Estudiante Ficticia", Z: "", AB: "Femenino", AC: "", AJ: "Otro" });
  });

  it("lo elegido como víctima no pasa a la otra persona si cambia el rol", () => {
    const rps_data = JSON.stringify({ modo: "victima", student_ethnicity: "Indígena", infractor_nombre: "Otra Persona", espacio_interaccion: "Ambos" });
    const f = filaRpsEis(caso({ student_role: "PRESUNTA_AGRESORA" }, { rps_data }), ie);
    expect(f).toMatchObject({ AC: "", AO: "Estudiante Ficticia", T: "Ambos" });
  });

  it("propone según los textos del expediente solo en el formulario", () => {
    const c = { ...caso(), vr: { violence_types: "[]", incident_place: "Patio de recreo", perpetrator_relationship: "Compañero de aula", perpetrator_name: "Persona Ficticia" } } as unknown as CasoCompleto;
    expect(filaRpsEis(c, ie, true)).toMatchObject({ T: "Físico (presencial)", U: "Patio dentro de la IE", AO: "Persona Ficticia", AR: "Compañero/a de aula" });
    expect(filaRpsEis(c, ie)).toMatchObject({ T: "", U: "", AR: "" });
    expect(lugarDesdeTexto("Aula y patio")).toBe("");
    expect(lugarDesdeTexto("En su domicilio")).toBe("Hogar");
    expect(relacionDesdeTexto("Padrastro")).toBe("Pariente");
  });

  it("exporta el mes pedido y deja fuera la violencia sexual", () => {
    db.prepare("INSERT INTO institutions (id, name, amie_code) VALUES ('i-rps', 'UE Ficticia', '18H00000')").run();
    db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-rps','Profesional','rps@ejemplo.test','h','DECE','i-rps')").run();
    db.prepare("INSERT INTO students (id, institution_id, full_name, course) VALUES ('s-rps', 'i-rps', 'Estudiante Ficticia', '8VO EGB')").run();
    const c = db.prepare("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description) VALUES (?, 'i-rps', ?, 's-rps', 'u-rps', ?, 'd')");
    c.run("c-a", "A", "EMBARAZO_ADOLESCENTE");
    c.run("c-b", "B", "VIOLENCIA_SEXUAL");
    const e = db.prepare("INSERT INTO case_risk_matrix_entries (id, case_file_id, institution_id, report_month, case_type) VALUES (?, ?, 'i-rps', '2026-12', ?)");
    e.run("e-a", "c-a", "Maternidad");
    e.run("e-b", "c-b", "Violencia sexual");
    const r = generarMatrizRpsEis("i-rps", "2026-12");
    expect(r.filas).toBe(1);
    expect(/<c r="S4"[^>]*>.*?<\/c>/.exec(hoja(r.buffer))![0]).toContain("Maternidad");
    expect(generarMatrizRpsEis("i-rps", "2026-11").filas).toBe(0);
  });

  it("busca a la otra persona entre los estudiantes de la institución y trae su ficha", () => {
    db.prepare("INSERT INTO institutions (id, name) VALUES ('i-rps2', 'Otra')").run();
    const e = db.prepare("INSERT INTO students (id, institution_id, full_name, document_id, birth_date, gender, course, parallel, ethnicity) VALUES (?, ?, ?, '0000000001', '2013-01-01', 'Masculino', ?, 'A', 'MESTIZO')");
    e.run("s-otro", "i-rps", "Álvarez Ficticio José", "8VO EGB");
    e.run("s-ajeno", "i-rps2", "Álvarez Ajeno José", "8VO EGB");
    const base = caso({ id: "c-a", institution_id: "i-rps" });
    const c = { ...base, est: { ...base.est, id: "s-rps", parallel: "A" } } as CasoCompleto;

    expect(buscarEstudiantesRps(c, ie, "al")).toEqual([]);
    const r = buscarEstudiantesRps(c, ie, "jose alvarez");
    expect(r.map((x) => x.id)).toEqual(["s-otro"]);
    expect(r[0].valores).toEqual({ infractor_documento: "0000000001", infractor_nombre: "Álvarez Ficticio José", infractor_edad: "13", infractor_genero: "Masculino", infractor_relacion: "Compañero/a de aula" });
    // No se ofrece al propio estudiante del caso.
    expect(buscarEstudiantesRps(c, ie, "Estudiante Ficticia")).toEqual([]);

    const agresora = { ...c, caso: { ...c.caso, student_role: "PRESUNTA_AGRESORA" }, est: { ...c.est, parallel: "B" } } as CasoCompleto;
    expect(buscarEstudiantesRps(agresora, ie, "0000000001")[0].valores).toMatchObject({ victima_nombre: "Álvarez Ficticio José", victima_nacimiento: "2013-01-01", grado: "8vo año Básica", student_ethnicity: "Mestizo/a", infractor_relacion: "Estudiantes del establecimiento" });
  });

  it("trae el plan de la otra persona solo si tiene un único expediente abierto con ese rol", () => {
    const base = caso({ id: "c-a", institution_id: "i-rps" });
    const c = { ...base, est: { ...base.est, id: "s-rps" } } as CasoCompleto;
    const nuevo = db.prepare("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description, student_role) VALUES (?, 'i-rps', ?, 's-otro', 'u-rps', 'VIOLENCIA_ESCOLAR_BULLYING', 'd', 'PRESUNTA_AGRESORA')");
    nuevo.run("c-o1", "O1");
    db.prepare("INSERT INTO case_risk_matrix_entries (id, case_file_id, institution_id, report_month, case_type, rps_data) VALUES ('e-o', 'c-o1', 'i-rps', '2026-10', 'Acoso escolar', ?)").run(JSON.stringify({ modo: "infractora", infractor_atencion: "Familiar" }));
    expect(buscarEstudiantesRps(c, ie, "alvarez")[0].valores.infractor_atencion).toBe("Familiar");
    nuevo.run("c-o2", "O2");
    expect(buscarEstudiantesRps(c, ie, "alvarez")[0].valores.infractor_atencion).toBeUndefined();
  });
});
