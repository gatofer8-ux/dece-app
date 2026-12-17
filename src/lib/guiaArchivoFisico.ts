/**
 * Guía de archivo físico por documento, con criterio de auditoría.
 *
 * FUENTES (no se agregan normas que no estén en ellas):
 *  - "Matriz de documentación requerida por estándar de calidad" del DECE
 *    (Estándares e Indicadores de Calidad Educativa – Profesionales del DECE,
 *    Mineduc 2025): estándares, evidencias y notas de nivel de logro.
 *  - Estructura de carpetas "Estándares de Calidad" 2026-2027 usada en el
 *    Distrito 18D02 (dimensión → componente → archivo con el código).
 *  - Los propios formatos: firmas que piden y leyenda de confidencialidad.
 * Todo lo demás (tipo de carpeta, rótulos, orden, foliado, custodia) va
 * marcado como RECOMENDACIÓN de buena práctica de archivo.
 */

export interface EstandarCalidad {
  codigo: string;
  numero: number;
  dimension: string;
  componente: string;
  enunciado: string;
  evidencias: string[];
  nivel?: string;
}

/** Carpetas de la estructura "Estándares de Calidad" (nombres tal cual). */
export const CARPETAS = {
  D1: "1. D1. DIMENSIÓN DE GESTIÓN",
  D2: "2. D2. ACOMPAÑAMIENTO Y SEGUIMIENTO PSICOSOCIAL",
  D3: "3. D3 DIMENSIÓN PROTECCIÓN INTEGRAL",
  D4: "4. D4. DIMENSIÓN DE CONVIVENCIA ARMÓNICA",
} as const;

export const SUBCARPETAS: Record<string, string> = {
  "D1.C1": "C1. GESTIÓN DOCUMENTAL",
  "D1.C2": "C2. INFORMACIÓN Y COMUNICACIÓN",
  "D1.C3": "C3. GESTIÓN ORGANIZACIONAL",
  "D2.C1": "C1. CONSEJERÍA",
  "D2.C2": "C2. PREVENCIÓN Y PROMOCIÓN",
  "D2.C3": "C3. INCLUSIÓN SOCIOEDUCATIVA",
  "D3.C1": "C1. ATENCIÓN PSICOSOCIAL",
  "D4.C1": "C1. TRABAJO EN RED",
};

/** Componentes que en la estructura del distrito no tienen subcarpeta (el archivo va directo en la dimensión). */
const SIN_SUBCARPETA = new Set(["D4.C1"]);

/**
 * Archivos de la estructura del distrito cuyo código no coincide con el de la
 * Matriz (comparación literal del nombre del archivo con la Matriz).
 */
export const CODIGOS_A_CORREGIR: { archivo: string; carpeta: string; matriz: string }[] = [
  { archivo: "E.D1.C2.DE6. REGISTRO ACTIVIDADES OVP ESTUDIANTES", carpeta: "D2 › C1. CONSEJERÍA", matriz: "E.D2.C1.DE6." },
  { archivo: "E.D2.C2.DE6. FORMATO AGENDA OVP", carpeta: "D2 › C1. CONSEJERÍA", matriz: "E.D2.C1.DE6." },
  { archivo: "E.D1.C2.DE7. REGISTRO ACTIVIDADES SENSIBILIZACIÓN ESTUDIANTES", carpeta: "D2 › C1. CONSEJERÍA", matriz: "E.D2.C1.DE7." },
  { archivo: "E.D2.C2.DE7. FORMATO AGENDA DERECHOS", carpeta: "D2 › C1. CONSEJERÍA", matriz: "E.D2.C1.DE7." },
  { archivo: "E.D1.C2.DE8. REGISTRO DOCENTES ACOMPAÑAMIENTO SOCIOEMOCIONAL", carpeta: "D2 › C2. PREVENCIÓN Y PROMOCIÓN", matriz: "E.D2.C2.DE8." },
  { archivo: "E.D1.C2.DE9. REGISTRO DOCENTES PROMOCIÓN Y PREVENCIÓN", carpeta: "D2 › C2. PREVENCIÓN Y PROMOCIÓN", matriz: "E.D2.C2.DE9." },
  { archivo: "E.D2.2.DE9. REGISTRO A FAMILIAS", carpeta: "D2 › C2. PREVENCIÓN Y PROMOCIÓN", matriz: "E.D2.C2.DE9." },
  { archivo: "E.D2.C3.DE12. Plan de Atención Psicosocial", carpeta: "D3 › C1. ATENCIÓN PSICOSOCIAL", matriz: "E.D3.C1.DE12." },
  { archivo: "E.DE.C1.DE12. (Consentimiento, 3 entrevistas, acompañamiento extramural)", carpeta: "D3 › C1. ATENCIÓN PSICOSOCIAL", matriz: "E.D3.C1.DE12." },
  { archivo: "E.D3.C1.DE13. DERIVACIÓN y Oficio DERIVACIÓN", carpeta: "D3 › C1. ATENCIÓN PSICOSOCIAL", matriz: "E.D3.C1.DE12. (la Matriz lista «Derivación» en DE12 y «Fichas de derivación» en DE1, no en DE13)" },
];

