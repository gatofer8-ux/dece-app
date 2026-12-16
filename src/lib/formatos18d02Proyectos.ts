/**
 * E.D1.C1.DE1. del Distrito 18D02: «Proyecto por cada eje» e «Informe de
 * proyecto de prevención» (Informe General del Ministerio, IG-01-2014).
 */
import PizZip from "pizzip";
import type { ActivityReportRow } from "./types";
import { fechaDmy } from "./formatos18d02";
import { horaTexto } from "./formatos18d02Actividades";
import { fotoXml, prepararFoto, type FotoInforme } from "./informeActividadDocx";

const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());

/** Cada línea no vacía del texto es un párrafo del formato (así el justificado no estira las líneas). */
export const parrafos = (texto: unknown): { t: string }[] =>
  s(texto)
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => ({ t }));

const nombreCargo = (nombre: unknown, cargo: unknown) => [s(nombre), s(cargo)].filter(Boolean).join("\n");

/* ───────────────────────── Informe de proyecto de prevención ───────────────────────── */

export function datosInformeProyecto18d02(r: ActivityReportRow, horaActividad?: string | null) {
  const beneficiarios = [r.participants_count ? String(r.participants_count) : "", s(r.activity_beneficiaries)].filter(Boolean).join(" ");
  const fechaHora = [fechaDmy(r.activity_date), horaTexto(horaActividad)].filter(Boolean).join(" ");
  return {
    fecha: fechaDmy(r.report_date),
    numero: s(r.report_number),
    resp_nombre: s(r.responsible_name),
    resp_ext: s(r.responsible_phone_ext),
    resp_correo: s(r.responsible_email),
    resp_cargo: s(r.responsible_role),
    dir_nombre: s(r.directed_to_name),
    dir_ext: s(r.directed_to_phone_ext),
    dir_correo: s(r.directed_to_email),
    dir_cargo: s(r.directed_to_role),
    tema: s(r.tema),
    // Vacío: el formato imprime los antecedentes normativos que trae el distrito.
    antecedentes: parrafos(r.legal_basis),
    alcance: parrafos(r.scope_text),
    objetivos: [...parrafos(r.objective_general), ...parrafos(r.objectives_specific)],
    actividad: s(r.activity_name),
    desarrollo: parrafos(r.development_analysis),
    actividades: [
      {
        nombre: s(r.activity_name),
        fecha_hora: fechaHora,
        beneficiarios,
        logros: s(r.advances),
        dificultades: s(r.critical_nodes),
      },
    ],
    conclusiones: parrafos(r.conclusions),
    recomendaciones: parrafos(r.recommendations),
    elaborado: nombreCargo(r.elaborated_by_name, r.elaborated_by_role),
    elaborado_fecha: fechaDmy(r.elaborated_date),
    aprobado: nombreCargo(r.approved_by_name, r.approved_by_role),
    aprobado_fecha: fechaDmy(r.approved_date),
  };
}

export const MARCA_FOTOS = "[[FOTOS]]";

/** Pone las fotos del informe en «ANEXOS» (donde la plantilla tiene la marca); sin fotos, quita la marca. */
export async function insertarFotos18d02(docx: Buffer, fotos: FotoInforme[]): Promise<Buffer> {
  const zip = new PizZip(docx);
  let rels = zip.file("word/_rels/document.xml.rels")!.asText();
  let ct = zip.file("[Content_Types].xml")!.asText();
  const bloques: string[] = [];
  let n = 0;
  for (const f of fotos.slice(0, 12)) {
    const lista = await prepararFoto(f);
    if (!lista) continue;
    n++;
    const rid = `rIdFoto18d02_${n}`;
    const file = `foto18d02_${n}.${lista.ext}`;
    zip.file(`word/media/${file}`, lista.data);
    rels = rels.replace(
      "</Relationships>",
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${file}"/></Relationships>`
    );
    bloques.push(fotoXml(n, rid, lista));
  }
  for (const [ext, mime] of [["jpeg", "image/jpeg"], ["png", "image/png"]] as const) {
    if (!new RegExp(`Extension="${ext}"`, "i").test(ct)) ct = ct.replace("<Default ", `<Default Extension="${ext}" ContentType="${mime}"/><Default `);
  }
  zip.file("word/_rels/document.xml.rels", rels);
  zip.file("[Content_Types].xml", ct);
  const doc = zip.file("word/document.xml")!.asText();
  const marca = doc.match(/<w:p[ >](?:(?!<\/w:p>)[\s\S])*?\[\[FOTOS\]\][\s\S]*?<\/w:p>/);
  zip.file("word/document.xml", marca ? doc.replace(marca[0], () => bloques.join("")) : doc);
  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
}

/* ───────────────────────── Proyecto por cada eje ───────────────────────── */

export interface FilaCronograma {
  actividad: string;
  recursos: string;
  responsables: string;
  tiempo: string;
  indicador: string;
}

export interface DeceProjectRow {
  id: string;
  institution_id: string;
  school_year_text: string | null;
  axis: string;
  title: string;
  topic: string | null;
  diagnosis: string | null;
  delimitation: string | null;
  objective_general: string | null;
  objectives_specific: string | null;
  planning: string | null;
  schedule_json: string;
  expected_results: string | null;
  elaborated_by_name: string | null;
  elaborated_by_role: string | null;
  approved_by_name: string | null;
  approved_by_role: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Ejes sugeridos: componentes de la estructura de carpetas del distrito. Se puede escribir otro. */
export const EJES_SUGERIDOS = ["Consejería", "Prevención y promoción", "Inclusión socioeducativa", "Atención psicosocial", "Convivencia armónica"];

export const FILAS_CRONOGRAMA_FORMATO = 7;
export const MAX_FILAS_CRONOGRAMA = 30;
export const FILAS_RESULTADOS_FORMATO = 3;

export function parseCronograma(json: string | null | undefined): FilaCronograma[] {
  try {
    const v = JSON.parse(s(json) || "[]");
    if (!Array.isArray(v)) return [];
    return v
      .map((f) => ({
        actividad: s(f?.actividad),
        recursos: s(f?.recursos),
        responsables: s(f?.responsables),
        tiempo: s(f?.tiempo),
        indicador: s(f?.indicador),
      }))
      .filter((f) => Object.values(f).some(Boolean))
      .slice(0, MAX_FILAS_CRONOGRAMA);
  } catch {
    return [];
  }
}

const completar = <T,>(lista: T[], total: number, vacio: () => T): T[] =>
  lista.length >= total ? lista : [...lista, ...Array.from({ length: total - lista.length }, vacio)];

export function datosProyectoEje18d02(p: DeceProjectRow) {
  return {
    eje: s(p.axis).toUpperCase(),
    titulo: s(p.title).toUpperCase(),
    tema: s(p.topic),
    diagnostico: parrafos(p.diagnosis),
    delimitacion: parrafos(p.delimitation),
    objetivo_general: parrafos(p.objective_general),
    objetivos_especificos: parrafos(p.objectives_specific),
    planificacion: parrafos(p.planning),
    cronograma: completar<Partial<FilaCronograma>>(parseCronograma(p.schedule_json), FILAS_CRONOGRAMA_FORMATO, () => ({})),
    resultados: completar(parrafos(p.expected_results), FILAS_RESULTADOS_FORMATO, () => ({ t: "" })),
    elaborado: s(p.elaborated_by_name),
    elaborado_cargo: s(p.elaborated_by_role),
    aprobado: s(p.approved_by_name),
    aprobado_cargo: s(p.approved_by_role),
  };
}
