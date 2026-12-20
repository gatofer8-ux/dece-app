import type { BimonthlyProcessItem } from "./types";
import { aFormatoAntiguo, leerDatosBimensuales } from "./bimonthlyModel";

/**
 * Obtiene las iniciales de una persona separadas por puntos (ej. L.A.S.A.)
 * Utilizado por protocolo de confidencialidad en casos de violencia sexual.
 */
export function getStudentInitials(fullName: string): string {
  if (!fullName) return "";
  const clean = fullName.trim();
  if (/^[A-Z](\.[A-Z])*\.?$/.test(clean)) return clean;

  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  return parts.map((p) => p[0].toUpperCase() + ".").join("");
}

/**
 * Periodos bimensuales estándar del año lectivo en Ecuador
 */
export const BIMONTHLY_PERIODS = [
  "Mayo - Junio",
  "Julio - Agosto",
  "Septiembre - Octubre",
  "Noviembre - Diciembre",
  "Enero - Febrero",
  "Marzo - Abril",
];

/**
 * Plantilla base con los 8 procesos estándar de seguimiento al plan de acompañamiento
 * institucional para casos de violencia sexual, con redacción institucional predeterminada.
 */
export function getDefaultBimonthlyProcesses(): BimonthlyProcessItem[] {
  return [
    {
      id: "proc-1",
      process_name: "Acompañamiento legal",
      executed_by:
        "Se brinda el acompañamiento y seguimiento continuo desde las siguientes instancias:\n• Fiscalía\n• Junta Cantonal de Protección de Derechos\n• Junta Distrital de Resolución de Conflictos.",
      beneficiaries_count: "1",
      start_date: "",
      end_date: "Se desconoce",
    },
    {
      id: "proc-2",
      process_name: "Acompañamiento psicológico a la o a las víctimas",
      executed_by:
        "• Centro de Salud / MSP (o Viceministerio de la Mujer)\nLa estudiante y su representante legal refieren que el proceso de atención psicológica se mantiene en seguimiento continuo.\n• DECE\nSe brinda acompañamiento socioemocional periódico, evidenciando estabilidad emocional, adecuado desenvolvimiento escolar y red de apoyo familiar.\n• Docente Tutor\nEn diálogo con el docente tutor se informa que la estudiante se encuentra tranquila, participativa y sin alertas socioafectivas en el aula.\n• Representante Legal\nRefiere una dinámica familiar favorable, con diálogo y acompañamiento constante en el hogar.\n• Estudiante\nManifiesta sentirse respaldada, tranquila y motivada en sus actividades escolares.",
      beneficiaries_count: "1",
      start_date: "",
      end_date: "",
    },
    {
      id: "proc-3",
      process_name: "Apoyo psicológico a familiares de la o las víctimas",
      executed_by:
        "NO APLICA\nRepresentante legal refiere que no asiste a terapia psicológica o no se cuenta con consentimiento informado.",
      beneficiaries_count: "NO APLICA",
      start_date: "NO APLICA",
      end_date: "NO APLICA",
    },
    {
      id: "proc-4",
      process_name: "Apoyo psicológico a la comunidad educativa",
      executed_by:
        "• DECE (Atención psicosocial)\nTalleres preventivos en el aula sobre prevención de violencia sexual, habilidades para la vida y resolución pacífica de conflictos.",
      beneficiaries_count: "25 estudiantes",
      start_date: "",
      end_date: "",
    },
    {
      id: "proc-5",
      process_name: "Acompañamiento médico a la o a las víctimas",
      executed_by:
        "NO APLICA\nLa representante refiere que la estudiante no recibe acompañamiento médico especializado en el período.",
      beneficiaries_count: "NO APLICA",
      start_date: "NO APLICA",
      end_date: "NO APLICA",
    },
    {
      id: "proc-6",
      process_name: "Acompañamiento médico a familiares de la o las víctimas",
      executed_by:
        "NO APLICA\nRepresentante refiere que no recibe acompañamiento médico.",
      beneficiaries_count: "NO APLICA",
      start_date: "NO APLICA",
      end_date: "NO APLICA",
    },
    {
      id: "proc-7",
      process_name: "Acompañamiento pedagógico a la o a las víctimas",
      executed_by:
        "• DECE\nDiálogo continuo con Estudiante, Representante, Docente Tutor y Vicerrector. Asistencia a Juntas de Curso.\n• Docente Tutor / Docentes\nSegún refiere el docente tutor, la estudiante mantiene un desempeño académico favorable, cumplimiento puntual en tareas y adecuada adaptación escolar.\n• Vicerrectorado\nNo se registran novedades académicas ni reportes disciplinarios. Se garantizan medidas institucionales de protección y permanencia educativa.\n• Juntas de Curso\nSe ratifica el cumplimiento satisfactorio de los criterios de evaluación y aprobación del periodo académico.\n• DAI / UDAI\nNO APLICA\n• Representante legal\nAcompañamiento constante desde el hogar en las actividades escolares.",
      beneficiaries_count: "1",
      start_date: "",
      end_date: "",
    },
    {
      id: "proc-8",
      process_name: "Acciones preventivas a favor de la comunidad educativa",
      executed_by:
        "• DECE\n- Prevención \"Mi cuerpo se cuida y se respeta\"\n- Convivencia armónica y prevención de acoso escolar (bullying)\n- Prevención de consumo de alcohol y otras sustancias\n- Normas de conducta y rutas de actuación institucional",
      beneficiaries_count: "100 estudiantes",
      start_date: "",
      end_date: "",
    },
  ];
}

