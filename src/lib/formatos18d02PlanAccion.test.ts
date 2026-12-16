import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { rutaHoja, reemplazarFilas, altoParaTexto } from "./xlsxRelleno";
import { getDefaultActionPlanItems } from "./actionPlan";
import { getDefaultBianualAxisItems } from "./strategicPlanBianual";
import { insumoKey } from "./evidence/insumos";
import {
  FILAS_PLAN_18D02,
  asignarFilasPlan18d02,
  claveDeItem,
  grupoDeItem,
  estadoAvance,
  generarPlanAccion18d02,
  generarSeguimientoPlan18d02,
  generarBianual18d02,
} from "./formatos18d02PlanAccion";
import type { ActionPlanItem, ActionPlanRow, StrategicBianualPlanRow } from "./types";

const DIR = path.join(process.cwd(), "templates", "estandares-18d02");
const ie = { nombre: "UE Prueba" };

/** Texto visible de una celda (cadena en línea, compartida o número). */
function celda(zip: PizZip, hoja: string, ref: string): string {
  const xml = zip.file(rutaHoja(zip, hoja))!.asText();
  const m = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`).exec(xml);
  if (!m || !m[2]) return "";
  const dec = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const textos = (frag: string) => [...frag.matchAll(/<t(?: [^>]*)?>([\s\S]*?)<\/t>/g)].map((x) => dec(x[1])).join("");
  if (/t="inlineStr"/.test(m[1])) return textos(m[2]);
  const v = /<v>([\s\S]*?)<\/v>/.exec(m[2])?.[1] ?? "";
  if (/t="s"/.test(m[1])) {
    const sst = [...zip.file("xl/sharedStrings.xml")!.asText().matchAll(/<si>([\s\S]*?)<\/si>/g)];
    return textos(sst[Number(v)][1]);
  }
  return v;
}

const planBase = (items: ActionPlanItem[]) =>
  ({
    id: "p1",
    institution_id: "i1",
    items_data: JSON.stringify(items),
    school_year_text: "2026-2027",
    students_count: 850,
    coordinator_name: "Coordinación <Prueba> & Cía",
    analysts_data: JSON.stringify([{ name: "Analista Uno", role: "Psicología" }]),
    evaluation_notes: "Evaluación del primer trimestre.",
    elaborated_by: JSON.stringify([{ name: "Persona A", role: "COORDINACIÓN DECE", date: "2026-09-15" }]),
    reviewed_by: JSON.stringify({ name: "Persona C", role: "Vicerrectorado", date: "2026-09-20" }),
    approved_by: JSON.stringify({ name: "Persona D", role: "Rectorado", date: "2026-09-25" }),
  }) as unknown as ActionPlanRow;

describe("plantillas E.D1.C3.DE5.", () => {
  it("no traen datos de otra institución, letras de nivel ni rutas de impresora", () => {
    for (const n of ["plan_accion_dece.xlsx", "seguimiento_plan_accion.xlsx", "plan_estrategico_bianual.xlsx"]) {
      const zip = new PizZip(fs.readFileSync(path.join(DIR, n)));
      const todo = Object.keys(zip.files)
        .filter((k) => k.endsWith(".xml") || k.endsWith(".rels"))
        .map((k) => zip.file(k)!.asText())
        .join("\n");
      expect(todo, n).not.toMatch(/Santa Rosa/i);
      expect(todo, n).not.toMatch(/E\.D\d\.C\d\.DE\d+\.[a-d](?![A-Za-z])/);
      expect(Object.keys(zip.files).some((k) => k.includes("printerSettings")), n).toBe(false);
      expect(zip.file("docProps/core.xml")!.asText(), n).not.toMatch(/openpyxl|>Ana<|>Usuario</);
    }
  });
});

describe("asignación de acciones a las filas del formato", () => {
  it("ubica las 34 acciones del plan por defecto y llena las 33 filas", () => {
    const items = getDefaultActionPlanItems();
    const { porFila, sinFila } = asignarFilasPlan18d02(items);
    expect(sinFila).toEqual([]);
    expect(FILAS_PLAN_18D02).toHaveLength(33);
    for (let i = 0; i < FILAS_PLAN_18D02.length; i++) expect(porFila.get(i)?.length, `fila ${FILAS_PLAN_18D02[i].filaPlan}`).toBeGreaterThan(0);
    const total = [...porFila.values()].reduce((n, l) => n + l.length, 0);
    expect(total).toBe(items.length);
  });

  it("reconoce códigos de acción, de estándar y la modalidad asincrónica", () => {
    expect(claveDeItem({ action: "AEP 4. Algo", expected_goal_standard: "" })).toBe("AEAP4");
    expect(claveDeItem({ action: "AEC 2. Asesoramiento", expected_goal_standard: "" })).toBe("AEC2");
    expect(claveDeItem({ action: "Dimensión de gestión", expected_goal_standard: "E.D1.C3.DE5. Ejecuta el plan" })).toBe("DE5");
    expect(claveDeItem({ action: "Asincrónica\nDuración: 2 horas", expected_goal_standard: "" })).toBe("ASINC");
    expect(grupoDeItem({ dimension: "GESTIÓN DOCUMENTAL", component: "Información y comunicación" })).toBe("DOCUMENTAL");
    expect(grupoDeItem({ dimension: "GESTIÓN", component: "Información y comunicación" })).toBe("INFORMACION");
  });

  it("informa las acciones que el formato no contempla", () => {
    const extra = { id: "x", dimension: "OTRA", component: "Proyecto propio", action: "Acción nueva", activities: "", target_population: "", expected_goal_standard: "", execution_term: "", supplies_inputs: "", responsible: "", observations: "" };
    const { sinFila } = asignarFilasPlan18d02([...getDefaultActionPlanItems(), extra]);
    expect(sinFila.map((i) => i.id)).toEqual(["x"]);
  });

  it("calcula el estado solo cuando hay insumos", () => {
    expect(estadoAvance(0, 0)).toEqual({ estado: "", fraccion: null });
    expect(estadoAvance(3, 0)).toEqual({ estado: "No iniciado", fraccion: 0 });
    expect(estadoAvance(3, 1)).toEqual({ estado: "En proceso", fraccion: 0.33 });
    expect(estadoAvance(2, 2)).toEqual({ estado: "Cumplido", fraccion: 1 });
  });
});

describe("Plan de Acción DECE (Excel del distrito)", () => {
  it("llena encabezado, filas de acciones, evaluación y firmas", () => {
    const items = getDefaultActionPlanItems();
    const { buffer } = generarPlanAccion18d02(planBase(items), ie);
    const zip = new PizZip(buffer);
    expect(celda(zip, "Hoja1", "D6")).toBe("UE Prueba");
    expect(celda(zip, "Hoja1", "B10")).toBe("Coordinación <Prueba> & Cía");
    expect(celda(zip, "Hoja1", "F10")).toContain("1. Analista Uno — Psicología");
    expect(celda(zip, "Hoja1", "B13")).toBe("2026-2027");
    expect(celda(zip, "Hoja1", "C14")).toBe("850");
    const aec2 = items.find((i) => claveDeItem(i) === "AEC2")!;
    expect(celda(zip, "Hoja1", "C20")).toBe(aec2.activities.trim());
    expect(celda(zip, "Hoja1", "A20")).toContain("AEC 2"); // la acción del formato queda
    expect(celda(zip, "Hoja1", "A87")).toBe("Evaluación del primer trimestre.");
    expect(celda(zip, "Hoja1", "A93")).toBe("Persona A");
    expect(celda(zip, "Hoja1", "G93")).toBe("15/09/2026");
    expect(celda(zip, "Hoja1", "A98")).toBe("Persona C");
    expect(celda(zip, "Hoja1", "A101")).toBe("Persona D");
  });
});

describe("Matriz de seguimiento del plan", () => {
  it("calcula estado y avance con las evidencias de los insumos", () => {
    const items = getDefaultActionPlanItems();
    const i0 = FILAS_PLAN_18D02.findIndex((f) => f.clave === "AEC2");
    const it0 = asignarFilasPlan18d02(items).porFila.get(i0)![0];
    it0.supplies_inputs = "Informe de la actividad\nRegistro de asistencia";
    const ev = new Map<string, unknown[]>([[`${it0.id}::${insumoKey("Informe de la actividad")}`, [{}]]]);
    const zip = new PizZip(generarSeguimientoPlan18d02(planBase(items), ie, ev).buffer);
    const H = "MATRIZ DE SEGUIMIENTO";
    expect(celda(zip, H, "A1")).toContain("UE PRUEBA");
    expect(celda(zip, H, "A2")).toContain("2026-2027");
    expect(celda(zip, H, "L5")).toBe("En proceso");
    expect(celda(zip, H, "M5")).toBe("0.5");
    expect(celda(zip, H, "N5")).toContain("Informe de la actividad");
    expect(celda(zip, H, "K5")).toBe(""); // la fecha ejecutada no se inventa
    expect(celda(zip, "TABLERO", "A1")).toContain("2026-2027");
  });
});

describe("Plan Estratégico Bianual", () => {
  const plan = {
    id: "b1",
    period_text: "2026-2028",
    coordinator_name: "Coordinación",
    analysts_data: JSON.stringify([{ name: "Analista Uno", role: "" }]),
    general_objective: "Objetivo general de prueba",
    specific_objectives: JSON.stringify(["Uno", "Dos"]),
    axis_items_data: JSON.stringify(getDefaultBianualAxisItems("2026", "2028")),
    elaborated_by: JSON.stringify([{ name: "Persona A", role: "", date: "2026-09-15" }]),
    reviewed_by: JSON.stringify({ name: "Persona C", role: "", date: "" }),
    approved_by: null,
  } as unknown as StrategicBianualPlanRow;

  it("rehace los ejes con sus filas y conserva las firmas al final", () => {
    const zip = new PizZip(generarBianual18d02(plan, ie));
    const xml = zip.file(rutaHoja(zip, "Hoja1"))!.asText();
    expect(celda(zip, "Hoja1", "A4")).toBe("Institución Educativa: UE Prueba");
    expect(celda(zip, "Hoja1", "B11")).toBe("Objetivo general de prueba");
    expect(celda(zip, "Hoja1", "B15")).toBe("1. Uno");
    expect(celda(zip, "Hoja1", "B16")).toBe("2. Dos");
    const items = getDefaultBianualAxisItems("2026", "2028");
    const ejes = new Set(items.map((i) => i.axis)).size;
    expect(ejes).toBe(4);
    // 4 encabezados de eje + 1 fila por meta, desde la fila 20.
    const ultimaEje = 20 + ejes + items.length - 1;
    expect(celda(zip, "Hoja1", "A20")).toContain("CONSEJER");
    expect(xml).toContain("ATENCIÓN PSICOSOCIAL");
    const corrimiento = ultimaEje - 47;
    expect(celda(zip, "Hoja1", `A${50 + corrimiento}`)).toBe("Persona A");
    expect(celda(zip, "Hoja1", `A${51 + corrimiento}`)).toBe(""); // sin «N/N»
    expect(celda(zip, "Hoja1", `A${56 + corrimiento}`)).toBe("Persona C");
    expect(xml).not.toContain("N/N");
    expect(new RegExp(`<dimension ref="A\\d+:J${62 + corrimiento}"`).test(xml)).toBe(true);
  });
});

describe("reemplazarFilas", () => {
  it("corre filas y combinaciones de abajo y rechaza hojas con fórmulas", () => {
    const zip = new PizZip(fs.readFileSync(path.join(DIR, "plan_estrategico_bianual.xlsx")));
    reemplazarFilas(zip, "Hoja1", 20, 47, [{ modelo: 38, valores: { A: "Meta" }, combinar: ["D:F", "G:J"] }]);
    const xml = zip.file(rutaHoja(zip, "Hoja1"))!.asText();
    expect(xml).toContain('<mergeCell ref="D20:F20"/>');
    expect(xml).toContain("<row r=\"35\"");
    expect(xml).not.toMatch(/<row r="(3[6-9]|[4-6]\d)"/); // 28 filas → 1: lo de abajo sube 27
    expect(() => {
      const z = new PizZip(fs.readFileSync(path.join(DIR, "seguimiento_plan_accion.xlsx")));
      reemplazarFilas(z, "RESUMEN POR ESTÁNDAR", 5, 6, []);
    }).toThrow();
    expect(altoParaTexto("", 10)).toBeGreaterThan(0);
  });
});
