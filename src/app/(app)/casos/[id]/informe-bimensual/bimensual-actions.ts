"use server";

import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { requireOwnedCase } from "@/lib/scopedDb";
import { logger } from "@/lib/logger";
import { isAiConfigured, draftBimonthlyInterventions, structureBimonthlyDictation, refineBimonthlyTexts } from "@/lib/ai";
import { pseudonymize, isHeightenedConfidentiality } from "@/lib/aiPrivacy";
import { caseEntities } from "@/lib/caseContext";
import { lineaGeneroEstudiante, corregirGeneroEstudiante, generoDe } from "@/lib/generoEstudiante";
import { analizarPeriodoBimensual, leerAdjuntosPendientes, esCasoVS, type Candidato, type Descartado } from "@/lib/bimonthlyEvidence";
import { PROCESOS_BIMENSUALES, intervencionVacia, preventivasCopiables, aDmy, SIN_REGISTROS, fechasAcompanamientoLegal, textoDirectriz, EJEMPLOS_REDACCION_BIMENSUAL, type IntervencionBimensual, type Beneficiarios } from "@/lib/bimonthlyModel";
import { fechasDelAnioLectivo, rangoDelPeriodo, mesInicioDeInstitucion } from "@/lib/bimonthlyContext";
import { validarPropuestas, leerRespuestaIA, leerRespuestaIAConEstado, fechaDeDictado, leerRefinado, separarPorApartado, quitarFechasDelTexto, type Refinado, type PropuestaValidada, type Rechazo } from "@/lib/bimonthlyProposals";
import type { CaseFileRow, StudentRow } from "@/lib/types";

export interface PeriodoElegido {
  meses: string;
  anioLectivo: string;
}

export interface CandidatoVista {
  ref: string;
  fecha: string;
  fuente: string;
  texto: string;
  enlace: string;
  alcance: "individual" | "curso" | "institucional";
  procesoSugerido?: string;
  tipoHecho: string;
  profesional?: string;
  beneficiarios?: Beneficiarios;
}

export interface AnalisisVista {
  rango: { desde: string; hasta: string } | null;
  candidatos: CandidatoVista[];
  fueraDePeriodo: number;
  fechasAmbiguas: Descartado[];
  planificadas: Descartado[];
  noProcesados: Descartado[];
  avisos: string[];
  error?: string;
}

async function contexto(caseId: string) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  requireOwnedCase(caseId, institutionId);
  if (!esCasoVS(caseId, institutionId)) throw new Error("El seguimiento bimensual es exclusivo de expedientes de violencia sexual.");
  return { institutionId };
}

const vista = (c: Candidato): CandidatoVista => ({
  ref: c.ref,
  fecha: c.fecha.slice(0, 10),
  fuente: c.fuente,
  texto: c.texto.length > 700 ? `${c.texto.slice(0, 700)}…` : c.texto,
  enlace: c.enlace,
  alcance: c.alcance,
  procesoSugerido: c.procesoSugerido,
  tipoHecho: c.tipoHecho,
  beneficiarios: c.beneficiarios,
});

/** Recupera todas las fuentes del periodo (expediente, institución y adjuntos) con lo descartado. */
export async function analizarBimestre(caseId: string, periodo: PeriodoElegido): Promise<AnalisisVista> {
  const vacio: AnalisisVista = { rango: null, candidatos: [], fueraDePeriodo: 0, fechasAmbiguas: [], planificadas: [], noProcesados: [], avisos: [] };
  try {
    const { institutionId } = await contexto(caseId);
    const a = await analizarPeriodoBimensual(caseId, institutionId, periodo.meses, periodo.anioLectivo);
    if (!a.rango) return { ...vacio, error: "Elija el periodo (meses) y el año lectivo del informe." };
    return { ...a, candidatos: a.candidatos.map(vista) };
  } catch (e) {
    return { ...vacio, error: e instanceof Error ? e.message : "No se pudo analizar el periodo." };
  }
}

/**
 * Lee con OCR los documentos escaneados e imágenes del periodo que quedaron pendientes y guarda su
 * texto (todo en el servidor; el contenido no sale a servicios externos ni a los logs).
 */
