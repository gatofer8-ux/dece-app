// Catálogo para la Ficha de Derivación oficial del DECE.
// Transcrito de la plantilla institucional "FICHA DE DERIVACIÓN.xlsx".

export interface DestinationOption {
  value: string;
  label: string;
  group: "INTERNA_IE" | "INTERNA_MINEDUC" | "EXTERNA";
}

export const DESTINATION_OPTIONS: DestinationOption[] = [
  // INTERNA A LA INSTITUCIÓN EDUCATIVA
  { value: "DEPARTAMENTO_INCLUSION", label: "Departamento de Inclusión Educativa", group: "INTERNA_IE" },
  { value: "DOCENTE_APOYO_INCLUSION", label: "Docente de apoyo a la inclusión", group: "INTERNA_IE" },
  { value: "RECTORADO_VICERRECTORADO", label: "Rectorado / Vicerrectorado", group: "INTERNA_IE" },
  { value: "INSPECCION", label: "Inspección", group: "INTERNA_IE" },
  { value: "OTRO_INTERNA_IE", label: "Otro (interna a la institución)", group: "INTERNA_IE" },
  // INTERNA AL MINISTERIO DE EDUCACIÓN
  { value: "UDAI", label: "Unidad Distrital de Apoyo a la Inclusión (UDAI)", group: "INTERNA_MINEDUC" },
  { value: "DIRECCION_DISTRITAL", label: "Dirección Distrital de Educación", group: "INTERNA_MINEDUC" },
  { value: "OTRO_INTERNA_MINEDUC", label: "Otro (interna al Ministerio de Educación)", group: "INTERNA_MINEDUC" },
  // EXTERNA AL MINISTERIO DE EDUCACIÓN
  { value: "POLICIA_ESPECIALIZADA", label: "Unidades especializadas de la policía", group: "EXTERNA" },
  { value: "SALUD_PUBLICA", label: "Establecimiento de salud pública", group: "EXTERNA" },
  { value: "SALUD_PRIVADA", label: "Establecimiento de salud privada", group: "EXTERNA" },
  { value: "MIES", label: "Ministerio de Inclusión Económica y Social (MIES)", group: "EXTERNA" },
  { value: "MINISTERIO_MUJER_DDHH", label: "Ministerio de la Mujer y Derechos Humanos", group: "EXTERNA" },
  { value: "OTRO_EXTERNA", label: "Otro (externa)", group: "EXTERNA" },
];

export const DESTINATION_GROUP_LABELS: Record<DestinationOption["group"], string> = {
  INTERNA_IE: "Interna — a la institución educativa",
  INTERNA_MINEDUC: "Interna — al Ministerio de Educación",
  EXTERNA: "Externa al Ministerio de Educación",
};

export function destinationLabel(value: string | null): string {
  if (!value) return "—";
  return DESTINATION_OPTIONS.find((o) => o.value === value)?.label || value;
}

export function destinationGroup(value: string | null): DestinationOption["group"] | null {
  if (!value) return null;
  return DESTINATION_OPTIONS.find((o) => o.value === value)?.group || null;
}

/** Apartados de «Antecedentes familiares, sociales y académicos» en el formato de la institución. */
export const PLANTILLA_ANTECEDENTES = "Familiar: \nSocial: \nAcadémica: ";

/**
 * Antecedentes propios de la ficha. Las fichas anteriores al campo guardaban ahí una copia de la
 * situación actual: esa copia no cuenta como antecedentes.
 */
export function antecedentesPropios(r: { background_summary?: string | null; current_situation_history?: string | null }): string {
  const a = (r.background_summary || "").trim();
  return a === (r.current_situation_history || "").trim() ? "" : a;
}

/**
 * "Ficha No." que se imprime en la ficha de derivación: el número registrado
 * por el DECE; si no hay, los últimos dígitos del código del expediente
 * (comportamiento anterior).
 */
export function referralFichaNumber(
  referral: { id: string; referral_number?: string | null },
  caseCode?: string | null
): string {
  const own = (referral.referral_number || "").trim();
  if (own) return own;
  if (caseCode) return caseCode.replace(/[^0-9]/g, "").slice(-3) || caseCode;
  return referral.id.length > 5 ? referral.id.slice(0, 5).toUpperCase() : referral.id;
}
