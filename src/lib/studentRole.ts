/**
 * Rol del estudiante del expediente en casos de violencia. Lógica pura (sirve en cliente y servidor).
 *
 * Todo rol es PRESUNTO: el DECE acompaña, no determina responsabilidades. `null` significa
 * «por determinar» (o que el caso no es de violencia) y conserva el comportamiento histórico.
 */
export type StudentRole = "PRESUNTA_VICTIMA" | "PRESUNTA_AGRESORA" | "IMPLICACION_MUTUA" | "TESTIGO";

export const STUDENT_ROLE_LABELS: Record<StudentRole, string> = {
  PRESUNTA_VICTIMA: "Presunta víctima",
  PRESUNTA_AGRESORA: "Presunta persona agresora",
  IMPLICACION_MUTUA: "Implicación mutua (recibe y ejerce violencia)",
  TESTIGO: "Testigo / observador",
};
export const STUDENT_ROLES = Object.keys(STUDENT_ROLE_LABELS) as StudentRole[];

export function parseStudentRole(v: unknown): StudentRole | null {
  return STUDENT_ROLES.find((r) => r === v) ?? null;
}

const norm = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const RIESGOS_VIOLENCIA = ["VIOLENCIA_INTRAFAMILIAR", "VIOLENCIA_ESCOLAR_BULLYING", "VIOLENCIA_SEXUAL", "VULNERACION_DERECHOS"];

/** ¿Corresponde preguntar el rol? Tipos de violencia, u «Otro» cuando lo especificado describe violencia. */
export function requiereRolEstudiante(riskType: string | null | undefined, riskTypeOther?: string | null): boolean {
  if (!riskType) return false;
  if (RIESGOS_VIOLENCIA.includes(riskType)) return true;
  return riskType === "OTRO" && /violen|acoso|bullying|agres|agred|pelea|hostiga|maltrat|abuso sexual|amenaza/.test(norm(riskTypeOther));
}

/** Rol que se guarda: solo si el caso es de violencia. */
export function rolParaGuardar(rol: unknown, riskType: string, riskTypeOther?: string | null): StudentRole | null {
  return requiereRolEstudiante(riskType, riskTypeOther) ? parseStudentRole(rol) : null;
}

const AGREDIR = "(?:agredio|agrede|golpeo|golpea|insulta|amenazo|hostiga|hostigo|empujo|empuja|pego|pega|maltrata|intimida|intimido|acosa)";
const RECIBE = new RegExp(
  [
    String.raw`\b(?:es|fue|ha sido|siendo|sido|era) (?:\w+ )?(?:victima|agredid[oa]|golpead[oa]|acosad[oa]|amenazad[oa]|insultad[oa]|abusad[oa]|maltratad[oa]|hostigad[oa])\b`,
    String.raw`(?<!\b(?:estudiante|alumn[oa]) )\b(?:le|lo|la) (?:pegan|pegaron|pego|golpean|golpearon|golpeo|insultan|insultaron|amenazan|amenazaron|amenazo|molestan|agreden|agredieron|agredio|acosan|maltratan)\b(?! al? )`,
    String.raw`\b(?:recibe|recibio|sufre|sufrio) (?:\w+ ){0,2}(?:agresion|golpe|insulto|amenaza|acoso|maltrato|violencia|burla)`,
  ].join("|")
);
// El sujeto debe ser el propio estudiante («la estudiante golpeó a su compañera»), no un tercero
// («un compañero golpeó a la estudiante»).
const EJERCE = new RegExp(
  [
    String.raw`(?<!\b(?:otr[oa]|un|una|del|de la|al|a la) )\b(?:estudiante|alumn[oa]|adolescente) (?:(?!que |su |un |una |otr)\w+ ){0,3}${AGREDIR} (?:\w+ )?al? (?!(?:la |el )?(?:estudiante|alumn|adolescente))`,
    String.raw`\bpor (?:el|la) estudiante\b`,
    String.raw`\bestudiante (?:\w+ ){0,3}(?:ejerce|ejercio|ejercer) (?:\w+ )?(?:violencia|acoso|agresion)`,
  ].join("|")
);

/**
 * Sugiere un rol a partir del relato. Es solo una propuesta (el profesional decide): si el
 * relato no es claro o contiene señales en ambos sentidos, no sugiere nada.
 */
export function sugerirRolEstudiante(relato: string | null | undefined): StudentRole | null {
  const t = norm(relato).replace(/\s+/g, " ");
  if (!t.trim()) return null;
  if (/agresion(es)? mutua|se agredieron mutuamente|pelea (entre|mutua)|se golpearon (mutuamente|entre)/.test(t)) return "IMPLICACION_MUTUA";
  if (/\b(es|fue) testigo\b|\bpresencio (la|una|el|un) /.test(t)) return "TESTIGO";
  const recibe = RECIBE.test(t);
  const ejerce = EJERCE.test(t);
  if (recibe === ejerce) return null;
  return recibe ? "PRESUNTA_VICTIMA" : "PRESUNTA_AGRESORA";
}

export interface SugerenciaRol {
  texto: string;
  /** Ruta dentro del expediente (`/casos/ID/…`), si el paso tiene una ficha en SADEX. */
  ruta?: string;
}

