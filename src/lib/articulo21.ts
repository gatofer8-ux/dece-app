// Artículo 21 («Corresponsabilidad de las familias») del Acuerdo Ministerial
// Nro. MINEDEC-MINEDEC-2026-00044-A, de 20 de mayo de 2026: qué ocurre cuando el representante
// no autoriza la atención psicosocial. Un solo texto para todos los apartados (sin base de datos).
import type { CarePlanAction } from "./carePlan";

export const ACUERDO_44A = "Acuerdo Ministerial Nro. MINEDEC-MINEDEC-2026-00044-A";

/** Tercer inciso, transcrito del texto oficial publicado por el Ministerio. */
export const ART21_ACUERDO_44A =
  "En caso de haber juicios razonables para la negativa por parte de las madres, padres, representantes legales y/o adultos cuidadores del estudiante, estos deberán firmar un acta de compromiso e informar, mensualmente, del acompañamiento psicológico externo que debe recibir el o la estudiante. Si el representante legal no acepta firmar el acta de compromiso o no informe mensualmente del acompañamiento externo que recibe su representado, se deberá elaborar el reporte de hecho de violencia y remitir a la máxima autoridad institucional para activar inmediatamente la ruta por negligencia.";

/** Lo que el representante declara conocer en el consentimiento informado. */
export const CLAUSULA_NO_AUTORIZO =
  `De no autorizar, conozco que, conforme al Artículo 21 del ${ACUERDO_44A}, debo firmar un acta de compromiso e informar ` +
  "mensualmente del acompañamiento psicológico externo que debe recibir mi representado/a; y que, si no firmo el acta o no informo " +
  "mensualmente, la institución elaborará el reporte de hecho de violencia y lo remitirá a la máxima autoridad institucional para " +
  "activar inmediatamente la ruta por negligencia.";

/** Instrucción para la IA en los documentos de un caso sin autorización. */
export const REGLA_IA_ART21 =
  `- Obligación del representante que no autoriza (Artículo 21 del ${ACUERDO_44A}): firmar un acta de compromiso e informar mensualmente al DECE del acompañamiento psicológico externo que debe recibir el o la estudiante. Si no firma el acta o no informa mensualmente, se elabora el reporte de hecho de violencia y se remite a la máxima autoridad institucional para activar inmediatamente la ruta por negligencia.\n` +
  "- Menciona esa obligación donde se traten los compromisos de la familia, el seguimiento o las recomendaciones. No afirmes que el acta se firmó, que se entregaron o faltaron informes, que hay negligencia ni que la ruta se activó, salvo que conste en el expediente.";

const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Añade al plan de atención las acciones del Art. 21 que falten (el representante no autorizó). */
export function conAccionesArt21(acciones: CarePlanAction[], tiempoSeguimiento: string, mesPlan: string): CarePlanAction[] {
  const textos = acciones.map((a) => norm(a.accion));
  const out = [...acciones];
  if (!textos.some((t) => /acta de (compromiso|corresponsabilidad)/.test(t))) {
    out.push({
      accion: "Suscripción del acta de compromiso con el representante legal que no autorizó la atención psicosocial.",
      profesional: "Profesional DECE",
      tiempo: mesPlan,
      observaciones: `El representante se compromete a informar mensualmente del acompañamiento psicológico externo (Art. 21, ${ACUERDO_44A}).`,
    });
  }
  if (!textos.some((t) => /mensual/.test(t) && /extern/.test(t))) {
    out.push({
      accion: "Verificación del informe mensual del representante sobre el acompañamiento psicológico externo.",
      profesional: "Profesional DECE",
      tiempo: tiempoSeguimiento,
      observaciones:
        "Si el representante no firma el acta o no informa mensualmente, se elabora el reporte de hecho de violencia y se remite a la máxima autoridad institucional para activar la ruta por negligencia.",
    });
  }
  return out;
}