/** Los 14 estándares con su documentación requerida (Matriz de documentación). */
export const ESTANDARES: EstandarCalidad[] = [
  { codigo: "E.D1.C1.DE1.", numero: 1, dimension: "D1", componente: "D1.C1",
    enunciado: "Elabora documentos sobre los procesos de acompañamiento y seguimiento psicosocial a la población estudiantil, correspondientes a los ejes de acción del DECE.",
    evidencias: ["Todos los formatos impresos", "Ficha de datos informativos del estudiante", "Actas de socialización", "Fichas de seguimiento", "Informes situacionales", "Fichas de notificación de alerta", "Fichas de derivación"],
    nivel: "Nivel 4: documentos de los 4 ejes de acción." },
  { codigo: "E.D1.C1.DE2.", numero: 2, dimension: "D1", componente: "D1.C1",
    enunciado: "Actualiza mensualmente el Registro de Casos de Riesgo Psicosocial de acuerdo con los casos presentados en la institución educativa.",
    evidencias: ["Matrices mensuales del Registro de Casos, con copia a Rectorado", "Planes de atención psicosocial", "Planes de acompañamiento (todo tipo de violencia)"],
    nivel: "Nivel 4: actualización semanal." },
  { codigo: "E.D1.C2.DE3.", numero: 3, dimension: "D1", componente: "D1.C2",
    enunciado: "Reporta, de manera específica, en la Junta de Docentes de Grado o Curso, las acciones tomadas a fin de garantizar la accesibilidad y exigibilidad de los derechos de la población estudiantil.",
    evidencias: ["Fichas de notificación de alerta presentadas en junta", "Informe de juntas de grado o curso"] },
  { codigo: "E.D1.C2.DE4.", numero: 4, dimension: "D1", componente: "D1.C2",
    enunciado: "Genera dos espacios en el año lectivo para la socialización de políticas, lineamientos, planes, programas y estrategias inherentes a las funciones del DECE.",
    evidencias: ["Talleres, charlas y socializaciones dirigidas a docentes y padres de familia", "Informe de actividad", "Oficio de convocatoria", "Agenda de actividades"],
    nivel: "Nivel 3: 2 espacios · Nivel 4: 3 o más." },
  { codigo: "E.D1.C3.DE5.", numero: 5, dimension: "D1", componente: "D1.C3",
    enunciado: "Ejecuta el Plan de Acción del Departamento de Consejería Estudiantil.",
    evidencias: ["Plan de Acción con evaluación trimestral (Modelo DECE, pág. 65)", "Acta con resultados de la evaluación", "Matriz de evaluación y seguimiento"],
    nivel: "Nivel 4: evalúa el Plan de Acción." },
  { codigo: "E.D2.C1.DE6.", numero: 6, dimension: "D2", componente: "D2.C1",
    enunciado: "Implementa procesos y herramientas de intereses profesionales y vocacionales a estudiantes de forma individual y grupal, en función de los lineamientos emitidos por la Autoridad Educativa Nacional.",
    evidencias: ["Oficio o correo con cronograma de actividades", "Registros de asistencia a actividades de OVP", "Constancia de OVP", "Agenda de actividades de OVP", "Herramientas de intereses aplicadas", "Evidencia de articulación con actores externos (nivel 4)"],
    nivel: "La Matriz anota: verificar el cambio de códigos en la agenda y registros de asistencia según el estándar." },
  { codigo: "E.D2.C1.DE7.", numero: 7, dimension: "D2", componente: "D2.C1",
    enunciado: "Genera actividades de sensibilización, diálogo o capacitación, enfocadas en el ejercicio y la promoción de derechos del estudiantado, en cada grado o curso bajo su responsabilidad, por año lectivo.",
    evidencias: ["Oficio o correo con cronograma de actividades", "Agenda de actividades de promoción de derechos", "Registro de asistencia", "Seguimiento / evaluación de la actividad", "Informe de actividad (con firma)"],
    nivel: "Nivel 3: 2 actividades · Nivel 4: 3 o más, por grado o curso." },
  { codigo: "E.D2.C2.DE8.", numero: 8, dimension: "D2", componente: "D2.C2",
    enunciado: "Asesora a docentes tutores de cada grado o curso bajo su responsabilidad, sobre la implementación de las recomendaciones para fortalecer el acompañamiento socioemocional en el aula.",
    evidencias: ["Oficio de convocatoria", "Agenda de actividad de asesorías (individual o grupal)", "Actas o ayudas memoria", "Registros de asistencia", "Correos electrónicos", "Material entregado"],
    nivel: "Nivel 3: 2 asesorías · Nivel 4: 3 o más al año." },
  { codigo: "E.D2.C2.DE9.", numero: 9, dimension: "D2", componente: "D2.C2",
    enunciado: "Genera espacios de sensibilización y diálogo, relacionados con las temáticas del eje de promoción y prevención, contemplados en el Plan Estratégico del departamento, con estudiantes de cada grado o curso, con otros profesionales de la institución educativa y con familias, por año lectivo.",
    evidencias: ["Oficio o correo con cronograma de actividades", "Agenda de actividades", "Registro de asistencia (estudiantes, docentes y padres de familia)", "Informe por temática"],
    nivel: "Nivel 3: 2 actividades · Nivel 4: 3 o más." },
  { codigo: "E.D2.C3.DE10.", numero: 10, dimension: "D2", componente: "D2.C3",
    enunciado: "Implementa el Plan de atención y seguimiento psicosocial a estudiantes con necesidades educativas específicas asociadas y no asociadas a la discapacidad, derivados desde la UDAI o profesionales avalados que emitan un informe psicopedagógico.",
    evidencias: ["Plan de atención psicosocial NEE (solo riesgos psicosociales)", "Expediente de bienestar estudiantil", "Informe de la UDAI / informe psicopedagógico externo", "Ficha de seguimiento"],
    nivel: "Nivel 4: evalúa el plan." },
  { codigo: "E.D3.C1.DE11.", numero: 11, dimension: "D3", componente: "D3.C1",
    enunciado: "Aplica técnicas y/o herramientas para la detección de estudiantes que requieren atención psicosocial.",
    evidencias: ["Ficha estudiantil", "Ficha de observación", "Círculos restaurativos / talleres", "Entrevista semiestructurada", "Ficha de notificación de alerta (docentes, estudiantes, padres de familia; Modelo DECE)"],
    nivel: "Nivel 4: 3 o más técnicas o herramientas." },
  { codigo: "E.D3.C1.DE12.", numero: 12, dimension: "D3", componente: "D3.C1",
    enunciado: "Realiza la intervención de estudiantes que requieren atención psicosocial.",
    evidencias: ["Diagnóstico situacional (ficha estudiantil)", "Acta de socialización del caso a docentes", "Entrevistas semiestructuradas o libres", "Notificación de alerta (entrevista a docentes)", "Check list", "Derivación", "Seguimiento", "Consentimiento informado", "Plan de atención psicosocial", "Plan de acompañamiento", "Acciones de reparación", "Acciones preventivas", "Acompañamiento extramural", "Actas de corresponsabilidad / salud mental"],
    nivel: "Nivel 4: evalúa la intervención." },
  { codigo: "E.D3.C1.DE13.", numero: 13, dimension: "D3", componente: "D3.C1",
    enunciado: "Implementa las acciones contempladas en el Plan de acompañamiento y restitución a víctimas de violencia.",
    evidencias: ["Plan de acompañamiento y restitución (casos de violencia), en ejecución", "Check list", "Evidencia de acciones internas y externas", "Informe técnico de seguimiento al plan de acompañamiento"],
    nivel: "Nivel 4: articula con actores internos y externos." },
  { codigo: "E.D4.C1.DE14.", numero: 14, dimension: "D4", componente: "D4.C1",
    enunciado: "Asesora a la autoridad institucional y a las instancias de solución alternativa de conflictos de las instituciones educativas, en la generación de estrategias enmarcadas en una cultura de paz y no violencia.",
    evidencias: ["Asesoría a la autoridad institucional", "Asesoría a las instancias de resolución de conflictos (Acuerdo 28-A)", "Seguimiento de medidas de protección", "Acta de asesoramiento"],
    nivel: "Nivel 4: N/A (máximo: Satisfactorio)." },
];

