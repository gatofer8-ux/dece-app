/**
 * E.D1.C3.DE5. del Distrito 18D02: Plan de Acción DECE, Matriz de seguimiento del plan y
 * Plan Estratégico Bianual, escritos sobre los Excel del distrito.
 *
 * Cada acción del plan de SADEX se ubica en la fila del formato que le corresponde por su
 * código (AEC 2, AEPP1, AEAP 4…) o por el estándar (DE1, DE5…), nunca por posición; las
 * acciones que el formato no contempla se informan en pantalla en vez de perderse.
 */
import PizZip from "pizzip";
import fs from "fs";
import path from "path";
import {
  llenarHoja,
  asegurarAltoFila,
  altoParaTexto,
  anchoRango,
  ajustarTexto,
  copiarEstilo,
  reemplazarFilas,
  generarXlsx,
  type FilaXlsx,
  type FilaNueva,
} from "./xlsxRelleno";
import { parseActionPlanItems, parseActionPlanAnalysts, parseActionPlanSignatories } from "./actionPlan";
import { parseBianualAxisItems, parseBianualSpecificObjectives, parseBianualAnalysts, parseBianualSignatories, STRATEGIC_BIANUAL_AXES } from "./strategicPlanBianual";
import { parseInsumos } from "./evidence/insumos";
import type { ActionPlanItem, ActionPlanRow, ActionPlanSignatory, StrategicBianualAxisItem, StrategicBianualPlanRow } from "./types";

const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const norm = (v: unknown) =>
  s(v)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ");

const fechaTexto = (iso: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(iso));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s(iso);
};

function abrir(nombre: string): PizZip {
  return new PizZip(fs.readFileSync(path.join(process.cwd(), "templates", "estandares-18d02", nombre)));
}

/* ───────────── filas del formato ───────────── */

export type GrupoPlan = "CONSEJERIA" | "PROMOCION" | "INCLUSION" | "ATENCION" | "DOCUMENTAL" | "INFORMACION" | "ORGANIZACIONAL" | "RED";

export interface FilaFormatoPlan {
  grupo: GrupoPlan;
  /** Código de la acción (AEC2, AEAP4…), del estándar (DE5…) o ASINC para la modalidad asincrónica. */
  clave: string;
  /** Fila en «FORMATO PLAN DE ACCION DECE». */
  filaPlan: number;
  /** Fila en «Matriz_Seguimiento_Plan_Acción_DECE». */
  filaSeguimiento: number;
}

const F = (grupo: GrupoPlan, clave: string, filaPlan: number, filaSeguimiento: number): FilaFormatoPlan => ({ grupo, clave, filaPlan, filaSeguimiento });

/** Las 33 filas de acciones del formato del distrito, en orden. */
export const FILAS_PLAN_18D02: FilaFormatoPlan[] = [
  F("CONSEJERIA", "AEC2", 20, 5), F("CONSEJERIA", "AEC1", 21, 6), F("CONSEJERIA", "ASINC", 23, 7),
  F("PROMOCION", "AEPP1", 28, 8), F("PROMOCION", "AEPP2", 29, 9), F("PROMOCION", "AEPP3", 30, 10), F("PROMOCION", "ASINC", 32, 11),
  F("INCLUSION", "AEI1", 37, 12), F("INCLUSION", "AEI2", 38, 13), F("INCLUSION", "AEI3", 39, 14), F("INCLUSION", "AEI4", 40, 15),
  F("INCLUSION", "AEI5", 41, 16), F("INCLUSION", "AEI6", 42, 17), F("INCLUSION", "ASINC", 44, 18),
  F("ATENCION", "AEAP1", 49, 19), F("ATENCION", "AEAP2", 50, 20), F("ATENCION", "AEAP3", 51, 21), F("ATENCION", "AEAP4", 52, 22),
  F("ATENCION", "AEAP5", 53, 23), F("ATENCION", "AERP6", 54, 24), F("ATENCION", "AERP7", 55, 25), F("ATENCION", "AERP8", 56, 26),
  F("ATENCION", "ASINC", 58, 27),
  F("DOCUMENTAL", "DE1", 62, 28), F("DOCUMENTAL", "DE2", 63, 29), F("DOCUMENTAL", "ASINC", 65, 30),
  F("INFORMACION", "DE3", 70, 31), F("INFORMACION", "DE4", 71, 32), F("INFORMACION", "ASINC", 73, 33), F("INFORMACION", "ASINC", 74, 34),
  F("ORGANIZACIONAL", "DE5", 78, 35),
  F("RED", "DE14", 82, 36), F("RED", "ASINC", 84, 37),
];

