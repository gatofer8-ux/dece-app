"use client";

/**
 * Matriz del Seguimiento al Plan de Acompañamiento Institucional (informe bimensual, casos VS):
 * 8 apartados desplegables, cada uno con VARIAS intervenciones (fechas, ejecutor, beneficiarios por
 * categoría, estado, fuentes). Las propuestas de la IA y del dictado se previsualizan y solo se
 * incorporan si el profesional las acepta; nunca se sobrescriben cambios manuales.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import VoiceDictationButton from "@/components/VoiceDictationButton";
import AIAssistButton from "@/components/AIAssistButton";
import {
  PROCESOS_BIMENSUALES,
  PROCESO_PREVENCION,
  DIRECTRICES_LLENADO,
  ESTADOS_INTERVENCION,
  CATEGORIAS_BENEFICIARIOS,
  SIN_REGISTROS,
  aIso,
  aDmy,
  claveDuplicado,
  fuentesIncorporadas,
  intervencionVacia,
  INSTANCIAS_LEGALES_HABITUALES,
  leerDatosBimensuales,
  nuevoId,
  serializarDatosBimensuales,
  textoBeneficiarios,
  filasDeProceso,
  validarIntervencion,
  PROCESO_CURSO,
  AVISO_NO_EXCLUSIVA,
  type CategoriaBeneficiario,
  type DatosBimensuales,
  type EstadoIntervencion,
  type IntervencionBimensual,
} from "@/lib/bimonthlyModel";
import { intervencionDesdeFuente, avisoPropuestasSinIncorporar, type PropuestaValidada, type Rechazo } from "@/lib/bimonthlyProposals";
import { REGLAS_REDACCION_BIMENSUAL } from "@/lib/bimonthlyReport";
import FormatoEditable from "./FormatoEditable";
import { corregirGeneroEstudiante } from "@/lib/generoEstudiante";
import { preventivasDelPeriodo, analizarBimestre, proponerIntervenciones, fechasDelAcompanamientoLegal, dictadoAIntervenciones, leerDocumentosPendientes, type AnalisisVista, type CandidatoVista, type PeriodoElegido } from "../bimensual-actions";

type Propuesta = PropuestaValidada & { fueraDePeriodo?: boolean; elegida: boolean };

const ORIGEN: Record<string, string> = { manual: "Manual", automatica: "Desde fuente", ia: "IA", dictado: "Dictado", anterior: "Versión anterior" };
const nombreProceso = (id: string) => PROCESOS_BIMENSUALES.find((p) => p.id === id)?.nombre || id;

export default function MatrizIntervenciones({
  caseId,
  storageKey,
  reportId,
  inicial,
  periodo,
  leerPeriodo,
  genero = null,
}: {
  caseId: string;
  /** Clave del borrador local (por expediente e informe). */
  storageKey: string;
  /** Informe que se edita (se excluye al buscar las acciones preventivas del periodo). */
  reportId?: string;
  inicial: string | null | undefined;
  /** Cambia cuando el profesional cambia el periodo o el año lectivo. */
  periodo: string;
  leerPeriodo: () => PeriodoElegido;
  /** Género de la ficha: los textos fijos dicen «el estudiante» o «la estudiante». */
  genero?: "F" | "M" | null;
}) {
  const g = (t: string) => corregirGeneroEstudiante(t, genero);
  const [datos, setDatos] = useState<DatosBimensuales>(() => leerDatosBimensuales(inicial || "[]"));
  const [analisis, setAnalisis] = useState<AnalisisVista | null>(null);
  const [cargando, setCargando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [propuestas, setPropuestas] = useState<Propuesta[]>([]);
  const [rechazos, setRechazos] = useState<Rechazo[]>([]);
  const [reemplazarApartado, setReemplazarApartado] = useState<string | null>(null);
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set(PROCESOS_BIMENSUALES.map((p) => p.id)));
  const [fuentesAbiertas, setFuentesAbiertas] = useState<string | null>(null);
  const [verOmitidas, setVerOmitidas] = useState(false);
  const [cronologica, setCronologica] = useState(false);
  // Por defecto, la matriz se ve con la forma del formato oficial; al pulsar una fila se edita su apartado.
  const [vistaFormato, setVistaFormato] = useState(true);
  const editarApartado = (procesoId: string) => {
    setVistaFormato(false);
    setCronologica(false);
    setAbiertos((s) => new Set(s).add(procesoId));
    setTimeout(() => document.getElementById(`apartado-${procesoId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const [dictados, setDictados] = useState<Record<string, string>>({});
  const [instrucciones, setInstrucciones] = useState<Record<string, string>>({});
  const [borradorPrevio, setBorradorPrevio] = useState<string | null>(null);
  const historial = useRef<DatosBimensuales[]>([]);

  const cambiar = useCallback((fn: (d: DatosBimensuales) => DatosBimensuales) => {
    setDatos((d) => {
      historial.current = [...historial.current.slice(-19), d];
      return fn(d);
    });
  }, []);
  const deshacer = () => {
    const prev = historial.current.pop();
    if (prev) setDatos(prev);
  };

  // Borrador local: se ofrece recuperarlo si difiere de lo guardado; se escribe solo cuando el
  // profesional cambia algo (nunca se pisa un borrador con la matriz recién abierta).
  const inicialSerializado = useRef(serializarDatosBimensuales(datos));
  const marcoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      const b = localStorage.getItem(storageKey);
      if (b && b !== inicialSerializado.current) setBorradorPrevio(b);
    } catch {}
  }, [storageKey]);
  useEffect(() => {
    if (borradorPrevio !== null) return;
    const actual = serializarDatosBimensuales(datos);
    if (actual === inicialSerializado.current) return;
    try {
      localStorage.setItem(storageKey, actual);
    } catch {}
  }, [datos, storageKey, borradorPrevio]);
  // Al guardar: si quedan propuestas sin incorporar, no se envía (se perderían y los apartados se
  // guardarían en blanco); si no, se elimina el borrador local.
  const propuestasRef = useRef<Propuesta[]>([]);
  propuestasRef.current = propuestas;
  const vistaPreviaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = marcoRef.current?.closest("form");
    if (!form) return;
    const alEnviar = (e: Event) => {
      const aviso = avisoPropuestasSinIncorporar(propuestasRef.current);
      if (aviso) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        setError(aviso);
        vistaPreviaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      try {
        localStorage.removeItem(storageKey);
      } catch {}
    };
    form.addEventListener("submit", alEnviar);
    return () => form.removeEventListener("submit", alEnviar);
  }, [storageKey]);

  const rango = analisis?.rango || null;
  const incorporadas = useMemo(() => fuentesIncorporadas(datos), [datos]);
  const excluidas = useMemo(() => new Set(datos.excluidas), [datos.excluidas]);

  // Al cambiar el periodo: se descarta el análisis y las propuestas anteriores y se recuperan las
  // fuentes del nuevo periodo. Las intervenciones ya escritas se conservan (se avisan si quedan fuera).
  const analizar = useCallback(async () => {
    setCargando("Recuperando la documentación del periodo…");
    setError(null);
    setPropuestas([]);
    setRechazos([]);
    try {
      const a = await analizarBimestre(caseId, leerPeriodo());
      setAnalisis(a);
      if (a.error) setError(a.error);
    } catch {
      setError("No se pudo recuperar la documentación del periodo.");
    } finally {
      setCargando(null);
    }
  }, [caseId, leerPeriodo]);
  useEffect(() => {
    void analizar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo]);

  // «Acciones preventivas» son institucionales: si el apartado está vacío, se traen las ya
  // registradas en otro informe bimensual del mismo periodo y año lectivo (editables y quitables).
  const [avisoPreventivas, setAvisoPreventivas] = useState<{ texto: string; ids: string[] } | null>(null);
  const datosRef = useRef(datos);
  datosRef.current = datos;
  useEffect(() => {
    let vigente = true;
    const vacio = () => !datosRef.current.procesos.find((p) => p.id === PROCESO_PREVENCION)?.intervenciones.length;
    if (!vacio()) return;
    const elegido = leerPeriodo();
    preventivasDelPeriodo(caseId, elegido, reportId)
      .then(({ intervenciones }) => {
        if (!vigente || intervenciones.length === 0 || !vacio()) return;
        cambiar((d) => ({ ...d, procesos: d.procesos.map((p) => (p.id === PROCESO_PREVENCION ? { ...p, intervenciones, estado: undefined } : p)) }));
        setAvisoPreventivas({
          ids: intervenciones.map((i) => i.id),
          texto: `Se cargaron ${intervenciones.length} acción(es) preventiva(s) registradas en otro informe bimensual de ${elegido.meses} (${elegido.anioLectivo}). Revíselas: puede editarlas o quitarlas.`,
        });
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo]);

  const leerPendientes = async () => {
    setCargando("Leyendo documentos escaneados e imágenes (OCR en el servidor). Puede tardar varios minutos…");
    setError(null);
    try {
      const r = await leerDocumentosPendientes(caseId, leerPeriodo());
      if (r.error) setError(r.error);
      else
        setInfo(
          `Documentos leídos: ${r.leidos}. Sin texto reconocible: ${r.sinTexto}.` + (r.pendientes ? ` Quedan ${r.pendientes} por leer: vuelva a pulsar el botón.` : "")
        );
    } catch {
      setError("No se pudieron leer los documentos pendientes.");
    } finally {
      setCargando(null);
    }
    await analizar();
  };

  const existentes = () => {
    const s: string[] = [];
    for (const p of datos.procesos) for (const i of p.intervenciones) s.push(claveDuplicado(p.id, i));
    return s;
  };

  /** Aviso con los apartados que siguen sin registros después de generar (no se inventa su contenido). */
  const sinRegistrosTras = (propuestos: string[], procesoId?: string) => {
    const vacios = datos.procesos.filter(
      (p) => (!procesoId || p.id === procesoId) && p.intervenciones.length === 0 && !p.estado && !propuestos.includes(p.id)
    );
    if (vacios.length === 0) return "";
    return ` Sin registros en el periodo: ${vacios.map((p) => `«${p.nombre}»`).join(", ")}. La IA no inventa su contenido: registre la actuación o, en el apartado, marque «No aplica» o «Servicio no recibido» con el motivo (por ejemplo, lo que refiere el representante legal). Si lo deja así, en el informe saldrá «[COMPLETAR]».`;
  };

  const generar = async (procesoId?: string) => {
    setCargando(procesoId ? `Analizando «${nombreProceso(procesoId)}»…` : "Analizando la documentación del periodo con IA…");
    setError(null);
    setInfo(null);
    try {
      const r = await proponerIntervenciones(caseId, leerPeriodo(), {
        procesos: procesoId ? [procesoId] : undefined,
        incorporadas: Array.from(incorporadas),
        existentes: procesoId ? [] : existentes(),
        excluidas: datos.excluidas,
        instruccion: procesoId ? instrucciones[procesoId] : instrucciones.general,
      });
      if (r.error) setError(r.error);
      setPropuestas(r.aceptadas.map((p) => ({ ...p, elegida: true })));
      setRechazos(r.rechazadas);
      setReemplazarApartado(procesoId || null);
      if (!r.error)
        setInfo(
          r.aceptadas.length > 0
            ? `${r.aceptadas.length} intervención(es) propuesta(s) a partir de ${r.fuentesAnalizadas} fuente(s) (${r.bloques} bloque(s)). Revíselas antes de incorporarlas.${sinRegistrosTras(r.aceptadas.map((x) => x.procesoId), procesoId)}`
            : (r.mensaje || SIN_REGISTROS) + sinRegistrosTras([], procesoId)
        );
    } catch {
      setError("La IA no respondió. El borrador se conserva; puede registrar las intervenciones manualmente.");
    } finally {
      setCargando(null);
    }
  };

  const incorporarPropuestas = () => {
    const elegidas = propuestas.filter((p) => p.elegida && !p.fueraDePeriodo);
    cambiar((d) => ({
      ...d,
      procesos: d.procesos.map((p) => {
        const nuevas = elegidas.filter((e) => e.procesoId === p.id).map((e) => e.intervencion);
        if (nuevas.length === 0) return p;
        // Regenerar un apartado: se reemplazan solo las intervenciones automáticas sin revisar.
        // Las declaraciones traídas del informe anterior se sustituyen por lo documentado en el bimestre.
        const previas = reemplazarApartado === p.id ? p.intervenciones.filter((i) => i.revisada || i.origen === "manual" || i.origen === "dictado") : p.intervenciones;
        const conservadas = previas.filter((i) => i.origen !== "anterior");
        return { ...p, intervenciones: [...conservadas, ...nuevas] };
      }),
    }));
    setInfo(`${elegidas.length} intervención(es) incorporada(s). Quedan como «pendiente de revisión» hasta que las marque como revisadas.`);
    setPropuestas([]);
    setRechazos([]);
  };

  const dictar = async (procesoId: string) => {
    const texto = dictados[procesoId] || "";
    setCargando("Estructurando el dictado…");
    setError(null);
    try {
      const r = await dictadoAIntervenciones(caseId, leerPeriodo(), texto);
      if (r.error) setError(r.error);
      setPropuestas(r.propuestas.map((p) => ({ ...p, elegida: !p.fueraDePeriodo })));
      setRechazos([]);
      setReemplazarApartado(null);
      if (!r.error) setInfo(r.propuestas.length ? "Revise las intervenciones obtenidas del dictado antes de incorporarlas." : "No se identificaron intervenciones en el dictado.");
    } finally {
      setCargando(null);
    }
  };

  const actualizar = (procesoId: string, id: string, campo: Partial<IntervencionBimensual>) =>
    cambiar((d) => ({
      ...d,
      procesos: d.procesos.map((p) => (p.id !== procesoId ? p : { ...p, intervenciones: p.intervenciones.map((i) => (i.id === id ? { ...i, ...campo } : i)) })),
    }));
  const agregar = (procesoId: string, i: IntervencionBimensual = intervencionVacia()) =>
    cambiar((d) => ({ ...d, procesos: d.procesos.map((p) => (p.id === procesoId ? { ...p, intervenciones: [...p.intervenciones, i] } : p)) }));
  /** Agrega las instancias legales habituales que falten, desde el inicio del año lectivo y «En proceso». */
  const agregarInstanciasHabituales = async () => {
    setError(null);
    const r = await fechasDelAcompanamientoLegal(caseId, leerPeriodo());
    if (r.error) {
      setError(r.error);
      return;
    }
    const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const legal = datos.procesos.find((p) => p.id === "proc-1");
    const ya = new Set((legal?.intervenciones || []).map((i) => norm(i.ejecutor)));
    const nuevas = INSTANCIAS_LEGALES_HABITUALES.filter((x) => !ya.has(norm(x))).map((ejecutor) =>
      intervencionVacia({ ejecutor, inicio: r.inicio || "", fin: r.fin, estado: "EN_PROCESO", beneficiarios: { estudiantes: 1 } })
    );
    if (nuevas.length === 0) {
      setInfo("Las instancias habituales ya constan en «Acompañamiento legal».");
      return;
    }
    cambiar((d) => ({ ...d, procesos: d.procesos.map((p) => (p.id === "proc-1" ? { ...p, intervenciones: [...p.intervenciones, ...nuevas] } : p)) }));
    setInfo(
      `Se agregaron ${nuevas.length} instancia(s) al «Acompañamiento legal»${r.inicio ? ` desde el ${r.inicio}` : ""}, «${r.fin}». Quite las que no acompañan este caso.${r.inicio ? "" : " No hay fecha de inicio del año lectivo registrada en Mi institución › Años lectivos: escríbala en cada instancia."}`
    );
  };
  const quitar = (procesoId: string, id: string) =>
    cambiar((d) => ({ ...d, procesos: d.procesos.map((p) => (p.id === procesoId ? { ...p, intervenciones: p.intervenciones.filter((i) => i.id !== id) } : p)) }));
  const mover = (procesoId: string, id: string, delta: number) =>
    cambiar((d) => ({
      ...d,
      procesos: d.procesos.map((p) => {
        if (p.id !== procesoId) return p;
        const arr = [...p.intervenciones];
        const k = arr.findIndex((i) => i.id === id);
        const j = k + delta;
        if (k < 0 || j < 0 || j >= arr.length) return p;
        [arr[k], arr[j]] = [arr[j], arr[k]];
        return { ...p, intervenciones: arr };
      }),
    }));
  const trasladar = (desde: string, id: string, hacia: string) =>
    cambiar((d) => {
      const i = d.procesos.find((p) => p.id === desde)?.intervenciones.find((x) => x.id === id);
      if (!i) return d;
      return {
        ...d,
        procesos: d.procesos.map((p) =>
          p.id === desde ? { ...p, intervenciones: p.intervenciones.filter((x) => x.id !== id) } : p.id === hacia ? { ...p, intervenciones: [...p.intervenciones, { ...i, revisada: false }] } : p
        ),
      };
    });
  const ordenarCronologicamente = (procesoId: string) =>
    cambiar((d) => ({
      ...d,
      procesos: d.procesos.map((p) =>
        p.id === procesoId ? { ...p, intervenciones: [...p.intervenciones].sort((a, b) => (aIso(a.inicio) || "9999").localeCompare(aIso(b.inicio) || "9999")) } : p
      ),
    }));
  const excluir = (ref: string, si: boolean) =>
    cambiar((d) => ({ ...d, excluidas: si ? Array.from(new Set([...d.excluidas, ref])) : d.excluidas.filter((x) => x !== ref) }));
  const incorporarFuente = (c: CandidatoVista, procesoId: string) => {
    const p = intervencionDesdeFuente({ ref: c.ref, fecha: c.fecha, fuente: c.fuente, texto: c.texto, enlace: c.enlace, tabla: c.ref.split(":")[0], beneficiarios: c.beneficiarios, alcance: c.alcance }, procesoId);
    agregar(procesoId, p.intervencion);
  };

  // Indicadores de cobertura (calculados, no estimados).
  const cobertura = useMemo(() => {
    const ints = datos.procesos.flatMap((p) => p.intervenciones.map((i) => ({ p: p.id, i })));
    const claves = ints.map(({ p, i }) => claveDuplicado(p, i));
    const duplicados = claves.length - new Set(claves).size;
    const candidatos = analisis?.candidatos || [];
    const omitidos = candidatos.filter((c) => !incorporadas.has(c.ref) && !excluidas.has(c.ref));
    const avisos = ints.reduce((n, { p, i }) => n + validarIntervencion(i, rango, p).length, 0);
    return {
      encontrados: candidatos.length,
      individuales: candidatos.filter((c) => c.alcance === "individual").length,
      delCurso: candidatos.filter((c) => c.alcance === "curso").length,
      preventivas: candidatos.filter((c) => c.alcance === "institucional").length,
      incorporadas: candidatos.filter((c) => incorporadas.has(c.ref)).length,
      omitidos,
      intervenciones: ints.length,
      pendientes: ints.filter(({ i }) => !i.revisada).length,
      duplicados,
      avisos,
      sinEvidencia: datos.procesos.filter((p) => p.intervenciones.length === 0 && !p.estado).length,
    };
  }, [datos, analisis, incorporadas, excluidas, rango]);

  const filasCronologicas = useMemo(
    () =>
      datos.procesos
        .flatMap((p) => p.intervenciones.map((i) => ({ p, i })))
        .sort((a, b) => (aIso(a.i.inicio) || "9999").localeCompare(aIso(b.i.inicio) || "9999")),
    [datos]
  );

  const candidatosDe = (procesoId: string) => {
    const lista = analisis?.candidatos || [];
    return [...lista.filter((c) => c.procesoSugerido === procesoId), ...lista.filter((c) => c.procesoSugerido !== procesoId)];
  };
  const dondeEsta = (ref: string) => datos.procesos.find((p) => p.intervenciones.some((i) => i.fuentes.some((f) => f.ref === ref)));

  return (
    <div className="space-y-3" ref={marcoRef}>
      <input type="hidden" name="processes_data" value={serializarDatosBimensuales(datos)} />

      {borradorPrevio && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs flex flex-wrap items-center gap-2">
          <span>Hay un borrador sin guardar de esta matriz en este dispositivo.</span>
          <button type="button" className="btn-secondary text-xs px-2 py-1" onClick={() => { setDatos(leerDatosBimensuales(borradorPrevio)); setBorradorPrevio(null); }}>
            Recuperar borrador
          </button>
          <button
            type="button"
            className="text-xs underline"
            onClick={() => {
              try {
                localStorage.removeItem(storageKey);
              } catch {}
              setBorradorPrevio(null);
            }}
          >
            Descartar
          </button>
        </div>
      )}

      {/* Acciones generales */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={analizar} disabled={!!cargando} className="btn-secondary text-xs px-2.5 py-1.5">
          🔎 Analizar expediente / actualizar información
        </button>
        <button type="button" onClick={() => generar()} disabled={!!cargando} className="text-xs rounded-lg px-3 py-1.5 font-medium border border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100 disabled:opacity-60">
          ✨ Generar seguimiento bimensual con IA
        </button>
        <button type="button" onClick={() => setVerOmitidas((v) => !v)} className="btn-secondary text-xs px-2.5 py-1.5">
          📋 Revisar documentación omitida ({cobertura.omitidos.length})
        </button>
        <button
          type="button"
          onClick={() => { setVistaFormato(true); setCronologica(false); }}
          className={`text-xs px-2.5 py-1.5 ${vistaFormato ? "btn-primary" : "btn-secondary"}`}
          title="Muestra la matriz tal como saldrá en el formato impreso"
        >
          📄 Vista del formato
        </button>
        <button
          type="button"
          onClick={() => { setVistaFormato(false); setCronologica(false); }}
          className={`text-xs px-2.5 py-1.5 ${!vistaFormato && !cronologica ? "btn-primary" : "btn-secondary"}`}
        >
          ✏️ Editar por apartados
        </button>
        <button
          type="button"
          onClick={() => { setVistaFormato(false); setCronologica(true); }}
          className={`text-xs px-2.5 py-1.5 ${!vistaFormato && cronologica ? "btn-primary" : "btn-secondary"}`}
        >
          🗓 Vista cronológica
        </button>
        <button type="button" onClick={deshacer} className="btn-secondary text-xs px-2.5 py-1.5" title="Deshace el último cambio de la matriz">
          ↶ Deshacer
        </button>
        <input
          value={instrucciones.general || ""}
          onChange={(e) => setInstrucciones((s) => ({ ...s, general: e.target.value }))}
          placeholder="Instrucción para la IA (opcional): p. ej. «Diferencia lo manifestado por la madre de lo realizado por el DECE»"
          className="input text-xs flex-1 min-w-[16rem]"
        />
      </div>
      {cargando && <p className="text-xs text-violet-700">{cargando}</p>}
      {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">{error}</p>}
      {avisoPreventivas && (
        <div className="flex items-start gap-2 text-xs text-sky-900 bg-sky-50 border border-sky-200 rounded px-2 py-1">
          <p className="flex-1">{avisoPreventivas.texto}</p>
          <button
            type="button"
            onClick={() => {
              const ids = new Set(avisoPreventivas.ids);
              cambiar((d) => ({ ...d, procesos: d.procesos.map((p) => (p.id === PROCESO_PREVENCION ? { ...p, intervenciones: p.intervenciones.filter((i) => !ids.has(i.id)) } : p)) }));
              setAvisoPreventivas(null);
            }}
            className="underline"
          >
            Quitarlas
          </button>
          <button type="button" onClick={() => setAvisoPreventivas(null)} className="underline" title="Cerrar el aviso">
            ✕
          </button>
        </div>
      )}
      {info && <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">{info}</p>}

      {/* Resumen de cobertura documental */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
        <div className="font-semibold text-slate-700 mb-1.5">
          Cobertura documental {rango ? `del ${aDmy(rango.desde)} al ${aDmy(rango.hasta)}` : ""}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-x-3 gap-y-1 tabular-nums">
          <span>Registros encontrados: <b>{cobertura.encontrados}</b></span>
          <span>Del expediente: <b>{cobertura.individuales}</b></span>
          <span>{g("Actividades del curso de la estudiante")}: <b>{cobertura.delCurso}</b></span>
          <span>Actividades institucionales: <b>{cobertura.preventivas}</b></span>
          <span>Fuentes incorporadas: <b>{cobertura.incorporadas}</b></span>
          <span className={cobertura.omitidos.length ? "text-amber-700" : ""}>Sin incorporar: <b>{cobertura.omitidos.length}</b></span>
          <span>Excluidas: <b>{datos.excluidas.length}</b></span>
          <span>Intervenciones: <b>{cobertura.intervenciones}</b></span>
          <span className={cobertura.pendientes ? "text-amber-700" : ""}>Pendientes de revisión: <b>{cobertura.pendientes}</b></span>
          <span className={cobertura.duplicados ? "text-red-700" : ""}>Duplicadas: <b>{cobertura.duplicados}</b></span>
          <span className={cobertura.avisos ? "text-amber-700" : ""}>Avisos de coherencia: <b>{cobertura.avisos}</b></span>
          <span>Fuera del periodo (descartados): <b>{analisis?.fueraDePeriodo ?? 0}</b></span>
          <span className={analisis?.fechasAmbiguas.length ? "text-amber-700" : ""}>Fechas por verificar: <b>{analisis?.fechasAmbiguas.length ?? 0}</b></span>
          <span>Planificadas (no ejecutadas): <b>{analisis?.planificadas.length ?? 0}</b></span>
          <span className={analisis?.noProcesados.length ? "text-red-700" : ""}>Documentos no procesados: <b>{analisis?.noProcesados.length ?? 0}</b></span>
          <span className={cobertura.sinEvidencia ? "text-amber-700" : ""}>Apartados sin evidencia: <b>{cobertura.sinEvidencia}</b></span>
        </div>
        {(analisis?.noProcesados.some((d) => d.ocrPendiente) ?? false) && (
          <button type="button" onClick={leerPendientes} disabled={!!cargando} className="mt-1.5 btn-secondary text-xs px-2.5 py-1">
            📄 Leer documentos pendientes ({analisis!.noProcesados.filter((d) => d.ocrPendiente).length})
          </button>
        )}
        {(analisis?.avisos.length || 0) > 0 && <p className="mt-1 text-red-700">⚠ {analisis!.avisos.join(" ")} La revisión no está completa.</p>}
        {(analisis?.noProcesados.length || analisis?.fechasAmbiguas.length || analisis?.planificadas.length) ? (
          <details className="mt-1.5">
            <summary className="cursor-pointer text-slate-600">Ver registros descartados o por revisar</summary>
            <ul className="mt-1 space-y-0.5">
              {[...(analisis?.noProcesados || []), ...(analisis?.fechasAmbiguas || []), ...(analisis?.planificadas || [])].map((d) => (
                <li key={d.ref + d.motivo}>
                  {d.fecha ? `${aDmy(d.fecha)} · ` : ""}
                  {d.enlace ? <a className="underline" href={d.enlace} target="_blank" rel="noreferrer">{d.fuente}</a> : d.fuente} — <i>{d.motivo}</i>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>

      {/* Documentación omitida: fuentes del periodo que no están en el informe */}
      {verOmitidas && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <b>Fuentes del periodo no incorporadas al informe</b>
            {cobertura.omitidos.length > 0 && (
              <button type="button" className="btn-secondary text-xs px-2 py-1" onClick={() => generar()} disabled={!!cargando}>
                Proponer con IA las que faltan
              </button>
            )}
          </div>
          {cobertura.omitidos.length === 0 && <p>No hay fuentes del periodo pendientes de incorporar.</p>}
          {cobertura.omitidos.map((c) => (
            <FilaFuente g={g} key={c.ref} c={c} estado="Disponible" procesoInicial={c.procesoSugerido || "proc-2"} onIncorporar={incorporarFuente} onExcluir={() => excluir(c.ref, true)} />
          ))}
        </div>
      )}

      {/* Vista previa de propuestas (IA o dictado): nada se incorpora sin aceptación */}
      {(propuestas.length > 0 || rechazos.length > 0) && (
        <div ref={vistaPreviaRef} className="rounded-lg border-2 border-violet-300 bg-violet-50/50 p-2.5 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>Propuestas para revisar ({propuestas.length})</b>
            <div className="flex gap-2">
              <button type="button" className="btn-primary text-xs px-2.5 py-1" onClick={incorporarPropuestas} disabled={!propuestas.some((p) => p.elegida && !p.fueraDePeriodo)}>
                Incorporar seleccionadas
              </button>
              <button type="button" className="btn-secondary text-xs px-2.5 py-1" onClick={() => { setPropuestas([]); setRechazos([]); }}>
                Descartar todas
              </button>
            </div>
          </div>
          {propuestas.length > 0 && (
            <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-amber-900">
              Estas propuestas todavía <b>no forman parte del informe</b>. Pulse «Incorporar seleccionadas» para pasarlas a los apartados antes de guardar.
            </p>
          )}
          {reemplazarApartado && (
            <p className="text-violet-800">Al incorporar, en «{nombreProceso(reemplazarApartado)}» se reemplazan solo las intervenciones automáticas no revisadas; las manuales, dictadas y revisadas se conservan.</p>
          )}
          {propuestas.map((p, k) => (
            <label key={p.intervencion.id} className={`block rounded border p-2 ${p.fueraDePeriodo ? "border-red-300 bg-red-50" : "border-violet-200 bg-white"}`}>
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={p.elegida}
                  disabled={p.fueraDePeriodo}
                  onChange={(e) => setPropuestas((arr) => arr.map((x, j) => (j === k ? { ...x, elegida: e.target.checked } : x)))}
                />
                <div className="flex-1 space-y-0.5">
                  <div className="font-semibold">
                    {nombreProceso(p.procesoId)} · {p.intervencion.inicio || "sin fecha"}
                    {p.intervencion.fin && p.intervencion.fin !== p.intervencion.inicio ? ` – ${p.intervencion.fin}` : ""} · {ESTADOS_INTERVENCION[p.intervencion.estado]}
                  </div>
                  {p.intervencion.ejecutor && <div>Ejecutor: {p.intervencion.ejecutor}{p.intervencion.actores ? ` · Actores: ${p.intervencion.actores}` : ""}</div>}
                  <div className="whitespace-pre-line">{p.intervencion.descripcion}</div>
                  {textoBeneficiarios(p.intervencion.beneficiarios) && <div>Beneficiarios: {textoBeneficiarios(p.intervencion.beneficiarios)}</div>}
                  {p.intervencion.justificacion && <div className="text-slate-500">Clasificación: {p.intervencion.justificacion}</div>}
                  {p.intervencion.fuentes.length > 0 && (
                    <div className="text-slate-500">
                      Fuentes:{" "}
                      {p.intervencion.fuentes.map((f) => (
                        <a key={f.ref} href={f.enlace} target="_blank" rel="noreferrer" className="underline mr-2">
                          {aDmy(f.fecha)} {f.modulo}
                        </a>
                      ))}
                    </div>
                  )}
                  {p.avisos.map((a) => (
                    <div key={a} className="text-amber-700">⚠ {a}</div>
                  ))}
                </div>
              </div>
            </label>
          ))}
          {rechazos.length > 0 && (
            <details>
              <summary className="cursor-pointer text-slate-600">{rechazos.length} propuesta(s) de la IA descartadas por la validación</summary>
              <ul className="mt-1 space-y-0.5">
                {rechazos.map((r, i) => (
                  <li key={i}>
                    <i>{r.motivo}</i> {r.descripcion && `— ${r.descripcion}`}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {vistaFormato ? (
        <FormatoEditable
          caseId={caseId}
          datos={datos}
          rango={rango}
          actualizar={actualizar}
          agregar={agregar}
          quitar={quitar}
          cambiar={cambiar}
          editarApartado={editarApartado}
          agregarInstanciasHabituales={agregarInstanciasHabituales}
        />
      ) : cronologica ? (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-left">
              <tr>
                <th className="p-1.5">Inicio</th>
                <th className="p-1.5">Fin</th>
                <th className="p-1.5">Apartado</th>
                <th className="p-1.5">Ejecutor / actuación</th>
                <th className="p-1.5">Beneficiarios</th>
                <th className="p-1.5">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filasCronologicas.map(({ p, i }) => (
                <tr key={i.id} className="border-t border-slate-100 align-top">
                  <td className="p-1.5 whitespace-nowrap">{i.inicio || "—"}</td>
                  <td className="p-1.5 whitespace-nowrap">{i.fin || "—"}</td>
                  <td className="p-1.5">{p.nombre}</td>
                  <td className="p-1.5">
                    {i.ejecutor && <b>{i.ejecutor}: </b>}
                    {i.descripcion}
                  </td>
                  <td className="p-1.5">{textoBeneficiarios(i.beneficiarios) || "—"}</td>
                  <td className="p-1.5">{ESTADOS_INTERVENCION[i.estado]}</td>
                </tr>
              ))}
              {filasCronologicas.length === 0 && (
                <tr>
                  <td className="p-2 text-slate-500" colSpan={6}>
                    {SIN_REGISTROS}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        datos.procesos.map((p) => {
          const abierto = abiertos.has(p.id);
          const pendientes = p.intervenciones.filter((i) => !i.revisada).length;
          const def = PROCESOS_BIMENSUALES.find((d) => d.id === p.id);
          return (
            <section key={p.id} id={`apartado-${p.id}`} className="rounded-lg border border-slate-200 bg-white scroll-mt-4">
              <header className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-50 rounded-t-lg">
                <button
                  type="button"
                  className="text-left flex-1 min-w-[12rem] font-semibold text-xs text-slate-800"
                  onClick={() => setAbiertos((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })}
                  aria-expanded={abierto}
                >
                  {abierto ? "▾" : "▸"} {p.nombre}{" "}
                  <span className="ml-1 rounded-full bg-slate-200 px-1.5 text-[10px] tabular-nums">{p.intervenciones.length}</span>
                  {pendientes > 0 && <span className="ml-1 rounded-full bg-amber-100 text-amber-800 px-1.5 text-[10px]">{pendientes} por revisar</span>}
                  {p.intervenciones.length === 0 && !p.estado && <span className="ml-1 rounded-full bg-red-50 text-red-700 px-1.5 text-[10px]">sin evidencia</span>}
                </button>
                <button type="button" className="btn-secondary text-[11px] px-2 py-1" onClick={() => agregar(p.id)}>
                  + Intervención
                </button>
                <button type="button" className="btn-secondary text-[11px] px-2 py-1" onClick={() => setFuentesAbiertas((v) => (v === p.id ? null : p.id))}>
                  📎 Evidencias
                </button>
                <button type="button" className="text-[11px] rounded-md px-2 py-1 border border-violet-300 bg-violet-50 text-violet-700" disabled={!!cargando} onClick={() => generar(p.id)} title="Busca de nuevo las fuentes de este apartado y regenera solo este apartado">
                  ✨ Regenerar apartado
                </button>
                <button type="button" className="btn-secondary text-[11px] px-2 py-1" onClick={() => ordenarCronologicamente(p.id)}>
                  Ordenar por fecha
                </button>
              </header>

              {abierto && (
                <div className="p-3 space-y-2.5">
                  <p className="text-[11px] text-slate-500">{g(def?.ayuda || "")}</p>
                  {DIRECTRICES_LLENADO[p.id] && (
                    <div className="rounded border border-sky-200 bg-sky-50 px-2 py-1.5 text-[11px] text-sky-900 space-y-0.5">
                      <p className="font-semibold">Cómo se llena</p>
                      <p><b>Actores:</b> {g(DIRECTRICES_LLENADO[p.id].actores)}</p>
                      <p><b>Describir:</b> {g(DIRECTRICES_LLENADO[p.id].describir)}</p>
                      <p><b>Fechas:</b> {g(DIRECTRICES_LLENADO[p.id].fechas)}</p>
                    </div>
                  )}
                  {p.id === "proc-1" && (
                    <button type="button" onClick={agregarInstanciasHabituales} className="btn-secondary text-xs">
                      + Instancias habituales ({INSTANCIAS_LEGALES_HABITUALES.join(", ")})
                    </button>
                  )}
                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      value={instrucciones[p.id] || ""}
                      onChange={(e) => setInstrucciones((s) => ({ ...s, [p.id]: e.target.value }))}
                      placeholder="Instrucción para regenerar este apartado (opcional)"
                      className="input text-xs flex-1 min-w-[14rem]"
                    />
                  </div>

                  {fuentesAbiertas === p.id && (
                    <div className="rounded border border-slate-200 bg-slate-50 p-2 space-y-1 text-xs max-h-80 overflow-y-auto">
                      <b>Fuentes del periodo (primero las sugeridas para este apartado)</b>
                      {(analisis?.candidatos.length || 0) === 0 && <p>{SIN_REGISTROS}.</p>}
                      {candidatosDe(p.id).map((c) => {
                        const en = dondeEsta(c.ref);
                        const estado = excluidas.has(c.ref) ? "Excluida" : en ? `Incorporada en «${en.nombre}»` : "Disponible";
                        return (
                          <FilaFuente
                            g={g}
                            key={c.ref}
                            c={c}
                            estado={estado}
                            procesoInicial={p.id}
                            onIncorporar={incorporarFuente}
                            onExcluir={() => excluir(c.ref, !excluidas.has(c.ref))}
                            excluida={excluidas.has(c.ref)}
                          />
                        );
                      })}
                    </div>
                  )}

                  {p.intervenciones.length === 0 && (
                    <div className="rounded border border-dashed border-slate-300 p-2 text-xs space-y-1.5">
                      <p className="text-slate-600">{SIN_REGISTROS}. {g("La ausencia de documentación no significa que la estudiante no requiera atención.")}</p>
                      <div className="flex flex-wrap gap-2 items-center">
                        <label className="text-[11px]">Estado del apartado:</label>
                        <select
                          className="select text-xs"
                          value={p.estado || ""}
                          onChange={(e) => cambiar((d) => ({ ...d, procesos: d.procesos.map((x) => (x.id === p.id ? { ...x, estado: (e.target.value || undefined) as EstadoIntervencion | undefined } : x)) }))}
                        >
                          <option value="">Sin información registrada</option>
                          <option value="NO_APLICA">{ESTADOS_INTERVENCION.NO_APLICA}</option>
                          <option value="SERVICIO_NO_RECIBIDO">{ESTADOS_INTERVENCION.SERVICIO_NO_RECIBIDO}</option>
                          <option value="PENDIENTE_VERIFICACION">{ESTADOS_INTERVENCION.PENDIENTE_VERIFICACION}</option>
                        </select>
                        <input
                          className="input text-xs flex-1 min-w-[12rem]"
                          placeholder="Motivo o nota (sale en el informe)"
                          value={p.nota || ""}
                          onChange={(e) => cambiar((d) => ({ ...d, procesos: d.procesos.map((x) => (x.id === p.id ? { ...x, nota: e.target.value } : x)) }))}
                        />
                      </div>
                    </div>
                  )}

                  {p.intervenciones.map((i, idx) => (
                    <TarjetaIntervencion
                      key={i.id}
                      caseId={caseId}
                      procesoId={p.id}
                      procesoNombre={p.nombre}
                      i={i}
                      n={idx + 1}
                      total={p.intervenciones.length}
                      avisos={validarIntervencion(i, rango, p.id)}
                      leerPeriodo={leerPeriodo}
                      onCambio={(c) => actualizar(p.id, i.id, c)}
                      onQuitar={() => quitar(p.id, i.id)}
                      onMover={(d) => mover(p.id, i.id, d)}
                      onTrasladar={(h) => trasladar(p.id, i.id, h)}
                      onDuplicar={() => agregar(p.id, { ...i, id: nuevoId(), fuentes: [], origen: "manual", revisada: false })}
                    />
                  ))}

                  {/* Dictado por voz del apartado → intervenciones estructuradas */}
                  <div className="rounded border border-sky-200 bg-sky-50/50 p-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-sky-900">🎤 Dictado del apartado (se convierte en intervenciones para revisar)</span>
                      <VoiceDictationButton targetId={`dictado-${p.id}`} onResult={(v) => setDictados((s) => ({ ...s, [p.id]: v }))} compact />
                    </div>
                    <textarea
                      id={`dictado-${p.id}`}
                      rows={2}
                      className="textarea text-xs w-full"
                      value={dictados[p.id] || ""}
                      onChange={(e) => setDictados((s) => ({ ...s, [p.id]: e.target.value }))}
                      placeholder="Ej.: «El día quince de octubre se mantuvo una reunión con la representante legal y la docente tutora…»"
                    />
                    <div className="flex gap-2">
                      <button type="button" className="btn-secondary text-[11px] px-2 py-1" disabled={!dictados[p.id]?.trim() || !!cargando} onClick={() => dictar(p.id)}>
                        Convertir en intervención(es)
                      </button>
                      <button type="button" className="text-[11px] underline" onClick={() => setDictados((s) => ({ ...s, [p.id]: "" }))}>
                        Limpiar
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}

function FilaFuente({
  c,
  estado,
  procesoInicial,
  onIncorporar,
  onExcluir,
  excluida,
  g = (t) => t,
}: {
  g?: (t: string) => string;
  c: CandidatoVista;
  estado: string;
  procesoInicial: string;
  onIncorporar: (c: CandidatoVista, procesoId: string) => void;
  onExcluir: () => void;
  excluida?: boolean;
}) {
  const [destino, setDestino] = useState(c.alcance === "institucional" && procesoInicial === PROCESO_CURSO ? "proc-8" : procesoInicial);
  // «Apoyo psicológico a la comunidad educativa» solo admite actividades exclusivas del curso.
  const noAdmitida = destino === PROCESO_CURSO && c.alcance === "institucional";
  return (
    <div className={`rounded border p-1.5 ${excluida ? "opacity-60 border-slate-200" : "border-slate-200 bg-white"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium tabular-nums">{aDmy(c.fecha)}</span>
        <a href={c.enlace} target="_blank" rel="noreferrer" className="underline font-medium">
          {c.fuente}
        </a>
        <span className={`rounded-full px-1.5 text-[10px] ${c.alcance === "institucional" ? "bg-teal-100 text-teal-800" : c.alcance === "curso" ? "bg-indigo-100 text-indigo-800" : "bg-slate-100"}`}>
          {g(c.alcance === "institucional" ? "Institucional (no implica participación de la estudiante)" : c.alcance === "curso" ? "Curso de la estudiante" : "Expediente")}
        </span>
        {c.tipoHecho !== "confirmado" && <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 text-[10px]">{c.tipoHecho === "pendiente" ? "ejecución por verificar" : c.tipoHecho}</span>}
        <span className="text-[10px] text-slate-500">{estado}</span>
      </div>
      <p className="mt-0.5 text-slate-600 line-clamp-3">{c.texto}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <select className="select text-[11px] !py-0.5" value={destino} onChange={(e) => setDestino(e.target.value)}>
          {PROCESOS_BIMENSUALES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-secondary text-[11px] px-2 py-0.5"
          disabled={excluida || noAdmitida}
          title={noAdmitida ? AVISO_NO_EXCLUSIVA : undefined}
          onClick={() => onIncorporar(c, destino)}
        >
          Incorporar
        </button>
        <button type="button" className="text-[11px] underline" onClick={onExcluir}>
          {excluida ? "Restaurar" : "Excluir (no pertinente)"}
        </button>
        {noAdmitida && <span className="text-[10px] text-amber-700">{g("No es exclusiva del curso de la estudiante")}: va en «Acciones preventivas».</span>}
      </div>
    </div>
  );
}

function TarjetaIntervencion({
  caseId,
  procesoId,
  procesoNombre,
  i,
  n,
  total,
  avisos,
  leerPeriodo,
  onCambio,
  onQuitar,
  onMover,
  onTrasladar,
  onDuplicar,
}: {
  caseId: string;
  procesoId: string;
  procesoNombre: string;
  i: IntervencionBimensual;
  n: number;
  total: number;
  avisos: string[];
  leerPeriodo: () => PeriodoElegido;
  onCambio: (c: Partial<IntervencionBimensual>) => void;
  onQuitar: () => void;
  onMover: (delta: number) => void;
  onTrasladar: (hacia: string) => void;
  onDuplicar: () => void;
}) {
  const idDesc = `bim-${i.id}-desc`;
  const idRes = `bim-${i.id}-res`;
  return (
    <div className={`rounded-lg border p-2.5 space-y-2 text-xs ${i.revisada ? "border-emerald-200" : "border-amber-200"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <b>Intervención {n}</b>
        <span className="rounded-full bg-slate-100 px-1.5 text-[10px]">{ORIGEN[i.origen]}</span>
        <label className="inline-flex items-center gap-1 text-[11px]">
          <input type="checkbox" checked={i.revisada} onChange={(e) => onCambio({ revisada: e.target.checked })} /> Revisada por el profesional
        </label>
        <span className="flex-1" />
        <button type="button" className="px-1" title="Subir" disabled={n === 1} onClick={() => onMover(-1)}>↑</button>
        <button type="button" className="px-1" title="Bajar" disabled={n === total} onClick={() => onMover(1)}>↓</button>
        <select className="select text-[11px] !py-0.5" value="" onChange={(e) => e.target.value && onTrasladar(e.target.value)} title="Trasladar a otro apartado">
          <option value="">Trasladar a…</option>
          {PROCESOS_BIMENSUALES.filter((p) => p.id !== procesoId).map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
        <button type="button" className="text-[11px] underline" onClick={onDuplicar}>Duplicar</button>
        <button type="button" className="text-[11px] text-red-700 underline" onClick={onQuitar} title="Quita la intervención del informe; el registro de origen no se elimina">
          Quitar del informe
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <label className="space-y-0.5">
          <span className="label text-[11px]">Fecha de inicio</span>
          <input className="input text-xs" value={i.inicio} placeholder="dd/mm/aaaa" onChange={(e) => onCambio({ inicio: e.target.value })} onBlur={(e) => onCambio({ inicio: aDmy(e.target.value) })} />
        </label>
        <label className="space-y-0.5">
          <span className="label text-[11px]">Fecha de finalización</span>
          <input className="input text-xs" value={i.fin} placeholder="dd/mm/aaaa o En proceso" onChange={(e) => onCambio({ fin: e.target.value })} onBlur={(e) => onCambio({ fin: /^en proceso$/i.test(e.target.value.trim()) ? "En proceso" : aDmy(e.target.value) })} />
        </label>
        <label className="space-y-0.5 col-span-2">
          <span className="label text-[11px]">Estado</span>
          <select className="select text-xs w-full" value={i.estado} onChange={(e) => onCambio({ estado: e.target.value as EstadoIntervencion })}>
            {(Object.keys(ESTADOS_INTERVENCION) as EstadoIntervencion[]).map((k) => (
              <option key={k} value={k}>
                {ESTADOS_INTERVENCION[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-0.5 col-span-2">
          <span className="label text-[11px]">Institución / instancia ejecutora</span>
          <input className="input text-xs" value={i.ejecutor} placeholder="DECE, Fiscalía, Centro de Salud…" onChange={(e) => onCambio({ ejecutor: e.target.value })} />
        </label>
        <label className="space-y-0.5">
          <span className="label text-[11px]">Profesional responsable</span>
          <input className="input text-xs" value={i.responsable} onChange={(e) => onCambio({ responsable: e.target.value })} />
        </label>
        <label className="space-y-0.5">
          <span className="label text-[11px]">Actores involucrados</span>
          <input className="input text-xs" value={i.actores} placeholder="docente tutor, representante…" onChange={(e) => onCambio({ actores: e.target.value })} />
        </label>
      </div>

      <div className="space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="label text-[11px]">Descripción técnica de la actuación</span>
          <div className="flex items-center gap-1.5">
            <VoiceDictationButton targetId={idDesc} onResult={(v) => onCambio({ descripcion: v })} compact />
            <AIAssistButton
              targetId={idDesc}
              caseId={caseId}
              fieldLabel={`Intervención del apartado «${procesoNombre}»`}
              documentType="Seguimiento al Plan de Acompañamiento Institucional (informe bimensual, casos VS)"
              sectionPurpose={`Descripción técnica de UNA intervención del apartado «${procesoNombre}». Mejora, resume o amplía SOLO con hechos documentados del periodo; no cambies fechas, actores ni cantidades.`}
              institutionalRules={REGLAS_REDACCION_BIMENSUAL}
              getPeriodoBimensual={leerPeriodo}
              onResult={(v) => onCambio({ descripcion: v })}
              compact
            />
          </div>
        </div>
        <textarea id={idDesc} rows={3} className="textarea text-xs w-full" value={i.descripcion} onChange={(e) => onCambio({ descripcion: e.target.value })} />
      </div>
      <div className="grid md:grid-cols-2 gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center justify-between">
            <span className="label text-[11px]">Resultado documentado</span>
            <VoiceDictationButton targetId={idRes} onResult={(v) => onCambio({ resultado: v })} compact />
          </div>
          <textarea id={idRes} rows={2} className="textarea text-xs w-full" value={i.resultado} placeholder="Solo si consta en la documentación" onChange={(e) => onCambio({ resultado: e.target.value })} />
        </div>
        <label className="space-y-0.5">
          <span className="label text-[11px]">Observaciones (internas)</span>
          <textarea rows={2} className="textarea text-xs w-full" value={i.observaciones} onChange={(e) => onCambio({ observaciones: e.target.value })} />
        </label>
      </div>

      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label text-[11px]">Beneficiarios de esta intervención</span>
          <select className="select text-[11px] !py-0.5" value={i.tipoConteo || ""} onChange={(e) => onCambio({ tipoConteo: (e.target.value || undefined) as IntervencionBimensual["tipoConteo"] })}>
            <option value="">Tipo de conteo…</option>
            <option value="unicos">Beneficiarios únicos</option>
            <option value="participaciones">Número de participaciones</option>
            <option value="convocados">Población convocada</option>
            <option value="asistentes">Asistencia efectiva</option>
          </select>
          {!textoBeneficiarios(i.beneficiarios) && <span className="text-[10px] text-amber-700">Sin cantidad registrada (no se asume ninguna).</span>}
        </div>
        <div className="grid grid-cols-4 md:grid-cols-8 gap-1.5">
          {(Object.keys(CATEGORIAS_BENEFICIARIOS) as CategoriaBeneficiario[]).map((k) => (
            <label key={k} className="space-y-0.5">
              <span className="text-[10px] text-slate-500 capitalize">{CATEGORIAS_BENEFICIARIOS[k][1]}</span>
              <input
                type="number"
                min={0}
                className="input text-xs !py-0.5"
                value={i.beneficiarios[k] ?? ""}
                onChange={(e) => {
                  const v = e.target.value === "" ? undefined : Math.max(0, Math.round(Number(e.target.value)));
                  const b = { ...i.beneficiarios };
                  if (v === undefined || !Number.isFinite(v) || v === 0) delete b[k];
                  else b[k] = v;
                  onCambio({ beneficiarios: b });
                }}
              />
            </label>
          ))}
        </div>
      </div>

      {i.fuentes.length > 0 && (
        <div className="text-[11px] text-slate-600">
          Fuentes:{" "}
          {i.fuentes.map((f) => (
            <a key={f.ref} href={f.enlace} target="_blank" rel="noreferrer" className="underline mr-2">
              {aDmy(f.fecha)} · {f.modulo}
            </a>
          ))}
          {i.justificacion && <span className="block text-slate-500">Clasificación: {i.justificacion}</span>}
        </div>
      )}
      {avisos.map((a) => (
        <p key={a} className="text-[11px] text-amber-700">⚠ {a}</p>
      ))}
    </div>
  );
}