/**
 * Matriz para un informe NUEVO: los 8 procesos del formato, sin texto. Se redacta con los
 * registros del caso en el periodo («Completar matriz con IA») o a mano; ya no se precarga
 * la redacción de ejemplo, que era igual para todos los casos.
 */
export function getEmptyBimonthlyProcesses(): BimonthlyProcessItem[] {
  return getDefaultBimonthlyProcesses().map((p) => ({ ...p, executed_by: "", beneficiaries_count: "", start_date: "", end_date: "" }));
}

/** Mes (1-12) en que empieza un periodo bimensual, p. ej. «Septiembre - Octubre» → 9. */
export function mesInicialDelPeriodo(periodo: string): number {
  const t = periodo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  let mejor = { mes: 0, pos: Infinity };
  meses.forEach((m, i) => {
    const pos = t.indexOf(m);
    if (pos >= 0 && pos < mejor.pos) mejor = { mes: i + 1, pos };
  });
  return mejor.mes;
}

/** Periodos bimensuales en el orden del año lectivo (Sierra-Amazonía empieza en septiembre). */
export function periodosEnOrdenDelAnio(mesInicioAnio = 9): string[] {
  return [...BIMONTHLY_PERIODS].sort(
    (a, b) => ((mesInicialDelPeriodo(a) - mesInicioAnio + 12) % 12) - ((mesInicialDelPeriodo(b) - mesInicioAnio + 12) % 12)
  );
}

/**
 * Procesos del informe en el formato antiguo (un texto por proceso), para los consumidores previos
 * (formatos 18D02, informe de cierre). Acepta el formato nuevo con varias intervenciones por proceso
 * (ver bimonthlyModel.ts). Ya NO rellena con la redacción de ejemplo cuando no hay datos.
 */
export function parseProcessesData(json: string): BimonthlyProcessItem[] {
  return aFormatoAntiguo(leerDatosBimensuales(json));
}


/**
 * Estilo de redacción técnica de la columna «¿Quiénes ejecutarán?» del Seguimiento al Plan de
 * Acompañamiento Institucional, tomado del formato actualizado del Ministerio. Lo usan la IA de
 * la matriz completa y la ayuda de IA de cada celda.
 */
export const REGLAS_REDACCION_BIMENSUAL: string[] = [
  "Usa ÚNICAMENTE los registros del caso con fecha dentro del periodo del informe (meses del bimestre). No incluyas hechos ni actuaciones de otros periodos. Si no hay registros de este proceso en el periodo, escribe «[COMPLETAR] Sin registros de este proceso en el periodo.».",
  "Organiza el texto por instancias y actores: una línea con viñeta «• » (nunca numeración 1., 2., 3.) por cada instancia (Fiscalía, Junta Cantonal de Protección de Derechos, Centro de Salud / MSP, DECE, docente tutor, vicerrectorado, representante legal, estudiante, etc.) y, debajo, de 1 a 4 líneas breves con lo actuado o lo informado en el periodo.",
  "Cuando el proceso lo ejecutan instituciones externas, abre con: «Se brinda el acompañamiento y seguimiento continuo desde las siguientes instancias:» y luego la lista de instancias.",
  "Redacta en tercera persona, de forma objetiva y verificable: «La estudiante refiere…», «La representante legal manifiesta…», «El docente tutor informa…», «Se mantiene…», «Se realizó…». Atribuye cada afirmación a quien la hizo; no la presentes como hecho comprobado por el DECE.",
  "Si el contexto trae la fecha de una sesión, entrevista o contacto, escríbela en formato dd/mm/aaaa junto a la acción. Si falta una fecha o un dato necesario, escribe [COMPLETAR]; nunca inventes fechas, cifras, instituciones ni hechos.",
  "Si el proceso no se ejecutó en el periodo, escribe «NO APLICA» y en la línea siguiente la razón que conste (por ejemplo, lo que refiere el representante legal). Si no consta la razón, escribe [COMPLETAR].",
  "Usa «la estudiante» / «el estudiante», «el representante legal» o las iniciales que ya consten; no escribas nombres completos, cédulas, direcciones ni detalles del hecho de violencia. Aplica el enfoque de derechos y el principio de no revictimización.",
  "No emitas diagnósticos clínicos ni juicios de valor. Vocabulario técnico del Modelo de Gestión DECE, frases cortas, sin introducciones ni conclusiones.",
];
