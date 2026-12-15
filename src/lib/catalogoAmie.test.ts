import { describe, expect, it } from "vitest";
import { buscarInstituciones, distritoPorCodigo, listaDistritos } from "./catalogoAmie";
import { codigoDistrito, codigoZona, perfilDeDistrito } from "./formatosDistrito";

describe("catálogo AMIE y formatos por distrito", () => {
  it("tiene todos los distritos del país, con 18D02 Ambato 2", () => {
    const d = listaDistritos();
    expect(d.length).toBeGreaterThan(100);
    expect(d.every((x) => /^\d{2}D\d{2}$/.test(x.codigo))).toBe(true);
    expect(distritoPorCodigo("18d02")).toMatchObject({ nombre: "Ambato 2", provincia: "TUNGURAHUA" });
  });

  it("busca por AMIE exacto, por comienzo del AMIE y por nombre sin tildes", () => {
    expect(buscarInstituciones("18H00313")[0]).toMatchObject({ amie: "18H00313", distrito: "18D02", zonaCodigo: "CZ3" });
    expect(buscarInstituciones("18h0031").every((i) => i.amie.startsWith("18H0031"))).toBe(true);
    const r = buscarInstituciones("rumiñahui ambato");
    expect(r.some((i) => i.amie === "18H00001" && i.distrito === "18D01")).toBe(true);
    expect(buscarInstituciones("a")).toEqual([]);
    // Lo que coincide en el nombre va primero (no las escuelas de la parroquia Santa Rosa).
    expect(buscarInstituciones("santa rosa ambato")[0]).toMatchObject({ amie: "18H00313" });
    expect(buscarInstituciones("mario cobo barona")[0]).toMatchObject({ amie: "18H00036", distrito: "18D02" });
  });

  it("deduce el código de distrito sin asumir uno por defecto", () => {
    expect(codigoDistrito("Ambato 18D02", null)).toBe("18D02");
    expect(codigoDistrito("AMBATO", "18d01")).toBe("18D01");
    expect(codigoDistrito(null, null)).toBeNull();
    expect(codigoZona("ZONA 3")).toBe("CZ3");
    expect(perfilDeDistrito("18D02")?.id).toBe("ESTANDARES_18D02");
    expect(perfilDeDistrito("18D01")).toBeNull();
  });
});