export async function leerDocumentosPendientes(caseId: string, periodo: PeriodoElegido): Promise<{ leidos: number; sinTexto: number; pendientes: number; error?: string }> {
  try {
    const { institutionId } = await contexto(caseId);
    return await leerAdjuntosPendientes(caseId, institutionId, periodo.meses, periodo.anioLectivo);
  } catch (e) {
    return { leidos: 0, sinTexto: 0, pendientes: 0, error: e instanceof Error ? e.message : "No se pudieron leer los documentos." };
  }
}

const MAX_BLOQUE = 10000;

/**
 * Propone intervenciones con IA a partir de las fuentes del periodo, por bloques, y las valida de
 * forma determinista. Nunca devuelve texto de plantilla: si la IA falla, devuelve el error.
 */
export async function proponerIntervenciones(
  caseId: string,
  periodo: PeriodoElegido,
  opts: { procesos?: string[]; incorporadas?: string[]; existentes?: string[]; excluidas?: string[]; instruccion?: string } = {}
): Promise<{ aceptadas: PropuestaValidada[]; rechazadas: Rechazo[]; fuentesAnalizadas: number; bloques: number; mensaje?: string; error?: string }> {
  const base = { aceptadas: [], rechazadas: [], fuentesAnalizadas: 0, bloques: 0 };
  let institutionId: string;
  try {
    ({ institutionId } = await contexto(caseId));
  } catch (e) {
    return { ...base, error: e instanceof Error ? e.message : "Sin permiso." };
  }
  if (!isAiConfigured()) return { ...base, error: "La ayuda de IA no está configurada. Puede incorporar las evidencias manualmente desde el panel de fuentes." };
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as CaseFileRow;
  if (isHeightenedConfidentiality(caseFile.risk_type))
    return { ...base, error: "Caso con confidencialidad reforzada: la IA no recibe sus documentos. Incorpore las evidencias desde el panel de fuentes." };

  const a = await analizarPeriodoBimensual(caseId, institutionId, periodo.meses, periodo.anioLectivo);
  if (!a.rango) return { ...base, error: "Elija el periodo (meses) y el año lectivo del informe." };
  const procesos = PROCESOS_BIMENSUALES.filter((p) => !opts.procesos?.length || opts.procesos.includes(p.id));
  const excluidas = new Set(opts.excluidas || []);
  const incorporadas = new Set(opts.incorporadas || []);
  const regenerando = (opts.procesos?.length || 0) === 1;
  const candidatos = a.candidatos.filter((c) => !excluidas.has(c.ref) && (regenerando || !incorporadas.has(c.ref)));
  if (candidatos.length === 0) return { ...base, mensaje: `${SIN_REGISTROS} (sin fuentes nuevas que analizar).` };

  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow | undefined;
  const entidades = caseEntities(caseFile, student);
  const linea = (c: Candidato) =>
    pseudonymize(`[${c.ref}] ${aDmy(c.fecha.slice(0, 10))} · ${c.alcance === "institucional" ? "ACTIVIDAD INSTITUCIONAL (no exclusiva del curso)" : c.alcance === "curso" ? "ACTIVIDAD EXCLUSIVA DEL CURSO DE LA ESTUDIANTE" : "EXPEDIENTE"} · ${c.fuente}: ${c.texto}`, entidades);

  // Bloques: ninguna fuente se pierde por el límite de contexto.
  const bloques: string[][] = [];
  let actual: string[] = [];
  let largo = 0;
  for (const c of candidatos) {
    const l = linea(c);
    if (largo + l.length > MAX_BLOQUE && actual.length > 0) {
      bloques.push(actual);
      actual = [];
      largo = 0;
    }
    actual.push(l);
    largo += l.length + 1;
  }
  if (actual.length) bloques.push(actual);

  const noAutoriza = noAutorizaDesde(caseId, a.rango.hasta);
  const encabezado = `EXPEDIENTE: ${caseFile.code} | PERIODO: ${periodo.meses} (${periodo.anioLectivo}), del ${aDmy(a.rango.desde)} al ${aDmy(a.rango.hasta)}. Solo existen las actuaciones de las fuentes listadas.${student?.gender ? `\n${lineaGeneroEstudiante(student.gender)}` : ""}${noAutoriza ? `\nCONSENTIMIENTO INFORMADO: desde el ${aDmy(noAutoriza)} el representante NO AUTORIZA la atención psicosocial del DECE.` : ""}`;
  const propuestas = [];
  let incompleta = false;
  for (const b of bloques) {
    const res = await draftBimonthlyInterventions({ encabezado, fuentes: b.join("\n"), procesos, instruccion: opts.instruccion });
    if ("error" in res) {
      logger.warn("bimensual", "fallo de la IA al proponer intervenciones");
      return { ...base, fuentesAnalizadas: candidatos.length, bloques: bloques.length, error: `La IA no respondió (${res.error}). El borrador se conserva; puede incorporar las evidencias manualmente.` };
    }
    if ("cortada" in res && res.cortada) {
      incompleta = true;
      logger.warn("bimensual", `respuesta de la IA cortada (${res.text.length} caracteres)`);
    }
    const leida = leerRespuestaIAConEstado(res.text);
    if (!leida.interpretable) {
      logger.warn("bimensual", `respuesta de la IA no interpretable (${res.text.length} caracteres)`);
      return { ...base, fuentesAnalizadas: candidatos.length, bloques: bloques.length, error: "La IA devolvió una respuesta que no se pudo interpretar. Vuelva a intentarlo; el borrador se conserva." };
    }
    propuestas.push(...leida.propuestas);
  }
  const { aceptadas, rechazadas } = validarPropuestas({
    propuestas,
    candidatos: a.candidatos.map((c) => ({ ref: c.ref, fecha: c.fecha, fuente: c.fuente, texto: c.texto, enlace: c.enlace, tabla: c.tabla, beneficiarios: c.beneficiarios, tipoHecho: c.tipoHecho, alcance: c.alcance })),
    rango: a.rango,
    procesos: procesos.map((p) => p.id),
    existentes: new Set(opts.existentes || []),
    incorporadas: regenerando ? undefined : incorporadas,
    origen: "ia",
    sinAutorizacionDesde: noAutoriza || undefined,
  });
  // Los avisos fijos concuerdan con el género de la ficha.
  const genero = generoDe(student?.gender);
  for (const x of aceptadas) x.avisos = x.avisos.map((t) => corregirGeneroEstudiante(t, genero));
  for (const x of rechazadas) x.motivo = corregirGeneroEstudiante(x.motivo, genero);
  // Acompañamiento legal: desde el inicio del año lectivo y «En proceso» (directriz de llenado).
  const legal = fechasLegales(institutionId, caseFile, periodo, a.rango);
  for (const x of aceptadas) {
    if (x.procesoId !== "proc-1" || x.intervencion.estado === "SERVICIO_NO_RECIBIDO" || x.intervencion.estado === "NO_APLICA") continue;
    if (legal.inicio) x.intervencion.inicio = legal.inicio;
    x.intervencion.fin = legal.fin;
  }
  return {
    aceptadas,
    rechazadas,
    fuentesAnalizadas: candidatos.length,
    bloques: bloques.length,
    mensaje: aceptadas.length === 0 ? SIN_REGISTROS : undefined,
    error: incompleta
      ? "La IA respondió de forma incompleta (se cortó antes de terminar): pueden faltar apartados. Revise las propuestas y vuelva a pulsar «Generar con IA» para completar lo que falte."
      : undefined,
  };
}

