/**
 * Matriz de numeración externa (p. ej. una hoja del Drive en la que el equipo DECE anota cada
 * número de informe que ocupa). SADEX no escribe en esa hoja. Para cada número que emite, da
 * la fila lista para copiar (CÓDIGO, FECHA, NOMBRES Y APELLIDOS, ASUNTO, PROFESIONAL A CARGO)
 * y exporta el registro en un Excel con la misma estructura, una hoja por sigla. La opción se
 * activa por institución.
 */
import ExcelJS from "exceljs";
import { db } from "./db";
import { RISK_TYPE_LABELS, type RiskType } from "./types";
import { NUMBERED_REPORT_TYPES, parseReportTypeCodes, reportTypeCode } from "./reportNumberingShared";

export const DOC_TYPE_MATRIZ = "MATRIZ_NUMERACION";

export interface MatrizConfig {
  activa: boolean;
  /** Enlace a la hoja de la institución (solo https), para abrirla y pegar la fila. */
  enlace: string;
}

export function limpiarEnlace(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString().slice(0, 500) : "";
  } catch {
    return "";
  }
}

export function getMatrizConfig(institutionId: string): MatrizConfig {
  const row = db
    .prepare("SELECT structure_json FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?")
    .get(institutionId, DOC_TYPE_MATRIZ) as { structure_json: string | null } | undefined;
  let data: { activa?: unknown; enlace?: unknown } = {};
  try {
    data = JSON.parse(row?.structure_json || "{}") || {};
  } catch {
    data = {};
  }
  return { activa: data.activa === true, enlace: limpiarEnlace(data.enlace) };
}

export function setMatrizConfig(institutionId: string, userId: string, config: MatrizConfig) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, structure_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET structure_json = excluded.structure_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE_MATRIZ, JSON.stringify({ activa: config.activa, enlace: limpiarEnlace(config.enlace) }), userId);
}

export interface FilaMatriz {
  /** id en dece_issued_reports. */
  id: string;
  sigla: string;
  codigo: string;
  /** dd/mm/aaaa, hora de Ecuador. */
  fecha: string;
  /** Estudiante; en los informes de actividad, el tema. */
  nombres: string;
  asunto: string;
  profesional: string;
  /** Informe de actividad o taller: la matriz usa la columna TEMA en vez de NOMBRES Y ASUNTO. */
  esActividad: boolean;
  /** Informe de caso al docente tutor: la matriz («conocimiento de caso») lleva además la columna CURSO. */
  esCaso: boolean;
  curso: string;
  registrada: boolean;
  professionalId: string | null;
  creadoEn: string;
}

const ETIQUETA_TIPO: Record<string, string> = Object.fromEntries(NUMBERED_REPORT_TYPES.map((t) => [t.type, t.label]));

