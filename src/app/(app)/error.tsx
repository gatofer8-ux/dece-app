"use client";

import { useEffect } from "react";
import { AVISO_VERSION, useRecargaPorVersion } from "@/lib/versionAnterior";

/**
 * Antes, cualquier error inesperado dentro del sistema (por ejemplo, un
 * dato repetido o inválido en un formulario que no usa `useFormState`)
 * hacía que Next.js mostrara su pantalla de error genérica, sin ninguna
 * explicación en español — para el usuario se veía como que "el sistema
 * se rompió". Este archivo atrapa esos errores dentro del panel principal
 * (el menú lateral sigue visible) y muestra un mensaje claro con la opción
 * de reintentar.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const version = useRecargaPorVersion(error);
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex items-center justify-center py-16">
      <div className="card max-w-md w-full p-6 text-center space-y-3">
        <div className="mx-auto h-10 w-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-lg">
          !
        </div>
        <h2 className="text-sm font-semibold text-slate-800">{version ? AVISO_VERSION[version].titulo : "Ocurrió un problema"}</h2>
        <p className="text-sm text-slate-600">
          {version ? AVISO_VERSION[version].texto : error.message || "Algo no salió como se esperaba. Puedes intentarlo de nuevo."}
        </p>
        <button onClick={() => (version ? window.location.reload() : reset())} className="btn-primary text-sm">
          {version ? "Recargar" : "Reintentar"}
        </button>
      </div>
    </div>
  );
}