export function grupoDeItem(item: Pick<ActionPlanItem, "dimension" | "component">): GrupoPlan | null {
  const c = norm(item.component);
  const d = norm(item.dimension);
  if (c.includes("CONSEJER")) return "CONSEJERIA";
  if (c.includes("PROMOCI")) return "PROMOCION";
  if (c.includes("INCLUSI")) return "INCLUSION";
  if (c.includes("ATENCI")) return "ATENCION";
  if (c.includes("TRABAJO EN RED") || d.includes("CONVIVENCIA")) return "RED";
  if (c.includes("ORGANIZACIONAL")) return "ORGANIZACIONAL";
  if (c.includes("INFORMACI")) return d.includes("DOCUMENTAL") ? "DOCUMENTAL" : "INFORMACION";
  return null;
}

export function claveDeItem(item: Pick<ActionPlanItem, "action" | "expected_goal_standard">): string | null {
  const accion = norm(item.action);
  if (accion.startsWith("ASINCR")) return "ASINC";
  const m = /^(AEPP|AEAP|AERP|AEC|AEI|AEP)\s*\.?\s*(\d+)/.exec(accion);
  if (m) return (m[1] === "AEP" ? "AEAP" : m[1]) + m[2]; // «AEP 4» del formato es AEAP 4
  const e = /E\.D\d\.C\d\.DE(\d+)/.exec(norm(item.expected_goal_standard));
  return e ? `DE${e[1]}` : null;
}

export interface AsignacionPlan {
  /** Índice en FILAS_PLAN_18D02 → acciones de SADEX que van en esa fila. */
  porFila: Map<number, ActionPlanItem[]>;
  /** Acciones que el formato del distrito no contempla. */
  sinFila: ActionPlanItem[];
}

export function asignarFilasPlan18d02(items: ActionPlanItem[]): AsignacionPlan {
  const porFila = new Map<number, ActionPlanItem[]>();
  const sinFila: ActionPlanItem[] = [];
  const asincUsadas = new Map<GrupoPlan, number>();
  for (const it of items) {
    const g = grupoDeItem(it);
    const k = claveDeItem(it);
    if (!g || !k) {
      sinFila.push(it);
      continue;
    }
    let idx: number;
    if (k === "ASINC") {
      const candidatas = FILAS_PLAN_18D02.map((f, i) => ({ f, i })).filter((x) => x.f.grupo === g && x.f.clave === "ASINC");
      if (!candidatas.length) {
        sinFila.push(it);
        continue;
      }
      const usadas = asincUsadas.get(g) || 0;
      asincUsadas.set(g, usadas + 1);
      idx = candidatas[Math.min(usadas, candidatas.length - 1)].i; // si sobran, se juntan en la última
    } else {
      idx = FILAS_PLAN_18D02.findIndex((f) => f.grupo === g && f.clave === k);
      if (idx < 0) {
        sinFila.push(it);
        continue;
      }
    }
    porFila.set(idx, [...(porFila.get(idx) || []), it]);
  }
  return { porFila, sinFila };
}

/** Une el mismo campo de varias acciones sin repetir textos idénticos. */
function unir(items: ActionPlanItem[], campo: keyof ActionPlanItem): string {
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const it of items) {
    const t = s(it[campo]);
    if (!t || vistos.has(norm(t))) continue;
    vistos.add(norm(t));
    out.push(t);
  }
  return out.join("\n\n");
}

