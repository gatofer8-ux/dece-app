/**
 * Validación DETERMINISTA de las intervenciones que propone la IA para el informe bimensual.
 * Nada llega al formulario si no supera estas reglas, sin depender de lo que diga el prompt:
 *  - proceso válido y permitido (al regenerar un apartado solo se aceptan los de ese apartado);
 *  - toda intervención cita al menos una fuente que existe entre las recuperadas del periodo;
 *  - la fecha de inicio está en el periodo o, si es anterior, hay una fuente con fecha del periodo
 *    (continuidad documentada); nunca posterior al periodo;
 *  - lo planificado no se incorpora como ejecutado;
 *  - las cantidades de beneficiarios solo se aceptan si el número aparece en la fuente o es la suma
 *    de los participantes registrados en las fuentes citadas (actividad agrupada por temática);
 *  - sin duplicados (misma fuente y proceso, o ya incorporada al informe).
 * Módulo puro: sin base de datos ni IA.
 */
import {
  aDmy,
  aIso,
  CATEGORIAS_BENEFICIARIOS,
  claveDuplicado,
  ESTADOS_INTERVENCION,
  intervencionVacia,
  PROCESOS_BIMENSUALES,
  type Beneficiarios,
  type CategoriaBeneficiario,
  type EstadoIntervencion,
  type IntervencionBimensual,
  type OrigenIntervencion,
  type TipoHecho,
  cantidadesEnTexto,
  PROCESO_CURSO,
  PROCESO_PREVENCION,
  AVISO_NO_EXCLUSIVA,
  AVISO_ES_DEL_CURSO,
  PROCESOS_VICTIMA,
  vinculoPrevencionViolenciaSexual,
  AVISO_SIN_VINCULO_VS,
  AVISO_VINCULO_DUDOSO,
} from "./bimonthlyModel";
import { esAtencionPsicosocialDirecta } from "./carePlanAcciones";

export interface FuenteCandidata {
  ref: string;
  fecha: string; // YYYY-MM-DD
  fuente: string;
  texto: string;
  enlace?: string;
  tabla?: string;
  beneficiarios?: Beneficiarios;
  /** "pendiente": registro con fecha ya pasada sin constancia de ejecución (p. ej. actividad sin informe). */
  tipoHecho?: TipoHecho;
  alcance?: "individual" | "curso" | "institucional";
}

export interface PropuestaIA {
  proceso?: unknown;
  fuentes?: unknown;
  inicio?: unknown;
  fin?: unknown;
  estado?: unknown;
  ejecutor?: unknown;
  actores?: unknown;
  descripcion?: unknown;
  resultado?: unknown;
  beneficiarios?: unknown;
  tipo_hecho?: unknown;
  justificacion?: unknown;
}

export interface PropuestaValidada {
  procesoId: string;
  intervencion: IntervencionBimensual;
  avisos: string[];
}

export interface Rechazo {
  motivo: string;
  descripcion: string;
}

const txt = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Objetos JSON completos de primer nivel dentro de un texto (tolera respuestas cortadas). */
function objetosCompletos(texto: string): unknown[] {
  const out: unknown[] = [];
  const inicio = texto.indexOf("[");
  if (inicio < 0) return out;
  let nivel = 0;
  let desde = -1;
  let enCadena = false;
  let escape = false;
  for (let i = inicio + 1; i < texto.length; i++) {
    const ch = texto[i];
    if (enCadena) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') enCadena = false;
      continue;
    }
    if (ch === '"') enCadena = true;
    else if (ch === "{") {
      if (nivel === 0) desde = i;
      nivel++;
    } else if (ch === "}") {
      nivel--;
      if (nivel === 0 && desde >= 0) {
        try {
          out.push(JSON.parse(texto.slice(desde, i + 1)));
        } catch {}
        desde = -1;
      }
    } else if (ch === "]" && nivel === 0) break;
  }
  return out;
}

/**
 * Interpreta la respuesta JSON de la IA. Tolera texto alrededor y respuestas cortadas: en ese caso
 * conserva las intervenciones completas. `interpretable` es false si no se reconoce ningún JSON.
 */
