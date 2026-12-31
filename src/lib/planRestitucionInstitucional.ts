/**
 * «Plan de acompañamiento y restitución» en el formato propio de la institución: una sola tabla con
 * diagnóstico, factores de riesgo, situación de violencia, víctimas, persona implicada, derivación,
 * acciones y firmas. Se activa por institución en «Formatos de documentos» y usa los mismos datos
 * que el plan general. `filasPlan` define la tabla una sola vez para el Word y la vista de impresión.
 */
import { db } from "./db";
import { datosPlanRestitucion18d02 } from "./formatos18d02Proteccion";
import { fechaDmy } from "./seguimientoInstitucional";
import { noEsVictima } from "./studentRole";
import { parseJsonArray, procesosDelPlan, type AccompanimentActionEntry } from "./restitutionPlan";
import type { CaseFileRow, CaseRestitutionPlanRow, InstitutionRow, StudentRow } from "./types";

export const DOC_TYPE_PLAN_RESTITUCION = "PLAN_RESTITUCION_INSTITUCIONAL";

export function planRestitucionInstitucionalActivo(institutionId: string | null | undefined): boolean {
  if (!institutionId) return false;
  const row = db
    .prepare("SELECT structure_json FROM institution_document_formats WHERE institution_id = ? AND doc_type = ?")
    .get(institutionId, DOC_TYPE_PLAN_RESTITUCION) as { structure_json: string | null } | undefined;
  try {
    return JSON.parse(row?.structure_json || "{}")?.activo === true;
  } catch {
    return false;
  }
}

