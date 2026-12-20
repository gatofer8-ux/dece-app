"use client";

import { useEffect, useRef, useState } from "react";
import { processDictationPunctuation } from "@/lib/dictation";
import { accionTrasErrorDeVoz, crearColaSecuencial, debeCerrarTramo, esperaReinicioMs } from "@/lib/dictationSession";

/**
 * Botón universal de dictado por voz para campos de texto (textarea o input).
 * Compatible con TODOS los navegadores (Chrome, Safari iOS/macOS, Firefox, Edge, Opera, Brave).
 *
 * Arquitectura híbrida dual:
 * 1. Modo Web Speech API (En vivo): Transcripción en tiempo real en navegadores con soporte nativo
 *    (Chrome, Edge, Safari), con corrección de ciclo de vida, soporte específico para WebKit en Safari
 *    (cadena de enunciados sin bloqueos) y normalización de comandos de puntuación ("punto y aparte", etc.).
 * 2. Modo Grabación de Audio con IA (Universal): Utiliza MediaRecorder estándar (100% de navegadores,
 *    incluyendo Firefox y Safari) y transcribe mediante Whisper / Gemini a través de /api/dictado.
 *    Se activa automáticamente si Web Speech API no está disponible o falla por restricciones de red/dispositivo.
 *
 * En ambos modos el dictado NO tiene límite de duración: sigue hasta que el usuario pulsa detener.
 * En vivo se reinicia solo cuando el navegador corta; en Audio IA la grabación se envía a transcribir
 * por tramos (ver `@/lib/dictationSession`) sin detener el micrófono, y el texto se va escribiendo en orden.
 */

type TramoGrabacion = { recorder: MediaRecorder; rotado: boolean; pico: number | null };

type DictationMode = "webspeech" | "audio-record";
type DictationState = "idle" | "listening-live" | "recording-audio" | "transcribing";
type EnginePreference = "auto" | DictationMode;

const ENGINE_PREFERENCE_STORAGE_KEY = "dece-dictation-engine-preference";

// RMS del microfono (0 a 1). Voz normal con control automatico de ganancia: 0.05 a 0.2.
const MIC_SILENCE_RMS = 0.012; // por debajo en toda la grabacion = silencio
const MIC_QUIET_RMS = 0.004; // para avisar de que "no se oye nada"

