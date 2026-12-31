import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime, parseUtcDate } from "./ui";

describe("parseUtcDate", () => {
  it("interpreta datetime-local sin zona (YYYY-MM-DDTHH:mm) como hora de Ecuador", () => {
    expect(parseUtcDate("2026-12-15T10:00")?.toISOString()).toBe("2026-12-15T15:00:00.000Z");
  });

  it("acepta datetime-local con segundos y milisegundos como hora de Ecuador", () => {
    expect(parseUtcDate("2026-12-15T10:00:30")?.toISOString()).toBe("2026-12-15T15:00:30.000Z");
    expect(parseUtcDate("2026-12-15T10:00:30.250")?.toISOString()).toBe("2026-12-15T15:00:30.250Z");
  });

  it("mantiene datetime('now') de SQLite (YYYY-MM-DD HH:MM:SS) como UTC", () => {
    expect(parseUtcDate("2026-12-15 15:00:00")?.toISOString()).toBe("2026-12-15T15:00:00.000Z");
  });

  it("respeta valores con Z u offset explícito", () => {
    expect(parseUtcDate("2026-12-15T15:00:00.000Z")?.toISOString()).toBe("2026-12-15T15:00:00.000Z");
    expect(parseUtcDate("2026-12-15T10:00:00-05:00")?.toISOString()).toBe("2026-12-15T15:00:00.000Z");
    expect(parseUtcDate("2026-12-15T16:00:00+01:00")?.toISOString()).toBe("2026-12-15T15:00:00.000Z");
  });

  it("trata YYYY-MM-DD como mediodía UTC", () => {
    expect(parseUtcDate("2026-12-15")?.toISOString()).toBe("2026-12-15T12:00:00.000Z");
  });

  it("devuelve null ante valores vacíos o inválidos", () => {
    expect(parseUtcDate(null)).toBeNull();
    expect(parseUtcDate("   ")).toBeNull();
    expect(parseUtcDate("no es fecha")).toBeNull();
    expect(parseUtcDate("2026-13-45T99:99")).toBeNull();
  });
});

describe("formatDateTime / formatTime", () => {
  it("muestra 10:00 para una visita guardada como 2026-12-15T10:00", () => {
    const out = formatDateTime("2026-12-15T10:00");
    expect(out).toContain("10:00");
    expect(out).toContain("15");
    expect(formatTime("2026-12-15T10:00")).toBe("10:00");
  });

  it("convierte datetime('now') UTC a hora de Ecuador (15:00 UTC → 10:00)", () => {
    expect(formatDateTime("2026-12-15 15:00:00")).toContain("10:00");
    expect(formatTime("2026-12-15 15:00:00")).toBe("10:00");
  });

  it("no cambia de día una visita nocturna local", () => {
    // 23:30 en Ecuador = 04:30 UTC del día siguiente; debe seguir mostrándose el 15.
    expect(formatDate("2026-12-15T23:30")).toBe(formatDate("2026-12-15"));
    expect(formatDateTime("2026-12-15T23:30")).toContain("23:30");
  });

  it("devuelve el valor original si no se puede interpretar", () => {
    expect(formatDateTime("pendiente")).toBe("pendiente");
    expect(formatDateTime(null)).toBe("—");
  });
});