export function setPlanRestitucionInstitucionalActivo(institutionId: string, userId: string, activo: boolean) {
  db.prepare(
    `INSERT INTO institution_document_formats (institution_id, doc_type, structure_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(institution_id, doc_type) DO UPDATE
       SET structure_json = excluded.structure_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(institutionId, DOC_TYPE_PLAN_RESTITUCION, JSON.stringify({ activo }), userId);
}

/* ── tabla ── */

/** Colores del formato. */
export const DORADO = "948A54";
export const DORADO_CLARO = "C4BC96";
const GRIS_TITULO = "D9D9D9";
const GRIS = "F2F2F2";

/** Anchos de las 11 columnas (twips); las estrechas son algo más anchas que en el original para no partir palabras. */
export const COLUMNAS = [1630, 503, 1293, 1375, 764, 663, 155, 1113, 152, 1260, 1172];
export const ANCHO_TABLA = COLUMNAS.reduce((a, b) => a + b, 0);

export interface Tramo {
  t: string;
  b?: boolean;
  /** Tamaño en medios puntos (20 = 10 pt). */
  s?: number;
}
export interface Celda {
  span: number;
  parrafos: Tramo[][];
  fondo?: string;
  centro?: boolean;
  /** Centrado vertical. */
  medio?: boolean;
  /** Firma digital (data URL de imagen). */
  firma?: string;
}
export interface Fila {
  /** Franja delgada de color entre secciones. */
  separador?: string;
  celdas?: Celda[];
  /** Alto mínimo (twips). */
  alto?: number;
  /** No se separa de la fila siguiente al cambiar de página. */
  unida?: boolean;
}

const s = (v: unknown) => String(v ?? "").trim();
const lineas = (v: string | null | undefined) => {
  const t = s(v);
  // Planes anteriores guardan los ejecutores como «* A * B».
  return (t.includes("*") ? t.split("*").map((x) => (x.trim() ? `- ${x.trim()}` : "")) : t.split(/\r?\n/)).map((x) => x.trim()).filter(Boolean);
};

const TITULOS: Record<string, string> = {
  LEGAL: "Acompañamiento legal",
  PSICOLOGICO_VICTIMA: "Acompañamiento psicológico a la víctima.",
  PSICOLOGICO_FAMILIA: "Apoyo psicológico a familiares de la víctima.",
  PSICOLOGICO_COMUNIDAD: "Apoyo psicológico a la comunidad educativa",
  MEDICO_VICTIMA: "Acompañamiento médico a la víctima.",
  MEDICO_FAMILIA: "Acompañamiento médico a familiares de la víctima.",
  PEDAGOGICO_VICTIMA: "Acompañamiento pedagógico a la víctima.",
  PREVENTIVAS_COMUNIDAD: "Acciones preventivas a favor de la comunidad educativa.",
};

export interface DerivacionSalud {
  institution: string | null;
  referral_date: string | null;
  referral_number: string | null;
  care_type_required: string | null;
  response_notes: string | null;
}

/** Última derivación del caso a un servicio de salud (solo si el estudiante del caso es la víctima). */
export function derivacionSaludDelCaso(caseFile: CaseFileRow): DerivacionSalud | undefined {
  if (noEsVictima(caseFile.student_role)) return undefined;
  return db
    .prepare(
      `SELECT institution, referral_date, referral_number, care_type_required, response_notes FROM referrals
       WHERE case_file_id = ? AND destination_detail IN ('SALUD_PUBLICA','SALUD_PRIVADA') ORDER BY referral_date DESC, created_at DESC LIMIT 1`
    )
    .get(caseFile.id) as DerivacionSalud | undefined;
}

export function filasPlan(d: {
  plan: CaseRestitutionPlanRow;
  student: StudentRow;
  institution: InstitutionRow | null;
  salud?: DerivacionSalud;
}): Fila[] {
  const { plan, institution: ie } = d;
  const b = datosPlanRestitucion18d02({ plan, student: d.student, institution: ie });
  const distrito = /\d{2}D\d{2}/i.exec(`${ie?.district_code || ""} ${ie?.district || ""}`)?.[0].toUpperCase() || "";

  const sep = (color = DORADO_CLARO): Fila => ({ separador: color });
  const barra = (t: string, centro = false): Fila => ({ unida: true, celdas: [{ span: 11, fondo: GRIS_TITULO, centro, parrafos: [[{ t, b: true }]] }] });
  const campo = (etiqueta: string, valor: string, extra: Tramo[] = []): Tramo[] => [{ t: `${etiqueta} `, b: true }, { t: s(valor) }, ...extra];
  const ancho = (tramos: Tramo[], fondo?: string): Fila => ({ celdas: [{ span: 11, fondo, parrafos: [tramos] }] });
  const c = (span: number, texto: string | string[], o: Partial<Celda> & { b?: boolean; s?: number } = {}): Celda => {
    const { b: negrita, s: tam = 18, ...resto } = o;
    const l = Array.isArray(texto) ? texto : [texto];
    return { span, parrafos: (l.length ? l : [""]).map((t) => [{ t, b: negrita, s: tam }]), ...resto };
  };
  const marca = (nombre: string, x: string) => (x.trim() ? `${nombre} X` : nombre);
  const pregunta = (t: string, nota: string): Celda => ({ span: 3, fondo: GRIS, parrafos: [[{ t, b: true }], [{ t: nota, s: 16 }]] });
  const g = { fondo: GRIS };

  const riesgo = (k: string) => (/^no consta informaci[oó]n/i.test(k) ? "" : k);
  const otros = b.riesgo_otros.map((x) => x.replace(/^Factores de riesgo comunitario:\s*/i, "")).map(riesgo).filter(Boolean);
  const sociales = [riesgo(b.riesgo_escolar), ...otros].filter(Boolean).join("; ");

  const instancias = b.instancias
    .map((x, i) => ({ ...x, fija: i < 3 }))
    .filter((x) => x.fija || x.fecha_denuncia || x.numero_denuncia || x.medidas || x.estado);
  const filaInstancia = (nombre: string | string[], fecha: string, numero: string, medidas: string, estado: string): Fila => ({
    celdas: [c(2, nombre, { medio: true }), c(1, fecha, { medio: true }), c(2, numero, { medio: true }), c(4, lineas(medidas), { medio: true }), c(2, lineas(estado), { medio: true })],
  });

  const acciones = parseJsonArray<AccompanimentActionEntry>(plan.accompaniment_actions);
  let firmas: { signer_id?: string; tipo?: string; firma_data_url?: string }[] = [];
  try {
    const f = JSON.parse(plan.signatures_json || "[]");
    firmas = Array.isArray(f) ? f : [];
  } catch {
    /* sin firmas */
  }
  const firma = (id: string) => {
    const url = firmas.find((x) => x.signer_id === id)?.firma_data_url || "";
    return /^data:image\/(png|jpe?g);base64,/.test(url) ? url : undefined;
  };
  const filaFirma = (rol: string, nombre: string, cargo: string, id: string, ultima = false): Fila => ({
    alto: 850,
    unida: !ultima,
    celdas: [
      { span: 3, parrafos: [campo(rol, nombre)] },
      { span: 4, parrafos: [campo("Cargo:", cargo)] },
      { span: 4, parrafos: [campo("Firma:", "")], firma: firma(id) },
    ],
  });
  const elabora = s(plan.prepared_by_role) || "Analista DECE";
  const conCoordinacion = !!s(plan.reviewed_coordinator_name) || /analista/i.test(elabora);

  return [
    sep(DORADO),
    barra("DIAGNÓSTICO", true),
    { celdas: [{ span: 7, fondo: GRIS, parrafos: [campo("Institución educativa:", b.institucion)] }, { span: 4, fondo: GRIS, parrafos: [campo("Código AMIE:", b.amie)] }] },
    ancho(campo("Tipo de sostenimiento de la IE:", b.sostenimiento), GRIS),
    ancho(campo("Dirección institucional:", ie?.address || b.direccion_ie), GRIS),
    ancho(campo("Provincia, Cantón, Parroquia:", b.ubicacion.replace(/ \/ /g, ", ")), GRIS),
    ancho(campo("N° de teléfono institucional:", b.telefono_ie), GRIS),
    ancho(campo("Nombre de la autoridad institucional:", b.autoridad || s(plan.reviewed_authority_name)), GRIS),
    {
      celdas: [
        { span: 5, fondo: GRIS, parrafos: [campo("N° de teléfono de la autoridad:", b.telefono_autoridad)] },
        { span: 6, fondo: GRIS, parrafos: [campo("Correo electrónico institucional:", s(plan.prepared_by_email))] },
      ],
    },
    ancho(campo("Fecha de elaboración:", fechaDmy(plan.elaboration_date)), GRIS),
    sep(),
    barra("FACTORES DE RIESGO: Describir los factores de riesgo que refieran de acuerdo con la situación de violencia"),
    ancho([{ t: `Personales: ${riesgo(b.riesgo_individual)}` }], GRIS),
    ancho([{ t: `Familiares: ${riesgo(b.riesgo_familiar)}` }], GRIS),
    ancho([{ t: `Escolares/Sociales: ${sociales}` }], GRIS),
    sep(),
    barra("PRESUNTA SITUACIÓN DE VIOLENCIA REPORTADA"),
    {
      celdas: [
        pregunta("Tipo de violencia", "(marcar con una X)"),
        c(1, marca("Física", b.x_fisica), g),
        c(2, marca("Psicológica", b.x_psicologica), g),
        c(3, marca("Sexual", b.x_sexual), g),
        c(1, marca("Negligencia", b.x_negligencia), g),
        c(1, marca("Virtual", b.x_virtual), g),
      ],
    },
    {
      celdas: [
        pregunta("Modalidad de violencia", "(marcar con una X)"),
        c(1, marca("Institucional", b.x_m_institucional), g),
        c(2, marca("Intrafamiliar", b.x_m_intrafamiliar), g),
        c(3, marca("Entre pares", b.x_m_entre_pares), g),
        c(1, marca("Otros", b.x_m_otros), g),
        c(1, b.modalidad_otros, g),
      ],
    },
    {
      celdas: [
        pregunta("Relación de la presunta persona agresora con quien sufrió la agresión", "(Por ejemplo: docente, autoridad de la IE, estudiante, familiar, pareja, etc.)."),
        c(8, b.relacion_agresor, g),
      ],
    },
    sep(),
    barra(`NO. DE PRESUNTAS VÍCTIMAS: ${b.total_victimas}`),
    ...b.victimas.flatMap((v): Fila[] => [
      {
        celdas: [
          { span: 5, fondo: GRIS, parrafos: [campo("Datos de la víctima:", v.iniciales)] },
          { span: 3, fondo: GRIS, parrafos: [campo("Edad:", v.edad)] },
          { span: 3, fondo: GRIS, parrafos: [campo("Sexo:", v.genero)] },
        ],
      },
      ancho(campo("Nivel de instrucción de la víctima:", v.nivel), GRIS),
    ]),
    sep(),
    barra("DATOS DE LA PRESUNTA PERSONA IMPLICADA"),
    ...(b.implicados as { nombre?: string; edad?: string; sexo?: string; cargo?: string }[]).flatMap((p): Fila[] => [
      {
        celdas: [
          { span: 5, parrafos: [campo("Nombres y apellidos:", s(p.nombre))] },
          { span: 3, parrafos: [campo("Edad:", s(p.edad))] },
          { span: 3, parrafos: [campo("Sexo:", s(p.sexo))] },
        ],
      },
      ancho(campo("Cargo, función o actividad de la presunta persona implicada:", s(p.cargo))),
    ]),
    sep(),
    barra("DERIVACIÓN:"),
    {
      unida: true,
      celdas: [
        c(2, "INSTANCIAS", { b: true, medio: true }),
        c(1, "FECHA", { b: true, medio: true }),
        c(2, "N° DE DENUNCIA/CASO", { b: true, medio: true }),
        c(4, "MEDIDAS ADOPTADAS", { b: true, medio: true }),
        c(2, "ESTADO ACTUAL DEL CASO", { b: true, medio: true }),
      ],
    },
    ...instancias.map((x) => filaInstancia(x.instancia, x.fecha_denuncia, x.numero_denuncia, x.medidas, x.estado)),
    filaInstancia(
      ["Servicios de Salud", s(d.salud?.institution)].filter(Boolean),
      d.salud?.referral_date ? fechaDmy(d.salud.referral_date) : "",
      s(d.salud?.referral_number),
      s(d.salud?.care_type_required),
      s(d.salud?.response_notes)
    ),
    sep(),
    barra("ACCIONES DE ACOMPAÑAMIENTO Y RESTITUCIÓN"),
    {
      unida: true,
      celdas: (
        [
          [1, "Proceso implementado"],
          [2, "¿Quiénes ejecutarán?"],
          [4, "¿Qué estrategias se implementarán para el acompañamiento?"],
          [2, "# de personas que recibirán el acompañamiento"],
          [1, "Fecha de inicio"],
          [1, "Fecha de finalización"],
        ] as [number, string][]
      ).map(([span, t]) => c(span, t, { b: true, s: span === 2 && t.startsWith("#") ? 15 : 16, centro: true, fondo: DORADO })),
    },
    ...procesosDelPlan(acciones).map((p): Fila => {
      const a = acciones.find((x) => x.categoria === p.value);
      return {
        celdas: [
          c(1, TITULOS[p.value] || p.label, { centro: true, medio: true }),
          c(2, lineas(a?.ejecutor), { medio: true }),
          c(4, lineas(a?.estrategias), { medio: true }),
          c(2, s(a?.num_personas), { centro: true, medio: true }),
          c(1, s(a?.fecha_inicio), { centro: true, medio: true }),
          c(1, s(a?.fecha_fin), { centro: true, medio: true }),
        ],
      };
    }),
    sep(DORADO),
    barra("ELABORACIÓN/REVISIÓN Y APROBACIÓN"),
    filaFirma("Elaborado por:", s(plan.prepared_by_name), elabora, "prepared"),
    ...(conCoordinacion ? [filaFirma("Revisado por:", s(plan.reviewed_coordinator_name), "Coordinador/a DECE", "reviewed_coordinator")] : []),
    filaFirma("Revisado por:", s(plan.reviewed_authority_name) || b.autoridad, s(ie?.rector_role) || "Rector/a", "reviewed_authority"),
    filaFirma("Aprobado por:", s(plan.approved_by_name), `Coordinador/a DECE Distrital${distrito ? ` ${distrito}` : ""}`, "approved", true),
  ];
}
