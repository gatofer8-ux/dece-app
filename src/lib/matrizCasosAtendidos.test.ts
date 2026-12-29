import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "os";
import path from "path";
import ExcelJS from "exceljs";
import {
  clasificacionDesdeRiesgo,
  ordenarFilas,
  agruparPorProfesional,
  textoOficioMatriz,
  filasIncompletas,
  mesesDelAnio,
  mesValido,
  detalleValido,
  DETALLES,
  type FilaMatriz,
} from "./matrizCasosAtendidos";
import { construirExcelMatriz } from "./matrizCasosAtendidosExcel";

// Datos ficticios.
const fila = (p: Partial<FilaMatriz>): FilaMatriz => ({
  student_name: "ESTUDIANTE FICTICIO",
  course: "8VO EGB",
  parallel: "A",
  jornada: "MATUTINA",
  caso: "PSICOSOCIAL",
  detalle: "DIFICULTADES EMOCIONALES",
  observacion: "OBSERVACIÓN FICTICIA",
  profesional: "PSC. PROFESIONAL UNO",
  ...p,
});

describe("Matriz de casos atendidos (lógica)", () => {
  it("clasifica los tipos de riesgo de SADEX con las listas del formato", () => {
    expect(clasificacionDesdeRiesgo("CONSUMO_SUSTANCIAS").detalle).toBe(DETALLES.VULNERABILIDAD[12]);
    expect(clasificacionDesdeRiesgo("DIFICULTAD_APRENDIZAJE")).toEqual({ caso: "NEE", detalle: "DIFICULTADES ESPECÍFICAS DE APRENDIZAJE" });
    expect(clasificacionDesdeRiesgo("OTRO")).toEqual({ caso: "", detalle: "" });
    expect(detalleValido("NEE", "dificultades   específicas de aprendizaje")).toBe("DIFICULTADES ESPECÍFICAS DE APRENDIZAJE");
    expect(detalleValido("NEE", "DIFICULTADES EMOCIONALES")).toBe("");
  });

  it("ordena por profesional y, dentro, de Inicial a Bachillerato", () => {
    const r = ordenarFilas([
      fila({ student_name: "C", profesional: "PSC. B", course: "1RO BGU CIENCIAS" }),
      fila({ student_name: "B", profesional: "PSC. A", course: "10MO EGB" }),
      fila({ student_name: "A", profesional: "PSC. A", course: "INICIAL II" }),
      fila({ student_name: "D", profesional: "PSC. A", course: "INICIAL I" }),
    ]);
    expect(r.map((x) => x.student_name)).toEqual(["D", "A", "B", "C"]);
    const g = agruparPorProfesional(r);
    expect(g.map((x) => [x.profesional, x.filas.length])).toEqual([
      ["PSC. A", 3],
      ["PSC. B", 1],
    ]);
  });

  it("el oficio cita el estándar y resume sin nombres de estudiantes", () => {
    const t = textoOficioMatriz({
      institucion: "Unidad Educativa Ficticia",
      anioLectivo: "2026-2027",
      fechaCorte: "2026-12-28",
      filas: [fila({ student_name: "NOMBRE QUE NO DEBE SALIR" }), fila({ caso: "NEE", detalle: "SITUACIONES DE VULNERABILIDAD", profesional: "PSC. DOS" })],
    });
    expect(t.asunto).toMatch(/actualizado al 28\/12\/2026/);
    expect(t.cuerpo).toMatch(/E\.D1\.C1\.DE2/);
    expect(t.cuerpo).toMatch(/total de 2 caso/);
    expect(t.cuerpo).toMatch(/PSC\. DOS: 1 caso/);
    expect(t.cuerpo).not.toMatch(/NOMBRE QUE NO DEBE SALIR/);
  });

  it("lista los meses del año lectivo hasta hoy y redacta el oficio del mes", () => {
    expect(mesesDelAnio("2026-09-01", "2027-06-30", "2026-12-28")).toEqual(["2026-12", "2026-11", "2026-10", "2026-09"]);
    expect(mesValido("2026-13")).toBeNull();
    const t = textoOficioMatriz({ institucion: "U.E. Ficticia", anioLectivo: "2026-2027", fechaCorte: "2026-12-28", filas: [fila({})], mes: "2026-12" });
    expect(t.asunto).toMatch(/casos gestionados en diciembre de 2026, año lectivo 2026-2027/);
    expect(t.cuerpo).toMatch(/correspondiente a los casos gestionados en diciembre de 2026/);
    expect(textoOficioMatriz({ institucion: "U.E. Ficticia", anioLectivo: "2026-2027", fechaCorte: "2026-12-28", filas: [] }).cuerpo).toMatch(/correspondiente al año lectivo 2026-2027/);
  });

  it("marca las filas incompletas", () => {
    expect(filasIncompletas([fila({ parallel: "", detalle: "" })])[0].faltan).toEqual(["paralelo", "detalle"]);
  });

  it("el Excel calca el formato: encabezados, listas, color por profesional y resumen", async () => {
    const buf = await construirExcelMatriz({
      filas: [fila({}), fila({ profesional: "PSC. DOS", student_name: "OTRO FICTICIO" })],
      cursos: ["8VO EGB", "INICIAL I"],
      profesionales: ["PSC. PROFESIONAL UNO", "PSC. DOS"],
      institucion: "Unidad Educativa Ficticia",
      anioLectivo: "2026-2027",
      fechaCorte: "2026-12-28",
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Hoja1", "LISTAS", "RESUMEN"]);
    const ws = wb.getWorksheet("Hoja1")!;
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual([
      "N°",
      "NOMBRES Y APELLIDOS DEL ESTUDIANTE",
      "CURSO",
      "PARALELO",
      "JORNADA",
      "CASOS",
      "DETALLE",
      "OBSERVACIÓN",
      "PROFESIONAL DECE RESPONSABLE DEL CASO",
    ]);
    expect(ws.getCell("I2").value).toBe("PSC. DOS");
    const c2 = (ws.getCell("A2").fill as ExcelJS.FillPattern).fgColor?.argb;
    const c3 = (ws.getCell("A3").fill as ExcelJS.FillPattern).fgColor?.argb;
    expect(c2).not.toBe(c3);
    expect(ws.getCell("G2").dataValidation.formulae).toEqual(["INDIRECT($F2)"]);
    expect(wb.definedNames.getRanges("NEE").ranges.length).toBe(1);
    expect(wb.getWorksheet("RESUMEN")!.getCell("A2").value).toMatch(/E\.D1\.C1\.DE2/);
  });
});

describe("Matriz de casos atendidos (base de datos)", () => {
  const tmpDb = path.join(os.tmpdir(), `dece-matriz-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  const INST = "inst-matriz";
  let db: import("better-sqlite3").Database;
  let mod: typeof import("./matrizCasosAtendidosDb");

  beforeAll(async () => {
    vi.stubEnv("DATABASE_FILE", tmpDb);
    vi.stubEnv("NODE_ENV", "test");
    vi.resetModules();
    ({ db } = await import("./db"));
    mod = await import("./matrizCasosAtendidosDb");
    db.prepare("INSERT INTO institutions (id, name) VALUES (?, 'Unidad Educativa Ficticia')").run(INST);
    db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id, title_prefix) VALUES ('u-m','Profesional Ficticio','pm@ejemplo.test','h','DECE',?, 'Psc.')").run(INST);
    db.prepare("INSERT INTO school_years (id, institution_id, name, regime, start_date, end_date, is_active) VALUES ('sy-m', ?, '2026-2027', 'SIERRA_AMAZONIA', '2026-09-01', '2027-06-30', 1)").run(INST);
    const est = db.prepare("INSERT INTO students (id, institution_id, full_name, course, parallel, jornada) VALUES (?, ?, ?, '8VO EGB', 'A', 'MATUTINA')");
    est.run("s-1", INST, "Estudiante Uno Ficticio");
    est.run("s-2", INST, "Estudiante Dos Ficticio");
    const caso = db.prepare("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description, detection_date) VALUES (?, ?, ?, ?, 'u-m', ?, 'Caso ficticio', ?)");
    caso.run("c-1", INST, "C-1", "s-1", "CONSUMO_SUSTANCIAS", "2026-10-01");
    caso.run("c-2", INST, "C-2", "s-2", "SALUD_MENTAL", "2026-11-01");
    caso.run("c-viejo", INST, "C-0", "s-2", "OTRO", "2025-01-10");
    db.prepare("UPDATE case_files SET status = 'CERRADO', closed_at = '2025-03-01' WHERE id = 'c-viejo'").run();
  });

  it("sincroniza los expedientes del año lectivo y respeta las filas bloqueadas", () => {
    const m = mod.obtenerOCrearMatriz(INST, { id: "sy-m", name: "2026-2027" });
    const r1 = mod.sincronizarDesdeExpedientes(m);
    expect(r1.agregadas).toBe(2);
    const filas = mod.listarFilas(m.id);
    const uno = filas.find((f) => f.case_file_id === "c-1")!;
    expect(uno.student_name).toBe("ESTUDIANTE UNO FICTICIO");
    expect(uno.caso).toBe("VULNERABILIDAD");
    expect(uno.profesional).toBe("PSC. PROFESIONAL FICTICIO");

    mod.bloquearFila(uno.id, INST, true);
    db.prepare("UPDATE students SET course = '9NO EGB' WHERE id IN ('s-1','s-2')").run();
    const r2 = mod.sincronizarDesdeExpedientes(m);
    expect(r2).toMatchObject({ agregadas: 0, actualizadas: 1, bloqueadas: 1 });
    const despues = mod.listarFilas(m.id);
    expect(despues.find((f) => f.case_file_id === "c-1")!.course).toBe("8VO EGB");
    expect(despues.find((f) => f.case_file_id === "c-2")!.course).toBe("9NO EGB");
    expect(mod.actualizarFila(uno.id, INST, { ...(mod.validarFila({ student_name: "x" }).datos!) })).toBe(false);
  });

  it("la matriz bloqueada no se sincroniza", () => {
    const m = mod.obtenerOCrearMatriz(INST, { id: "sy-m", name: "2026-2027" });
    mod.bloquearMatriz(m.id, INST, true);
    expect(mod.sincronizarDesdeExpedientes(mod.obtenerMatriz(m.id, INST)!).agregadas).toBe(0);
    mod.bloquearMatriz(m.id, INST, false);
  });

  it("el enlace funciona solo activo y sin vencer, y registra el uso", () => {
    const m = mod.obtenerOCrearMatriz(INST, { id: "sy-m", name: "2026-2027" });
    const a = mod.crearAcceso(m, "Psc. Externa Ficticia", "2999-12-31", "u-m");
    expect(a.access_code).toMatch(/^[A-Z0-9]{10}$/);
    expect(mod.accesoPorCodigo(a.access_code.toLowerCase(), true)?.acceso.professional_name).toBe("PSC. EXTERNA FICTICIA");
    expect(mod.listarAccesos(m.id)[0].uses).toBe(1);
    mod.cambiarAcceso(a.id, INST, false);
    expect(mod.accesoPorCodigo(a.access_code)).toBeNull();
    const vencido = mod.crearAcceso(m, "Psc. Vencida", "2020-01-01", "u-m");
    expect(mod.accesoPorCodigo(vencido.access_code)).toBeNull();
    expect(mod.accesoPorCodigo("' OR 1=1 --")).toBeNull();
  });

  it("un caso de SADEX quitado no reaparece al actualizar y se puede restaurar", () => {
    const m = mod.obtenerOCrearMatriz(INST, { id: "sy-m", name: "2026-2027" });
    const dos = mod.listarFilas(m.id).find((f) => f.case_file_id === "c-2")!;
    expect(mod.eliminarFila(dos.id, INST)).toBe(true);
    mod.matrizAlDia(m);
    expect(mod.listarFilas(m.id).some((f) => f.case_file_id === "c-2")).toBe(false);
    expect(mod.contarExcluidas(m.id)).toBe(1);
    expect(mod.restaurarExcluidas(m.id, INST)).toBe(1);
    expect(mod.listarFilas(m.id).some((f) => f.case_file_id === "c-2")).toBe(true);
  });

  it("corrige la clasificación automática de víctima al precisar el rol, sin pisar la elegida a mano", () => {
    const m = mod.obtenerOCrearMatriz(INST, { id: "sy-m", name: "2026-2027" });
    const alta = db.prepare("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description, detection_date) VALUES (?, ?, ?, 's-1', 'u-m', 'VIOLENCIA_ESCOLAR_BULLYING', 'Caso ficticio', '2026-12-01')");
    alta.run("c-r1", INST, "C-R1");
    alta.run("c-r2", INST, "C-R2");
    mod.sincronizarDesdeExpedientes(m);
    const fila = (id: string) => mod.listarFilas(m.id).find((f) => f.case_file_id === id)!;
    expect(fila("c-r1").detalle).toBe(DETALLES.VULNERABILIDAD[1]);
    db.prepare("UPDATE vulnerability_matrix_rows SET detalle = ? WHERE case_file_id = 'c-r2'").run(DETALLES.VULNERABILIDAD[0]);
    db.prepare("UPDATE case_files SET student_role = 'PRESUNTA_AGRESORA' WHERE id IN ('c-r1','c-r2')").run();
    mod.sincronizarDesdeExpedientes(m);
    expect(fila("c-r1")).toMatchObject({ caso: "PSICOSOCIAL", detalle: "DIFICULTADES COMPORTAMENTALES" });
    expect(fila("c-r2").detalle).toBe(DETALLES.VULNERABILIDAD[0]);
    db.prepare("DELETE FROM vulnerability_matrix_rows WHERE case_file_id IN ('c-r1','c-r2')").run();
    db.prepare("DELETE FROM case_files WHERE id IN ('c-r1','c-r2')").run();
  });

  it("al abrirla se agregan sola los casos nuevos del mes", () => {
    const m = mod.obtenerOCrearMatriz(INST, { id: "sy-m", name: "2026-2027" });
    db.prepare("INSERT INTO students (id, institution_id, full_name, course) VALUES ('s-3', ?, 'Estudiante Tres Ficticio', '10MO EGB')").run(INST);
    db.prepare("INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, description, detection_date) VALUES ('c-3', ?, 'C-3', 's-3', 'u-m', 'EMBARAZO_ADOLESCENTE', 'Caso ficticio', '2026-12-20 09:00:00')").run(INST);
    mod.matrizAlDia(m);
    expect(mod.listarFilas(m.id).find((f) => f.case_file_id === "c-3")?.caso).toBe("VULNERABILIDAD");
  });

  it("filtra por mes los casos gestionados (detección, acciones o atenciones) y sin mes muestra todo el año", () => {
    const m = mod.obtenerOCrearMatriz(INST, { id: "sy-m", name: "2026-2027" });
    mod.matrizAlDia(m);
    db.prepare("INSERT INTO case_actions (id, case_file_id, author_id, date, type, description) VALUES ('a-1', 'c-1', 'u-m', '2026-12-05', 'Entrevista', 'Acción ficticia')").run();
    const dic = mod.filasDelPeriodo(m.id, "2026-12").map((f) => f.case_file_id).sort();
    expect(dic).toEqual(["c-1", "c-3"]);
    expect(mod.filasDelPeriodo(m.id, "2026-11").map((f) => f.case_file_id)).toEqual(["c-2"]);
    expect(mod.filasDelPeriodo(m.id, null).length).toBe(mod.listarFilas(m.id).length);
  });

  it("valida las filas con las listas del formato", () => {
    expect(mod.validarFila({ student_name: "" }).error).toMatch(/estudiante/);
    expect(mod.validarFila({ student_name: "x", caso: "OTRA COSA" }).error).toMatch(/tipo de caso/);
    expect(mod.validarFila({ student_name: "x", caso: "NEE", detalle: "SUICIDIO" }).error).toMatch(/detalle/);
    expect(mod.validarFila({ student_name: "  ana  ficticia ", caso: "nee" }).datos?.student_name).toBe("ANA FICTICIA");
  });
});
