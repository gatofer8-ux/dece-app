/**
 * Fase 2 (actividades) de los formatos de Estándares de Calidad del Distrito 18D02:
 * agendas de planificación y registros de asistencia.
 *
 * Cada actividad se clasifica en el estándar al que aporta evidencia; de eso depende
 * qué agenda y qué registros de asistencia le corresponden según los formatos del distrito.
 */
import type { ActivityRow, StudentRow } from "./types";
import type { Plantilla18d02 } from "./formatos18d02";
import { edadEn, fechaLarga18d02 } from "./formatos18d02";
import { studentGradeLabel, studentGradeOnly } from "./studentCourse";
import type { DocumentoGuia } from "./guiaArchivoFisico";

export type TipoActividad18d02 = "OVP" | "DERECHOS" | "SOCIOEMOCIONAL" | "PROMOCION_PREVENCION" | "LINEAMIENTOS";

export type QuienesFirman = "estudiantes" | "docentes" | "familias";

export interface RegistroAsistencia18d02 {
  plantilla: Plantilla18d02;
  titulo: string;
  quienes: QuienesFirman;
}

export interface TipoActividadInfo {
  valor: TipoActividad18d02;
  titulo: string;
  /** Código del estándar al que aporta evidencia. */
  estandar: string;
  agenda: Plantilla18d02 | null;
  registros: RegistroAsistencia18d02[];
  guia: DocumentoGuia;
}

/** Correspondencia de los formatos del distrito (carpetas D1.C2 y D2.C1/C2 de Estándares de Calidad). */
export const TIPOS_ACTIVIDAD_18D02: TipoActividadInfo[] = [
  {
    valor: "OVP",
    titulo: "Orientación vocacional y profesional (OVP)",
    estandar: "E.D2.C1.DE6.",
    agenda: "agenda_ovp",
    registros: [{ plantilla: "registro_ovp", titulo: "Registro de asistencia actividades OVP", quienes: "estudiantes" }],
    guia: "actividad_ovp",
  },
  {
    valor: "DERECHOS",
    titulo: "Promoción de derechos (sensibilización a estudiantes)",
    estandar: "E.D2.C1.DE7.",
    agenda: "agenda_derechos",
    registros: [{ plantilla: "registro_derechos", titulo: "Registro de asistencia actividades en promoción de derechos", quienes: "estudiantes" }],
    guia: "actividad_derechos",
  },
  {
    valor: "SOCIOEMOCIONAL",
    titulo: "Asesoramiento a docentes en acompañamiento socioemocional",
    estandar: "E.D2.C2.DE8.",
    agenda: "agenda_socioemocional",
    registros: [{ plantilla: "registro_docentes_socioemocional", titulo: "Registro de asesoramiento a docentes en acompañamiento socioemocional", quienes: "docentes" }],
    guia: "actividad_socioemocional",
  },
  {
    valor: "PROMOCION_PREVENCION",
    titulo: "Promoción y prevención (estudiantes, docentes y familias)",
    estandar: "E.D2.C2.DE9.",
    agenda: "agenda_promocion",
    registros: [
      { plantilla: "registro_estudiantes_promocion", titulo: "Registro de actividades en promoción y prevención (estudiantes)", quienes: "estudiantes" },
      { plantilla: "registro_docentes_promocion", titulo: "Registro de socialización docente en promoción y prevención", quienes: "docentes" },
      { plantilla: "registro_familias", titulo: "Registro de sensibilización a familias en promoción y prevención", quienes: "familias" },
    ],
    guia: "actividad_promocion",
  },
  {
    valor: "LINEAMIENTOS",
    titulo: "Socialización de políticas y lineamientos del DECE",
    estandar: "E.D1.C2.DE4.",
    agenda: null,
    registros: [{ plantilla: "registro_lineamientos", titulo: "Registro de socialización (docentes)", quienes: "docentes" }],
    guia: "actividad_lineamientos",
  },
];

export const tipoActividad18d02 = (v: string | null | undefined) => TIPOS_ACTIVIDAD_18D02.find((t) => t.valor === v) ?? null;

/** Propuesta inicial según el eje y la temática de la actividad (el profesional puede cambiarla). */
export function sugerirTipo18d02(a: Pick<ActivityRow, "axis" | "prevention_theme">): TipoActividad18d02 {
  if (a.prevention_theme === "SOCIOEMOCIONAL") return "SOCIOEMOCIONAL";
  if (a.axis === "PROMOCION") return "DERECHOS";
  return "PROMOCION_PREVENCION";
}

export interface FilaAgenda {
  tiempo: string;
  actividades: string;
  recursos: string;
  responsables: string;
}

const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());