/** Texto de cada columna según el tipo de fila (en la modalidad asincrónica el formato corre las columnas). */
export function columnasFilaPlan(fila: FilaFormatoPlan, items: ActionPlanItem[]) {
  if (fila.clave === "ASINC") {
    return {
      acciones: unir(items, "activities"),
      actividades: unir(items, "target_population"),
      poblacion: unir(items, "expected_goal_standard"),
      plazo: unir(items, "execution_term"),
    };
  }
  return { acciones: "", actividades: unir(items, "activities"), poblacion: unir(items, "target_population"), plazo: unir(items, "execution_term") };
}

/* ───────────── Plan de Acción DECE ───────────── */

export interface DatosInstitucionPlan {
  nombre: string;
}

const firmante = (raw: string | null | undefined): ActionPlanSignatory | null => {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    return o && typeof o === "object" && !Array.isArray(o) ? (o as ActionPlanSignatory) : null;
  } catch {
    return null;
  }
};

export function generarPlanAccion18d02(plan: ActionPlanRow, ie: DatosInstitucionPlan): { buffer: Buffer; sinFila: ActionPlanItem[] } {
  const zip = abrir("plan_accion_dece.xlsx");
  const H = "Hoja1";
  const items = parseActionPlanItems(plan.items_data);
  const { porFila, sinFila } = asignarFilasPlan18d02(items);
  const analistas = parseActionPlanAnalysts(plan.analysts_data).filter((a) => s(a.name));
  const filas = new Map<number, FilaXlsx>();
  const poner = (r: number, v: FilaXlsx) => filas.set(r, { ...(filas.get(r) || {}), ...v });
  const ajustar: string[] = [];

  poner(6, { D: s(ie.nombre) });
  poner(10, { B: s(plan.coordinator_name), F: analistas.map((a, i) => `${i + 1}. ${s(a.name)}${s(a.role) ? ` — ${s(a.role)}` : ""}`).join("\n") });
  poner(13, { B: s(plan.school_year_text) });
  poner(14, { C: plan.students_count ? plan.students_count : "" });
  ajustar.push("B10", "F10");

  const W = { C: anchoRango(zip, H, "C:D"), E: anchoRango(zip, H, "E:F"), G: anchoRango(zip, H, "G:H"), I: anchoRango(zip, H, "I:J") };
  const altos = new Map<number, number>();
  FILAS_PLAN_18D02.forEach((f, i) => {
    const its = porFila.get(i);
    if (!its?.length) return;
    const t = columnasFilaPlan(f, its);
    if (f.clave === "ASINC") {
      poner(f.filaPlan, { C: t.acciones, E: t.actividades, G: t.poblacion, I: t.plazo });
      ajustar.push(`C${f.filaPlan}`, `E${f.filaPlan}`, `G${f.filaPlan}`, `I${f.filaPlan}`);
    } else {
      poner(f.filaPlan, { C: t.actividades, E: t.poblacion, I: t.plazo });
      ajustar.push(`C${f.filaPlan}`, `E${f.filaPlan}`, `I${f.filaPlan}`);
    }
    const alto = Math.max(
      altoParaTexto(f.clave === "ASINC" ? t.acciones : t.actividades, W.C),
      altoParaTexto(f.clave === "ASINC" ? t.actividades : t.poblacion, W.E),
      f.clave === "ASINC" ? altoParaTexto(t.poblacion, W.G) : 0,
      altoParaTexto(t.plazo, W.I)
    );
    altos.set(f.filaPlan, alto);
  });

  const notas = s(plan.evaluation_notes);
  if (notas) {
    poner(87, { A: notas });
    ajustar.push("A87");
    altos.set(87, altoParaTexto(notas, anchoRango(zip, H, "A:J")));
  }

  // Firmas: elaboración (3 filas), revisión y aprobación.
  const elaboran = parseActionPlanSignatories(plan.elaborated_by).filter((x) => s(x.name));
  [93, 94, 95].forEach((r, i) => {
    const grupo = i === 2 ? elaboran.slice(2) : elaboran[i] ? [elaboran[i]] : [];
    if (!grupo.length) return;
    poner(r, { A: grupo.map((g) => s(g.name)).join("\n"), C: grupo.map((g) => s(g.role)).filter(Boolean).join("\n") || undefined, G: grupo.map((g) => fechaTexto(g.date)).filter(Boolean).join("\n") });
    if (grupo.length > 1) ajustar.push(`A${r}`, `C${r}`, `G${r}`);
  });
  const revisa = firmante(plan.reviewed_by);
  if (revisa && s(revisa.name)) poner(98, { A: s(revisa.name), C: s(revisa.role), G: fechaTexto(revisa.date) });
  const aprueba = firmante(plan.approved_by);
  if (aprueba && s(aprueba.name)) poner(101, { A: s(aprueba.name), C: s(aprueba.role), G: fechaTexto(aprueba.date) });

  for (const r of [...filas.keys()].sort((a, b) => a - b)) {
    const v = Object.fromEntries(Object.entries(filas.get(r)!).filter(([, x]) => x !== undefined)) as FilaXlsx;
    llenarHoja(zip, H, r, [v]);
  }
  ajustarTexto(zip, H, ajustar);
  for (const [r, alto] of altos) {
    // La fila 65 está combinada con la 66 en el formato: el alto se reparte.
    asegurarAltoFila(zip, H, r, r === 65 ? alto - 67 : alto);
  }
  if (analistas.length > 3) asegurarAltoFila(zip, H, 10, altoParaTexto(filas.get(10)!.F as string, anchoRango(zip, H, "F:J")) - 30);
  return { buffer: generarXlsx(zip), sinFila };
}