export const NIVELES_LOGRO = "Sufijos .a / .b / .c / .d = niveles de logro 1 (No cumple), 2 (En proceso), 3 (Satisfactorio) y 4 (Destacado).";

export type DocumentoGuia =
  | "actividad_ovp"
  | "actividad_derechos"
  | "actividad_socioemocional"
  | "actividad_promocion"
  | "actividad_lineamientos"
  | "ficha_estudiantil"
  | "ficha_observacion"
  | "alerta_notificacion"
  | "entrevista"
  | "circulo_restaurativo"
  | "consentimiento_psicosocial"
  | "ficha_seguimiento"
  | "ficha_seguimiento_nee"
  | "plan_atencion"
  | "plan_atencion_nee"
  | "acta_socializacion"
  | "derivacion"
  | "plan_restitucion"
  | "informe_acompanamiento"
  | "informe_bimensual"
  | "acompanamiento_extramural"
  | "acta_corresponsabilidad"
  | "registro_casos"
  | "matriz_socializaciones"
  | "matriz_tipologias"
  | "matriz_vs_embarazos"
  | "plan_accion_dece"
  | "seguimiento_plan_accion"
  | "plan_estrategico_bianual"
  | "horas_complementarias"
  | "verificables_horas"
  | "asesoramiento_autoridad"
  | "constancia_ovp"
  | "reporte_juntas"
  | "proyecto_eje"
  | "informe_proyecto";

