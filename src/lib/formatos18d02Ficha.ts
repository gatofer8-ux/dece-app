/**
 * «Ficha estudiantil» del Distrito 18D02 (E.D1.C1.DE1. / E.D3.C1.DE11.).
 * Solo se llenan los datos que SADEX ya tiene del estudiante; lo demás queda en
 * blanco para completarlo a mano con la familia (no se infiere nada).
 */
import type { StudentRow } from "./types";
import { conTitulo, fechaDmy, jornadaTexto } from "./formatos18d02";
import { mismaPersona } from "./formatos18d02Asesoramiento";
import { NEE_TYPE_LABELS, parseJsonArray } from "./student";
import { studentGradeOnly } from "./studentCourse";
import { ESTRUCTURA_OPTIONS, ETNIA_OPTIONS, PADRES_SITUACION_OPTIONS, VIVIENDA_TENENCIA_OPTIONS, parseRegistro } from "./registroAcumulativo";

const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const X = (b: boolean) => (b ? "X" : "");
const etiqueta = (ops: readonly { value: string; label: string }[], v: string) => ops.find((o) => o.value === v)?.label || v;

export const FILAS_HERMANOS_FICHA = 7;

/** Casilla de instrucción del formato (primaria / secundaria / otros) según el texto registrado. */
export function nivelInstruccion(texto: string | null | undefined): "pri" | "sec" | "otr" | "" {
  const t = s(texto).toLowerCase();
  if (!t) return "";
  if (/primaria|b[aá]sica|egb|escuela/.test(t)) return "pri";
  if (/secundaria|bachiller|colegio|bgu/.test(t)) return "sec";
  return "otr";
}

function persona(k: string, d: { nombre: unknown; ci: unknown; profesion: unknown; lugar: unknown; telefono: unknown; instruccion: unknown }) {
  const nivel = nivelInstruccion(s(d.instruccion));
  return {
    [`${k}_nombre`]: s(d.nombre),
    [`${k}_ci`]: s(d.ci),
    [`${k}_profesion`]: s(d.profesion),
    [`${k}_lugar`]: s(d.lugar),
    [`${k}_telefono`]: s(d.telefono),
    [`${k}_instruccion`]: s(d.instruccion),
    [`${k}_pri`]: X(nivel === "pri"),
    [`${k}_sec`]: X(nivel === "sec"),
    [`${k}_otr`]: X(nivel === "otr"),
  };
}