/** Fecha del último consentimiento hasta el fin del periodo, si su decisión es NO AUTORIZO. */
function noAutorizaDesde(caseId: string, hasta: string): string | null {
  try {
    const c = db
      .prepare(
        "SELECT decision, COALESCE(consent_date, substr(created_at, 1, 10)) AS fecha FROM psychosocial_consents WHERE case_file_id = ? AND COALESCE(consent_date, substr(created_at, 1, 10)) <= ? ORDER BY fecha DESC, created_at DESC LIMIT 1"
      )
      .get(caseId, hasta) as { decision: string; fecha: string } | undefined;
    return c?.decision === "NO_AUTORIZO" ? c.fecha : null;
  } catch {
    return null;
  }
}

function fechasLegales(institutionId: string, caseFile: CaseFileRow, periodo: PeriodoElegido, rango: { desde: string; hasta: string }) {
  const anio = fechasDelAnioLectivo(institutionId, periodo.anioLectivo);
  return fechasAcompanamientoLegal({ inicioAnio: anio.inicio, finAnio: anio.fin, deteccion: caseFile.detection_date, rango });
}

/** Fechas que lleva el «Acompañamiento legal» del periodo (para agregar las instancias habituales). */
export async function fechasDelAcompanamientoLegal(caseId: string, periodo: PeriodoElegido): Promise<{ inicio: string | null; fin: string; error?: string }> {
  let institutionId: string;
  try {
    ({ institutionId } = await contexto(caseId));
  } catch (e) {
    return { inicio: null, fin: "En proceso", error: e instanceof Error ? e.message : "Sin permiso." };
  }
  const rango = rangoDelPeriodo(periodo.meses, periodo.anioLectivo, mesInicioDeInstitucion(institutionId, periodo.anioLectivo));
  if (!rango) return { inicio: null, fin: "En proceso", error: "Elija el periodo (meses) y el año lectivo del informe." };
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as CaseFileRow;
  return fechasLegales(institutionId, caseFile, periodo, rango);
}

