// Excel calcado de la matriz institucional de casos atendidos (Hoja1 + LISTAS + RESUMEN).
// Separado de matrizCasosAtendidos.ts para no llevar exceljs al navegador.
import ExcelJS from "exceljs";
import { etiquetaMes, DETALLES, ESTANDAR_MATRIZ, JORNADAS, PARALELOS, TIPOS_CASO, agruparPorProfesional, normalizar, ordenCurso, ordenarFilas, resumen, type FilaMatriz, type TipoCaso } from "./matrizCasosAtendidos";

const mayus = (s: string | null | undefined) => normalizar(s).toUpperCase();
const aDmy = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

// ---------------------------------------------------------------------------------------------
// Excel calcado del formato institucional
// ---------------------------------------------------------------------------------------------

const ENCABEZADOS = [
  "N°",
  "NOMBRES Y APELLIDOS DEL ESTUDIANTE",
  "CURSO",
  "PARALELO",
  "JORNADA",
  "CASOS",
  "DETALLE",
  "OBSERVACIÓN",
  "PROFESIONAL DECE RESPONSABLE DEL CASO",
];
const ANCHOS = [7.11, 49.33, 15, 9.14, 14, 20.11, 46.55, 48.44, 49.66];
const COLOR_ENCABEZADO = "FFA9D08E";
/** Un color por profesional, como en el formato (tonos claros). */
export const COLORES_PROFESIONAL = ["FFFCE4D6", "FFDDEBF7", "FFF8CBAD", "FFE2EFDA", "FFFFF2CC", "FFEDEDED", "FFD9E1F2", "FFE4DFEC"];

const borde: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } },
};

/** Nombres definidos de la lista dependiente DETALLE (INDIRECT($F2) del formato). */
const NOMBRE_RANGO: Record<TipoCaso, string> = { VULNERABILIDAD: "VULNERABILIDAD", PSICOSOCIAL: "PSICOSOCIAL", NEE: "NEE" };

