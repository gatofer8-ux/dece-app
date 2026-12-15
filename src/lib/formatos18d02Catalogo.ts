/**
 * Catálogos del formato distrital 18D02 que también usa la interfaz (sin base
 * de datos, para poder importarlos desde componentes de cliente).
 */

/** Casillas de la Ficha de notificación de alerta (docentes-tutores), en el orden del formato. */
export const CATEGORIAS_ALERTA_18D02: { campo: string; columna: string; etiqueta: string }[] = [
  { campo: "c_inestabilidad", columna: "alerta_inestabilidad_emocional", etiqueta: "Inestabilidad socioemocional" },
  { campo: "c_movilidad", columna: "alerta_movilidad_humana", etiqueta: "Movilidad humana con necesidad de protección" },
  { campo: "c_desaparicion", columna: "alerta_desaparicion_trata", etiqueta: "Desaparición o posible trata/tráfico de personas" },
  { campo: "c_consumo", columna: "alerta_posible_dependencia_sustancias", etiqueta: "Posible consumo problemático de alcohol y otras drogas" },
  { campo: "c_nee", columna: "alerta_nee_discapacidad", etiqueta: "NEE asociada o no a una discapacidad, asociada a un riesgo psicosocial" },
  { campo: "c_enfermedad", columna: "alerta_enfermedad_catastrofica", etiqueta: "Enfermedades catastróficas o de alta complejidad" },
  { campo: "c_autolesiones", columna: "alerta_autolesiones_ideacion", etiqueta: "Autolesiones, ideación suicida o intento autolítico" },
  { campo: "c_rezago", columna: "alerta_rezago_desercion", etiqueta: "Rezago educativo o posible deserción escolar" },
  { campo: "c_embarazo", columna: "alerta_embarazo_maternidad_paternidad", etiqueta: "Estudiantes en embarazo, maternidad o paternidad" },
  { campo: "c_hijo_ppl", columna: "alerta_hijo_ppl", etiqueta: "Hijo/a de PPL" },
  { campo: "c_trabajo", columna: "alerta_trabajo_infantil", etiqueta: "Trabajo infantil o mendicidad" },
  { campo: "c_adolescente_ppl", columna: "alerta_adolescente_ppl", etiqueta: "Adolescentes PPL o con medidas socioeducativas" },
];

/** Casillas del formato general de SADEX que no tiene el formato distrital (se anotan en "Especificar"). */
export const OTRAS_CATEGORIAS_ALERTA: { columna: string; etiqueta: string }[] = [
  { columna: "alerta_riesgo_psicosocial", etiqueta: "Riesgo psicosocial" },
  { columna: "alerta_conflictos_intrafamiliares", etiqueta: "Conflictos intrafamiliares" },
  { columna: "alerta_hostigamiento_academico", etiqueta: "Hostigamiento académico" },
  { columna: "alerta_vulneracion_derechos", etiqueta: "Vulneración de derechos" },
  { columna: "alerta_otros", etiqueta: "Otros motivos" },
];

/** Columnas que solo existen para el formato 18D02 (migración 0048). */
export const COLUMNAS_SOLO_18D02 = [
  "alerta_desaparicion_trata",
  "alerta_nee_discapacidad",
  "alerta_enfermedad_catastrofica",
  "alerta_rezago_desercion",
  "alerta_adolescente_ppl",
] as const;
