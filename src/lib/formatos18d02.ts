/**
 * Formatos de "Estándares de Calidad" del Distrito 18D02 (Ambato 2).
 *
 * Las plantillas de `templates/estandares-18d02/` son los formatos Word que
 * entregó el DECE, con marcadores docxtemplater en cada casilla; el diseño
 * (encabezado del Ministerio, tablas, fuentes, orientación) es el original.
 * Solo las instituciones cuyo distrito es 18D02 usan estos formatos; las demás
 * siguen con los generales de SADEX.
 */
import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { db } from "./db";
import { codigoDistrito, perfilDeDistrito } from "./formatosDistrito";
import { institucionPorAmie } from "./catalogoAmie";
import type { OfficialObservationData } from "./types";
import { limpiarDatosXml } from "./textoXml";
import { CATEGORIAS_ALERTA_18D02, COLUMNAS_SOLO_18D02, OTRAS_CATEGORIAS_ALERTA } from "./formatos18d02Catalogo";

export const PERFIL_18D02 = "ESTANDARES_18D02";

export type Plantilla18d02 =
  | "consentimiento"
  | "seguimiento"
  | "seguimiento_nee"
  | "ficha_estudiantil"
  | "observacion"
  | "alerta_general"
  | "alerta_docentes"
  | "derivacion"
  | "oficio_derivacion"
  | "plan_atencion"
  | "plan_atencion_nee"
  | "entrevista_libre"
  | "entrevista_estudiantes"
  | "entrevista_representantes"
  | "acta_socializacion"
  | "informe_victimas"
  | "plan_restitucion"
  | "seguimiento_bimensual"
  | "circulo"
  | "extramural"
  | "agenda_ovp"
  | "agenda_derechos"
  | "agenda_socioemocional"
  | "agenda_promocion"
  | "registro_ovp"
  | "registro_derechos"
  | "registro_docentes_socioemocional"
  | "registro_docentes_promocion"
  | "registro_estudiantes_promocion"
  | "registro_familias"
  | "registro_lineamientos"
  | "constancia_ovp"
  | "asesoramiento_autoridad"
  | "proyecto_eje"
  | "informe_proyecto"
  | "verificables_horas";

/** ¿La institución pertenece al distrito 18D02 (usa los formatos de Estándares de Calidad)? */
export function usaFormatos18d02(institutionId: string | null | undefined): boolean {
  if (!institutionId) return false;
  const row = db
    .prepare("SELECT district, district_code FROM institutions WHERE id = ?")
    .get(institutionId) as { district: string | null; district_code: string | null } | undefined;
  if (!row) return false;
  return perfilDeDistrito(codigoDistrito(row.district, row.district_code))?.id === PERFIL_18D02;
}

/**
 * Llena una plantilla 18D02. Los marcadores sin dato quedan vacíos. Los textos
 * se limpian de caracteres que el XML de Word no admite (p. ej. los que deja
 * pegar texto copiado de Word o de un PDF): con ellos docxtemplater falla.
 */
export function rellenar18d02(plantilla: Plantilla18d02, datos: Record<string, unknown>): Buffer {
  const file = path.join(process.cwd(), "templates", "estandares-18d02", `${plantilla}.docx`);
  const zip = new PizZip(fs.readFileSync(file));
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, nullGetter: () => "" });
  doc.render(limpiarDatosXml(datos));
  return doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" }) as Buffer;
}

/* ───────────────────────── utilidades ───────────────────────── */

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const s = (v: unknown) => (v == null ? "" : String(v)).trim();

export const marca = (v: unknown) => (v ? "X" : "");
/** Marca dentro de un paréntesis del formato: ocupa el lugar de dos espacios para no correr el texto. */
export const marcaParen = (v: unknown) => (v ? "X" : "  ");

