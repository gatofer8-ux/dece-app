/**
 * Si el representante NO autorizó la atención psicosocial, el DECE no se acerca al estudiante salvo
 * en situación de riesgo (criterio del profesional). Para abrir una ficha que supone hablar con el
 * estudiante hay que dejar constancia del riesgo en la bitácora; la constancia vale solo ese día.
 */
import { db } from "./db";
import { ultimoConsentimiento, type ConsentimientoCaso } from "./consentimientoCaso";

export const TIPO_CONSTANCIA_RIESGO = "Situación de riesgo sin autorización";
export const MIN_MOTIVO_RIESGO = 15;

/** Consentimiento que impide acercarse al estudiante, o null si no hay negativa vigente. */
export function negativaVigente(caseId: string): ConsentimientoCaso | null {
  const c = ultimoConsentimiento(caseId);
  return c?.decision === "NO_AUTORIZO" ? c : null;
}

export function hayConstanciaDeRiesgo(caseId: string, hoy: string): boolean {
  return !!db
    .prepare("SELECT 1 FROM case_actions WHERE case_file_id = ? AND type = ? AND substr(date, 1, 10) = ? LIMIT 1")
    .get(caseId, TIPO_CONSTANCIA_RIESGO, hoy);
}

/** Negativa que hoy frena el acercamiento al estudiante (null: se puede continuar). */
export function frenoAcercamiento(caseId: string, hoy: string): ConsentimientoCaso | null {
  const negativa = negativaVigente(caseId);
  return negativa && !hayConstanciaDeRiesgo(caseId, hoy) ? negativa : null;
}
