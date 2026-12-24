"use server";

import { requireRole, requireInstitutionId } from "./session";
import { REGLA_SIN_INVENTAR, controlarInventos, esInformeControlado } from "./sinInventar";
import { ultimoConsentimiento, reglaNoAutorizacion } from "./consentimientoCaso";
import { runAiContextEngine, type AiContextEngineInput, type AiContextEngineResult } from "./aiContextEngine";
import { buildCaseContext } from "./caseContext";
import { buildBimonthlyContext } from "./bimonthlyContext";
import { db } from "./db";
import { isHeightenedConfidentiality } from "./aiPrivacy";

export interface ExecuteAiContextParams {
  caseId?: string;
  documentType?: string;
  section: string;
  sectionPurpose?: string;
  currentContent?: string;
  selectedText?: string;
  userInstruction?: string;
  relatedSections?: Record<string, string>;
  customContext?: string;
  institutionalRules?: string[];
  /** Informe bimensual: contexto con solo los registros del caso dentro del periodo. */
  periodoBimensual?: { meses: string; anioLectivo: string };
}

/**
 * Server Action universal para ejecutar el AI_CONTEXT_ENGINE desde cualquier parte del software.
 */
export async function executeAiContextEngineAction(
  params: ExecuteAiContextParams
): Promise<AiContextEngineResult & { heightenedConfidentiality?: boolean }> {
  const session = await requireRole(["ADMIN", "DECE", "AUTORIDAD", "DOCENTE"]);
  const institutionId = requireInstitutionId(session);

  let fullCaseContext = params.customContext || "";
  let reglaConsentimiento = "";
  // Informes de cierre y técnico situacional: consentimiento y sin plazos ni cargos inventados.
  const esCierre = esInformeControlado(`${params.documentType || ""} ${params.section || ""}`);
  let isDelicate = false;

  if (params.caseId) {
    try {
      const caseFile = db
        .prepare("SELECT risk_type FROM case_files WHERE id = ? AND institution_id = ?")
        .get(params.caseId, institutionId) as { risk_type: string } | undefined;

      if (caseFile) {
        isDelicate = isHeightenedConfidentiality(caseFile.risk_type);
        const built = params.periodoBimensual
          ? buildBimonthlyContext(params.caseId, institutionId, params.periodoBimensual.meses, params.periodoBimensual.anioLectivo).texto
          : buildCaseContext(params.caseId, institutionId);
        if (built) {
          fullCaseContext = fullCaseContext ? `${fullCaseContext}\n\n${built}` : built;
        }
        // Respeta la no autorización de la atención psicosocial.
        if (esCierre) reglaConsentimiento = reglaNoAutorizacion(ultimoConsentimiento(params.caseId));
      }
    } catch {
      // Ignorar fallo de lectura de caso si no existe o no tiene permisos
    }
  }

  const engineInput: AiContextEngineInput = {
    documentType: params.documentType,
    section: params.section,
    sectionPurpose: params.sectionPurpose,
    currentContent: params.currentContent,
    selectedText: params.selectedText,
    userInstruction: params.userInstruction,
    caseContext: fullCaseContext,
    relatedSections: params.relatedSections,
    institutionalRules: params.institutionalRules,
  };

  // Los controles comparan con el expediente, sin las reglas añadidas para la IA.
  const contextoSinRegla = fullCaseContext;
  if (esCierre) engineInput.caseContext = `${fullCaseContext}${reglaConsentimiento ? `\n\n${reglaConsentimiento}` : ""}\n\n${REGLA_SIN_INVENTAR}`;
  const result = await runAiContextEngine(engineInput);
  // Sin plazos ni cargos que no consten en el expediente.
  if (esCierre && result.text && !result.error) {
    const control = controlarInventos(result.text, contextoSinRegla);
    result.text = control.texto;
    if (control.aviso) result.warning = [result.warning, control.aviso].filter(Boolean).join(" ");
  }

  return {
    ...result,
    heightenedConfidentiality: isDelicate,
  };
}