export default function VoiceDictationButton({
  targetId,
  lang = "es-EC",
  onResult,
  compact = false,
}: {
  targetId: string;
  lang?: string;
  onResult?: (text: string) => void;
  compact?: boolean;
}) {
  const [state, setState] = useState<DictationState>("idle");
  const [hasWebSpeech, setHasWebSpeech] = useState(false);
  const [hasMediaRecorder, setHasMediaRecorder] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeEngineLabel, setActiveEngineLabel] = useState<string>("");
  const [enginePreference, setEnginePreferenceState] = useState<EnginePreference>("auto");
  const [interimText, setInterimText] = useState("");
  const [micLevel, setMicLevel] = useState(0);
  const [micSilentWarn, setMicSilentWarn] = useState(false);
  const [pendingSegments, setPendingSegments] = useState(0);

  // Modo en curso (para no depender del `state` capturado en los manejadores)
  const modeRef = useRef<DictationMode | null>(null);

  // Referencias para ciclo de vida de Web Speech
  const recognitionRef = useRef<any>(null);
  const isManuallyStoppedRef = useRef(false);
  // Errores seguidos sin ningún resultado de voz entre medio (se reinicia al recibir voz).
  const consecutiveErrorsRef = useRef(0);
  const restartTimerRef = useRef<any>(null);
  // Texto provisional aún no confirmado: si el navegador corta antes de confirmarlo, no se pierde.
  const lastInterimRef = useRef("");
  // Posición de inserción: el texto dictado entra en el cursor o reemplaza la selección (no siempre al final).
  const insertPosRef = useRef<{ start: number; end: number } | null>(null);
  // Valor del campo antes del dictado, para «Deshacer dictado».
  const [valorPrevio, setValorPrevio] = useState<string | null>(null);
  const valorPrevioRef = useRef<string | null>(null);

  // Referencias para MediaRecorder
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const currentSegmentRef = useRef<TramoGrabacion | null>(null);
  const recordIntervalRef = useRef<any>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const transcribeQueueRef = useRef(crearColaSecuencial());
  const audioHeardRef = useRef(false);
  const audioTextReceivedRef = useRef(false);

  // Medidor de nivel del micrófono
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<any>(null);
  const meterStreamRef = useRef<MediaStream | null>(null);
  const meterTokenRef = useRef(0);
  const meterActiveRef = useRef(false);
  const peakLevelRef = useRef(0);
  const currentLevelRef = useRef(0);

  // Detección inicial de capacidades del navegador
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognitionCtor =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition ||
        (window as any).mozSpeechRecognition ||
        (window as any).msSpeechRecognition;

      const speechAvailable = !!SpeechRecognitionCtor;
      const mediaAvailable =
        typeof navigator !== "undefined" &&
        !!navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === "function" &&
        typeof window.MediaRecorder !== "undefined";

      setHasWebSpeech(speechAvailable);
      setHasMediaRecorder(mediaAvailable);

      try {
        const saved = window.localStorage.getItem(ENGINE_PREFERENCE_STORAGE_KEY);
        if (saved === "webspeech" || saved === "audio-record") {
          setEnginePreferenceState(saved);
        }
      } catch {
        // localStorage no disponible (modo privado, etc.); se mantiene "auto"
      }
    }

    return () => {
      cleanupAll();
    };
  }, []);

  // Mide el volumen del micrófono. Sirve para (1) mostrarle al usuario si el micrófono capta algo y
  // (2) no enviar al servidor un audio en silencio, que es lo que provoca texto inventado.
  async function startLevelMeter(existing?: MediaStream) {
    stopLevelMeter();
    const token = ++meterTokenRef.current;
    peakLevelRef.current = 0;
    meterActiveRef.current = false;
    setMicSilentWarn(false);
    try {
      let stream = existing;
      if (!stream) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (token !== meterTokenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        meterStreamRef.current = stream;
      }
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx: AudioContext = new Ctx();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let quietFrames = 0;
      meterActiveRef.current = true;
      meterTimerRef.current = setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const x = (data[i] - 128) / 128;
          sum += x * x;
        }
        const rms = Math.sqrt(sum / data.length);
        currentLevelRef.current = rms;
        if (rms > peakLevelRef.current) peakLevelRef.current = rms;
        setMicLevel(Math.min(1, rms * 6));
        quietFrames = rms < MIC_QUIET_RMS ? quietFrames + 1 : 0;
        setMicSilentWarn(quietFrames >= 50); // ~5 s sin captar nada
      }, 100);
    } catch {
      // Sin medidor: el dictado sigue funcionando, solo que sin esta ayuda.
    }
  }

  function stopLevelMeter() {
    meterTokenRef.current++;
    if (meterTimerRef.current) {
      clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (meterStreamRef.current) {
      meterStreamRef.current.getTracks().forEach((t) => t.stop());
      meterStreamRef.current = null;
    }
    setMicLevel(0);
    setMicSilentWarn(false);
    setInterimText("");
  }

  function cleanupAll() {
    isManuallyStoppedRef.current = true;
    modeRef.current = null;
    currentSegmentRef.current = null;
    lastInterimRef.current = ""; // al desmontar no se escribe nada más
    stopLevelMeter();

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    if (recordIntervalRef.current) {
      clearInterval(recordIntervalRef.current);
      recordIntervalRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }

    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      mediaStreamRef.current = null;
    }
  }

  function getTargetElement(): HTMLTextAreaElement | HTMLInputElement | null {
    let target = document.getElementById(targetId) as HTMLTextAreaElement | HTMLInputElement | null;
    if (!target) {
      target = document.querySelector(`[name="${targetId}"]`) as HTMLTextAreaElement | HTMLInputElement | null;
    }
    if (!target) {
      target = document.querySelector(`[id$="${targetId}"]`) as HTMLTextAreaElement | HTMLInputElement | null;
    }
    if (!target) {
      target = document.querySelector(`[name$="${targetId}"]`) as HTMLTextAreaElement | HTMLInputElement | null;
    }
    return target;
  }

  function appendTextToTarget(rawText: string) {
    const cleanedText = processDictationPunctuation(rawText);
    if (!cleanedText) return;

    const target = getTargetElement();
    if (target) {
      const prototype =
        target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const valueSetter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;

      const fullValue = target.value || "";
      if (valorPrevioRef.current === null) {
        valorPrevioRef.current = fullValue;
        setValorPrevio(fullValue);
      }
      const pos = insertPosRef.current;
      const start = pos ? Math.min(pos.start, fullValue.length) : fullValue.length;
      const end = pos ? Math.min(Math.max(pos.end, start), fullValue.length) : fullValue.length;
      const currentValue = fullValue.slice(0, start);
      const after = fullValue.slice(end);
      const needsSpace = currentValue.length > 0 && !/[\s\n]$/.test(currentValue);
      const isStartOfParagraph = /[\n]$/.test(currentValue);

      // Si empieza en nuevo renglón o tras punto, capitalizar primera letra
      let textToInsert = cleanedText;
      if ((isStartOfParagraph || currentValue.length === 0) && textToInsert.length > 0) {
        textToInsert = textToInsert.charAt(0).toUpperCase() + textToInsert.slice(1);
      }

      const inserted = currentValue + (needsSpace ? " " : "") + textToInsert + (after && /^\s/.test(after) ? "" : " ");
      const newValue = inserted + after;
      insertPosRef.current = { start: inserted.length, end: inserted.length };

      if (valueSetter) {
        valueSetter.call(target, newValue);
      } else {
        target.value = newValue;
      }

      target.dispatchEvent(new Event("input", { bubbles: true }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
      target.focus();

      if (onResult) {
        onResult(newValue);
      }
    } else if (onResult) {
      onResult(cleanedText);
    }
  }

  // Detectar si el navegador es Safari / WebKit
  function isSafariBrowser(): boolean {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    const isSafari = /^((?!chrome|android).)*safari/i.test(ua);
    const isIOS = /iPad|iPhone|iPod/.test(ua);
    return isSafari || isIOS;
  }

  // Iniciar reconocimiento Web Speech API (sin límite: se reinicia solo hasta que el usuario lo detenga)
  async function startWebSpeech() {
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition ||
      (window as any).mozSpeechRecognition ||
      (window as any).msSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      // Fallback automático a modo audio
      startAudioRecording();
      return;
    }

    setErrorMessage(null);
    isManuallyStoppedRef.current = false;
    modeRef.current = "webspeech";
    consecutiveErrorsRef.current = 0;
    lastInterimRef.current = "";
    setActiveEngineLabel("En vivo");

    // En Safari o navegadores que lo requieran, pre-inicializar micrófono para desbloquear WebAudio
    if (isSafariBrowser() && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Liberar inmediatamente el stream de comprobación para no bloquear el micrófono
        stream.getTracks().forEach((t) => t.stop());
      } catch (err: any) {
        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
          setErrorMessage("Permiso denegado");
          alert("Permiso de micrófono denegado. Por favor permite el acceso al micrófono en la barra de direcciones o ajustes de tu navegador.");
          setState("idle");
          modeRef.current = null;
          return;
        }
      }
    }

    // El medidor se abre UNA vez por dictado (no en cada reinicio). En Android no se abre: una segunda
    // captura del micrófono compite con el reconocimiento de voz y lo corta a cada rato.
    if (!/Android/i.test(navigator.userAgent)) {
      startLevelMeter();
    }

    function switchToAudio() {
      stopAll();
      startAudioRecording();
    }

    function createAndStart() {
      // También se corta si entretanto se pasó al modo de grabación (un onend tardío no debe reabrirlo).
      if (isManuallyStoppedRef.current || modeRef.current !== "webspeech") return;

      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = lang;
        // En Safari, continuous: true genera bloqueos; en Chrome continuous: true funciona bien
        recognition.continuous = !isSafariBrowser();
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          setState("listening-live");
          setErrorMessage(null);
        };

        recognition.onresult = (event: any) => {
          let chunk = "";
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const piece = res[0]?.transcript || "";
            if (res.isFinal) {
              if (piece) chunk += piece + " ";
            } else {
              interim += piece;
            }
          }

          consecutiveErrorsRef.current = 0;
          lastInterimRef.current = interim.trim();
          // Lo que se esta diciendo se muestra junto al boton; se escribe en el campo al quedar final.
          setInterimText(interim.trim());

          if (chunk.trim()) {
            appendTextToTarget(chunk);
          }
        };

        recognition.onerror = (event: any) => {
          const errType = event.error;
          console.warn("[VoiceDictation] WebSpeech error:", errType);

          const accion = accionTrasErrorDeVoz(errType, consecutiveErrorsRef.current + 1);
          if (accion === "ignorar") return; // silencio o reinicio: onend vuelve a arrancar
          consecutiveErrorsRef.current++;

          if (accion === "cambiar-a-audio") {
            // Permiso denegado o servidores de voz bloqueados por la red: se sigue con grabación + IA.
            console.info("[VoiceDictation] Reconocimiento en vivo no disponible; cambiando a modo grabación de audio...");
            switchToAudio();
          } else if (accion === "detener") {
            setErrorMessage("Micrófono no disponible");
            stopAll();
          }
          // "reintentar": onend reinicia con una espera creciente.
        };

        recognition.onend = () => {
          if (recognitionRef.current === recognition) recognitionRef.current = null;
          setInterimText("");

          // Si el navegador cortó antes de confirmar lo último que se dijo, se escribe igual.
          if (lastInterimRef.current) {
            appendTextToTarget(lastInterimRef.current);
            lastInterimRef.current = "";
          }

          // Si el usuario no presionó detener, reiniciar con una instancia nueva (imprescindible en Safari y Chrome)
          if (!isManuallyStoppedRef.current) {
            restartTimerRef.current = setTimeout(() => {
              if (!isManuallyStoppedRef.current) {
                createAndStart();
              }
            }, esperaReinicioMs(consecutiveErrorsRef.current));
          } else if (modeRef.current !== "audio-record") {
            setState("idle");
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        setState("listening-live");
      } catch (err: any) {
        console.warn("[VoiceDictation] No se pudo instanciar WebSpeech:", err);
        // Fallback a grabación de audio
        switchToAudio();
      }
    }

    createAndStart();
  }

  // Envía un tramo de audio a /api/dictado (un reintento si falla la red o el servidor).
  async function transcribeSegment(audioBlob: Blob) {
    setPendingSegments((n) => n + 1);
    try {
      let lastError: any = null;
      for (let intento = 0; intento < 2; intento++) {
        try {
          const fd = new FormData();
          fd.append("audio", audioBlob, "dictado.webm");
          fd.append("lang", lang);

          const res = await fetch("/api/dictado", {
            method: "POST",
            body: fd,
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData?.error || `Error en el servidor (${res.status})`);
          }

          const data = await res.json();
          if (data.text) {
            audioTextReceivedRef.current = true;
            appendTextToTarget(data.text);
          }
          return;
        } catch (err: any) {
          lastError = err;
          if (intento === 0) await new Promise((r) => setTimeout(r, 1500));
        }
      }
      console.warn("[VoiceDictation] Error en transcripción:", lastError);
      setErrorMessage(lastError?.message || "Error al transcribir");
    } finally {
      setPendingSegments((n) => n - 1);
    }
  }

  // Inicia un tramo de grabación sobre el mismo micrófono. Al detenerse, el tramo se encola para transcribir.
  function startSegment(stream: MediaStream, mimeType: string) {
    const chunks: Blob[] = [];
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const tramo: TramoGrabacion = { recorder, rotado: false, pico: null };

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    recorder.onstop = () => {
      // Pico de volumen del tramo: el guardado al rotar o, si es el último, el acumulado hasta ahora.
      const pico = tramo.pico ?? peakLevelRef.current;
      // Si el medidor funciono y el microfono no capto voz en este tramo, no se envia: el modelo inventaria texto.
      const silencioso = meterActiveRef.current && pico < MIC_SILENCE_RMS;
      if (chunks.length > 0 && !silencioso) {
        audioHeardRef.current = true;
        const audioBlob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
        transcribeQueueRef.current.agregar(() => transcribeSegment(audioBlob));
      }

      if (tramo.rotado) return; // la grabación sigue en el tramo siguiente

      // Último tramo: el usuario detuvo el dictado.
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      if (currentSegmentRef.current === tramo) currentSegmentRef.current = null;
      if (mediaRecorderRef.current === recorder) mediaRecorderRef.current = null;

      setState(transcribeQueueRef.current.pendientes > 0 ? "transcribing" : "idle");
      const huboAudio = audioHeardRef.current;
      transcribeQueueRef.current.agregar(async () => {
        if (!huboAudio) {
          setErrorMessage("No se captó audio. Revisa que el micrófono correcto esté activo y con volumen.");
        } else if (!audioTextReceivedRef.current) {
          setErrorMessage((prev) => prev || "Sin voz detectada");
        }
        modeRef.current = null;
        setState("idle");
        setRecordSeconds(0);
      });
    };

    recorder.start(250); // Emitir chunks cada 250ms
    currentSegmentRef.current = tramo;
    mediaRecorderRef.current = recorder;
    return tramo;
  }

  // Cierra el tramo actual (se envía a transcribir) y abre otro de inmediato, sin cortar la grabación.
  function rotateSegment(stream: MediaStream, mimeType: string) {
    const anterior = currentSegmentRef.current;
    if (!anterior || anterior.recorder.state === "inactive") return;
    anterior.pico = peakLevelRef.current;
    anterior.rotado = true;
    peakLevelRef.current = 0;
    startSegment(stream, mimeType);
    try {
      anterior.recorder.stop();
    } catch {
      // ignore
    }
  }

  // Iniciar grabación de audio con MediaRecorder (compatible con Firefox, Safari y cualquier red).
  // Sin límite de duración: se transcribe por tramos mientras se sigue grabando.
  async function startAudioRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErrorMessage("No soportado");
      alert("Tu navegador no soporta captura de micrófono. Te recomendamos actualizar tu navegador.");
      setState("idle");
      return;
    }

    setErrorMessage(null);
    isManuallyStoppedRef.current = false;
    modeRef.current = "audio-record";
    audioHeardRef.current = false;
    audioTextReceivedRef.current = false;
    setRecordSeconds(0);
    setActiveEngineLabel("Audio IA");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      mediaStreamRef.current = stream;
      startLevelMeter(stream);

      // Seleccionar el formato de audio mejor soportado por el navegador
      let mimeType = "";
      const candidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/aac",
        "audio/ogg;codecs=opus",
        "audio/ogg",
        "audio/wav",
      ];
      for (const c of candidates) {
        if (MediaRecorder.isTypeSupported(c)) {
          mimeType = c;
          break;
        }
      }

      startSegment(stream, mimeType);
      setState("recording-audio");

      // Temporizador de duración total y cierre de tramos (preferentemente en una pausa de la voz)
      const startMs = Date.now();
      let tramoDesdeMs = startMs;
      recordIntervalRef.current = setInterval(() => {
        const now = Date.now();
        setRecordSeconds(Math.floor((now - startMs) / 1000));
        if (isManuallyStoppedRef.current) return;
        const nivel = meterActiveRef.current ? currentLevelRef.current : null;
        if (debeCerrarTramo((now - tramoDesdeMs) / 1000, nivel)) {
          rotateSegment(stream, mimeType);
          tramoDesdeMs = now;
        }
      }, 1000);
    } catch (err: any) {
      console.warn("[VoiceDictation] Error al acceder al micrófono:", err);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setErrorMessage("Permiso denegado");
        alert("Acceso al micrófono denegado. Permite el uso del micrófono en la barra de navegación para poder dictar.");
      } else {
        setErrorMessage("Micrófono no disponible");
      }
      modeRef.current = null;
      setState("idle");
    }
  }

  function stopAll() {
    isManuallyStoppedRef.current = true;
    stopLevelMeter();

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    if (recordIntervalRef.current) {
      clearInterval(recordIntervalRef.current);
      recordIntervalRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const grabando = mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive";
    if (grabando) {
      try {
        // onstop envía el último tramo y deja el estado en "transcribiendo" o "inactivo"
        mediaRecorderRef.current!.stop();
      } catch {
        // ignore
      }
    } else {
      modeRef.current = null;
      setState("idle");
    }
  }

  function setEnginePreference(pref: EnginePreference) {
    setEnginePreferenceState(pref);
    try {
      window.localStorage.setItem(ENGINE_PREFERENCE_STORAGE_KEY, pref);
    } catch {
      // localStorage no disponible; la preferencia solo dura la sesión actual
    }
  }

  // "En vivo" es más rápido pero depende del motor nativo del navegador (sin
  // vocabulario del DECE). "Preciso (IA)" graba y transcribe con Whisper/Gemini
  // usando un prompt con contexto del DECE: más lento, pero más fiel en
  // acentos, nombres propios y terminología técnica. El usuario puede elegir
  // manualmente en vez de esperar a que el modo en vivo falle.
  function resolveEngine(): DictationMode {
    if (enginePreference === "webspeech" && hasWebSpeech) return "webspeech";
    if (enginePreference === "audio-record" && hasMediaRecorder) return "audio-record";
    return hasWebSpeech ? "webspeech" : "audio-record";
  }

  function prepararInsercion() {
    const t = getTargetElement();
    const v = t?.value || "";
    const a = t && typeof t.selectionStart === "number" ? t.selectionStart : v.length;
    const b = t && typeof t.selectionEnd === "number" ? t.selectionEnd : v.length;
    // Si el campo nunca tuvo el foco, el navegador informa 0: entonces se agrega al final.
    insertPosRef.current = t && (a > 0 || b > 0 || v.length === 0) ? { start: a ?? v.length, end: b ?? v.length } : { start: v.length, end: v.length };
    valorPrevioRef.current = null;
    setValorPrevio(null);
  }

  function deshacerDictado() {
    const t = getTargetElement();
    if (!t || valorPrevioRef.current === null) return;
    const proto = t instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(t, valorPrevioRef.current);
    t.dispatchEvent(new Event("input", { bubbles: true }));
    t.dispatchEvent(new Event("change", { bubbles: true }));
    if (onResult) onResult(valorPrevioRef.current);
    valorPrevioRef.current = null;
    setValorPrevio(null);
  }

  function handleButtonClick() {
    if (state === "listening-live" || state === "recording-audio") {
      stopAll();
    } else if (state === "transcribing") {
      // Bloqueado mientras transcribe
      return;
    } else if ((prepararInsercion(), resolveEngine() === "webspeech")) {
      startWebSpeech();
    } else {
      startAudioRecording();
    }
  }

  // Si ni Web Speech ni MediaRecorder están disponibles (navegadores obsoletos)
  if (!hasWebSpeech && !hasMediaRecorder) {
    return (
      <button
        type="button"
        disabled
        className="inline-flex items-center gap-1 text-xs rounded-full px-2 py-0.5 border border-slate-200 text-slate-400 cursor-not-allowed"
        title="Dictado por voz no soportado en este navegador. Te sugerimos actualizarlo a una versión reciente."
      >
        <span aria-hidden>🎤</span> No disponible
      </button>
    );
  }

  const isListening = state === "listening-live";
  const isRecording = state === "recording-audio";
  const isTranscribing = state === "transcribing";

  // Formato mm:ss para tiempo de grabación
  const formatTimer = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label="Dictado por voz">
      <button
        type="button"
        onClick={handleButtonClick}
        disabled={isTranscribing}
        className={`inline-flex items-center gap-1.5 rounded-full font-medium border transition-all duration-200 shadow-sm ${
          compact ? "text-[11px] px-2 py-0.5" : "text-xs px-2.5 py-1"
        } ${
          isListening || isRecording
            ? "bg-red-600 border-red-700 text-white animate-pulse"
            : isTranscribing
            ? "bg-amber-500 border-amber-600 text-white cursor-wait"
            : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50 hover:border-slate-400 active:bg-slate-100"
        }`}
        title={
          isListening || isRecording
            ? "Detener y aplicar texto dictado"
            : isTranscribing
            ? "Transcribiendo dictado..."
            : "Dictar por voz (compatible con Chrome, Safari, Firefox y móviles)"
        }
      >
        {isListening ? (
          <>
            <span className="h-2 w-2 rounded-full bg-white animate-ping" />
            <span>Escuchando…</span>
          </>
        ) : isRecording ? (
          <>
            <span className="h-2 w-2 rounded-full bg-white animate-ping" />
            <span>Grabando ({formatTimer(recordSeconds)}) · Clic para terminar</span>
          </>
        ) : isTranscribing ? (
          <>
            <span className="inline-block animate-spin">⏳</span>
            <span>Transcribiendo…</span>
          </>
        ) : (
          <>
            <span aria-hidden>🎤</span>
            <span>Dictar</span>
          </>
        )}
      </button>

      {state === "idle" && valorPrevio !== null && (
        <button
          type="button"
          onClick={deshacerDictado}
          className={`rounded-full border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 ${compact ? "text-[10px] px-1.5 py-0.5" : "text-[11px] px-2 py-0.5"}`}
          title="Quita el último texto dictado y deja el campo como estaba antes"
        >
          ↶ Deshacer dictado
        </button>
      )}

      {/* Selector manual de motor: solo tiene sentido si ambos están disponibles y no hay dictado en curso. */}
      {state === "idle" && hasWebSpeech && hasMediaRecorder && (
        <div className="inline-flex items-center rounded-full border border-slate-200 overflow-hidden" role="radiogroup" aria-label="Modo de dictado">
          <button
            type="button"
            role="radio"
            aria-checked={resolveEngine() === "webspeech"}
            onClick={() => setEnginePreference("webspeech")}
            title="Transcripción instantánea del navegador. Más rápido, pero sin vocabulario del DECE."
            className={`text-[10px] px-2 py-0.5 transition-colors ${
              resolveEngine() === "webspeech" ? "bg-slate-700 text-white" : "bg-white text-slate-500 hover:bg-slate-50"
            }`}
          >
            En vivo
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={resolveEngine() === "audio-record"}
            onClick={() => setEnginePreference("audio-record")}
            title="Graba y transcribe con IA usando vocabulario del DECE. Más preciso, con unos segundos de espera."
            className={`text-[10px] px-2 py-0.5 border-l border-slate-200 transition-colors ${
              resolveEngine() === "audio-record" ? "bg-violet-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"
            }`}
          >
            ✨ Preciso IA
          </button>
        </div>
      )}

      {(isListening || isRecording) && (
        <span
          className="inline-flex items-center gap-1"
          title="Nivel del micrófono: si la barra no se mueve cuando hablas, el micrófono no está captando audio."
        >
          <span aria-hidden className="text-[11px]">🎙️</span>
          <span className="h-1.5 w-14 rounded-full bg-slate-200 overflow-hidden">
            <span
              className="block h-full bg-emerald-500 transition-[width] duration-100"
              style={{ width: `${Math.round(micLevel * 100)}%` }}
            />
          </span>
        </span>
      )}

      {isListening && interimText && (
        <span className="text-[11px] italic text-slate-500 max-w-[260px] truncate" aria-live="polite">
          {interimText}
        </span>
      )}

      {(isListening || isRecording) && micSilentWarn && (
        <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
          No se oye nada: revisa tu micrófono
        </span>
      )}

      {/* Si el usuario está usando Firefox o si la red forzó modo Audio IA, se indica sutilmente */}
      {isRecording && (
        <span className="text-[10px] text-red-600 bg-red-50 border border-red-200 rounded-full px-2 py-0.5 animate-pulse">
          Modo Audio IA
        </span>
      )}

      {/* La grabación no se detiene: lo ya dictado se transcribe por tramos y se va escribiendo en el campo. */}
      {isRecording && pendingSegments > 0 && (
        <span
          className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5"
          aria-live="polite"
          title="Lo dictado hasta ahora se está transcribiendo; puedes seguir hablando."
        >
          ⏳ Escribiendo lo dictado… sigue hablando
        </span>
      )}

      {errorMessage && (
        <span
          className="text-[10px] text-red-600 bg-red-50 border border-red-200 rounded px-1.5 py-0.5 cursor-pointer"
          onClick={() => setErrorMessage(null)}
          title="Haz clic para descartar"
        >
          {errorMessage} ✕
        </span>
      )}
    </div>
  );
}