/* ───────────── Matriz de seguimiento del plan ───────────── */

export interface AvanceAccion {
  total: number;
  cubiertos: number;
  /** Insumos con evidencia registrada en SADEX. */
  conEvidencia: string[];
}

/** Avance de una acción según sus insumos (medios de verificación) con evidencia registrada. */
export function avanceAccion(item: ActionPlanItem, evidenciasPorInsumo: Map<string, unknown[]>): AvanceAccion {
  const insumos = parseInsumos(item.supplies_inputs);
  const conEvidencia = insumos.filter((i) => (evidenciasPorInsumo.get(`${item.id}::${i.key}`)?.length || 0) > 0);
  return { total: insumos.length, cubiertos: conEvidencia.length, conEvidencia: conEvidencia.map((i) => i.text) };
}

export function estadoAvance(total: number, cubiertos: number): { estado: string; fraccion: number | null } {
  if (!total) return { estado: "", fraccion: null };
  const f = Math.min(cubiertos, total) / total;
  return { estado: f >= 1 ? "Cumplido" : f > 0 ? "En proceso" : "No iniciado", fraccion: Math.round(f * 100) / 100 };
}

export function generarSeguimientoPlan18d02(
  plan: ActionPlanRow,
  ie: DatosInstitucionPlan,
  evidenciasPorInsumo: Map<string, unknown[]>
): { buffer: Buffer; sinFila: ActionPlanItem[] } {
  const zip = abrir("seguimiento_plan_accion.xlsx");
  const H = "MATRIZ DE SEGUIMIENTO";
  const items = parseActionPlanItems(plan.items_data);
  const { porFila, sinFila } = asignarFilasPlan18d02(items);
  const anio = s(plan.school_year_text);

  const subtitulo = [
    "Seguimiento por Estándar de Calidad",
    anio ? `Período lectivo ${anio}` : "",
    plan.students_count ? `${plan.students_count.toLocaleString("es-EC")} estudiantes` : "",
    s(plan.coordinator_name) ? `Coordinación: ${s(plan.coordinator_name)}` : "",
  ].filter(Boolean).join(" · ");
  llenarHoja(zip, H, 1, [{ A: `MATRIZ DE SEGUIMIENTO DEL PLAN DE ACCIÓN DECE — ${s(ie.nombre).toUpperCase()}` }]);
  llenarHoja(zip, H, 2, [{ A: subtitulo }]);

  const W = { G: anchoRango(zip, H, "G"), H: anchoRango(zip, H, "H"), N: anchoRango(zip, H, "N"), O: anchoRango(zip, H, "O") };
  const ajustar: string[] = [];
  FILAS_PLAN_18D02.forEach((f, i) => {
    const its = porFila.get(i) || [];
    const r = f.filaSeguimiento;
    if (!its.length) return;
    const t = columnasFilaPlan(f, its);
    const actividad = t.actividades || t.acciones;
    const poblacion = t.poblacion;
    const responsables = unir(its, "responsible");
    let total = 0;
    let cubiertos = 0;
    const evidencias: string[] = [];
    for (const it of its) {
      const a = avanceAccion(it, evidenciasPorInsumo);
      total += a.total;
      cubiertos += a.cubiertos;
      evidencias.push(...a.conEvidencia);
    }
    const { estado, fraccion } = estadoAvance(total, cubiertos);
    const obs = [unir(its, "observations"), total ? "" : "Sin insumos registrados en el plan: el avance no se puede medir."].filter(Boolean).join("\n");
    const ev = evidencias.length ? evidencias.map((e) => `• ${e}`).join("\n") : "";
    llenarHoja(zip, H, r, [{ G: actividad, H: poblacion, I: t.plazo, J: responsables, L: estado, M: fraccion, N: ev, O: obs }]);
    ajustar.push(`G${r}`, `H${r}`, `I${r}`, `J${r}`, `N${r}`, `O${r}`);
    asegurarAltoFila(zip, H, r, Math.max(altoParaTexto(actividad, W.G), altoParaTexto(poblacion, W.H), altoParaTexto(ev, W.N), altoParaTexto(obs, W.O)));
  });
  ajustarTexto(zip, H, ajustar);

  llenarHoja(zip, "TABLERO", 1, [{ A: `TABLERO DE SEGUIMIENTO — PLAN DE ACCIÓN DECE${anio ? ` · PERÍODO LECTIVO ${anio}` : ""}` }]);
  llenarHoja(zip, "INSTRUCCIONES", 12, [{ B: `Plan de Acción del Departamento de Consejería Estudiantil DECE — ${s(ie.nombre)}${anio ? `, período lectivo ${anio}` : ""}. Estado y % de avance: insumos del plan con evidencia registrada en SADEX.` }]);
  return { buffer: generarXlsx(zip), sinFila };
}