export async function construirExcelMatriz(opts: {
  filas: FilaMatriz[];
  cursos: string[];
  profesionales: string[];
  institucion: string;
  anioLectivo: string;
  fechaCorte: string;
  /** "2026-12" si la descarga es de un mes; sin valor, todo el año. */
  mes?: string | null;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SADEX";
  wb.title = `Matriz de casos atendidos DECE ${opts.anioLectivo}`;
  wb.subject = `Registro de Casos de Riesgo Psicosocial (${ESTANDAR_MATRIZ.codigo}) — ${opts.institucion}`;
  wb.description = `Actualizado al ${aDmy(opts.fechaCorte)}. Información confidencial de uso exclusivo del DECE.`;

  const ws = wb.addWorksheet("Hoja1", { views: [{ state: "frozen", ySplit: 1, zoomScale: 69, zoomScaleNormal: 69 }] });
  const listas = wb.addWorksheet("LISTAS");

  // --- LISTAS (como el formato: B=CASOS, D=VULNERABILIDAD, E=PSICOSOCIAL, F=NEE, G=PROFESIONAL)
  const colLista: Record<string, number> = { CASOS: 2, VULNERABILIDAD: 4, PSICOSOCIAL: 5, NEE: 6, PROF: 7, CURSOS: 9 };
  [41, 4.55, 124.44, 36.11, 54.11, 37.66, 4.55, 30].forEach((w, i) => (listas.getColumn(i + 2).width = w));
  const escribirLista = (col: number, titulo: string, valores: string[]) => {
    listas.getCell(3, col).value = titulo;
    listas.getCell(3, col).font = { bold: true };
    valores.forEach((v, i) => (listas.getCell(4 + i, col).value = v));
    return valores.length;
  };
  escribirLista(colLista.CASOS, "CASOS", TIPOS_CASO);
  for (const t of TIPOS_CASO) {
    const n = escribirLista(colLista[t], t, DETALLES[t]);
    const letra = listas.getColumn(colLista[t]).letter;
    wb.definedNames.add(`LISTAS!$${letra}$4:$${letra}$${3 + n}`, NOMBRE_RANGO[t]);
  }
  const profs = [...new Set(opts.profesionales.map(mayus).filter(Boolean))];
  escribirLista(colLista.PROF, "PROFESIONAL A CARGO DEL CASO", profs);
  const cursos = [...new Set(opts.cursos.map(mayus).filter(Boolean))].sort((a, b) => ordenCurso(a) - ordenCurso(b) || a.localeCompare(b, "es"));
  escribirLista(colLista.CURSOS, "CURSOS", cursos);

  // --- Hoja1
  ENCABEZADOS.forEach((h, i) => {
    const c = ws.getCell(1, i + 1);
    c.value = h;
    c.font = i >= 7 ? { bold: true, size: 11, name: "Calibri" } : { bold: true, size: 10, name: "Arial" };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = borde;
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_ENCABEZADO } };
    ws.getColumn(i + 1).width = ANCHOS[i];
  });
  ws.getRow(1).height = 39.9;
  ws.autoFilter = "A1:I1";

  const ordenadas = ordenarFilas(opts.filas);
  const colorDe = new Map<string, string>();
  for (const f of ordenadas) {
    const p = mayus(f.profesional);
    if (p && !colorDe.has(p)) colorDe.set(p, COLORES_PROFESIONAL[colorDe.size % COLORES_PROFESIONAL.length]);
  }
  const letraCursos = listas.getColumn(colLista.CURSOS).letter;
  const letraProf = listas.getColumn(colLista.PROF).letter;
  const letraCasos = listas.getColumn(colLista.CASOS).letter;
  const filasTotales = Math.max(ordenadas.length + 50, 100);
  for (let i = 0; i < filasTotales; i++) {
    const f = ordenadas[i];
    const r = i + 2;
    const valores = f
      ? [i + 1, mayus(f.student_name), mayus(f.course), mayus(f.parallel), mayus(f.jornada), mayus(f.caso), mayus(f.detalle), mayus(f.observacion), mayus(f.profesional)]
      : [];
    const color = f ? colorDe.get(mayus(f.profesional)) : undefined;
    for (let c = 1; c <= 9; c++) {
      const cell = ws.getCell(r, c);
      if (f) cell.value = valores[c - 1] === "" ? null : valores[c - 1];
      cell.font = c >= 6 ? { size: 11, name: "Calibri" } : { size: 10, name: "Arial" };
      cell.alignment = { horizontal: c === 1 || c === 3 || c === 4 || c === 5 ? "center" : "left", vertical: "middle", wrapText: true };
      cell.border = borde;
      if (color) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
    }
    ws.getRow(r).height = 39.9;
    // Listas desplegables del formato
    if (cursos.length) ws.getCell(r, 3).dataValidation = { type: "list", allowBlank: true, formulae: [`LISTAS!$${letraCursos}$4:$${letraCursos}$${3 + cursos.length}`] };
    ws.getCell(r, 4).dataValidation = { type: "list", allowBlank: true, formulae: [`"${PARALELOS.join(",")}"`] };
    ws.getCell(r, 5).dataValidation = { type: "list", allowBlank: true, formulae: [`"${JORNADAS.join(",")}"`] };
    ws.getCell(r, 6).dataValidation = { type: "list", allowBlank: true, formulae: [`LISTAS!$${letraCasos}$4:$${letraCasos}$6`] };
    ws.getCell(r, 7).dataValidation = { type: "list", allowBlank: true, formulae: [`INDIRECT($F${r})`] };
    if (profs.length) ws.getCell(r, 9).dataValidation = { type: "list", allowBlank: true, formulae: [`LISTAS!$${letraProf}$4:$${letraProf}$${3 + profs.length}`] };
  }

  // --- RESUMEN por profesional (apoyo para el oficio y el estándar)
  const rs = wb.addWorksheet("RESUMEN");
  rs.getColumn(1).width = 46;
  [2, 3, 4, 5, 6].forEach((c) => (rs.getColumn(c).width = 18));
  rs.getCell("A1").value = `MATRIZ DE CASOS ATENDIDOS POR EL DECE — ${opts.mes ? `CASOS GESTIONADOS EN ${etiquetaMes(opts.mes).toUpperCase()} · ` : ""}AÑO LECTIVO ${opts.anioLectivo}`;
  rs.getCell("A1").font = { bold: true, size: 12 };
  rs.getCell("A2").value = `${opts.institucion} · Actualizado al ${aDmy(opts.fechaCorte)} · Estándar ${ESTANDAR_MATRIZ.codigo} (${ESTANDAR_MATRIZ.nombre})`;
  const cab = ["PROFESIONAL DECE", "VULNERABILIDAD", "PSICOSOCIAL", "NEE", "SIN CLASIFICAR", "TOTAL"];
  cab.forEach((h, i) => {
    const c = rs.getCell(4, i + 1);
    c.value = h;
    c.font = { bold: true };
    c.border = borde;
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_ENCABEZADO } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  const grupos = agruparPorProfesional(ordenadas);
  grupos.forEach((g, i) => {
    const vals = [g.profesional, g.porTipo.VULNERABILIDAD, g.porTipo.PSICOSOCIAL, g.porTipo.NEE, g.porTipo.SIN_TIPO, g.filas.length];
    vals.forEach((v, j) => {
      const c = rs.getCell(5 + i, j + 1);
      c.value = v;
      c.border = borde;
      const color = colorDe.get(g.profesional);
      if (color) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
    });
  });
  const t = resumen(ordenadas);
  const filaTotal = 5 + grupos.length;
  ["TOTAL", t.porTipo.VULNERABILIDAD, t.porTipo.PSICOSOCIAL, t.porTipo.NEE, t.porTipo.SIN_TIPO, t.total].forEach((v, j) => {
    const c = rs.getCell(filaTotal, j + 1);
    c.value = v;
    c.font = { bold: true };
    c.border = borde;
  });
  rs.getCell(filaTotal + 2, 1).value = "La información registrada en esta matriz es confidencial y de uso exclusivo del Departamento de Consejería Estudiantil.";
  rs.getCell(filaTotal + 2, 1).font = { italic: true, size: 9 };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