/** Convierte un dictado en intervenciones; las fechas fuera del periodo se marcan y no se incorporan solas. */
export async function dictadoAIntervenciones(
  caseId: string,
  periodo: PeriodoElegido,
  texto: string
): Promise<{ propuestas: (PropuestaValidada & { fueraDePeriodo: boolean })[]; error?: string }> {
  let institutionId: string;
  try {
    ({ institutionId } = await contexto(caseId));
  } catch (e) {
    return { propuestas: [], error: e instanceof Error ? e.message : "Sin permiso." };
  }
  if (!texto.trim()) return { propuestas: [], error: "No hay texto dictado." };
  if (!isAiConfigured()) return { propuestas: [], error: "La ayuda de IA no está configurada: registre la intervención manualmente." };
  const a = await analizarPeriodoBimensual(caseId, institutionId, periodo.meses, periodo.anioLectivo);
  if (!a.rango) return { propuestas: [], error: "Elija el periodo y el año lectivo." };
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ?").get(caseId) as CaseFileRow;
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow | undefined;
  const res = await structureBimonthlyDictation({ texto: pseudonymize(texto, caseEntities(caseFile, student)), periodo: `${periodo.meses} ${periodo.anioLectivo}`, genero: lineaGeneroEstudiante(student?.gender) });
  if ("error" in res) return { propuestas: [], error: `La IA no respondió (${res.error}). El texto dictado se conserva.` };
  const ids = new Set(PROCESOS_BIMENSUALES.map((p) => p.id));
  const propuestas = leerRespuestaIA(res.text)
    .flatMap((p) => {
      const o0 = p as Record<string, unknown>;
      if (typeof o0.proceso !== "string" || typeof o0.descripcion !== "string") return [p];
      // Lo dictado también se reparte por apartado (lo pedagógico fuera de lo psicológico o médico).
      return separarPorApartado(o0.proceso, quitarFechasDelTexto(o0.descripcion)).map((x) => ({
        ...p,
        proceso: x.procesoId,
        descripcion: x.descripcion,
        ...(x.procesoId !== o0.proceso ? { ejecutor: x.docente ? "Docente" : "DECE" } : {}),
      }));
    })
    .map((p) => {
      const o = p as Record<string, unknown>;
      const procesoId = typeof o.proceso === "string" && ids.has(o.proceso) ? o.proceso : "";
      if (!procesoId || typeof o.descripcion !== "string" || !o.descripcion.trim()) return null;
      const f = fechaDeDictado(Number(o.dia), Number(o.mes), o.anio ? Number(o.anio) : null, a.rango!);
      const intervencion: IntervencionBimensual = intervencionVacia({
        inicio: f.iso ? aDmy(f.iso) : "",
        fin: f.iso ? aDmy(f.iso) : "",
        ejecutor: typeof o.ejecutor === "string" ? o.ejecutor : "",
        actores: typeof o.actores === "string" ? o.actores : "",
        descripcion: o.descripcion.trim(),
        resultado: typeof o.resultado === "string" ? o.resultado : "",
        origen: "dictado",
        estado: "PENDIENTE_VERIFICACION",
        tipoHecho: "confirmado",
        justificacion: typeof o.justificacion === "string" ? o.justificacion : undefined,
      });
      const avisos = [f.aviso, "Cantidad de beneficiarios pendiente de confirmación."].filter((x): x is string => !!x);
      return { procesoId, intervencion, avisos, fueraDePeriodo: f.fueraDePeriodo };
    })
    .filter((x): x is PropuestaValidada & { fueraDePeriodo: boolean } => !!x);
  return { propuestas };
}