export function fechaDmy(iso: string | null | undefined): string {
  const m = s(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s(iso);
}

export function fechaLarga18d02(iso: string | null | undefined): string {
  const m = s(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : "";
}

/** Edad cumplida a la fecha de referencia (ISO). */
export function edadEn(nacimiento: string | null | undefined, referencia: string): string {
  const n = s(nacimiento).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const r = s(referencia).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!n || !r) return "";
  let e = Number(r[1]) - Number(n[1]);
  if (Number(r[2]) < Number(n[2]) || (r[2] === n[2] && Number(r[3]) < Number(n[3]))) e--;
  return e >= 0 && e < 120 ? `${e} años` : "";
}

/** Los formatos traen "Psic." impreso: se antepone solo si el nombre no trae ya un título. */
export function conTitulo(nombre: string | null | undefined): string {
  const n = s(nombre);
  if (!n) return "";
  return /^(psic|ps|lic|mg|msc|máster|master|dr|dra|ing|abg|econ|tsl|t\.s)\b\.?/i.test(n) ? n : `Psic. ${n}`;
}

/** Jornada en el texto del formato ("Matutina", "Vespertina", "Nocturna"). */
export function jornadaTexto(j: string | null | undefined): string {
  const v = s(j).toUpperCase();
  if (v.startsWith("MAT")) return "Matutina";
  if (v.startsWith("VESP")) return "Vespertina";
  if (v.startsWith("NOC")) return "Nocturna";
  return s(j);
}

const titulo = (t: string) => t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

/** Ciudad (cantón del catálogo AMIE) y dirección de la institución, para fechas y pie de página. */
export function datosInstitucion18d02(inst: { amie_code?: string | null; address?: string | null } | null | undefined) {
  const cat = institucionPorAmie(inst?.amie_code);
  const ciudad = cat?.canton ? titulo(cat.canton) : "";
  return {
    ciudad,
    ciudad_ie: ciudad || "Ecuador",
    direccion_ie: s(inst?.address) || (cat?.direccion ? titulo(cat.direccion) : ""),
  };
}

/**
 * Área de texto con líneas punteadas: el texto ocupa sus líneas y el resto
 * conserva los puntos originales del formato (la plantilla repite su propia
 * línea punteada `lineas.length` veces; si no hay texto, la primera línea
 * también queda punteada).
 */
export function areaTexto(texto: string | null | undefined, totalLineas: number, ancho: number) {
  const t = s(texto);
  const usadas = t ? t.split(/\n/).reduce((n, l) => n + Math.max(1, Math.ceil(l.length / ancho)), 0) : 1;
  return { valor: t, lineas: Array.from({ length: Math.max(0, totalLineas - usadas) }, () => ({})) };
}

/* ───────────────────── consentimiento informado ───────────────────── */

export type Decision = "AUTORIZO" | "NO_AUTORIZO" | "PENDIENTE" | string | null | undefined;
const si = (d: Decision) => marcaParen(d === "AUTORIZO");
const no = (d: Decision) => marcaParen(d === "NO_AUTORIZO");

export function datosConsentimiento18d02(d: {
  estudiante: string;
  cedulaEstudiante: string;
  curso: string;
  jornada: string;
  fechaIso: string | null;
  representante: string;
  cedulaRepresentante: string;
  telefono: string;
  servicio: Decision;
  circulos: Decision;
  imagen: Decision;
  profesional: string;
  institucion: { amie_code?: string | null; address?: string | null } | null;
}) {
  const ie = datosInstitucion18d02(d.institucion);
  return {
    ...ie,
    estudiante: s(d.estudiante),
    estudiante_texto: s(d.estudiante),
    cedula_estudiante: s(d.cedulaEstudiante),
    curso: s(d.curso),
    jornada: jornadaTexto(d.jornada),
    ciudad: ie.ciudad || "……………",
    fecha_larga: fechaLarga18d02(d.fechaIso) || "…… de …………… de ……",
    representante: s(d.representante),
    cedula_representante: s(d.cedulaRepresentante),
    a1_si: si(d.servicio), a1_no: no(d.servicio),
    a2_si: si(d.circulos), a2_no: no(d.circulos),
    a3_si: si(d.imagen), a3_no: no(d.imagen),
    profesional: conTitulo(d.profesional),
    telefono_representante: s(d.telefono),
  };
}

/* ─────────────── registro de sesión / seguimiento ─────────────── */

export interface FilaSeguimiento18d02 {
  tipo: string;
  descripcion: string;
  responsable: string;
  fecha: string;
  observaciones: string;
}

export function datosSeguimiento18d02(d: {
  anioLectivo: string;
  estudiante: string;
  fechaNacimientoIso: string | null;
  hoyIso: string;
  curso: string;
  paralelo: string;
  jornada: string;
  dificultad: string;
  profesional: string;
  tutor: string;
  fechaInicioPlanIso: string | null;
  filas: FilaSeguimiento18d02[];
  minimoFilas?: number;
}) {
  const filas = d.filas.map((f) => ({ ...f, firma: "" }));
  const minimo = d.minimoFilas ?? 13;
  while (filas.length < minimo) filas.push({ tipo: "", descripcion: "", responsable: "", fecha: "", observaciones: "", firma: "" });
  return {
    anio_lectivo: s(d.anioLectivo),
    estudiante: s(d.estudiante),
    fecha_nacimiento: fechaDmy(d.fechaNacimientoIso),
    edad: edadEn(d.fechaNacimientoIso, d.hoyIso),
    curso: s(d.curso),
    paralelo: s(d.paralelo),
    jornada: jornadaTexto(d.jornada),
    dificultad: s(d.dificultad),
    profesional: conTitulo(d.profesional),
    tutor: s(d.tutor),
    fecha_inicio_plan: fechaDmy(d.fechaInicioPlanIso),
    filas,
  };
}

/* ───────────────────── ficha de observación ───────────────────── */

export function datosObservacion18d02(d: {
  ficha: OfficialObservationData;
  estudiante: string;
  curso: string;
  profesional: string;
  fechaIso: string | null;
}) {
  const f = d.ficha;
  const out: Record<string, string> = {
    estudiante: s(d.estudiante),
    curso: s(d.curso),
    duracion: s(f.duration),
    x_aulica: marca(f.is_aulica),
    x_externa: marca(f.is_externa),
    dece_si: marca(f.care_types.requires_dece.answer === "SI"),
    dece_no: marca(f.care_types.requires_dece.answer === "NO"),
    dece_detalle: s(f.care_types.requires_dece.detail),
    otra_si: marca(f.care_types.requires_other.answer === "SI"),
    otra_no: marca(f.care_types.requires_other.answer === "NO"),
    otra_detalle: s(f.care_types.requires_other.detail),
    int_si: marca(f.referrals.internal.answer === "SI"),
    int_no: marca(f.referrals.internal.answer === "NO"),
    int_inspeccion: marcaParen(f.referrals.internal.inspeccion),
    int_inclusion: marcaParen(f.referrals.internal.inclusion),
    int_medico: marcaParen(f.referrals.internal.medico),
    int_otro: marcaParen(f.referrals.internal.otro),
    int_cual: s(f.referrals.internal.otro_detail),
    ext_si: marca(f.referrals.external.answer === "SI"),
    ext_no: marca(f.referrals.external.answer === "NO"),
    ext_medica: marcaParen(f.referrals.external.medica),
    ext_psicologica: marcaParen(f.referrals.external.psicologica),
    ext_udai: marcaParen(f.referrals.external.udai),
    ext_otro: marcaParen(f.referrals.external.otro),
    ext_cual: s(f.referrals.external.otro_detail),
    profesional: conTitulo(f.professional_name || d.profesional),
    fecha_aplicacion: fechaDmy(f.application_date || d.fechaIso),
    asignatura: s(f.aula_asignatura),
    docente: s(f.aula_docente),
  };
  f.questions.forEach((q, i) => {
    out[`q${i + 1}_si`] = marca(q.answer === "SI");
    out[`q${i + 1}_no`] = marca(q.answer === "NO");
    out[`q${i + 1}_comentario`] = s(q.comment);
  });
  return out;
}

/* ─────────────────── fichas de notificación de alerta ─────────────────── */

export { CATEGORIAS_ALERTA_18D02 };
const OTRAS_CATEGORIAS = OTRAS_CATEGORIAS_ALERTA;

export type FilaAlerta = Record<string, unknown>;

/** Dificultades marcadas, en texto ("Inestabilidad socioemocional; Hijo/a de PPL"). */
export function dificultadesAlerta(a: FilaAlerta): string[] {
  return [...CATEGORIAS_ALERTA_18D02, ...OTRAS_CATEGORIAS].filter((c) => Boolean(a[c.columna])).map((c) => c.etiqueta);
}

export function datosAlerta18d02(
  a: FilaAlerta,
  d: { formato: "alerta_general" | "alerta_docentes"; profesional: string; institucion: { amie_code?: string | null; address?: string | null } | null }
) {
  const ie = datosInstitucion18d02(d.institucion);
  const lugar = s(a.lugar_hecho);
  const fecha = fechaDmy(s(a.fecha_hecho));
  const narrativa = s(a.lugar_fecha_hechos);
  const separados = Boolean(lugar || fecha);
  // Las casillas que no tiene el formato distrital se anotan en el detalle para no perderlas.
  const otras = OTRAS_CATEGORIAS.filter((c) => Boolean(a[c.columna])).map((c) => c.etiqueta);
  const detalleBase = [s(a.especificar_alerta), separados ? narrativa : "", otras.length ? `Otras dificultades señaladas: ${otras.join("; ")}.` : ""]
    .filter(Boolean)
    .join("\n");
  const jornada = s(a.jornada).toUpperCase();
  const esp = areaTexto(detalleBase, 10, 150);
  const det = areaTexto(detalleBase, 17, 70);
  const pregunta = (k: number, total = 1) => areaTexto(s(a[`intervencion_pregunta_${k}`]), total, 200);
  const p = [1, 2, 3, 4, 5].map((k) => pregunta(k, k === 4 ? 2 : 1));
  const datos: Record<string, unknown> = {
    ...ie,
    // Ficha general
    estudiante: s(a.student_name),
    curso: d.formato === "alerta_docentes" ? s(a.student_grade) : [s(a.student_grade), s(a.student_parallel)].filter(Boolean).join(" "),
    dificultad: dificultadesAlerta(a).filter((x) => !otras.includes(x)).join("; "),
    fecha_hecho: fecha,
    lugar_hecho: lugar || (!separados ? narrativa : ""),
    detalle: det.valor,
    detalle_lineas: det.lineas,
    notificador: s(a.notificador_nombre),
    cargo: s(a.notificador_cargo),
    fecha_entrega: fechaDmy(s(a.fecha_entrega_dece)),
    profesional: conTitulo(d.profesional),
    fecha_recepcion: fechaDmy(s(a.fecha_entrega_dece)),
    // Ficha docentes-tutores
    cedula_estudiante: s(a.student_id_num),
    fecha_nacimiento: fechaDmy(s(a.student_birth_date)),
    edad: s(a.student_age),
    representante: s(a.representative_name),
    cedula_representante: "",
    direccion: s(a.representative_address),
    telefono: s(a.representative_phone),
    paralelo: s(a.student_parallel),
    j_m: marcaParen(jornada.startsWith("MAT")),
    j_v: marcaParen(jornada.startsWith("VESP")),
    j_n: marcaParen(jornada.startsWith("NOC")),
    docente_tutor: s(a.docente_tutor),
    lugar_fecha: [lugar, fecha].filter(Boolean).join(", ") || narrativa,
    especificar: esp.valor,
    especificar_lineas: esp.lineas,
    cedula_notificador: "",
    contacto: s(a.notificador_contacto),
  };
  // En la ficha docentes la "Especificar" no repite la narrativa si esta ya fue a "Lugar y fecha".
  if (!separados && narrativa) {
    const e2 = areaTexto([s(a.especificar_alerta), otras.length ? `Otras dificultades señaladas: ${otras.join("; ")}.` : ""].filter(Boolean).join("\n"), 10, 150);
    datos.especificar = e2.valor;
    datos.especificar_lineas = e2.lineas;
  }
  for (const c of CATEGORIAS_ALERTA_18D02) datos[c.campo] = a[c.columna] ? " X " : "";
  p.forEach((x, i) => {
    datos[`p${i + 1}`] = x.valor;
    datos[`p${i + 1}_lineas`] = x.lineas;
  });
  return datos;
}

/* ───────────────────────── respuesta HTTP ───────────────────────── */

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Nombre de archivo seguro (sin tildes ni símbolos). */
export function nombreArchivo18d02(base: string, persona: string | null | undefined): string {
  const limpio = s(persona || "estudiante").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9-_]+/g, "_").replace(/^_+|_+$/g, "");
  return `${base}_${limpio || "estudiante"}.docx`;
}

