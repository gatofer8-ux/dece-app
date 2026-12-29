import { describe, expect, it } from "vitest";
import { esErrorDeVersion, puedeRecargar } from "./versionAnterior";

describe("pestaña con una versión anterior", () => {
  it("reconoce los errores de versión y no los demás", () => {
    expect(esErrorDeVersion(new TypeError("Cannot read properties of undefined (reading 'call')"))).toBe(true);
    expect(esErrorDeVersion({ name: "ChunkLoadError", message: "Loading chunk 12 failed." })).toBe(true);
    expect(esErrorDeVersion(new TypeError("Cannot read properties of undefined (reading 'error')"))).toBe(false);
    expect(esErrorDeVersion(new Error("El mes de reporte es obligatorio."))).toBe(false);
  });

  it("no recarga en bucle ni sin conexión", () => {
    expect(puedeRecargar(null, 1_000_000, true)).toBe(true);
    expect(puedeRecargar("995000", 1_000_000, true)).toBe(false);
    expect(puedeRecargar("900000", 1_000_000, true)).toBe(true);
    expect(puedeRecargar(null, 1_000_000, false)).toBe(false);
  });
});