/**
 * «Refinar con IA» en un apartado: reescribe las filas en el estilo corto del ejemplo de llenado,
 * sin añadir datos. Devuelve propuestas para revisar; nada se aplica solo.
 */
export async function refinarApartado(
  caseId: string,
  procesoId: string,
  filas: { id: string; ejecutor: string; descripcion: string }[],
  instruccion?: string
): Promise<{ refinadas: Refinado[]; error?: string }> {
  let institutionId: string;
  try {
    ({ institutionId } = await contexto(caseId));
  } catch (e) {
    return { refinadas: [], error: e instanceof Error ? e.message : "Sin permiso." };
  }
  if (!isAiConfigured()) return { refinadas: [], error: "La ayuda de IA no está configurada." };
  const proceso = PROCESOS_BIMENSUALES.find((p) => p.id === procesoId);
  const validas = filas.filter((f) => f.descripcion.trim()).slice(0, 30);
  if (!proceso || validas.length === 0) return { refinadas: [], error: "No hay texto que refinar en este apartado." };
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ? AND institution_id = ?").get(caseId, institutionId) as CaseFileRow;
  if (isHeightenedConfidentiality(caseFile.risk_type)) return { refinadas: [], error: "Caso con confidencialidad reforzada: la IA no recibe sus textos." };
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow | undefined;
  const entidades = caseEntities(caseFile, student);
  const ejemplos = EJEMPLOS_REDACCION_BIMENSUAL.filter((e) => e.proceso === procesoId || e.proceso === "proc-3" || e.proceso === "proc-7")
    .slice(0, 6)
    .map((e) => `- «${e.descripcion}»`)
    .join("\n");
  const res = await refineBimonthlyTexts({
    proceso: proceso.nombre,
    directriz: textoDirectriz(procesoId),
    ejemplos,
    filas: validas.map((f) => ({ id: f.id, ejecutor: pseudonymize(f.ejecutor, entidades), descripcion: pseudonymize(f.descripcion, entidades) })),
    instruccion: instruccion ? pseudonymize(instruccion, entidades) : undefined,
    genero: lineaGeneroEstudiante(student?.gender),
  });
  if ("error" in res) return { refinadas: [], error: `La IA no respondió (${res.error}).` };
  // Se valida contra el texto enviado (seudonimizado) y se devuelve sobre el original del profesional.
  const enviados = validas.map((f) => ({ id: f.id, descripcion: pseudonymize(f.descripcion, entidades), ejecutor: pseudonymize(f.ejecutor, entidades) }));
  const refinadas = leerRefinado(res.text, enviados).map((r) => {
    const original = validas.find((f) => f.id === r.id)!.descripcion;
    // Si la propuesta conserva un marcador de seudónimo, no se usa (no se reconstruyen nombres).
    if (r.propuesta && /\[[^\]]+\]/.test(r.propuesta) && !/\[[^\]]+\]/.test(original)) return { ...r, original, propuesta: null, motivo: "La propuesta contenía datos seudonimizados." };
    return { ...r, original };
  });
  return { refinadas, error: "cortada" in res && res.cortada ? "La IA respondió de forma incompleta: algunas filas se conservan como estaban." : undefined };
}

/**
 * «Acciones preventivas» ya registradas en otro informe bimensual de la institución del mismo
 * periodo y año lectivo (el más reciente que las tenga). Solo ese apartado, saneado.
 */
export async function preventivasDelPeriodo(
  caseId: string,
  periodo: PeriodoElegido,
  excluirReportId?: string
): Promise<{ intervenciones: IntervencionBimensual[] }> {
  let institutionId: string;
  try {
    ({ institutionId } = await contexto(caseId));
  } catch {
    return { intervenciones: [] };
  }
  if (!periodo.meses || !periodo.anioLectivo) return { intervenciones: [] };
  const filas = db
    .prepare(
      `SELECT processes_data FROM bimonthly_reports
       WHERE institution_id = ? AND period_months = ? AND school_year_text = ? AND id != ?
       ORDER BY updated_at DESC LIMIT 30`
    )
    .all(institutionId, periodo.meses, periodo.anioLectivo, excluirReportId || "") as { processes_data: string | null }[];
  for (const f of filas) {
    const intervenciones = preventivasCopiables(f.processes_data);
    if (intervenciones.length > 0) return { intervenciones };
  }
  return { intervenciones: [] };
}