export function datosFichaEstudiantil18d02(st: StudentRow, o: { anioLectivo: string; profesional?: string | null }): Record<string, unknown> & { hermanos: { n: string; nombre: string; edad: string; lugar: string; curso: string }[] } {
  const r = parseRegistro(st.registro_json);
  const nee = parseJsonArray<string>(st.nee_types || "[]");
  const disc = nee.filter((t) => t && t !== "NINGUNA");
  const servicios = new Set(r.servicios);
  const tipos = new Set(r.vivienda_tipo);
  const vive = s(st.lives_with).toUpperCase();

  // El formato pide la columna «Representante» solo si no es la madre ni el padre.
  const rep = s(st.representative);
  const repEsPadre = !!rep && [st.mother_name, st.father_name].some((p) => s(p) && mismaPersona(rep, s(p)));
  const representante = rep && !repEsPadre
    ? persona("r", {
        nombre: rep,
        ci: st.representative_document_id,
        profesion: st.representative_occupation,
        lugar: st.representative_workplace,
        telefono: st.rep_phone,
        instruccion: st.representative_education,
      })
    : {};

  const lugarNacimiento = s(st.birth_canton) || s(st.birth_province) || s(st.birth_country);
  const estructura = [
    r.estructura ? `Familia ${etiqueta(ESTRUCTURA_OPTIONS, r.estructura).toLowerCase()}.` : "",
    r.padres_situacion.length ? `Padres: ${r.padres_situacion.map((v) => etiqueta(PADRES_SITUACION_OPTIONS, v).toLowerCase()).join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const hermanos = r.familiares
    .filter((f) => /herman/i.test(f.parentesco))
    .slice(0, 15)
    .map((f, i) => ({ n: String(i + 1), nombre: s(f.nombre), edad: s(f.edad), lugar: s(f.lugar), curso: s(f.instruccion) }));
  while (hermanos.length < FILAS_HERMANOS_FICHA) hermanos.push({ n: "", nombre: "", edad: "", lugar: "", curso: "" });

  const tenencia = s(r.vivienda_tenencia);
  return {
    anio_lectivo: s(o.anioLectivo),
    estudiante: s(st.full_name),
    grado: studentGradeOnly(st),
    paralelo: s(st.parallel),
    jornada: jornadaTexto(st.jornada),
    cedula: s(st.document_id),
    nacimiento: [lugarNacimiento, fechaDmy(st.birth_date)].filter(Boolean).join(", "),
    representante_legal: rep,
    direccion: s(st.address),
    referencia: s(r.croquis_descripcion),
    barrio: s(st.neighborhood),
    telefonos: s(r.telefonos) || s(st.rep_phone),
    etnia: st.ethnicity ? etiqueta(ETNIA_OPTIONS, s(st.ethnicity)) : "",
    ...persona("m", {
      nombre: st.mother_name,
      ci: st.mother_document_id,
      profesion: st.mother_occupation,
      lugar: st.mother_workplace,
      telefono: st.mother_phone,
      instruccion: st.mother_education,
    }),
    ...persona("p", {
      nombre: st.father_name,
      ci: st.father_document_id,
      profesion: st.father_occupation,
      lugar: st.father_workplace,
      telefono: st.father_phone,
      instruccion: st.father_education,
    }),
    ...representante,
    vive_madre: X(vive === "PADRES" || vive === "MADRE"),
    vive_padre: X(vive === "PADRES" || vive === "PADRE"),
    vive_hermanos: "",
    vive_abuelos: X(vive === "ABUELITA"),
    vive_otros: X(vive === "OTRO"),
    vive_quien: vive === "OTRO" ? s(st.lives_with_other) : "",
    lugar_hermanos: s(r.lugar_que_ocupa),
    hermanos,
    // Un solo párrafo: el formato reserva una línea (más líneas empujan la ficha a otra hoja).
    estructura: estructura ? [{ t: estructura }] : [],
    disc_si: X(disc.length > 0),
    disc_no: X(nee.length > 0 && disc.length === 0),
    disc_cual: [disc.map((t) => NEE_TYPE_LABELS[t] || t).join(", "), s(r.disc_porcentaje) ? `${s(r.disc_porcentaje)} %` : ""].filter(Boolean).join(" — "),
    disc_carne: s(st.disability_card_detail),
    condicion_medica: s(st.medical_condition),
    medicamentos: r.medicamentos === "SI" ? s(r.medicamentos_cual) || "Sí" : r.medicamentos === "NO" ? "No" : "",
    tenencia_propia: X(tenencia === "PROPIA"),
    tenencia_arrendada: X(tenencia === "ARRENDADA"),
    tenencia_prestada: X(tenencia === "PRESTADA"),
    tenencia_otra: tenencia && !["PROPIA", "ARRENDADA", "PRESTADA"].includes(tenencia) ? etiqueta(VIVIENDA_TENENCIA_OPTIONS, tenencia) : "",
    s_luz: X(servicios.has("LUZ")),
    s_agua: X(servicios.has("AGUA")),
    s_sshh: X(servicios.has("SSHH")),
    s_telefono: X(servicios.has("TELEFONO")),
    s_celular: X(servicios.has("CELULAR")),
    s_computador: X(servicios.has("COMPUTADORA_INTERNET")),
    s_internet: X(servicios.has("COMPUTADORA_INTERNET")),
    tipo_casa: X(tipos.has("CASA")),
    tipo_departamento: X(tipos.has("DEPARTAMENTO")),
    tipo_cuarto: X(tipos.has("CUARTO")),
    alergias: s(st.medical_allergies),
    profesional: conTitulo(o.profesional),
    rep_firma_ci: s(st.representative_document_id) || (rep && st.mother_name && mismaPersona(rep, s(st.mother_name)) ? s(st.mother_document_id) : rep && st.father_name && mismaPersona(rep, s(st.father_name)) ? s(st.father_document_id) : ""),
  };
}