export const MAX_FILAS_AGENDA = 15;
/** Filas que trae la tabla de la agenda del distrito. */
export const FILAS_AGENDA_FORMATO = 6;
/** Filas que traen los registros de asistencia del distrito. */
export const FILAS_REGISTRO_FORMATO = 15;
export const MAX_FILAS_REGISTRO = 400;

export function parseAgenda(json: string | null | undefined): FilaAgenda[] {
  let arr: unknown;
  try {
    arr = JSON.parse(json || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  return arr
    .map((f) => ({ tiempo: s(f?.tiempo), actividades: s(f?.actividades), recursos: s(f?.recursos), responsables: s(f?.responsables) }))
    .filter((f) => f.tiempo || f.actividades || f.recursos || f.responsables)
    .slice(0, MAX_FILAS_AGENDA);
}

/** "08:30" → "08h30" (como lo escriben los formatos del distrito). */
export function horaTexto(hhmm: string | null | undefined): string {
  const m = s(hhmm).match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}h${m[2]}` : s(hhmm);
}

export function datosAgenda18d02(d: {
  activity: ActivityRow;
  responsable: { name?: string | null; job_title?: string | null } | null;
}) {
  const a = d.activity;
  const filas: Partial<FilaAgenda>[] = parseAgenda(a.agenda_json);
  while (filas.length < FILAS_AGENDA_FORMATO) filas.push({});
  const dirigido = [s(a.target_audience), s(a.courses)].filter(Boolean).join(" — ");
  return {
    taller: s(a.title),
    dirigido,
    fecha: fechaLarga18d02(a.date),
    hora: horaTexto(a.start_time),
    lugar: s(a.place),
    agenda: filas,
    fecha_elaboracion: fechaLarga18d02(s(a.created_at).slice(0, 10)),
    elaborado: s(d.responsable?.name),
    cargo: s(d.responsable?.job_title),
  };
}

export interface FilaRegistro {
  n: string;
  nombre?: string;
  curso?: string;
  paralelo?: string;
  telefono?: string;
  edad?: string;
  area?: string;
  cedula?: string;
  representante?: string;
}

/** Grupo de estudiantes (curso + paralelo + jornada) para precargar un registro. */
export const claveGrupo = (st: Pick<StudentRow, "course" | "parallel" | "jornada">) =>
  [s(st.course), s(st.parallel), s(st.jornada)].join("|");

export function filasRegistro(d: {
  quienes: QuienesFirman;
  plantilla: Plantilla18d02;
  estudiantes: StudentRow[];
  filasEnBlanco: number;
  fechaActividad: string;
}): FilaRegistro[] {
  const filas: FilaRegistro[] = [];
  if (d.quienes !== "docentes") {
    for (const st of d.estudiantes) {
      const fila: FilaRegistro = { n: "", nombre: s(st.full_name) };
      if (d.quienes === "familias") {
        fila.curso = studentGradeLabel(st);
        fila.representante = s(st.representative);
        fila.cedula = s(st.representative_document_id);
      } else if (d.plantilla === "registro_estudiantes_promocion") {
        fila.curso = studentGradeLabel(st);
        // El formato pide la edad; el teléfono lo escribe el o la estudiante.
        fila.edad = edadEn(st.birth_date, d.fechaActividad).replace(/ años?$/, "");
      } else {
        fila.curso = studentGradeOnly(st);
        fila.paralelo = s(st.parallel);
      }
      filas.push(fila);
    }
  }
  const blancos = Math.max(0, Math.min(MAX_FILAS_REGISTRO - filas.length, Math.floor(d.filasEnBlanco) || 0));
  for (let i = 0; i < blancos; i++) filas.push({ n: "" });
  filas.forEach((f, i) => (f.n = String(i + 1)));
  return filas;
}

export function datosRegistro18d02(d: { activity: ActivityRow; filas: FilaRegistro[] }) {
  const a = d.activity;
  return {
    tema: s(a.title),
    beneficiarios: [s(a.target_audience), s(a.courses)].filter(Boolean).join(" — "),
    fecha: fechaLarga18d02(a.date),
    hora: horaTexto(a.start_time),
    filas: d.filas.length ? d.filas : [{ n: "1" }],
  };
}

/** Orden de los estudiantes en el registro: curso, paralelo, jornada y apellidos. */
export function ordenarEstudiantes(lista: StudentRow[]): StudentRow[] {
  return [...lista].sort(
    (x, y) =>
      s(x.course).localeCompare(s(y.course), "es", { numeric: true }) ||
      s(x.parallel).localeCompare(s(y.parallel), "es") ||
      s(x.jornada).localeCompare(s(y.jornada), "es") ||
      s(x.full_name).localeCompare(s(y.full_name), "es")
  );
}