export interface GuiaDocumento {
  titulo: string;
  /** Estándar en cuya carpeta se archiva ("" si el documento no corresponde a un estándar de la Matriz). */
  estandar: string;
  /** Carpeta sugerida para documentos sin estándar (es una recomendación, no norma). */
  carpeta?: string[];
  /** Otros estándares donde la Matriz también lo pide como evidencia. */
  tambien?: string[];
  /** "caso": documento de un estudiante (expediente confidencial); "estandar": evidencia general. */
  tipo: "caso" | "estandar";
  /** Firmas que pide el propio formato. */
  firmas: string[];
  /** El formato trae la leyenda de confidencialidad del DECE. */
  confidencial: boolean;
  /** Nombre del archivo en la estructura del distrito, cuando su código difiere de la Matriz. */
  codigoEnArchivo?: string;
  /** Observaciones específicas del auditor. */
  notas?: string[];
}

export const GUIA_DOCUMENTOS: Record<DocumentoGuia, GuiaDocumento> = {
  ficha_estudiantil: { titulo: "Ficha estudiantil", estandar: "E.D1.C1.DE1.", tambien: ["E.D3.C1.DE11.", "E.D3.C1.DE12."], tipo: "caso", firmas: ["Las que pide el formato"], confidencial: true,
    notas: ["En DE12 la Matriz la usa como «diagnóstico situacional».", "Lo que SADEX no tiene registrado (vivienda, historia escolar, antecedentes) queda en blanco: complételo a mano con el representante y pídale la firma.", "Pegue la foto del estudiante en el recuadro «FOTO»."] },
  ficha_observacion: { titulo: "Ficha de observación", estandar: "E.D3.C1.DE11.", tipo: "caso", firmas: ["Profesional DECE que observa", "Docente del aula visitada"], confidencial: true,
    notas: ["Verificar que se marcó «Observación áulica» u «otros espacios» y la duración.", "Cada pregunta con Sí o No; las respuestas Sí, con comentario."] },
  alerta_notificacion: { titulo: "Ficha de notificación de alerta", estandar: "E.D3.C1.DE11.", tambien: ["E.D1.C1.DE1.", "E.D1.C2.DE3.", "E.D3.C1.DE12."], tipo: "caso", firmas: ["Persona que reporta (profesional de educación que entrega)", "Profesional DECE que recibe"], confidencial: false,
    notas: ["Si la alerta se presentó en junta de curso, DE3 pide evidenciarlo: anótelo en el informe de la junta.", "Coherencia: la fecha de entrega al DECE no puede ser posterior a la primera atención registrada del caso."] },
  entrevista: { titulo: "Entrevista (semiestructurada o de libre relato)", estandar: "E.D3.C1.DE12.", tambien: ["E.D3.C1.DE11."], tipo: "caso", firmas: ["Profesional DECE", "Persona entrevistada (cuando el formato lo pide)"], confidencial: true,
    codigoEnArchivo: "E.DE.C1.DE12." },
  circulo_restaurativo: { titulo: "Círculo restaurativo", estandar: "E.D3.C1.DE11.", tipo: "estandar", firmas: ["Profesional DECE (facilitador)", "Participantes según el formato"], confidencial: true },
  consentimiento_psicosocial: { titulo: "Consentimiento informado", estandar: "E.D3.C1.DE12.", tipo: "caso", firmas: ["Profesional DECE", "Padre, madre o representante legal"], confidencial: true,
    codigoEnArchivo: "E.DE.C1.DE12.", notas: ["Coherencia: la fecha del consentimiento no puede ser posterior a la primera intervención registrada en el seguimiento.", "Formato 18D02: las tres autorizaciones marcadas (AUTORIZO o NO AUTORIZO); ninguna en blanco."] },
  ficha_seguimiento_nee: { titulo: "Ficha de seguimiento NEE", estandar: "E.D2.C3.DE10.", tipo: "caso", firmas: ["Firma en cada fila de atención"], confidencial: true,
    notas: ["Úsela para estudiantes con necesidades educativas específicas: el estándar se refiere a los derivados desde la UDAI o con informe psicopedagógico de profesionales avalados.", "Archívela junto al plan de atención NEE y al informe psicopedagógico del estudiante.", "«Word NEE» toma las mismas atenciones registradas en el seguimiento del caso."] },
  ficha_seguimiento: { titulo: "Registro de sesión / ficha de seguimiento", estandar: "E.D3.C1.DE12.", tambien: ["E.D1.C1.DE1."], tipo: "caso", firmas: ["Firma en cada fila de atención"], confidencial: false,
    notas: ["Cada sesión en su fila, en orden de fecha y con firma.", "Al llenarse la hoja, continúe en otra hoja y numérelas."] },
  plan_atencion: { titulo: "Plan de atención psicosocial", estandar: "E.D3.C1.DE12.", tambien: ["E.D1.C1.DE2."], tipo: "caso", firmas: ["Profesional DECE", "Según el formato"], confidencial: true,
    codigoEnArchivo: "E.D2.C3.DE12." },
  plan_atencion_nee: { titulo: "Plan de atención psicosocial NEE", estandar: "E.D2.C3.DE10.", tipo: "caso", firmas: ["Profesional DECE", "Según el formato"], confidencial: true,
    notas: ["Solo riesgos psicosociales; adjunte el informe de la UDAI o psicopedagógico que origina el plan."] },
  acta_socializacion: { titulo: "Acta de socialización del caso a docentes", estandar: "E.D3.C1.DE12.", tambien: ["E.D1.C1.DE1."], tipo: "caso", firmas: ["Profesional DECE", "Docentes asistentes"], confidencial: true },
  derivacion: { titulo: "Ficha y oficio de derivación", estandar: "E.D3.C1.DE12.", tambien: ["E.D1.C1.DE1."], tipo: "caso", firmas: ["Profesional DECE", "Autoridad institucional (oficio)", "Recepción de la entidad"], confidencial: true,
    codigoEnArchivo: "E.D3.C1.DE13.", notas: ["Archive el oficio junto con la constancia de recepción (sello o firma de quien recibe)."] },
  plan_restitucion: { titulo: "Plan de acompañamiento y restitución", estandar: "E.D3.C1.DE13.", tambien: ["E.D1.C1.DE2."], tipo: "caso", firmas: ["Profesional DECE", "Según el formato"], confidencial: true,
    notas: ["La Matriz lo pide «en ejecución»: deben verse los avances de cada acción."] },
  informe_acompanamiento: { titulo: "Informe de acompañamiento a víctimas", estandar: "E.D3.C1.DE13.", tipo: "caso", firmas: ["Profesional DECE"], confidencial: true },
  informe_bimensual: { titulo: "Seguimiento bimensual (informe técnico de seguimiento)", estandar: "E.D3.C1.DE13.", tipo: "caso", firmas: ["Profesional DECE"], confidencial: true },
  acompanamiento_extramural: { titulo: "Ficha de acompañamiento extramural", estandar: "E.D3.C1.DE12.", tipo: "caso", firmas: ["Profesional DECE", "Según el formato"], confidencial: true, codigoEnArchivo: "E.DE.C1.DE12." },
  acta_corresponsabilidad: { titulo: "Acta de corresponsabilidad", estandar: "E.D3.C1.DE12.", tipo: "caso", firmas: ["Profesional DECE", "Representante legal"], confidencial: true },
  registro_casos: { titulo: "Registro (matriz) de casos de riesgo psicosocial", estandar: "E.D1.C1.DE2.", tipo: "estandar", firmas: ["Profesional DECE", "Recibido de Rectorado (copia)"], confidencial: true,
    notas: ["Una matriz por mes, con la constancia de la copia entregada a Rectorado.", "Matriz del distrito (hoja «Casos_v2»): las columnas de la institución se llenan solas a partir del código AMIE; no las escriba a mano.", "Las celdas que SADEX deja en blanco no tienen un dato equivalente registrado: elíjalas en la lista desplegable o complételas antes de enviar.", "La violencia sexual no está en el catálogo de esta matriz: se reporta en la matriz de tipologías y en la de violencia sexual y embarazos."] },
  matriz_socializaciones: { titulo: "Matriz de socializaciones (rutas y protocolos)", estandar: "E.D1.C1.DE2.", tipo: "estandar", firmas: ["Profesional DECE"], confidencial: false,
    notas: ["Una fila por socialización, con la fecha de inicio y de cierre.", "El número de asistentes va desglosado por actor (estudiantes, padres, docentes, DECE, autoridades, administrativos, externos); si la actividad no lo distingue, SADEX lo anota en «Observaciones» para que lo reparta.", "Archive junto a la matriz los registros de asistencia de cada socialización."] },
  matriz_tipologias: { titulo: "Matriz de tipologías (hechos de connotación sexual)", estandar: "E.D1.C1.DE2.", tipo: "estandar", firmas: ["Profesional DECE que registra", "Autoridad que aprueba"], confidencial: true,
    notas: ["Información reservada: envíela solo por el canal que indique el distrito y no la imprima para carpetas de acceso general.", "Datos de la persona infractora, Fiscalía y REDEVI: complete lo que SADEX no tenga registrado."] },
  matriz_vs_embarazos: { titulo: "Matriz de violencia sexual y embarazos en menores de 14 años", estandar: "E.D1.C1.DE2.", tipo: "estandar", firmas: ["Profesional DECE que reporta"], confidencial: true,
    notas: ["Una hoja por mes, con el nombre del mes.", "Solo estudiantes mujeres menores de 14 años en situación de violencia sexual, embarazo o maternidad.", "Información reservada: envíela solo por el canal que indique el distrito."] },
  // Planificación del DECE (E.D1.C3.DE5.): la Matriz pide el Plan de Acción con evaluación trimestral, el acta con los resultados de la evaluación y la matriz de evaluación y seguimiento.
  plan_accion_dece: { titulo: "Plan de Acción del DECE", estandar: "E.D1.C3.DE5.", tipo: "estandar", firmas: ["Quienes lo elaboran (equipo DECE)", "Quien lo revisa", "Quien lo aprueba"], confidencial: false,
    notas: ["Un plan por año lectivo, firmado en las tres instancias (elaboración, revisión y aprobación).", "Archive junto al plan cada evaluación trimestral y el acta con sus resultados; si el plan se ajusta, guarde la versión ajustada con su fecha sin descartar la anterior.", "Las acciones que el formato del distrito no contempla no se pierden: SADEX las lista en pantalla para que las agregue antes de imprimir."] },
  seguimiento_plan_accion: { titulo: "Matriz de seguimiento del Plan de Acción", estandar: "E.D1.C3.DE5.", tipo: "estandar", firmas: ["Coordinación DECE"], confidencial: false,
    notas: ["Imprímala en cada corte trimestral y archívela junto al acta de evaluación de ese trimestre.", "«Estado» y «% de avance» salen de los insumos del plan con evidencia cargada en SADEX; si una acción no tiene insumos registrados, quedan en blanco para que los complete.", "«Fecha ejecutada» se llena a mano: SADEX no la deduce."] },
  horas_complementarias: { titulo: "Planificación de horas complementarias", estandar: "", carpeta: ["Gestión del DECE", "Horas complementarias", "Año lectivo"], tipo: "estandar", firmas: ["Revisado por (Coordinación DECE)", "Aprobado por (Rectorado)", "Recibido por (Inspección General)"], confidencial: false,
    notas: ["Una planificación por profesional y por mes, con las tres firmas que pide el formato antes de iniciar el mes.", "Guarde junto a cada planificación los verificables anotados día por día (capturas, oficios, certificados, registro biométrico).", "Este formato no es evidencia de un estándar de la Matriz: la carpeta indicada es una sugerencia."] },
  verificables_horas: { titulo: "Informe de verificables de horas complementarias", estandar: "", carpeta: ["Gestión del DECE", "Horas complementarias", "Año lectivo"], tipo: "estandar", firmas: ["Profesional DECE (firma del DECE)", "Aprobado", "Recibido"], confidencial: false,
    notas: ["Archívelo junto a la planificación del mismo mes, en orden de semanas.", "Cada anexo se imprime o se pega en su espacio del informe, con la fecha que indica; las observaciones deben decir dónde reposa cada verificable.", "Como en el ejemplo del formato, si algo no se cumplió como se planificó, anótelo en observaciones con lo que se hizo en su lugar y su verificable.", "Este formato no es evidencia de un estándar de la Matriz: la carpeta indicada es una sugerencia."] },
  plan_estrategico_bianual: { titulo: "Plan Estratégico Bianual del DECE", estandar: "E.D1.C3.DE5.", tipo: "estandar", firmas: ["Quienes lo elaboran (equipo DECE)", "Quien lo revisa", "Quien lo aprueba"], confidencial: false,
    notas: ["Uno por período bianual; consérvelo hasta el cierre del período junto a los planes de acción anuales que se derivan de él.", "El formato del distrito trae tres ejes de acción; si el plan de SADEX incluye «Atención psicosocial», se agrega como un eje más al final."] },
  // Actividades (fase 2): agenda + registro de asistencia de cada actividad, juntos, en la carpeta del estándar.
  actividad_ovp: { titulo: "Agenda y registro de asistencia de actividades OVP", estandar: "E.D2.C1.DE6.", tipo: "estandar", firmas: ["Profesional DECE que elabora la agenda", "Cada asistente, en su fila del registro"], confidencial: false,
    notas: ["Archive juntos, por actividad: agenda, registro de asistencia y demás evidencias (oficio o correo de convocatoria, informe).", "En la carpeta del distrito la agenda se llama «E.D2.C2.DE6. FORMATO AGENDA OVP» y el registro «E.D1.C2.DE6. REGISTRO ACTIVIDADES OVP ESTUDIANTES», aunque ambos formatos citan E.D2.C1.DE6.: la Matriz pide verificar el cambio de códigos."] },
  actividad_derechos: { titulo: "Agenda y registro de asistencia de promoción de derechos", estandar: "E.D2.C1.DE7.", tipo: "estandar", firmas: ["Profesional DECE que elabora la agenda", "Cada asistente, en su fila del registro"], confidencial: false,
    notas: ["Archive juntos, por actividad y por grado o curso: agenda, registro de asistencia, seguimiento o evaluación e informe firmado.", "En la carpeta del distrito la agenda se llama «E.D2.C2.DE7. FORMATO AGENDA DERECHOS» y el registro «E.D1.C2.DE7. REGISTRO ACTIVIDADES SENSIBILIZACIÓN ESTUDIANTES»; ambos formatos citan E.D2.C1.DE7."] },
  actividad_socioemocional: { titulo: "Agenda y registro de asesoramiento socioemocional a docentes", estandar: "E.D2.C2.DE8.", tipo: "estandar", firmas: ["Profesional DECE que elabora la agenda", "Cada docente, en su fila del registro"], confidencial: false,
    notas: ["Archive juntos, por asesoría: convocatoria, agenda, registro de asistencia, acta o ayuda memoria y material entregado.", "En la carpeta del distrito la agenda se llama «E.D2.C2.DE8. FORMATO AGENDA A SOCIOEMOCIONAL» y el registro «E.D1.C2.DE8. REGISTRO DOCENTES ACOMPAÑAMIENTO SOCIOEMOCIONAL»; ambos formatos citan E.D2.C1.DE8."] },
  actividad_promocion: { titulo: "Agenda y registros de asistencia de promoción y prevención", estandar: "E.D2.C2.DE9.", tipo: "estandar", firmas: ["Profesional DECE que elabora la agenda", "Cada asistente, en su fila del registro"], confidencial: false,
    notas: ["Use el registro que corresponda a quienes asisten: estudiantes, docentes o familias (uno por grupo).", "Archive por temática: agenda, registros de asistencia e informe."] },
  actividad_lineamientos: { titulo: "Registro de socialización de lineamientos del DECE", estandar: "E.D1.C2.DE4.", tipo: "estandar", firmas: ["Cada docente, en su fila del registro"], confidencial: false,
    notas: ["Un registro por cada espacio de socialización del año lectivo, con el oficio de convocatoria, la agenda y el informe de la actividad."] },
  asesoramiento_autoridad: { titulo: "Ficha de asesoramiento a la autoridad e instancias", estandar: "E.D4.C1.DE14.", tipo: "estandar", firmas: ["Profesional DECE", "Autoridad o instancia asesorada", "Demás personas convocadas"], confidencial: false,
    notas: ["El Nº de ficha lo asigna SADEX según la fecha, entre las actas de asesoramiento de la institución: las fichas archivadas deben quedar en ese orden.", "SADEX deja en blanco «Responsables» y «Fechas tentativas» de cada compromiso: complételos al firmar."] },
  constancia_ovp: { titulo: "Constancia de aplicación del proyecto OVP", estandar: "E.D2.C1.DE6.", tipo: "estandar", firmas: ["Representante legal", "Estudiante"], confidencial: false,
    notas: ["Una constancia por estudiante, firmada por el representante legal y el estudiante; archívelas por curso y paralelo.", "La tabla de actividades es la del formato del distrito: si en su institución se aplicaron otras herramientas, corríjala en Word antes de imprimir para que la constancia diga lo que realmente se hizo.", "Contiene cédulas y teléfonos: guárdelas en el archivador del DECE."] },
  proyecto_eje: { titulo: "Proyecto por cada eje de acción", estandar: "E.D1.C1.DE1.", tipo: "estandar", firmas: ["Coordinador/a DECE (elaborado y revisado)", "Rector/a (aprobado)"], confidencial: false,
    notas: ["Un proyecto por cada eje; el formato pide la firma de aprobación de la autoridad (Rector/a).", "Recomendación: sustente el diagnóstico con datos verificables (registro de casos del año anterior, informes) y anote la fuente.", "Archive junto al proyecto los informes de proyecto de cada actividad del cronograma."] },
  informe_proyecto: { titulo: "Informe de proyecto de prevención", estandar: "E.D1.C1.DE1.", tipo: "estandar", firmas: ["Profesional DECE (desarrollo del documento)", "Autoridad (aprobación del documento)"], confidencial: false,
    notas: ["Un informe por actividad o taller, archivado junto al proyecto del eje al que pertenece.", "Anexos: registro de asistencia firmado y fotografías; las fotos que suba en SADEX salen en «Anexos».", "Si deja vacíos los antecedentes en SADEX, el Word imprime los que trae el formato del distrito.", "El formato ordena las recomendaciones por actor (autoridad institucional, personal docente, DECE): escríbalas así en SADEX."] },
  reporte_juntas: { titulo: "Reporte para juntas de grado/curso", estandar: "E.D1.C2.DE3.", tipo: "estandar", firmas: ["Coordinador/a o analista DECE (desarrollo del documento)", "Tutor/a (recepción)", "Vicerrector/a de la jornada (recepción)"], confidencial: false,
    notas: ["Un reporte por curso y paralelo en cada trimestre, con las firmas de recepción.", "La Matriz pide también las fichas de notificación de alerta presentadas en la junta: archívelas junto al reporte (copia) o anote dónde están."] },
};

