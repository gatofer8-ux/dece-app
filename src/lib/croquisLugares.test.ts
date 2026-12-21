import { afterEach, describe, expect, it, vi } from "vitest";
import { buscarLugares, coordenadasDeTexto, nombreDelPunto, priorizarPorCiudad, simplificarDireccion, separarInterseccion, nucleoCalle, variantesCalle, crucesDeCalles, recuadroDe } from "./croquisLugares";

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

// Calles y coordenadas ficticias.
describe("intersecciones de dos calles", () => {
  it("separa las dos calles y el resto de la dirección", () => {
    expect(separarInterseccion("Av. Flores Ficticias N12-34 y Calle Los Pinos, Barrio Prueba, Quito")).toEqual({
      calle1: "Av. Flores Ficticias",
      calle2: "Calle Los Pinos",
      resto: "Barrio Prueba, Quito",
    });
    expect(separarInterseccion("Calle Uno esquina Calle Dos, Quito")).toMatchObject({ calle1: "Calle Uno", calle2: "Calle Dos" });
    expect(separarInterseccion("Calle Alfa entre Beta y Gamma, Quito")).toMatchObject({ calle1: "Calle Alfa", calle2: "Beta" });
    expect(separarInterseccion("Juan Inventado e Isla Prueba, Quito")).toMatchObject({ calle1: "Juan Inventado", calle2: "Isla Prueba" });
    expect(separarInterseccion("Calle Los Nogales Lote 26, Quito")).toBeNull();
  });

  it("prueba el nombre con y sin tipo de vía", () => {
    expect(nucleoCalle("Av. 10 de Agosto")).toBe("10 de Agosto");
    expect(nucleoCalle("Pasaje Ñandú")).toBe("Ñandú");
    expect(variantesCalle("Av. Flores Ficticias")).toEqual(["Flores Ficticias", "Avenida Flores Ficticias", "Calle Flores Ficticias"]);
  });

  it("calcula el cruce de dos calles y agrupa los puntos de una misma esquina", () => {
    const horizontal: [number, number][][] = [[[-78.52, -0.2], [-78.5, -0.2]], [[-78.5, -0.2], [-78.48, -0.2]]];
    const vertical: [number, number][][] = [[[-78.5, -0.21], [-78.5, -0.19]], [[-78.50005, -0.21], [-78.50005, -0.19]]]; // calzada doble
    expect(crucesDeCalles(horizontal, vertical)).toEqual([{ lat: -0.2, lng: -78.5 }]);
    const paralela: [number, number][][] = [[[-78.52, -0.25], [-78.48, -0.25]]];
    expect(crucesDeCalles(horizontal, paralela)).toEqual([]);
  });

  it("el recuadro cubre las dos calles sin pasar del tamaño máximo", () => {
    const [o, n, e, s] = recuadroDe([{ lat: -0.2, lng: -78.5 }, { lat: -0.21, lng: -78.49 }]);
    expect(o).toBeLessThan(-78.5);
    expect(e).toBeGreaterThan(-78.49);
    expect(n).toBeGreaterThan(-0.2);
    expect(s).toBeLessThan(-0.21);
    const lejos = recuadroDe([{ lat: 0, lng: -78 }, { lat: -1, lng: -79 }]);
    expect(lejos[2] - lejos[0]).toBeCloseTo(0.065);
  });

  it("devuelve la esquina donde se cruzan las dos calles", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("nominatim")) {
        expect(url).toContain("bounded=1");
        const calle = decodeURIComponent(url.split("&q=")[1] || "");
        const tramo = calle.includes("Flores")
          ? [[-78.52, -0.2], [-78.48, -0.2]]
          : [[-78.5, -0.21], [-78.5, -0.19]];
        return new Response(JSON.stringify([{ category: "highway", geojson: { type: "LineString", coordinates: tramo } }]));
      }
      return new Response(JSON.stringify({ features: [feature("Avenida Flores Ficticias", "Quito", -0.2, -78.51)] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const r = await buscarLugares("Av. Flores Ficticias y Calle Los Pinos, Quito");
    expect(r.aproximado).toBe(false);
    expect(r.lugares).toHaveLength(1);
    expect(r.lugares[0]).toMatchObject({ nombre: "Esquina Av. Flores Ficticias y Calle Los Pinos", detalle: "Quito" });
    expect(r.lugares[0].lat).toBeCloseTo(-0.2);
    expect(r.lugares[0].lng).toBeCloseTo(-78.5);
  });

  it("si las calles no se cruzan, sigue con la búsqueda normal", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      new Response(JSON.stringify(url.includes("nominatim") ? [] : { features: [feature("Parque Prueba", "Quito", -0.2, -78.5), feature("Tienda Prueba", "Quito", -0.21, -78.51)] }))
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await buscarLugares("Calle Uno y Calle Dos, Quito");
    expect(r.lugares.map((l) => l.nombre)).toEqual(["Parque Prueba", "Tienda Prueba"]);
  });
});