/** Fecha y hora UTC de SQLite → dd/mm/aaaa en Ecuador. */
export function fechaEcuador(sqlite: string): string {
  const d = new Date(`${sqlite.replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) return "";
  const p = new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)?.value || "";
  return `${v("day")}/${v("month")}/${v("year")}`;
}

interface Opciones {
  /** Código del año lectivo, p. ej. «2026/2027». */
  anio: string;
  /** Solo los números emitidos por este profesional. */
  profesionalId?: string;
  soloPendientes?: boolean;
  limite?: number;
}

export function filasMatriz(institutionId: string, o: Opciones): FilaMatriz[] {
  const inst = db.prepare("SELECT report_type_codes FROM institutions WHERE id = ?").get(institutionId) as
    | { report_type_codes: string | null }
    | undefined;
  const siglas = parseReportTypeCodes(inst?.report_type_codes);
  const filtros = ["r.institution_id = ?", "(r.school_year_code = ? OR r.school_year_code LIKE ?)"];
  const params: unknown[] = [institutionId, o.anio, `${o.anio}:%`];
  if (o.profesionalId) {
    filtros.push("r.professional_id = ?");
    params.push(o.profesionalId);
  }
  if (o.soloPendientes) filtros.push("m.issued_report_id IS NULL");
  const filas = db
    .prepare(
      `SELECT r.id, r.school_year_code, r.report_number, r.report_type, r.professional_id, r.created_at,
              s.full_name AS estudiante, s.course, s.parallel, c.risk_type, u.name AS profesional,
              (SELECT json_extract(tr.content_json, '$.asunto') FROM case_tutor_reports tr
                WHERE tr.id = r.record_id AND tr.institution_id = r.institution_id) AS asunto_caso,
              (SELECT COALESCE(NULLIF(TRIM(ar.tema), ''), ar.activity_name) FROM activity_reports ar
                WHERE ar.institution_id = r.institution_id AND ar.report_number = r.report_number LIMIT 1) AS tema,
              m.issued_report_id IS NOT NULL AS registrada
         FROM dece_issued_reports r
         LEFT JOIN case_files c ON c.id = r.case_file_id
         LEFT JOIN students s ON s.id = COALESCE(r.student_id, c.student_id)
         LEFT JOIN users u ON u.id = r.professional_id
         LEFT JOIN matriz_numeracion_registros m ON m.issued_report_id = r.id
        WHERE ${filtros.join(" AND ")}
        ORDER BY r.created_at DESC, r.sequence_number DESC
        ${o.limite ? "LIMIT " + Math.max(1, Math.floor(o.limite)) : ""}`
    )
    .all(...params) as {
    id: string;
    school_year_code: string;
    report_number: string;
    report_type: string;
    professional_id: string | null;
    created_at: string;
    estudiante: string | null;
    course: string | null;
    parallel: string | null;
    asunto_caso: string | null;
    risk_type: string | null;
    profesional: string | null;
    tema: string | null;
    registrada: number;
  }[];

  return filas.map((f) => {
    const enClave = f.school_year_code.includes(":") ? f.school_year_code.split(":").pop() || "" : "";
    const esActividad = f.report_type === "INFORME_TALLER";
    const esCaso = f.report_type === "INFORME_CASO";
    const etiqueta = (ETIQUETA_TIPO[f.report_type] || f.report_type).toUpperCase();
    const riesgo = f.risk_type ? RISK_TYPE_LABELS[f.risk_type as RiskType] : "";
    return {
      id: f.id,
      sigla: enClave || reportTypeCode(f.report_type, siglas),
      codigo: f.report_number,
      fecha: fechaEcuador(f.created_at),
      nombres: (esActividad ? f.tema : f.estudiante) || "",
      asunto: esCaso && f.asunto_caso?.trim() ? f.asunto_caso.trim() : riesgo ? `${etiqueta} (${riesgo.toUpperCase()})` : etiqueta,
      profesional: f.profesional || "",
      esActividad,
      esCaso,
      curso: [f.course, f.parallel].filter(Boolean).join(" "),
      registrada: Boolean(f.registrada),
      professionalId: f.professional_id,
      creadoEn: f.created_at,
    };
  });
}

const limpia = (s: string) => s.replace(/[\t\r\n]+/g, " ").trim();

/** Fila separada por tabuladores: al pegarla en Google Sheets o Excel cada dato cae en su columna. */
export function textoFila(f: FilaMatriz): string {
  const celdas = f.esActividad
    ? [f.codigo, f.fecha, f.nombres, f.profesional]
    : f.esCaso
      ? [f.codigo, f.fecha, f.curso, f.nombres, f.asunto, f.profesional]
      : [f.codigo, f.fecha, f.nombres, f.asunto, f.profesional];
  return celdas.map(limpia).join("\t");
}

export const ENCABEZADO_GENERAL = ["CODIGO", "FECHA", "NOMBRES Y APELLIDOS", "ASUNTO", "PROFESIONAL A CARGO"];
export const ENCABEZADO_ACTIVIDADES = ["CODIGO", "FECHA", "TEMA", "PROFESIONAL A CARGO"];
export const ENCABEZADO_CASO = ["CODIGO", "FECHA", "CURSO", "NOMBRES Y APELLIDOS", "ASUNTO", "PROFESIONAL A CARGO"];

/** Excel con una hoja por sigla, en orden ascendente de número, con las columnas de la matriz. */
export async function generarMatrizXlsx(filas: FilaMatriz[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SADEX";
  const porSigla = new Map<string, FilaMatriz[]>();
  for (const f of filas) porSigla.set(f.sigla, [...(porSigla.get(f.sigla) || []), f]);
  const siglas = Array.from(porSigla.keys()).sort();
  if (siglas.length === 0) wb.addWorksheet("Sin números").addRow(["No hay números emitidos en SADEX para este año lectivo."]);
  for (const sigla of siglas) {
    const lista = (porSigla.get(sigla) || []).slice().sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
    const actividades = lista.every((f) => f.esActividad);
    const casos = !actividades && lista.every((f) => f.esCaso);
    const hoja = wb.addWorksheet(sigla.replace(/[[\]:*?/\\]/g, "").slice(0, 31) || "DOC");
    const encabezado = hoja.addRow(actividades ? ENCABEZADO_ACTIVIDADES : casos ? ENCABEZADO_CASO : ENCABEZADO_GENERAL);
    encabezado.font = { bold: true };
    for (const f of lista) {
      hoja.addRow(
        actividades
          ? [f.codigo, f.fecha, f.nombres, f.profesional]
          : casos
            ? [f.codigo, f.fecha, f.curso, f.nombres, f.asunto, f.profesional]
            : [f.codigo, f.fecha, f.nombres, f.asunto, f.profesional]
      );
    }
    hoja.columns.forEach((c, i) => {
      c.width = (casos ? [34, 12, 16, 38, 30, 28] : [34, 12, 38, 40, 28])[i] ?? 20;
    });
    hoja.views = [{ state: "frozen", ySplit: 1 }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Marca (o desmarca) números como ya anotados en la matriz. Solo los de la institución. */
export function marcarRegistradas(institutionId: string, userId: string, ids: string[], registrada: boolean): number {
  const propios = ids.filter(
    (id) => !!db.prepare("SELECT 1 FROM dece_issued_reports WHERE id = ? AND institution_id = ?").get(id, institutionId)
  );
  const tx = db.transaction(() => {
    for (const id of propios) {
      if (registrada) {
        db.prepare(
          "INSERT OR IGNORE INTO matriz_numeracion_registros (issued_report_id, institution_id, registered_by) VALUES (?, ?, ?)"
        ).run(id, institutionId, userId);
      } else {
        db.prepare("DELETE FROM matriz_numeracion_registros WHERE issued_report_id = ? AND institution_id = ?").run(id, institutionId);
      }
    }
  });
  tx();
  return propios.length;
}