export function estandar(codigo: string): EstandarCalidad | undefined {
  return ESTANDARES.find((e) => e.codigo === codigo);
}

/** Ruta de carpetas de la estructura del distrito para un estándar. */
/** Carpeta de un documento: la del estándar o, si no tiene, la sugerida. */
export function rutaDocumento(doc: GuiaDocumento): string[] {
  return doc.estandar ? rutaCarpeta(doc.estandar) : doc.carpeta || [];
}

export function rutaCarpeta(codigo: string): string[] {
  const e = estandar(codigo);
  if (!e) return [];
  const dim = CARPETAS[e.dimension as keyof typeof CARPETAS];
  const sub = SIN_SUBCARPETA.has(e.componente) ? "" : SUBCARPETAS[e.componente];
  return [dim, sub, codigo.replace(/\.$/, "")].filter(Boolean);
}

/** Pasos de archivo para un documento (lo marcado como recomendación no es norma). */
export function pasosArchivo(doc: GuiaDocumento): { texto: string; recomendacion: boolean }[] {
  const ruta = rutaDocumento(doc);
  const pasos: { texto: string; recomendacion: boolean }[] = [];
  if (doc.tipo === "caso") {
    pasos.push({ texto: "Archive el ORIGINAL firmado en el expediente del estudiante (carpeta individual del caso), que se guarda en el archivador confidencial del DECE.", recomendacion: true });
    pasos.push({ texto: `En la carpeta del estándar (${ruta.join(" › ")}) registre la evidencia en el índice: código del caso, fecha y nombre del documento, sin nombres de estudiantes a la vista.`, recomendacion: true });
  } else if (!doc.estandar) {
    pasos.push({ texto: `Archive el original firmado en la carpeta: ${ruta.join(" › ")}.`, recomendacion: true });
  } else {
    pasos.push({ texto: `Archive el original en la carpeta del estándar: ${ruta.join(" › ")}.`, recomendacion: false });
  }
  pasos.push({ texto: "Orden cronológico: el documento más antiguo primero; detrás del separador del estándar.", recomendacion: true });
  pasos.push({ texto: "Foliar (numerar) cada hoja en la esquina superior derecha al cerrar el mes o el caso.", recomendacion: true });
  return pasos;
}

