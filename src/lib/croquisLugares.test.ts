import { afterEach, describe, expect, it, vi } from "vitest";
import { buscarLugares, coordenadasDeTexto, nombreDelPunto, priorizarPorCiudad, simplificarDireccion } from "./croquisLugares";

afterEach(() => vi.unstubAllGlobals());

const feature = (name: string, city: string, lat: number, lng: number, extra: Record<string, string> = {}) => ({
  geometry: { coordinates: [lng, lat] },
  properties: { name, city, state: "Pichincha", ...extra },
});

describe("búsqueda de lugares para el croquis", () => {
  it("toma coordenadas y enlaces de Google Maps", () => {
    expect(coordenadasDeTexto("-0.3288, -78.4483")).toEqual({ lat: -0.3288, lng: -78.4483 });
    expect(
      coordenadasDeTexto("https://www.google.com/maps/place/X/@-0.1838,-78.4847,17z/data=!3m1!4b1!8m2!3d-0.183873!4d-78.4847027")
    ).toEqual({ lat: -0.183873, lng: -78.4847027 });
    expect(coordenadasDeTexto("https://www.google.com/maps/search/?api=1&query=-0.22,-78.51")).toEqual({ lat: -0.22, lng: -78.51 });
    expect(coordenadasDeTexto("Calle 10 de Agosto, Quito")).toBeNull();
  });

  it("simplifica la dirección sin borrar nombres de calles", () => {
    expect(simplificarDireccion("Barrio San Antonio, Calle Los Nogales y Pinos Lote 26, Quito")).toEqual([
      "Barrio San Antonio, Calle Los Nogales y Pinos, Quito",
      "Barrio San Antonio, Calle Los Nogales, Quito",
    ]);
    expect(simplificarDireccion("Av. 10 de Agosto N24-151 y Cordero, Quito")[0]).toBe("Av. 10 de Agosto y Cordero, Quito");
  });

  it("prioriza los lugares de la ciudad escrita al final", () => {
    const l = [
      { lat: 1, lng: 1, nombre: "Pasaje Riobamba", detalle: "Chillanes, Bolívar" },
      { lat: 2, lng: 2, nombre: "Bolívar", detalle: "Riobamba, Chimborazo" },
    ];
    expect(priorizarPorCiudad("Bolívar y Sucre, Riobamba", l).map((x) => x.lat)).toEqual([2]);
    expect(priorizarPorCiudad("Bolívar y Sucre", l)).toHaveLength(2);
  });

  it("devuelve varios lugares para elegir y no repite el mismo", async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      new Response(
        JSON.stringify({
          features: [
            feature("Panadería", "Sangolqui", -0.33, -78.45, { street: "Avenida General Enríquez" }),
            feature("Panadería", "Sangolqui", -0.33001, -78.45001, { street: "Avenida General Enríquez" }),
            feature("Parque", "Sangolqui", -0.34, -78.44),
          ],
        })
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await buscarLugares("Av. General Enríquez y Venezuela, Sangolquí");
    expect(r.aproximado).toBe(false);
    expect(r.lugares.map((l) => l.nombre)).toEqual(["Panadería", "Parque"]);
    expect(r.lugares[0].detalle).toContain("Avenida General Enríquez");
    expect(String(fetchMock.mock.calls[0][0])).toContain("photon.komoot.io");
    expect(String(fetchMock.mock.calls[0][0])).not.toContain("Lote");
  });

  it("si la dirección no aparece, busca una versión más simple y lo indica", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      new Response(JSON.stringify({ features: url.includes("Lote") ? [] : [feature("De los Nogales", "Quito", -0.1, -78.4)] }))
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await buscarLugares("Calle Los Nogales y Pinos Lote 26, Quito");
    expect(r.aproximado).toBe(true);
    expect(r.lugares[0].nombre).toBe("De los Nogales");
  });

  it("con un enlace pegado no consulta el buscador", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const r = await buscarLugares("https://www.google.com/maps/@-0.2,-78.5,17z");
    expect(r.exacto).toBe(true);
    expect(r.lugares[0]).toMatchObject({ lat: -0.2, lng: -78.5 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("nombra la calle y el barrio del punto marcado", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ address: { road: "Leopoldo Mercado", suburb: "Santa Cecilia", city: "Sangolquí", state: "Pichincha" } }))
      )
    );
    expect(await nombreDelPunto(-0.3288, -78.4483)).toBe("Leopoldo Mercado, Santa Cecilia, Sangolquí, Pichincha");
    expect(await nombreDelPunto(0, 0)).toBeNull();
  });
});
