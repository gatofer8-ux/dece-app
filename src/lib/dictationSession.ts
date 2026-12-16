/**
 * Reglas del dictado continuo (sin límite de duración) que usa
 * `VoiceDictationButton`. Están aparte del componente para poder probarlas.
 *
 * - Modo «En vivo» (Web Speech): el navegador corta el reconocimiento cada
 *   cierto tiempo o tras un silencio; se reinicia solo mientras el usuario no
 *   pulse «detener». Solo se abandona ante errores que no se arreglan
 *   reintentando (permiso denegado, red bloqueada).
 * - Modo «Preciso IA» (grabación): ya no se corta a los 2 minutos. La
 *   grabación sigue y se envía a transcribir por tramos (preferentemente en
 *   una pausa de la voz), en orden, sin detener el micrófono.
 */

/** Qué hacer ante un error del reconocimiento de voz del navegador. */
export type AccionErrorVoz = "ignorar" | "reintentar" | "cambiar-a-audio" | "detener";

/** Errores seguidos de "audio-capture" (micrófono ocupado o ausente) antes de rendirse. */
export const MAX_ERRORES_MICROFONO = 5;
/** Errores seguidos de cualquier otro tipo antes de pasar al modo de grabación. */
export const MAX_ERRORES_GENERICOS = 8;

/**
 * `consecutivos` cuenta los errores seguidos SIN ningún resultado de voz entre
 * medio (incluido el actual).
 */
export function accionTrasErrorDeVoz(error: string, consecutivos: number): AccionErrorVoz {
  // Silencio o reinicio propio: no son fallos, el reinicio automático sigue.
  if (error === "no-speech" || error === "aborted") return "ignorar";
  // Permiso denegado (a veces el primero es transitorio) o servidores de voz bloqueados por la red.
  if (error === "not-allowed" || error === "service-not-allowed") return consecutivos >= 2 ? "cambiar-a-audio" : "reintentar";
  if (error === "network" || error === "language-not-supported") return "cambiar-a-audio";
  if (error === "audio-capture") return consecutivos >= MAX_ERRORES_MICROFONO ? "detener" : "reintentar";
  return consecutivos >= MAX_ERRORES_GENERICOS ? "cambiar-a-audio" : "reintentar";
}

/** Espera antes de reiniciar el reconocimiento: inmediata si va bien, más larga si falla seguido. */
export function esperaReinicioMs(erroresSeguidos: number): number {
  return Math.min(3000, 120 * 2 ** Math.max(0, erroresSeguidos));
}

/** Duración mínima de un tramo de grabación antes de enviarlo aprovechando una pausa. */
export const TRAMO_MIN_SEG = 45;
/** Duración máxima de un tramo: se envía aunque se esté hablando (peticiones cortas y fiables). */
export const TRAMO_MAX_SEG = 90;
/** Nivel (RMS 0–1) por debajo del cual se considera que hay una pausa en la voz. */
export const NIVEL_PAUSA = 0.02;

/**
 * ¿Hay que cerrar el tramo de grabación actual y enviarlo a transcribir?
 * `nivel` es el RMS actual del micrófono, o null si no hay medidor.
 */
export function debeCerrarTramo(segundos: number, nivel: number | null): boolean {
  if (segundos >= TRAMO_MAX_SEG) return true;
  return segundos >= TRAMO_MIN_SEG && nivel !== null && nivel < NIVEL_PAUSA;
}

/**
 * Cola que ejecuta tareas asíncronas de una en una y en el orden en que
 * llegan: así los tramos transcritos se escriben en el campo en el mismo orden
 * en que se dictaron, aunque el servidor responda a destiempo. Un fallo no
 * detiene las tareas siguientes.
 */
export function crearColaSecuencial() {
  let cola: Promise<void> = Promise.resolve();
  let pendientes = 0;
  return {
    agregar(tarea: () => Promise<void>): Promise<void> {
      pendientes++;
      const siguiente = cola.then(tarea).catch(() => undefined).finally(() => {
        pendientes--;
      });
      cola = siguiente;
      return siguiente;
    },
    get pendientes() {
      return pendientes;
    },
  };
}
