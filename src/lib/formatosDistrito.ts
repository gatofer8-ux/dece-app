// Formatos por distrito: cada institución usa los formatos de su distrito educativo.
// Por ahora el Distrito 18D02 (Ambato 2) tiene su propio juego de formatos, organizado
// según los Estándares de Calidad del DECE; las demás instituciones usan los formatos
// generales de SADEX.

export interface PerfilFormatos {
  id: string;
  distrito: string;
  nombre: string;
  descripcion: string;
}

export const PERFILES_FORMATO: Record<string, PerfilFormatos> = {
  "18D02": {
    id: "ESTANDARES_18D02",
    distrito: "18D02",
    nombre: "Estándares de Calidad – Distrito 18D02 Ambato 2",
    descripcion:
      "Formatos del distrito organizados por dimensión, componente y estándar de calidad del DECE (E.D1 a E.D4), con el código del estándar impreso en cada documento.",
  },
};

/**
 * Código de distrito de la institución ("18D02"): el código registrado o, si no lo hay,
 * el que aparezca en el nombre del distrito ("Ambato 18D02"). Sin código → null
 * (a diferencia de la numeración, aquí no se asume ningún distrito por defecto).
 */
export function codigoDistrito(district?: string | null, districtCode?: string | null): string | null {
  for (const t of [districtCode, district]) {
    const m = (t || "").match(/\b(\d{2}D\d{2})\b/i);
    if (m) return m[1].toUpperCase();
  }
  return null;
}

export function perfilDeDistrito(codigo: string | null | undefined): PerfilFormatos | null {
  return (codigo && PERFILES_FORMATO[codigo.toUpperCase()]) || null;
}

/** "ZONA 3" → "CZ3" (código de la Coordinación Zonal). */
export function codigoZona(zona: string | null | undefined): string {
  const m = (zona || "").match(/(\d+)/);
  return m ? `CZ${m[1]}` : "";
}
