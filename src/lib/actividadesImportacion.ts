/**
 * Carga de actividades de promoción, prevención y convivencia realizadas por profesionales que no
 * usan SADEX: desde una plantilla Excel (varias a la vez) o desde el informe de una actividad
 * (Word o PDF). Las filas se revisan antes de guardarse y, al guardarse, son actividades normales:
 * aparecen en «Promoción y prevención», reportes, seguimiento bimensual, matrices, etc.
 */
import { randomUUID } from "crypto";
import ExcelJS from "exceljs";
import { db } from "./db";
import { ACTIVITY_AXIS_LABELS, PREVENTION_THEME_OPTIONS } from "./types";
import {
  COLUMNAS,
  MAX_FILAS,
  quitarTildes,
  texto,
  hoyEcuador,
  revisarFila,
  type FilaActividad,
  type FilaRevisada,
} from "./actividadesImportacionReglas";

export * from "./actividadesImportacionReglas";


/** Título comparable: sin tildes, mayúsculas, signos ni paréntesis aclaratorios. */
export function tituloComparable(t: string): string {
  return quitarTildes(t).replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9ñ]+/g, " ").trim();
}

/** Mismo día y el mismo tema (o uno contiene al otro, p. ej. «Taller de autocuidado» y «Taller de autocuidado 8vo A»). */
export function mismaActividad(a: string, b: string): boolean {
  const x = tituloComparable(a);
  const y = tituloComparable(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [corto, largo] = x.length <= y.length ? [x, y] : [y, x];
  return corto.length >= 12 && largo.includes(corto);
}

/** Marca como duplicadas las filas que ya existen (misma fecha y mismo tema) o se repiten en la carga. */
export function marcarDuplicadas(institutionId: string, filas: FilaRevisada[]): FilaRevisada[] {
  const porFecha = new Map<string, string[]>();
  for (const a of db.prepare("SELECT substr(date,1,10) AS date, title FROM activities WHERE institution_id = ?").all(institutionId) as { date: string; title: string }[]) {
    porFecha.set(a.date, [...(porFecha.get(a.date) || []), a.title]);
  }
  return filas.map((f) => {
    const previas = porFecha.get(f.fecha) || [];
    const duplicada = !!f.fecha && !!f.titulo && previas.some((t) => mismaActividad(t, f.titulo));
    if (f.fecha && f.titulo) porFecha.set(f.fecha, [...previas, f.titulo]);
    return duplicada
      ? { ...f, duplicada, advertencias: [...f.advertencias, "Ya existe una actividad con la misma fecha y tema: no se guardará."] }
      : f;
  });
}

const encabezadoIgual = (a: string, b: string) => quitarTildes(a).replace(/[^a-z0-9]/g, "") === quitarTildes(b).replace(/[^a-z0-9]/g, "");

/** Lee la plantilla. Ubica las columnas por su encabezado, así tolera columnas movidas. */
export async function leerPlantillaXlsx(buffer: Buffer): Promise<{ filas: FilaRevisada[]; avisos: string[] } | { error: string }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return { error: "No se pudo leer el archivo. Use la plantilla de SADEX guardada como Excel (.xlsx)." };
  }
  const hoja = wb.getWorksheet("Actividades") || wb.worksheets[0];
  if (!hoja) return { error: "El archivo no tiene hojas." };
  let filaEncabezado = 0;
  const indice = new Map<keyof FilaActividad, number>();
  for (let r = 1; r <= Math.min(10, hoja.rowCount) && !filaEncabezado; r++) {
    const fila = hoja.getRow(r);
    const encontrados = new Map<keyof FilaActividad, number>();
    fila.eachCell((celda, c) => {
      const col = COLUMNAS.find((k) => encabezadoIgual(texto(celda.value), k.titulo));
      if (col) encontrados.set(col.clave, c);
    });
    if (encontrados.has("fecha") && encontrados.has("titulo")) {
      filaEncabezado = r;
      encontrados.forEach((v, k) => indice.set(k, v));
    }
  }
  if (!filaEncabezado) return { error: "No se encontraron las columnas «FECHA» y «TEMA / NOMBRE DE LA ACTIVIDAD». Use la plantilla de SADEX." };

  const avisos: string[] = [];
  const faltan = COLUMNAS.filter((c) => !indice.has(c.clave)).map((c) => c.titulo);
  if (faltan.length) avisos.push(`Columnas no encontradas (quedan vacías): ${faltan.join(", ")}.`);
  const filas: FilaRevisada[] = [];
  const hoy = hoyEcuador();
  for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
    const fila = hoja.getRow(r);
    const raw: Partial<Record<keyof FilaActividad, unknown>> = {};
    let vacia = true;
    indice.forEach((c, clave) => {
      const v = fila.getCell(c).value;
      raw[clave] = v;
      if (texto(v)) vacia = false;
    });
    if (vacia) continue;
    if (filas.length >= MAX_FILAS) {
      avisos.push(`Se leyeron solo las primeras ${MAX_FILAS} actividades.`);
      break;
    }
    filas.push(revisarFila(raw, r, hoy));
  }
  if (filas.length === 0) return { error: "La plantilla no tiene actividades debajo del encabezado." };
  return { filas, avisos };
}