/* ───────────── Plan Estratégico Bianual ───────────── */

/** Filas del formato original (antes de reemplazar el bloque de ejes). */
const BIANUAL = { bloqueDesde: 20, bloqueHasta: 47, modeloEje: 20, modeloFila: 38, firmasElabora: [50, 51, 52, 53], revisa: 56, aprueba: 59 };

export function filasEjesBianual(items: StrategicBianualAxisItem[], anchos: { A: number; B: number; C: number; D: number; G: number }): FilaNueva[] {
  const ejes = [...STRATEGIC_BIANUAL_AXES];
  for (const it of items) if (s(it.axis) && !ejes.some((e) => norm(e) === norm(it.axis))) ejes.push(s(it.axis));
  const filas: FilaNueva[] = [];
  for (const eje of ejes) {
    const suyos = items.filter((it) => norm(it.axis) === norm(eje));
    filas.push({ modelo: BIANUAL.modeloEje, valores: { A: eje }, combinar: ["A:J"], alto: 24 });
    const lista = suyos.length ? suyos : [null];
    for (const it of lista) {
      const v = it
        ? { A: s(it.goal), B: s(it.actions), C: s(it.responsible), D: s(it.evaluation_indicator), G: s(it.execution_term) }
        : { A: "", B: "", C: "", D: "", G: "" };
      // Letra del formato de 9 pt: ~12,5 pt por línea y más caracteres por unidad de ancho.
      const alto = Math.max(30, ...(["A", "B", "C", "D", "G"] as const).map((c) => altoParaTexto(v[c], anchos[c], 12.5, 8, 1.3)));
      filas.push({ modelo: BIANUAL.modeloFila, valores: v, combinar: ["D:F", "G:J"], alto });
    }
  }
  return filas;
}

