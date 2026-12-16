import { describe, expect, it } from "vitest";
import {
  MAX_ERRORES_GENERICOS,
  MAX_ERRORES_MICROFONO,
  TRAMO_MAX_SEG,
  TRAMO_MIN_SEG,
  accionTrasErrorDeVoz,
  crearColaSecuencial,
  debeCerrarTramo,
  esperaReinicioMs,
} from "./dictationSession";

describe("accionTrasErrorDeVoz (dictado en vivo sin límite)", () => {
  it("el silencio y los cortes propios no detienen el dictado", () => {
    for (let n = 1; n < 50; n++) {
      expect(accionTrasErrorDeVoz("no-speech", n)).toBe("ignorar");
      expect(accionTrasErrorDeVoz("aborted", n)).toBe("ignorar");
    }
  });

  it("los errores transitorios se reintentan en vez de detener el dictado", () => {
    expect(accionTrasErrorDeVoz("audio-capture", 1)).toBe("reintentar");
    expect(accionTrasErrorDeVoz("algo-raro", MAX_ERRORES_GENERICOS - 1)).toBe("reintentar");
    expect(accionTrasErrorDeVoz("not-allowed", 1)).toBe("reintentar");
  });

  it("si el modo en vivo no puede seguir, pasa a grabación con IA en lugar de pararse", () => {
    expect(accionTrasErrorDeVoz("network", 1)).toBe("cambiar-a-audio");
    expect(accionTrasErrorDeVoz("not-allowed", 2)).toBe("cambiar-a-audio");
    expect(accionTrasErrorDeVoz("algo-raro", MAX_ERRORES_GENERICOS)).toBe("cambiar-a-audio");
  });

  it("solo se detiene si el micrófono falla una y otra vez", () => {
    expect(accionTrasErrorDeVoz("audio-capture", MAX_ERRORES_MICROFONO)).toBe("detener");
  });
});

describe("esperaReinicioMs", () => {
  it("reinicia casi al instante si va bien y espera más (con tope) si falla seguido", () => {
    expect(esperaReinicioMs(0)).toBe(120);
    expect(esperaReinicioMs(2)).toBeGreaterThan(esperaReinicioMs(1));
    expect(esperaReinicioMs(30)).toBe(3000);
  });
});

describe("debeCerrarTramo (grabación con IA sin límite)", () => {
  it("no corta tramos cortos", () => {
    expect(debeCerrarTramo(10, 0)).toBe(false);
    expect(debeCerrarTramo(TRAMO_MIN_SEG - 1, 0)).toBe(false);
  });

  it("aprovecha una pausa de la voz pasado el mínimo, pero no corta mientras se habla", () => {
    expect(debeCerrarTramo(TRAMO_MIN_SEG, 0.001)).toBe(true);
    expect(debeCerrarTramo(TRAMO_MIN_SEG + 5, 0.2)).toBe(false);
    expect(debeCerrarTramo(TRAMO_MIN_SEG + 5, null)).toBe(false);
  });

  it("cierra el tramo al llegar al máximo aunque se esté hablando o no haya medidor", () => {
    expect(debeCerrarTramo(TRAMO_MAX_SEG, 0.2)).toBe(true);
    expect(debeCerrarTramo(TRAMO_MAX_SEG, null)).toBe(true);
  });
});

describe("crearColaSecuencial", () => {
  it("ejecuta los tramos en orden aunque el primero tarde más, y sigue tras un fallo", async () => {
    const cola = crearColaSecuencial();
    const orden: number[] = [];
    const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
    cola.agregar(async () => {
      await espera(30);
      orden.push(1);
    });
    cola.agregar(async () => {
      throw new Error("falla de red");
    });
    const ultima = cola.agregar(async () => {
      orden.push(3);
    });
    expect(cola.pendientes).toBe(3);
    await ultima;
    expect(orden).toEqual([1, 3]);
    expect(cola.pendientes).toBe(0);
  });
});