export function leerRespuestaIAConEstado(texto: string): { propuestas: PropuestaIA[]; interpretable: boolean } {
  const limpio = texto.replace(/```(?:json)?/gi, "");
  const m = limpio.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (m) {
    try {
      const data = JSON.parse(m[0]) as unknown;
      if (Array.isArray(data)) return { propuestas: data as PropuestaIA[], interpretable: true };
      const lista = (data as { intervenciones?: unknown }).intervenciones;
      if (Array.isArray(lista)) return { propuestas: lista as PropuestaIA[], interpretable: true };
    } catch {}
  }
  const parciales = objetosCompletos(limpio) as PropuestaIA[];
  return { propuestas: parciales, interpretable: parciales.length > 0 || /"intervenciones"\s*:\s*\[\s*\]/.test(limpio) };
}

export function leerRespuestaIA(texto: string): PropuestaIA[] {
  return leerRespuestaIAConEstado(texto).propuestas;
}

const nombreDe = (id: string) => PROCESOS_BIMENSUALES.find((p) => p.id === id)?.nombre || id;

export function validarPropuestas(opts: {
  propuestas: PropuestaIA[];
  candidatos: FuenteCandidata[];
  rango: { desde: string; hasta: string };
  /** Procesos admitidos (todos, o solo el apartado que se regenera). */
  procesos?: string[];
  /** Claves de duplicado de las intervenciones que ya están en el informe. */
  existentes?: Set<string>;
  /** Fuentes ya incorporadas al informe (no se vuelven a proponer). */
  incorporadas?: Set<string>;
  origen?: OrigenIntervencion;
  /** Fecha (ISO) desde la que el representante NO autoriza la atención psicosocial del DECE. */
  sinAutorizacionDesde?: string;
}): { aceptadas: PropuestaValidada[]; rechazadas: Rechazo[] } {
  const porRef = new Map(opts.candidatos.map((c) => [c.ref, c]));
  const permitidos = new Set(opts.procesos && opts.procesos.length > 0 ? opts.procesos : PROCESOS_BIMENSUALES.map((p) => p.id));
  const vistas = new Set(opts.existentes || []);
  const aceptadas: PropuestaValidada[] = [];
  const rechazadas: Rechazo[] = [];

  // Una propuesta que mezcla apartados se parte: lo pedagógico de un apartado psicológico o médico
  // pasa a «Acompañamiento pedagógico» como intervención aparte (con las mismas fuentes).
  const avisoDe = new Map<PropuestaIA, string>();
  const expandidas: PropuestaIA[] = opts.propuestas.flatMap((p) => {
    const partes = separarPorApartado(txt(p.proceso, 20), txt(p.descripcion));
    if (partes.length === 1 && partes[0].procesoId === txt(p.proceso, 20)) return [p];
    return partes.map((x) => {
      const nueva: PropuestaIA = { ...p, proceso: x.procesoId, descripcion: x.descripcion };
      if (x.procesoId === PROCESO_PEDAGOGICO && x.procesoId !== txt(p.proceso, 20)) {
        nueva.ejecutor = x.docente ? "Docente" : "DECE";
        avisoDe.set(nueva, `Se separó información académica o pedagógica de «${nombreDe(txt(p.proceso, 20))}»: va en «${nombreDe(PROCESO_PEDAGOGICO)}».`);
      }
      return nueva;
    });
  });

  for (const p of expandidas) {
    let descripcion = txt(p.descripcion);
    const rechazar = (motivo: string) => rechazadas.push({ motivo, descripcion: descripcion.slice(0, 160) });
    let procesoId = txt(p.proceso, 20);
    if (!permitidos.has(procesoId)) {
      rechazar(`Apartado no válido o no solicitado (${procesoId || "vacío"}).`);
      continue;
    }
    if (!descripcion) {
      rechazar("Sin descripción.");
      continue;
    }
    const refs = Array.isArray(p.fuentes) ? (p.fuentes as unknown[]).filter((r): r is string => typeof r === "string") : [];
    let fuentes = refs.map((r) => porRef.get(r)).filter((c): c is FuenteCandidata => !!c);
    if (fuentes.length === 0) {
      rechazar("No cita ninguna fuente recuperada del periodo (posible información inventada).");
      continue;
    }
    const avisos: string[] = avisoDe.has(p) ? [avisoDe.get(p)!] : [];
    // Fechas dentro del texto: si relata un hecho de fuera del periodo, no corresponde a este informe;
    // las del periodo se quitan (van en las columnas de fecha).
    const fueraDelPeriodo = fechasEnTexto(descripcion).filter((d) => d < opts.rango.desde || d > opts.rango.hasta);
    if (fueraDelPeriodo.length > 0 && procesoId !== "proc-1") {
      rechazar(`Relata un hecho con fecha fuera del periodo (${aDmy(fueraDelPeriodo[0])}): no corresponde a este informe.`);
      continue;
    }
    descripcion = quitarFechasDelTexto(descripcion);
    if (procesoId === "proc-3" && GRUPAL_CON_FAMILIAS.test(descripcion)) {
      rechazar("Actividad grupal con representantes (conversatorio, taller, charla): no es apoyo psicológico a la familia de la víctima.");
      continue;
    }
    // Apartado según el alcance de las fuentes (regla fija, aunque la IA se equivoque):
    // - actividad exclusiva del curso de la estudiante → «Apoyo psicológico a la comunidad educativa»;
    // - taller o actividad institucional / de otros cursos → «Acciones preventivas»;
    // - registro individual del expediente → nunca en «Acciones preventivas».
    const colectiva = (f: FuenteCandidata) => f.alcance === "curso" || f.alcance === "institucional";
    if (fuentes.some(colectiva) && fuentes.some((f) => f.alcance === "individual")) {
      // Mezcla de registros del expediente y actividades colectivas: se queda solo lo que corresponde al apartado.
      const enApartadoColectivo = procesoId === PROCESO_CURSO || procesoId === PROCESO_PREVENCION;
      fuentes = fuentes.filter((f) => (enApartadoColectivo ? colectiva(f) : !colectiva(f)));
      avisos.push(
        enApartadoColectivo
          ? "Se quitaron de esta intervención los registros individuales del expediente: no son acciones colectivas."
          : "Se quitaron de esta intervención las actividades colectivas (talleres, campañas): van en los apartados 4 u 8."
      );
    }
    const destino = fuentes.some((f) => f.alcance === "institucional") ? PROCESO_PREVENCION : fuentes.some((f) => f.alcance === "curso") ? PROCESO_CURSO : null;
    if (destino && destino !== procesoId) {
      if (!permitidos.has(destino)) {
        rechazar(destino === PROCESO_PREVENCION ? AVISO_NO_EXCLUSIVA : AVISO_ES_DEL_CURSO);
        continue;
      }
      avisos.push(`Propuesta para «${nombreDe(procesoId)}», trasladada a «${nombreDe(destino)}» por el alcance de la actividad (${destino === PROCESO_CURSO ? "exclusiva del curso de la estudiante" : "institucional o de otros cursos"}).`);
      procesoId = destino;
    }
    // Apartados psicológicos (víctima y familiares): lo académico va en «Acompañamiento pedagógico».
    if ((procesoId === "proc-2" || procesoId === "proc-3") && esAcademico(descripcion)) {
      if (!permitidos.has(PROCESO_PEDAGOGICO)) {
        rechazar("Información académica: va en «Acompañamiento pedagógico», no en un apartado psicológico.");
        continue;
      }
      avisos.push(`Propuesta para «${nombreDe(procesoId)}», trasladada a «${nombreDe(PROCESO_PEDAGOGICO)}»: es información académica.`);
      procesoId = PROCESO_PEDAGOGICO;
    }
    if (procesoId === PROCESO_PREVENCION && fuentes.every((f) => f.alcance === "individual")) {
      rechazar("Registro individual del expediente: no es una acción preventiva a favor de la comunidad educativa.");
      continue;
    }
    // Acciones preventivas: solo lo vinculado a la prevención de la violencia sexual (título o descripción).
    const vinculo = procesoId === PROCESO_PREVENCION ? vinculoPrevencionViolenciaSexual(`${descripcion} ${fuentes.map((f) => f.fuente).join(" ")}`) : "si";
    if (vinculo === "no") {
      rechazar(AVISO_SIN_VINCULO_VS);
      continue;
    }
    if (vinculo === "dudoso") avisos.push(AVISO_VINCULO_DUDOSO);
    if (opts.incorporadas && fuentes.every((f) => opts.incorporadas!.has(f.ref)) && !(opts.procesos && opts.procesos.length === 1)) {
      rechazar("Sus fuentes ya están incorporadas al informe.");
      continue;
    }
    let tipoHecho = (["confirmado", "declaracion", "planificado", "pendiente"] as const).find((x) => x === p.tipo_hecho) as TipoHecho | undefined;
    if (tipoHecho === "planificado") {
      // Programada con fecha ya cumplida pero sin informe de ejecución: no se omite; queda por verificar.
      if (fuentes.every((f) => f.tipoHecho === "pendiente")) tipoHecho = "pendiente";
      else {
        rechazar("Actividad planificada: no se incorpora como ejecutada.");
        continue;
      }
    }
    if (tipoHecho !== "pendiente" && fuentes.every((f) => f.tipoHecho === "pendiente")) tipoHecho = "pendiente";
    const fechasFuentes = fuentes.map((f) => f.fecha.slice(0, 10)).sort();
    const fuenteEnPeriodo = fechasFuentes.some((f) => f >= opts.rango.desde && f <= opts.rango.hasta);
    if (!fuenteEnPeriodo) {
      rechazar("Ninguna de sus fuentes tiene fecha dentro del periodo.");
      continue;
    }
    // Fecha de inicio: la indicada si es válida; si no, la de la primera fuente del periodo.
    let inicioIso = aIso(txt(p.inicio, 20));
    if (inicioIso && inicioIso > opts.rango.hasta) {
      rechazar("Fecha de inicio posterior al periodo.");
      continue;
    }
    if (inicioIso && inicioIso < opts.rango.desde) avisos.push("Proceso iniciado antes del periodo, con actuación documentada en el bimestre.");
    if (!inicioIso) inicioIso = fechasFuentes.find((f) => f >= opts.rango.desde) || null;
    // Sin autorización del representante, el DECE no registra atención psicosocial brindada
    // (salvo contención en crisis); sí lo que refieren la estudiante o la familia.
    if (
      opts.sinAutorizacionDesde &&
      (procesoId === "proc-2" || procesoId === "proc-3") &&
      (inicioIso || fechasFuentes[fechasFuentes.length - 1]) >= opts.sinAutorizacionDesde &&
      esAtencionPsicosocialDirecta(descripcion, txt(p.ejecutor, 200))
    ) {
      rechazar(`El representante no autorizó la atención psicosocial (${aDmy(opts.sinAutorizacionDesde)}): no se registra como brindada por el DECE, salvo en situación de riesgo o de crisis.`);
      continue;
    }
    let fin = txt(p.fin, 20);
    if (/^en proceso$/i.test(fin)) fin = "En proceso";
    else {
      const finIso = aIso(fin);
      fin = finIso && (!inicioIso || finIso >= inicioIso) && finIso <= opts.rango.hasta ? aDmy(finIso) : "";
    }
    // Beneficiarios: solo cantidades que constan en la fuente.
    const textoFuentes = fuentes.map((f) => `${f.fuente} ${f.texto}`).join(" ");
    const cantidades = cantidadesEnTexto(textoFuentes);
    // Una actividad agrupada por temática (varios cursos) suma los participantes de sus fuentes.
    const suma = (k: CategoriaBeneficiario) => fuentes.reduce((t, f) => t + (f.beneficiarios?.[k] || 0), 0);
    const beneficiarios: Beneficiarios = {};
    if (p.beneficiarios && typeof p.beneficiarios === "object") {
      for (const k of Object.keys(CATEGORIAS_BENEFICIARIOS) as CategoriaBeneficiario[]) {
        const n = Number((p.beneficiarios as Record<string, unknown>)[k]);
        if (!Number.isFinite(n) || n <= 0) continue;
        const desdeFuente = fuentes.some((f) => f.beneficiarios?.[k] === n) || (fuentes.length > 1 && suma(k) === Math.round(n));
        if (k === "estudiantes" && Math.round(n) === 1 && PROCESOS_VICTIMA.includes(procesoId)) continue; // se fija abajo (la víctima)
        if (desdeFuente || cantidades[k]?.has(Math.round(n))) beneficiarios[k] = Math.round(n);
        else avisos.push(`Cantidad de ${k} (${n}) sin respaldo en la fuente: no se incorporó.`);
      }
    }
    const estadoTxt = txt(p.estado, 40);
    let estado: EstadoIntervencion = estadoTxt in ESTADOS_INTERVENCION ? (estadoTxt as EstadoIntervencion) : "PENDIENTE_VERIFICACION";
    if (fin === "En proceso") estado = "EN_PROCESO";
    // Médico: si declara que no recibe o no requiere atención, es servicio no recibido («NO APLICA» en personas).
    const sinAtencionMedica = (procesoId === "proc-5" || procesoId === "proc-6") && SIN_ATENCION.test(descripcion);
    if (sinAtencionMedica) estado = "SERVICIO_NO_RECIBIDO";
    // Apartados de la víctima: la persona acompañada es la estudiante (1), salvo servicio no recibido.
    if (PROCESOS_VICTIMA.includes(procesoId) && fuentes.every((f) => !colectiva(f))) {
      if (estado === "SERVICIO_NO_RECIBIDO" || estado === "NO_APLICA") delete beneficiarios.estudiantes;
      else {
        // Solo la víctima: nada de «1 otra persona» por quien refiere el dato.
        for (const k of Object.keys(beneficiarios) as CategoriaBeneficiario[]) delete beneficiarios[k];
        beneficiarios.estudiantes = 1;
      }
    }
    // Declaración de que no hay acompañamiento: se fecha el día en que se refirió (inicio = fin).
    if ((estado === "SERVICIO_NO_RECIBIDO" || estado === "NO_APLICA") && inicioIso) fin = aDmy(inicioIso);
    if (tipoHecho === "pendiente") {
      if (estado !== "EN_PROCESO") estado = "PENDIENTE_VERIFICACION";
      avisos.push("No consta informe o constancia de ejecución: verifique que se realizó antes de mantenerla en el informe.");
    }

    const intervencion = intervencionVacia({
      inicio: inicioIso ? aDmy(inicioIso) : "",
      fin,
      estado,
      ejecutor: procesoId === "proc-1" ? instanciaLegal(txt(p.ejecutor, 300)) : txt(p.ejecutor, 300).split("\n")[0].trim(),
      actores: txt(p.actores, 300),
      descripcion,
      resultado: txt(p.resultado, 800),
      beneficiarios,
      tipoHecho: tipoHecho || "confirmado",
      fuentes: fuentes.map((f) => ({ ref: f.ref, modulo: f.fuente, fecha: f.fecha.slice(0, 10), enlace: f.enlace, alcance: f.alcance })),
      origen: opts.origen || "ia",
      revisada: false,
      justificacion: txt(p.justificacion, 300) || undefined,
    });
    if (sinAtencionMedica) intervencion.personasNoAplica = true;
    const clave = claveDuplicado(procesoId, intervencion);
    if (vistas.has(clave)) {
      rechazar("Duplicada: ya existe una intervención con las mismas fuentes en este apartado.");
      continue;
    }
    vistas.add(clave);
    aceptadas.push({ procesoId, intervencion, avisos });
  }
  completarTematicasDelCurso(aceptadas, opts.candidatos, opts.rango);
  aceptadas.sort((a, b) => (aIso(a.intervencion.inicio) || "").localeCompare(aIso(b.intervencion.inicio) || ""));
  return { aceptadas, rechazadas };
}

/** Intervención SIN IA a partir de una fuente (para «Incorporar» desde el panel de evidencias). */
export function intervencionDesdeFuente(c: FuenteCandidata, procesoId: string): PropuestaValidada {
  const fecha = c.fecha.slice(0, 10);
  return {
    procesoId,
    avisos: [],
    intervencion: intervencionVacia({
      inicio: aDmy(fecha),
      fin: aDmy(fecha),
      estado: "PENDIENTE_VERIFICACION",
      ejecutor: c.tabla && ["activities", "activity_reports", "eneis_fichas", "eneis_actas"].includes(c.tabla) ? "DECE" : "",
      descripcion: `${c.fuente}. ${c.texto}`.replace(/\s+/g, " ").trim(),
      beneficiarios: c.beneficiarios || {},
      fuentes: [{ ref: c.ref, modulo: c.fuente, fecha, enlace: c.enlace, alcance: c.alcance }],
      origen: "automatica",
      tipoHecho: "confirmado",
    }),
  };
}

/**
 * Fecha de un dictado: día y mes dichos, año opcional. Si falta el año se deduce del periodo solo si
 * ese mes pertenece al bimestre; si no, se pide confirmación. Devuelve también si cae fuera del periodo.
 */
export function fechaDeDictado(dia: number, mes: number, anio: number | null, rango: { desde: string; hasta: string }): { iso: string | null; aviso?: string; fueraDePeriodo: boolean } {
  if (!(dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12)) return { iso: null, aviso: "Fecha no reconocida en el dictado: complétela.", fueraDePeriodo: false };
  const dd = String(dia).padStart(2, "0");
  const mm = String(mes).padStart(2, "0");
  let y = anio;
  let aviso: string | undefined;
  if (!y) {
    const candidatos = [Number(rango.desde.slice(0, 4)), Number(rango.hasta.slice(0, 4))].filter((v, i, a) => a.indexOf(v) === i);
    const enPeriodo = candidatos.filter((a) => `${a}-${mm}-${dd}` >= rango.desde && `${a}-${mm}-${dd}` <= rango.hasta);
    if (enPeriodo.length === 1) {
      y = enPeriodo[0];
      aviso = `Año no dictado: se asumió ${y} por el periodo del informe. Confírmelo.`;
    } else return { iso: null, aviso: `No se dictó el año de la fecha ${dd}/${mm} y no pertenece al periodo: confírmela.`, fueraDePeriodo: true };
  }
  const iso = aIso(`${y}-${mm}-${dd}`);
  if (!iso) return { iso: null, aviso: "Fecha inexistente en el dictado.", fueraDePeriodo: false };
  const fuera = iso < rango.desde || iso > rango.hasta;
  return { iso, aviso: fuera ? `La fecha ${aDmy(iso)} está fuera del periodo del informe: no se incorpora automáticamente.` : aviso, fueraDePeriodo: fuera };
}

/**
 * Aviso al guardar el informe con propuestas (IA o dictado) todavía sin incorporar. Esas
 * propuestas solo se ven en la vista previa: no forman parte de la matriz que se guarda, así que
 * guardar en ese momento las perdería sin avisar. Null si no hay ninguna pendiente.
 */
export function avisoPropuestasSinIncorporar(propuestas: { elegida: boolean; fueraDePeriodo?: boolean }[]): string | null {
  const pendientes = propuestas.filter((p) => p.elegida && !p.fueraDePeriodo).length;
  if (propuestas.length === 0) return null;
  if (pendientes === 0)
    return "Quedan propuestas sin revisar en la vista previa. Pulse «Descartar todas» o elija las que quiera incorporar antes de guardar.";
  return `Hay ${pendientes} propuesta(s) de la IA sin incorporar: todavía no forman parte del informe. Pulse «Incorporar seleccionadas» (o «Descartar todas») y luego guarde; si guarda ahora, esos apartados quedarían en blanco.`;
}

/** Título de una actividad sin el prefijo del módulo («Actividad institucional: X» → «x»). */
const tituloActividad = (fuente: string) =>
  fuente
    .replace(/^[^:]*:\s*/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * «Acciones preventivas» agrupa por temática con el total de todos los cursos: si la IA dejó fuera
 * la actividad del curso de la estudiante con el mismo título, se añade a la intervención, se
 * suman sus participantes y se amplían las fechas.
 */
export function completarTematicasDelCurso(aceptadas: PropuestaValidada[], candidatos: FuenteCandidata[], rango: { desde: string; hasta: string }) {
  for (const a of aceptadas) {
    if (a.procesoId !== PROCESO_PREVENCION) continue;
    const i = a.intervencion;
    const refs = new Set(i.fuentes.map((f) => f.ref));
    const actuales = candidatos.filter((c) => refs.has(c.ref));
    const titulos = new Set(actuales.map((c) => tituloActividad(c.fuente)).filter(Boolean));
    const extra = candidatos.filter(
      (c) => c.alcance === "curso" && !refs.has(c.ref) && titulos.has(tituloActividad(c.fuente)) && c.fecha.slice(0, 10) >= rango.desde && c.fecha.slice(0, 10) <= rango.hasta
    );
    if (extra.length === 0) continue;
    for (const k of Object.keys(CATEGORIAS_BENEFICIARIOS) as CategoriaBeneficiario[]) {
      const antes = actuales.reduce((t, f) => t + (f.beneficiarios?.[k] || 0), 0);
      if (antes > 0 && i.beneficiarios[k] === antes && actuales.every((f) => (f.beneficiarios?.[k] || 0) > 0))
        i.beneficiarios[k] = antes + extra.reduce((t, f) => t + (f.beneficiarios?.[k] || 0), 0);
    }
    i.fuentes.push(...extra.map((f) => ({ ref: f.ref, modulo: f.fuente, fecha: f.fecha.slice(0, 10), enlace: f.enlace, alcance: f.alcance })));
    const fechas = i.fuentes.map((f) => f.fecha).filter((f) => f >= rango.desde && f <= rango.hasta).sort();
    const ini = aIso(i.inicio);
    if (fechas.length && (!ini || fechas[0] < ini)) i.inicio = aDmy(fechas[0]);
    const fin = aIso(i.fin);
    if (fin && fechas.length && fechas[fechas.length - 1] > fin) i.fin = aDmy(fechas[fechas.length - 1]);
    a.avisos.push("Se sumó la actividad del curso de la estudiante con la misma temática (también consta en «Apoyo psicológico a la comunidad educativa»).");
  }
}

const PROCESO_PEDAGOGICO = "proc-7";
const ACADEMICO = /\b(tareas?|deberes|calificaci[oó]n(es)?|notas|rendimiento|acad[eé]mic[oa]s?|adaptaci[oó]n(es)? curricular(es)?|asignaturas?|aprendizajes?|pedag[oó]gic[oa]s?|refuerzo|asistencia a clases|aula|evaluaciones?|ex[aá]men(es)?)\b/i;
const PSICOLOGICO = /\b(psic[oó]log|psicoterap|terapia|emocional|salud mental|contenci[oó]n|ansiedad|[aá]nimo|duelo|autoestima|psiqui[aá]tr|tratamiento)/i;
/** Descripción con contenido académico y sin contenido psicológico. */
export function esAcademico(descripcion: string): boolean {
  return ACADEMICO.test(descripcion) && !PSICOLOGICO.test(descripcion);
}

/** Resultado de refinar una fila: el texto propuesto, o el motivo por el que se conserva el original. */
export type Refinado = { id: string; original: string; propuesta: string | null; motivo?: string };

/**
 * Lee la respuesta de «Refinar con IA» y la valida contra el texto original: no se aceptan
 * números (cantidades, fechas) que no estuvieran, ni que desaparezca una negación, ni textos vacíos
 * o desmedidos. Lo que no pasa conserva el original.
 */
export function leerRefinado(texto: string, originales: { id: string; descripcion: string; ejecutor?: string }[]): Refinado[] {
  let filas: { id?: unknown; descripcion?: unknown }[] = [];
  try {
    const m = /\{[\s\S]*\}/.exec(texto || "");
    const data = m ? (JSON.parse(m[0]) as { filas?: unknown }) : null;
    if (data && Array.isArray(data.filas)) filas = data.filas as typeof filas;
  } catch {
    filas = [];
  }
  const numeros = (t: string) => new Set(t.match(/\d+/g) || []);
  const niega = (t: string) => /\b(no|ni|nunca|sin)\b/i.test(t);
  return originales.map((o) => {
    const f = filas.find((x) => String(x.id) === o.id);
    const p = typeof f?.descripcion === "string" ? f.descripcion.trim().replace(/^[-•*]\s*/, "") : "";
    const fuera = (motivo: string): Refinado => ({ id: o.id, original: o.descripcion, propuesta: null, motivo });
    if (!p) return fuera("La IA no devolvió esta fila.");
    const enOriginal = numeros(`${o.descripcion} ${o.ejecutor || ""}`);
    if (Array.from(numeros(p)).some((n) => !enOriginal.has(n))) return fuera("La propuesta añadía cifras o fechas que no estaban en el texto.");
    if (niega(o.descripcion) && !niega(p)) return fuera("La propuesta cambiaba el sentido (desaparecía una negación).");
    if (p.length > Math.max(o.descripcion.length * 1.6, o.descripcion.length + 120)) return fuera("La propuesta añadía contenido.");
    if (p === o.descripcion.trim()) return { id: o.id, original: o.descripcion, propuesta: null, motivo: "Ya estaba bien redactada." };
    return { id: o.id, original: o.descripcion, propuesta: p };
  });
}

// ---------------------------------------------------------------------------------------------
// Pureza de los apartados (reglas fijas, aunque la IA se equivoque). Según las correcciones del
// profesional: cada apartado lleva SOLO lo suyo, nada de fechas dentro del texto y nada que relate
// hechos de fuera del periodo.
// ---------------------------------------------------------------------------------------------

const FECHA_EN_TEXTO = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g;

/** Fechas dd/mm/aaaa que aparecen en un texto, en ISO (las imposibles se ignoran). */
export function fechasEnTexto(t: string): string[] {
  const out: string[] = [];
  for (const m of Array.from((t || "").matchAll(FECHA_EN_TEXTO))) {
    let a = Number(m[3]);
    if (a < 100) a += 2000;
    const iso = aIso(`${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}/${a}`);
    if (iso) out.push(iso);
  }
  return out;
}

/** Quita las fechas del texto (van en las columnas de fecha), cuidando la puntuación. */
export function quitarFechasDelTexto(t: string): string {
  const F = String.raw`\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})`;
  let s = t;
  s = s.replace(new RegExp(String.raw`\s*\(\s*(?:el\s+|del\s+)?${F}\s*\)`, "gi"), "");
  s = s.replace(new RegExp(String.raw`^\s*(?:con fecha|en fecha|de fecha|el|fecha)?\s*${F}\s*[,.:;-]?\s*`, "i"), "");
  s = s.replace(new RegExp(String.raw`,?\s*(?:en (?:el )?(?:seguimiento|entrevista|atención|reunión) )?(?:con fecha|en fecha|de fecha|del|el)\s+${F}\s*,?`, "gi"), " ");
  s = s.replace(new RegExp(String.raw`\s*${F}\s*`, "g"), " ");
  s = s.replace(/\s+([,.;:])/g, "$1").replace(/,\s*,/g, ",").replace(/\s{2,}/g, " ").replace(/^[,;:\s]+/, "").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

const ACTOR_PEDAGOGICO = /\b(juntas? de curso|personal docente|docentes?|tutor(?:a|es)?|vicerrector(?:a|ado)?|inspecci[oó]n|inspector(?:a)?|DAI)\b/i;
const ACADEMICO_CLAUSULA = /\b(notas?|calificaci[oó]n(es)?|promedios?|rendimiento|acad[eé]mic[oa]s?|asignaturas?|materias?|tareas?|deberes|ex[aá]men(es)?|evaluaciones?|aprendizajes?|sobresalientes?|supletorio|refuerzo|asistencia a clases|desempeño escolar|superiores? a \d+|inferiores? a \d+)\b/i;
const VERBO_REFERIR =
  /^(.*?\b(?:refiere|refieren|refirió|manifiesta|manifiestan|manifestó|indica|indican|indicó|menciona|mencionan|mencionó|informa|informan|informó|señala|señalan|señaló|comenta|comentan|comentó|expresa|expresan|expresó)(?:\s+al\s+DECE)?\s+que)\s+(.+)$/i;

const unirLista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/**
 * Separa una descripción de un apartado psicológico o médico en lo que es de ese apartado y lo que
 * es pedagógico (notas, rendimiento, lo que refieren docentes o la junta de curso). Una frase mixta
 * («refiere que tiene notas superiores a 7 y percibe la institución como un lugar seguro») se parte
 * por cláusulas conservando el sujeto. No inventa texto: solo reparte el que hay.
 */
export function separarPorApartado(procesoId: string, descripcion: string): { procesoId: string; descripcion: string; docente: boolean }[] {
  if (!["proc-2", "proc-3", "proc-5", "proc-6"].includes(procesoId)) return [{ procesoId, descripcion, docente: false }];
  const propio: string[] = [];
  const pedagogico: string[] = [];
  let docente = false;
  const frases = descripcion.split(/(?<=[.;])\s+/).map((f) => f.trim()).filter(Boolean);
  for (const frase of frases) {
    if (ACTOR_PEDAGOGICO.test(frase.slice(0, 90)) || /juntas? de curso/i.test(frase)) {
      pedagogico.push(frase);
      docente = true;
      continue;
    }
    if (!ACADEMICO_CLAUSULA.test(frase)) {
      propio.push(frase);
      continue;
    }
    const m = VERBO_REFERIR.exec(frase.replace(/[.;]\s*$/, ""));
    if (m) {
      const clausulas = m[2].split(/,\s*|\s+y\s+(?=\S)/).map((c) => c.trim()).filter(Boolean);
      const acad = clausulas.filter((c) => ACADEMICO_CLAUSULA.test(c));
      const resto = clausulas.filter((c) => !ACADEMICO_CLAUSULA.test(c));
      if (resto.length) propio.push(`${m[1]} ${unirLista(resto)}.`);
      if (acad.length) pedagogico.push(`${m[1]} ${unirLista(acad)}.`);
      continue;
    }
    (PSICOLOGICO.test(frase) ? propio : pedagogico).push(frase);
  }
  const out: { procesoId: string; descripcion: string; docente: boolean }[] = [];
  if (propio.length) out.push({ procesoId, descripcion: propio.join(" "), docente: false });
  if (pedagogico.length) out.push({ procesoId: PROCESO_PEDAGOGICO, descripcion: pedagogico.join(" "), docente });
  return out.length ? out : [{ procesoId, descripcion, docente: false }];
}

/** «Instancia» del acompañamiento legal: solo el nombre, sin relato. */
export function instanciaLegal(ejecutor: string): string {
  const e = (ejecutor || "").split(/\n|[:;.(]| - /)[0].trim();
  if (/fiscal/i.test(e)) return "Fiscalía";
  if (/junta\s+cantonal/i.test(e)) return "Junta Cantonal de Protección de Derechos";
  if (/junta\s+distrital/i.test(e)) return "Junta Distrital de Resolución de Conflictos";
  return e.slice(0, 80);
}

/** Actividad grupal (conversatorio, taller…): no es apoyo psicológico individual a la familia. */
export const GRUPAL_CON_FAMILIAS = /\b(conversatorios?|talleres?|charlas?|capacitaci[oó]n(es)?|socializaci[oó]n|escuela para padres|educando en familia|minuto c[ií]vico)\b/i;

/** «No recibe / no requiere / no mantiene atención médica…». */
export const SIN_ATENCION = /\bno\s+(?:recibe|reciben|mantiene|mantienen|requiere|requieren|asiste|asisten|cuenta|cuentan|tiene|tienen|ha recibido|han recibido|necesita|necesitan)\b/i;