export function generarBianual18d02(plan: StrategicBianualPlanRow, ie: DatosInstitucionPlan): Buffer {
  const zip = abrir("plan_estrategico_bianual.xlsx");
  const H = "Hoja1";
  const analistas = parseBianualAnalysts(plan.analysts_data).filter((a) => s(a.name));
  const objetivos = parseBianualSpecificObjectives(plan.specific_objectives).map(s).filter(Boolean);
  const anchoB = anchoRango(zip, H, "B:J");
  const ajustar: string[] = [];

  llenarHoja(zip, H, 4, [{ A: `Institución Educativa: ${s(ie.nombre)}`, D: `Periodo Bianual: ${s(plan.period_text) || [s(plan.period_start_year), s(plan.period_end_year)].filter(Boolean).join("-")}` }]);
  llenarHoja(zip, H, 6, [{ B: s(plan.coordinator_name), G: "X" }]);
  [7, 8, 9].forEach((r, i) => {
    const grupo = i === 2 ? analistas.slice(2) : analistas[i] ? [analistas[i]] : [];
    llenarHoja(zip, H, r, [{ B: grupo.map((a) => `${s(a.name)}${s(a.role) ? ` — ${s(a.role)}` : ""}`).join("\n") }]);
    if (grupo.length > 1) ajustar.push(`B${r}`);
  });
  // Objetivo general (fila 11) y específicos (15–18): reemplazan el texto de ayuda del formato.
  const general = s(plan.general_objective);
  llenarHoja(zip, H, 11, [{ B: general }]);
  // La fila 15 traía el texto de ayuda en cursiva: toma el estilo de las filas de objetivos.
  copiarEstilo(zip, H, "B16", ["B15"]);
  for (const r of [12, 13, 14]) llenarHoja(zip, H, r, [{ B: "" }]);
  [15, 16, 17, 18].forEach((r, i) => {
    const grupo = i === 3 ? objetivos.slice(3) : objetivos[i] ? [objetivos[i]] : [];
    const texto = grupo.map((o, j) => `${i + j + 1}. ${o}`).join("\n");
    llenarHoja(zip, H, r, [{ B: texto }]);
    ajustar.push(`B${r}`);
    if (texto) asegurarAltoFila(zip, H, r, altoParaTexto(texto, anchoB));
  });
  ajustar.push("B11");
  if (general) asegurarAltoFila(zip, H, 11, altoParaTexto(general, anchoB));

  // Firmas (en filas del formato original; se corren después con el bloque de ejes).
  const elaboran = parseBianualSignatories(plan.elaborated_by).filter((x) => s(x.name));
  BIANUAL.firmasElabora.forEach((r, i) => {
    const grupo = i === 3 ? elaboran.slice(3) : elaboran[i] ? [elaboran[i]] : [];
    // Sin firmante: se borra el «N/N» del formato y queda la línea para firmar a mano.
    llenarHoja(zip, H, r, [grupo.length ? { A: grupo.map((g) => s(g.name)).join("\n"), C: grupo.map((g) => s(g.role)).filter(Boolean).join("\n") || "ANALISTA DECE", H: grupo.map((g) => fechaTexto(g.date)).filter(Boolean).join("\n") } : { A: "" }]);
  });
  const revisa = firmante(plan.reviewed_by);
  if (revisa && s(revisa.name)) llenarHoja(zip, H, BIANUAL.revisa, [{ A: s(revisa.name), C: s(revisa.role) || "COORDINADOR/A DECE", H: fechaTexto(revisa.date) }]);
  const aprueba = firmante(plan.approved_by);
  if (aprueba && s(aprueba.name)) llenarHoja(zip, H, BIANUAL.aprueba, [{ A: s(aprueba.name), C: s(aprueba.role) || "RECTOR", H: fechaTexto(aprueba.date) }]);
  ajustarTexto(zip, H, ajustar);

  const anchos = { A: anchoRango(zip, H, "A"), B: anchoRango(zip, H, "B"), C: anchoRango(zip, H, "C"), D: anchoRango(zip, H, "D:F"), G: anchoRango(zip, H, "G:J") };
  const nuevas = filasEjesBianual(parseBianualAxisItems(plan.axis_items_data), anchos);
  reemplazarFilas(zip, H, BIANUAL.bloqueDesde, BIANUAL.bloqueHasta, nuevas);
  const refs: string[] = [];
  nuevas.forEach((f, i) => {
    if (f.modelo === BIANUAL.modeloFila) for (const c of ["A", "B", "C", "D", "G"]) refs.push(`${c}${BIANUAL.bloqueDesde + i}`);
  });
  ajustarTexto(zip, H, refs);
  return generarXlsx(zip);
}