export function respuestaDocx18d02(buffer: Buffer, archivo: string): Response {
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": DOCX_MIME, "Content-Disposition": `attachment; filename="${archivo}"` },
  });
}

/* ─────────────── guardado de los campos propios del formato ─────────────── */

/**
 * Guarda las casillas y datos de la ficha de alerta que solo tiene el formato
 * 18D02. Solo actúa si el formulario era el distrital (campo oculto
 * `formato_18d02`), para no borrar nada al editar con el formulario general.
 */
export function guardarCamposAlerta18d02(alertId: string, fd: FormData): void {
  if (fd.get("formato_18d02") !== "1") return;
  const txt = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null;
  };
  const sets = [...COLUMNAS_SOLO_18D02.map((c) => `${c} = @${c}`), "lugar_hecho = @lugar_hecho", "fecha_hecho = @fecha_hecho"];
  const valores: Record<string, unknown> = { id: alertId, lugar_hecho: txt("lugar_hecho"), fecha_hecho: txt("fecha_hecho") };
  for (const c of COLUMNAS_SOLO_18D02) valores[c] = fd.get(c) ? 1 : 0;
  db.prepare(`UPDATE case_alert_notifications SET ${sets.join(", ")} WHERE id = @id`).run(valores);
}

/**
 * Word de la ficha de alerta en formato 18D02, o null si la institución no es
 * del distrito (entonces se usa el generador general). Lo usan la descarga en
 * Word, el PDF y la vista previa, para que las tres muestren lo mismo.
 */
export function docxAlerta18d02SiAplica(
  alert: Record<string, unknown> & { created_by?: string | null },
  institutionId: string | null | undefined,
  formato: "alerta_general" | "alerta_docentes",
  profesionalRespaldo: string
): Buffer | null {
  if (!institutionId || !usaFormatos18d02(institutionId)) return null;
  const ie = db.prepare("SELECT amie_code, address FROM institutions WHERE id = ?").get(institutionId) as
    | { amie_code: string | null; address: string | null }
    | undefined;
  const receptor = alert.created_by
    ? (db.prepare("SELECT name FROM users WHERE id = ?").get(alert.created_by) as { name: string } | undefined)
    : undefined;
  return rellenar18d02(formato, datosAlerta18d02(alert, { formato, profesional: receptor?.name || profesionalRespaldo, institucion: ie ?? null }));
}
