// Persistencia de la matriz de casos atendidos (ver matrizCasosAtendidos.ts).
// - Filas SADEX: se sincronizan desde los expedientes del año lectivo; una fila bloqueada no cambia.
// - Filas EXTERNO: las registra un profesional del DECE sin cuenta, con su enlace con código.
// - Matriz bloqueada: no se sincroniza ni se edita (sí se descarga).
import { randomBytes, randomUUID } from "crypto";
import { db } from "./db";
import { RISK_TYPE_LABELS, CASE_STATUS_LABELS, type CaseStatus, type RiskType } from "./types";
import { noEsVictima } from "./studentRole";
import { mesesDelAnio, clasificacionDesdeRiesgo, detalleValido, esTipoCaso, normalizar, type FilaMatriz } from "./matrizCasosAtendidos";

export interface MatrizRow {
  id: string;
  institution_id: string;
  school_year_id: string | null;
  school_year_name: string;
  locked: number;
  locked_at: string | null;
  last_sync_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FilaRow extends FilaMatriz {
  id: string;
  matrix_id: string;
  institution_id: string;
  source: "SADEX" | "EXTERNO" | "MANUAL";
  case_file_id: string | null;
  access_id: string | null;
  locked: number;
  /** 1 = caso de SADEX que el DECE quitó de la matriz. */
  excluded: number;
  created_at: string;
  updated_at: string;
}

export interface AccesoRow {
  id: string;
  matrix_id: string;
  institution_id: string;
  professional_name: string;
  access_code: string;
  active: number;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
  last_used_at: string | null;
  uses: number;
}

// ---------------------------------------------------------------------------------------------
// Matriz
// ---------------------------------------------------------------------------------------------

export function obtenerOCrearMatriz(institutionId: string, anio: { id: string | null; name: string }): MatrizRow {
  const existente = db
    .prepare("SELECT * FROM vulnerability_matrices WHERE institution_id = ? AND school_year_name = ?")
    .get(institutionId, anio.name) as MatrizRow | undefined;
  if (existente) return existente;
  const id = randomUUID();
  db.prepare("INSERT INTO vulnerability_matrices (id, institution_id, school_year_id, school_year_name) VALUES (?, ?, ?, ?)").run(
    id,
    institutionId,
    anio.id,
    anio.name
  );
  return db.prepare("SELECT * FROM vulnerability_matrices WHERE id = ?").get(id) as MatrizRow;
}

export function obtenerMatriz(id: string, institutionId: string): MatrizRow | null {
  return (db.prepare("SELECT * FROM vulnerability_matrices WHERE id = ? AND institution_id = ?").get(id, institutionId) as MatrizRow | undefined) || null;
}

export function bloquearMatriz(id: string, institutionId: string, bloquear: boolean) {
  db.prepare(
    "UPDATE vulnerability_matrices SET locked = ?, locked_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, updated_at = datetime('now') WHERE id = ? AND institution_id = ?"
  ).run(bloquear ? 1 : 0, bloquear ? 1 : 0, id, institutionId);
}

export function listarFilas(matrixId: string): FilaRow[] {
  return db.prepare("SELECT * FROM vulnerability_matrix_rows WHERE matrix_id = ? AND excluded = 0").all(matrixId) as FilaRow[];
}

/**
 * Filas del periodo: sin mes, todo el año lectivo. Con mes ("2026-12"), los casos gestionados
 * en ese mes: de SADEX, si el caso se detectó, tuvo acciones registradas o atenciones diarias en
 * ese mes; los registrados a mano o por enlace, si se agregaron o actualizaron en ese mes.
 */
export function filasDelPeriodo(matrixId: string, mes: string | null): FilaRow[] {
  if (!mes) return listarFilas(matrixId);
  return db
    .prepare(
      `SELECT r.* FROM vulnerability_matrix_rows r
        WHERE r.matrix_id = ? AND r.excluded = 0 AND (
          (r.case_file_id IS NOT NULL AND (
             EXISTS (SELECT 1 FROM case_files cf WHERE cf.id = r.case_file_id AND substr(cf.detection_date, 1, 7) = ?)
             OR EXISTS (SELECT 1 FROM case_actions a WHERE a.case_file_id = r.case_file_id AND substr(a.date, 1, 7) = ?)
             OR EXISTS (SELECT 1 FROM daily_attentions d WHERE d.case_file_id = r.case_file_id AND substr(d.attention_date, 1, 7) = ?)))
          OR (r.case_file_id IS NULL AND (substr(r.created_at, 1, 7) = ? OR substr(r.updated_at, 1, 7) = ?)))`
    )
    .all(matrixId, mes, mes, mes, mes, mes) as FilaRow[];
}

/** Meses del año lectivo de la matriz (para el filtro por mes). */
export function mesesDeMatriz(m: MatrizRow): string[] {
  const { inicio, fin } = rangoAnio(m);
  return mesesDelAnio(inicio, fin);
}

/** Casos de SADEX que el DECE quitó de la matriz (no reaparecen al actualizar). */
export function contarExcluidas(matrixId: string): number {
  return (db.prepare("SELECT COUNT(*) n FROM vulnerability_matrix_rows WHERE matrix_id = ? AND excluded = 1").get(matrixId) as { n: number }).n;
}

export function restaurarExcluidas(matrixId: string, institutionId: string): number {
  return db.prepare("UPDATE vulnerability_matrix_rows SET excluded = 0, updated_at = datetime('now') WHERE matrix_id = ? AND institution_id = ? AND excluded = 1").run(matrixId, institutionId).changes;
}

/**
 * Deja la matriz al día con los expedientes antes de mostrarla o descargarla (salvo que esté
 * bloqueada). Respeta filas bloqueadas, excluidas y la clasificación ajustada a mano.
 */
export function matrizAlDia(m: MatrizRow): MatrizRow {
  if (m.locked) return m;
  sincronizarDesdeExpedientes(m);
  return obtenerMatriz(m.id, m.institution_id) || m;
}

/** Rango del año lectivo de la matriz (si está configurado). */
function rangoAnio(m: MatrizRow): { inicio: string | null; fin: string | null } {
  const y = (m.school_year_id
    ? db.prepare("SELECT start_date, end_date FROM school_years WHERE id = ? AND institution_id = ?").get(m.school_year_id, m.institution_id)
    : db.prepare("SELECT start_date, end_date FROM school_years WHERE name = ? AND institution_id = ?").get(m.school_year_name, m.institution_id)) as
    | { start_date: string | null; end_date: string | null }
    | undefined;
  return { inicio: y?.start_date?.slice(0, 10) || null, fin: y?.end_date?.slice(0, 10) || null };
}

const nombreProfesional = (u: { title_prefix?: string | null; name?: string | null } | undefined) =>
  normalizar(`${u?.title_prefix || ""} ${u?.name || ""}`).toUpperCase();

/**
 * Llena o actualiza las filas SADEX con los expedientes vigentes en el año lectivo. Las filas
 * bloqueadas no se tocan; las filas SADEX no bloqueadas de casos que ya no corresponden se quitan.
 */
export function sincronizarDesdeExpedientes(m: MatrizRow): { agregadas: number; actualizadas: number; bloqueadas: number; quitadas: number } {
  const res = { agregadas: 0, actualizadas: 0, bloqueadas: 0, quitadas: 0 };
  if (m.locked) return res;
  const { inicio, fin } = rangoAnio(m);
  const casos = db
    .prepare(
      `SELECT cf.id, cf.risk_type, cf.risk_type_other, cf.student_role, cf.status, cf.detection_date, cf.closed_at,
              s.full_name, s.course, s.parallel, s.jornada,
              ua.title_prefix AS a_title, ua.name AS a_name, uo.title_prefix AS o_title, uo.name AS o_name
         FROM case_files cf
         JOIN students s ON s.id = cf.student_id
         LEFT JOIN users ua ON ua.id = cf.assigned_to_id
         LEFT JOIN users uo ON uo.id = cf.opened_by_id
        WHERE cf.institution_id = ?
          AND (? IS NULL OR date(cf.detection_date) <= date(?))
          AND (? IS NULL OR cf.closed_at IS NULL OR date(cf.closed_at) >= date(?))`
    )
    .all(m.institution_id, fin, fin, inicio, inicio) as {
    id: string;
    risk_type: RiskType;
    risk_type_other: string | null;
    student_role: string | null;
    status: CaseStatus;
    full_name: string;
    course: string | null;
    parallel: string | null;
    jornada: string | null;
    a_title: string | null;
    a_name: string | null;
    o_title: string | null;
    o_name: string | null;
  }[];

  const existentes = new Map(
    (db.prepare("SELECT * FROM vulnerability_matrix_rows WHERE matrix_id = ? AND case_file_id IS NOT NULL").all(m.id) as FilaRow[]).map((f) => [f.case_file_id!, f])
  );
  const vigentes = new Set<string>();
  const insertar = db.prepare(
    `INSERT INTO vulnerability_matrix_rows (id, matrix_id, institution_id, source, case_file_id, student_name, course, parallel, jornada, caso, detalle, observacion, profesional)
     VALUES (?, ?, ?, 'SADEX', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const actualizar = db.prepare(
    `UPDATE vulnerability_matrix_rows SET student_name = ?, course = ?, parallel = ?, jornada = ?, caso = ?, detalle = ?, observacion = ?, profesional = ?, updated_at = datetime('now')
      WHERE id = ? AND locked = 0`
  );

  db.transaction(() => {
    for (const c of casos) {
      vigentes.add(c.id);
      const cl = clasificacionDesdeRiesgo(c.risk_type, c.student_role);
      const riesgo = c.risk_type === "OTRO" && c.risk_type_other ? c.risk_type_other : RISK_TYPE_LABELS[c.risk_type] || c.risk_type;
      const observacion = `${riesgo} (${(CASE_STATUS_LABELS[c.status] || c.status).toLowerCase()})`.toUpperCase();
      const profesional = nombreProfesional(c.a_name ? { title_prefix: c.a_title, name: c.a_name } : { title_prefix: c.o_title, name: c.o_name });
      const jornada = normalizar(c.jornada).toUpperCase();
      const datos = [
        normalizar(c.full_name).toUpperCase(),
        normalizar(c.course).toUpperCase() || null,
        normalizar(c.parallel).toUpperCase() || null,
        jornada || null,
        cl.caso || null,
        cl.detalle || null,
        observacion,
        profesional || null,
      ];
      const f = existentes.get(c.id);
      if (!f) {
        insertar.run(randomUUID(), m.id, m.institution_id, c.id, ...datos);
        res.agregadas++;
      } else if (f.excluded) {
        // Quitado de la matriz por el DECE: no se vuelve a agregar ni se actualiza.
      } else if (f.locked) {
        res.bloqueadas++;
      } else {
        // Se respeta la clasificación que el profesional ya ajustó (no se pisa con la sugerida).
        // Excepción: si sigue siendo la automática «víctimas de violencia» y luego se precisó que el
        // estudiante no es la víctima, se corrige.
        const previa = clasificacionDesdeRiesgo(c.risk_type);
        const obsoleta = noEsVictima(c.student_role) && f.caso === previa.caso && (f.detalle || "") === previa.detalle;
        const respetar = esTipoCaso(f.caso) && !obsoleta;
        const caso = respetar ? f.caso : datos[4];
        const detalle = respetar && f.detalle ? f.detalle : datos[5];
        const obs = normalizar(f.observacion) || observacion;
        actualizar.run(datos[0], datos[1], datos[2], datos[3], caso, detalle, obs, datos[7], f.id);
        res.actualizadas++;
      }
    }
    for (const [caseId, f] of existentes) {
      if (!vigentes.has(caseId) && !f.locked && f.source === "SADEX") {
        db.prepare("DELETE FROM vulnerability_matrix_rows WHERE id = ?").run(f.id);
        res.quitadas++;
      }
    }
    db.prepare("UPDATE vulnerability_matrices SET last_sync_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(m.id);
  })();
  return res;
}

// ---------------------------------------------------------------------------------------------
// Filas
// ---------------------------------------------------------------------------------------------

export interface DatosFila {
  student_name: string;
  course: string;
  parallel: string;
  jornada: string;
  caso: string;
  detalle: string;
  observacion: string;
  profesional: string;
}

/** Valida y normaliza una fila (mayúsculas, listas del formato). Devuelve el error, si lo hay. */
export function validarFila(d: Partial<DatosFila>): { datos?: DatosFila; error?: string } {
  const up = (v: unknown, max = 200) => normalizar(String(v ?? "")).toUpperCase().slice(0, max);
  const datos: DatosFila = {
    student_name: up(d.student_name),
    course: up(d.course, 80),
    parallel: up(d.parallel, 10),
    jornada: up(d.jornada, 20),
    caso: up(d.caso, 20),
    detalle: up(d.detalle, 200),
    observacion: up(d.observacion, 600),
    profesional: up(d.profesional),
  };
  if (!datos.student_name) return { error: "Escriba los nombres y apellidos del estudiante." };
  if (datos.caso && !esTipoCaso(datos.caso)) return { error: "Elija el tipo de caso de la lista." };
  if (datos.caso && datos.detalle && !detalleValido(datos.caso, datos.detalle)) return { error: "Elija el detalle de la lista del tipo de caso." };
  return { datos };
}

export function obtenerFila(id: string, institutionId: string): FilaRow | null {
  return (db.prepare("SELECT * FROM vulnerability_matrix_rows WHERE id = ? AND institution_id = ?").get(id, institutionId) as FilaRow | undefined) || null;
}

export function crearFila(m: MatrizRow, datos: DatosFila, origen: { source: "EXTERNO" | "MANUAL"; accessId?: string | null }): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO vulnerability_matrix_rows (id, matrix_id, institution_id, source, access_id, student_name, course, parallel, jornada, caso, detalle, observacion, profesional)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    m.id,
    m.institution_id,
    origen.source,
    origen.accessId || null,
    datos.student_name,
    datos.course || null,
    datos.parallel || null,
    datos.jornada || null,
    datos.caso || null,
    datos.detalle || null,
    datos.observacion || null,
    datos.profesional || null
  );
  return id;
}

export function actualizarFila(id: string, institutionId: string, datos: DatosFila): boolean {
  const r = db
    .prepare(
      `UPDATE vulnerability_matrix_rows SET student_name = ?, course = ?, parallel = ?, jornada = ?, caso = ?, detalle = ?, observacion = ?, profesional = ?, updated_at = datetime('now')
        WHERE id = ? AND institution_id = ? AND locked = 0`
    )
    .run(datos.student_name, datos.course || null, datos.parallel || null, datos.jornada || null, datos.caso || null, datos.detalle || null, datos.observacion || null, datos.profesional || null, id, institutionId);
  return r.changes > 0;
}

/** Quita una fila: las de SADEX quedan excluidas (para que no reaparezcan); las demás se borran. */
export function eliminarFila(id: string, institutionId: string): boolean {
  const excluida = db
    .prepare("UPDATE vulnerability_matrix_rows SET excluded = 1, updated_at = datetime('now') WHERE id = ? AND institution_id = ? AND locked = 0 AND source = 'SADEX' AND case_file_id IS NOT NULL")
    .run(id, institutionId).changes;
  if (excluida) return true;
  return db.prepare("DELETE FROM vulnerability_matrix_rows WHERE id = ? AND institution_id = ? AND locked = 0").run(id, institutionId).changes > 0;
}

export function bloquearFila(id: string, institutionId: string, bloquear: boolean) {
  db.prepare("UPDATE vulnerability_matrix_rows SET locked = ?, updated_at = datetime('now') WHERE id = ? AND institution_id = ?").run(bloquear ? 1 : 0, id, institutionId);
}

// ---------------------------------------------------------------------------------------------
// Enlaces para profesionales sin cuenta
// ---------------------------------------------------------------------------------------------

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Código de 10 caracteres (≈49 bits): el enlace da acceso a la matriz completa. */
export function generarCodigo(len = 10): string {
  const b = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ALFABETO[b[i] % ALFABETO.length];
  return out;
}

export function crearAcceso(m: MatrizRow, profesional: string, venceEl: string | null, userId: string): AccesoRow {
  let code = generarCodigo();
  for (let i = 0; i < 10 && db.prepare("SELECT 1 FROM vulnerability_matrix_access WHERE access_code = ?").get(code); i++) code = generarCodigo();
  const id = randomUUID();
  db.prepare(
    `INSERT INTO vulnerability_matrix_access (id, matrix_id, institution_id, professional_name, access_code, expires_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, m.id, m.institution_id, normalizar(profesional).toUpperCase(), code, venceEl, userId);
  return db.prepare("SELECT * FROM vulnerability_matrix_access WHERE id = ?").get(id) as AccesoRow;
}

export function listarAccesos(matrixId: string): AccesoRow[] {
  return db.prepare("SELECT * FROM vulnerability_matrix_access WHERE matrix_id = ? ORDER BY created_at DESC").all(matrixId) as AccesoRow[];
}

export function cambiarAcceso(id: string, institutionId: string, activo: boolean) {
  db.prepare("UPDATE vulnerability_matrix_access SET active = ? WHERE id = ? AND institution_id = ?").run(activo ? 1 : 0, id, institutionId);
}

export function eliminarAcceso(id: string, institutionId: string) {
  db.prepare("DELETE FROM vulnerability_matrix_access WHERE id = ? AND institution_id = ?").run(id, institutionId);
}

/** Acceso válido por código: activo, no vencido y con su matriz. Registra el uso. */
export function accesoPorCodigo(code: string, registrarUso = false): { acceso: AccesoRow; matriz: MatrizRow } | null {
  const c = String(code || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{8,16}$/.test(c)) return null;
  const acceso = db.prepare("SELECT * FROM vulnerability_matrix_access WHERE access_code = ?").get(c) as AccesoRow | undefined;
  if (!acceso || !acceso.active) return null;
  if (acceso.expires_at && acceso.expires_at.slice(0, 10) < new Date().toISOString().slice(0, 10)) return null;
  const matriz = db.prepare("SELECT * FROM vulnerability_matrices WHERE id = ?").get(acceso.matrix_id) as MatrizRow | undefined;
  if (!matriz) return null;
  if (registrarUso) db.prepare("UPDATE vulnerability_matrix_access SET last_used_at = datetime('now'), uses = uses + 1 WHERE id = ?").run(acceso.id);
  return { acceso, matriz };
}

// ---------------------------------------------------------------------------------------------
// Listas de apoyo
// ---------------------------------------------------------------------------------------------

/** Cursos de la institución (fichas de estudiantes) y de la matriz. */
export function cursosDeInstitucion(institutionId: string, matrixId?: string): string[] {
  const a = db.prepare("SELECT DISTINCT upper(trim(course)) AS c FROM students WHERE institution_id = ? AND course IS NOT NULL AND trim(course) <> ''").all(institutionId) as { c: string }[];
  const b = matrixId ? (db.prepare("SELECT DISTINCT course AS c FROM vulnerability_matrix_rows WHERE matrix_id = ? AND course IS NOT NULL").all(matrixId) as { c: string }[]) : [];
  return [...new Set([...a, ...b].map((x) => normalizar(x.c)).filter(Boolean))];
}

/** Profesionales: usuarios DECE activos, enlaces y los que ya figuran en la matriz. */
export function profesionalesDeMatriz(institutionId: string, matrixId: string): string[] {
  const u = db.prepare("SELECT title_prefix, name FROM users WHERE institution_id = ? AND role = 'DECE' AND active = 1").all(institutionId) as { title_prefix: string | null; name: string }[];
  const a = db.prepare("SELECT professional_name AS p FROM vulnerability_matrix_access WHERE matrix_id = ?").all(matrixId) as { p: string }[];
  const f = db.prepare("SELECT DISTINCT profesional AS p FROM vulnerability_matrix_rows WHERE matrix_id = ? AND profesional IS NOT NULL").all(matrixId) as { p: string }[];
  return [...new Set([...u.map(nombreProfesional), ...a.map((x) => x.p), ...f.map((x) => x.p)].map((x) => normalizar(x).toUpperCase()).filter(Boolean))];
}
