import { useEffect, useState } from "react";

/**
 * Una pestaña abierta desde antes de publicar una versión nueva falla al guardar: Next comprueba la versión
 * al navegar, pero no en la respuesta de un formulario, y el navegador no encuentra los módulos nuevos.
 * Lo guardado ya está en el servidor; basta con recargar la página.
 */
export function esErrorDeVersion(error: { name?: string; message?: string }): boolean {
  return error.name === "ChunkLoadError" || /reading 'call'|loading (css )?chunk|dynamically imported module/i.test(error.message || "");
}

const CLAVE = "sadex-recarga-version";
const ESPERA_MS = 30_000;

/** Evita recargar en bucle: solo una vez cada 30 segundos, y nunca sin conexión. */
export function puedeRecargar(ultima: string | null, ahora: number, enLinea: boolean): boolean {
  return enLinea && !(Number(ultima) > ahora - ESPERA_MS);
}

/** Recarga la página si el error es de versión. Devuelve qué mostrar mientras tanto. */
export function useRecargaPorVersion(error: Error): "recargando" | "manual" | null {
  const deVersion = esErrorDeVersion(error);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!deVersion) return;
    try {
      if (!puedeRecargar(sessionStorage.getItem(CLAVE), Date.now(), navigator.onLine)) return setManual(true);
      sessionStorage.setItem(CLAVE, String(Date.now()));
    } catch {
      return setManual(true); // sin almacenamiento no se puede evitar el bucle
    }
    window.location.reload();
  }, [deVersion]);
  return !deVersion ? null : manual ? "manual" : "recargando";
}

export const AVISO_VERSION = {
  recargando: { titulo: "Actualizando SADEX", texto: "Hay una versión nueva. La página se está recargando..." },
  manual: { titulo: "SADEX se actualizó", texto: "Recarga la página para continuar. Si estabas guardando, revisa si tus cambios ya aparecen antes de volver a escribirlos." },
} as const;