/** Lista de verificación del auditor antes de archivar. */
export function checklistAuditor(doc: GuiaDocumento): { texto: string; fuente: "formato" | "matriz" | "recomendacion" }[] {
  const c: { texto: string; fuente: "formato" | "matriz" | "recomendacion" }[] = [
    ...(doc.estandar ? [{ texto: `Identificado con el código ${doc.estandar} (separador, índice y nombre del archivo digital)`, fuente: "recomendacion" as const }] : []),
    { texto: "Encabezado del formato sin alterar y nombre de la institución", fuente: "formato" },
    { texto: "Todos los campos llenos; los que no aplican, con «N/A» (no en blanco)", fuente: "recomendacion" },
    ...doc.firmas.map((f) => ({ texto: `Firma: ${f}`, fuente: "formato" as const })),
    { texto: "Fecha completa (día, mes y año)", fuente: "formato" },
  ];
  if (doc.confidencial) c.push({ texto: "Leyenda de confidencialidad del DECE visible; se guarda bajo llave", fuente: "formato" });
  c.push({ texto: "Sello institucional junto a las firmas", fuente: "recomendacion" });
  return c;
}

/** Rótulo sugerido para el lomo del archivador y para el separador del estándar. */
export function rotulos(codigo: string, institucion: string, anioLectivo: string) {
  const e = estandar(codigo);
  const dim = e ? CARPETAS[e.dimension as keyof typeof CARPETAS] : "";
  return {
    lomo: [institucion || "[Institución]", "DECE", `Año lectivo ${anioLectivo}`, dim].filter(Boolean),
    separador: e ? `${e.codigo} ${e.enunciado}` : codigo,
  };
}

/** Texto sugerido para el campo "Ubicación en archivo físico". */
export function ubicacionSugerida(documento: DocumentoGuia): string {
  const doc = GUIA_DOCUMENTOS[documento];
  const ruta = rutaDocumento(doc).join(" › ");
  return doc.tipo === "caso"
    ? `Expediente del estudiante (archivador confidencial DECE) · índice en ${ruta}`
    : ruta;
}