/** Plantilla vacía con las columnas, listas desplegables e instrucciones. */
export async function generarPlantillaXlsx(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SADEX";
  const hoja = wb.addWorksheet("Actividades", { views: [{ state: "frozen", ySplit: 1 }] });
  hoja.columns = COLUMNAS.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho }));
  hoja.getRow(1).font = { bold: true };
  hoja.getRow(1).alignment = { wrapText: true, vertical: "middle" };
  COLUMNAS.forEach((c, i) => {
    hoja.getRow(1).getCell(i + 1).note = c.ayuda;
  });

  const listas = wb.addWorksheet("Listas");
  listas.getColumn(1).width = 28;
  listas.getColumn(2).width = 62;
  listas.getCell("A1").value = "EJE";
  listas.getCell("B1").value = "TEMÁTICA DE PREVENCIÓN";
  const ejes = Object.values(ACTIVITY_AXIS_LABELS);
  ejes.forEach((e, i) => (listas.getCell(`A${i + 2}`).value = e));
  PREVENTION_THEME_OPTIONS.forEach((t, i) => (listas.getCell(`B${i + 2}`).value = t.label));
  const colEje = COLUMNAS.findIndex((c) => c.clave === "eje") + 1;
  const colTema = COLUMNAS.findIndex((c) => c.clave === "tematica") + 1;
  const colFecha = COLUMNAS.findIndex((c) => c.clave === "fecha") + 1;
  for (let r = 2; r <= MAX_FILAS + 1; r++) {
    hoja.getRow(r).getCell(colEje).dataValidation = { type: "list", allowBlank: true, formulae: [`Listas!$A$2:$A$${ejes.length + 1}`] };
    hoja.getRow(r).getCell(colTema).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`Listas!$B$2:$B$${PREVENTION_THEME_OPTIONS.length + 1}`],
    };
    hoja.getRow(r).getCell(colFecha).numFmt = "dd/mm/yyyy";
  }

  const ayuda = wb.addWorksheet("Instrucciones");
  ayuda.getColumn(1).width = 30;
  ayuda.getColumn(2).width = 90;
  ayuda.addRow(["Carga de actividades en SADEX"]).font = { bold: true };
  ayuda.addRow(["", "Una fila por actividad ya realizada. No cambie los encabezados de la hoja «Actividades»."]);
  ayuda.addRow(["", "Antes de guardar, SADEX muestra una vista previa con los errores y las actividades repetidas."]);
  ayuda.addRow([]);
  for (const c of COLUMNAS) ayuda.addRow([c.titulo, c.ayuda]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Usuario de la institución con ese nombre exacto (sin tildes ni mayúsculas), si hay uno solo. */
function usuarioPorNombre(institutionId: string, nombre: string): string | null {
  if (!nombre) return null;
  const n = quitarTildes(nombre);
  const usuarios = db.prepare("SELECT id, name FROM users WHERE institution_id = ? AND active = 1").all(institutionId) as { id: string; name: string }[];
  const coinciden = usuarios.filter((u) => quitarTildes(u.name) === n);
  return coinciden.length === 1 ? coinciden[0].id : null;
}

export type OrigenCarga = "EXCEL" | "DOCUMENTO";

/**
 * Guarda las filas válidas y no duplicadas. Si el responsable coincide con un usuario de la
 * institución, la actividad queda a su nombre; si no, a nombre de quien carga, con el nombre
 * del profesional externo en responsible_name.
 */
export function guardarActividades(opts: {
  institutionId: string;
  userId: string;
  filas: FilaRevisada[];
  origen: OrigenCarga;
  evidenciaAdjuntoId?: string | null;
}): { ids: string[]; omitidas: number } {
  const validas = opts.filas.filter((f) => f.errores.length === 0 && !f.duplicada);
  const insertar = db.prepare(
    `INSERT INTO activities (id, institution_id, title, axis, prevention_theme, description, target_audience, courses, date,
       responsible_id, responsible_name, participants_count, evidence_notes, import_source, evidence_attachment_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const ids: string[] = [];
  db.transaction(() => {
    for (const f of validas) {
      const id = randomUUID();
      const usuario = usuarioPorNombre(opts.institutionId, f.responsable);
      insertar.run(
        id,
        opts.institutionId,
        f.titulo,
        f.eje,
        f.tematica || null,
        f.descripcion || null,
        f.poblacion || null,
        f.cursos || null,
        f.fecha,
        usuario || opts.userId,
        usuario ? null : f.responsable || null,
        f.participantes,
        f.evidencias || null,
        opts.origen,
        opts.evidenciaAdjuntoId || null
      );
      ids.push(id);
    }
  })();
  return { ids, omitidas: opts.filas.length - validas.length };
}