export interface OrientacionRol {
  resumen: string;
  pasos: SugerenciaRol[];
  evitar: string[];
}

const ENTREVISTA_NEUTRAL = "Entrevistar por separado, sin confrontarle con la otra parte.";

/** Pasos sugeridos según el rol. Orientación técnica: no reemplaza los protocolos vigentes. */
export function orientacionRol(rol: StudentRole, riskType: string): OrientacionRol {
  const sexual = riskType === "VIOLENCIA_SEXUAL";
  const reporte: SugerenciaRol = { texto: "Reporte del hecho de violencia", ruta: "hecho-violencia/nueva" };
  const restitucion: SugerenciaRol = { texto: "Plan de acompañamiento y restitución de derechos", ruta: "restitucion/nueva" };
  const atencion: SugerenciaRol = { texto: "Plan de atención psicosocial", ruta: "atencion/nueva" };
  const consentimiento: SugerenciaRol = { texto: "Consentimiento informado del representante", ruta: "consentimiento/nuevo" };
  const corresponsabilidad: SugerenciaRol = { texto: "Acta de corresponsabilidad con la familia", ruta: "corresponsabilidad/nueva" };
  const derivacion: SugerenciaRol = { texto: "Derivación a atención especializada, si se requiere", ruta: "derivaciones/nueva" };
  const autoridad: SugerenciaRol = { texto: "Asesoramiento a la máxima autoridad", ruta: "asesoramiento-autoridad/nueva" };
  const noCareo = "Careos, mediación o encuentros entre las partes" + (sexual ? ", incluidos los círculos restaurativos." : " mientras exista riesgo o relación de poder.");

  switch (rol) {
    case "PRESUNTA_VICTIMA":
      return {
        resumen: "Prioridad: protección, no revictimización y restitución de derechos.",
        pasos: [reporte, restitucion, { texto: "Informe de acompañamiento a la víctima", ruta: "acompanamiento-tecnico/nueva" }, derivacion, autoridad],
        evitar: [noCareo, "Pedirle que repita el relato a varias personas."],
      };
    case "PRESUNTA_AGRESORA":
      return {
        resumen:
          "Prioridad: acompañamiento socioeducativo y detener la conducta. También es sujeto de derechos: el DECE no determina responsabilidades ni sanciona.",
        pasos: [
          { texto: "Abrir un expediente propio para la presunta víctima y registrar allí el hecho de violencia." },
          consentimiento,
          { texto: "Ficha de observación psicosocial", ruta: "observacion/nueva" },
          atencion,
          corresponsabilidad,
          derivacion,
          autoridad,
          { texto: "Explorar si también vive violencia o vulneración de derechos en su entorno." },
        ],
        evitar: [
          noCareo,
          "Llamarle «agresor/a» en documentos: usar «presunta persona agresora» o «estudiante».",
          "Usar el plan de restitución o el informe de acompañamiento a víctimas a su nombre.",
          "Identificar a la otra parte en documentos que reciba su familia.",
        ],
      };
    case "IMPLICACION_MUTUA":
      return {
        resumen: "Prioridad: valorar si hay desequilibrio de poder antes de tratarlo como un conflicto entre pares.",
        pasos: [reporte, { texto: ENTREVISTA_NEUTRAL }, atencion, corresponsabilidad, restitucion],
        evitar: [noCareo, "Asumir que la responsabilidad es igual para ambas partes."],
      };
    case "TESTIGO":
      return {
        resumen: "Prioridad: resguardar su identidad y atender el impacto emocional.",
        pasos: [{ texto: ENTREVISTA_NEUTRAL }, consentimiento, atencion, derivacion],
        evitar: ["Revelar quién informó del hecho.", "Exponerle ante las partes involucradas."],
      };
  }
}

/** Línea para el contexto de la IA (no identifica a nadie). Vacía si el rol no consta. */
export function lineaRolEstudiante(rol: string | null | undefined): string {
  const r = parseStudentRole(rol);
  if (!r) return "";
  const regla: Record<StudentRole, string> = {
    PRESUNTA_VICTIMA: "Usa enfoque de protección y no revictimización.",
    PRESUNTA_AGRESORA:
      "NO es la víctima: nunca le llames víctima ni «agresor/a»; di «presunta persona agresora» o «estudiante». Usa enfoque socioeducativo y de derechos, sin afirmar culpabilidad ni proponer sanciones.",
    IMPLICACION_MUTUA: "Habría recibido y ejercido violencia: no atribuyas culpabilidad ni supongas responsabilidades iguales.",
    TESTIGO: "No es víctima ni persona agresora: resguarda su identidad.",
  };
  return `ROL DEL ESTUDIANTE EN EL HECHO (presunto): ${STUDENT_ROLE_LABELS[r]}. ${regla[r]}`;
}

/** El estudiante del expediente NO es la presunta víctima (no debe ir en columnas o campos de víctima). */
export function noEsVictima(rol: string | null | undefined): boolean {
  return rol === "PRESUNTA_AGRESORA" || rol === "TESTIGO";
}
