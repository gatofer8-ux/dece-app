import { describe, it, expect, vi, afterEach } from "vitest";
import { Jimp } from "jimp";
import JSZip from "jszip";
import { buscarDireccion, resultadoCoincide, coordenadasValidas, croquisPng, enlaceGoogleMaps, pixelGlobal, variantesDireccion } from "./croquisMapa";
import { parseRegistro } from "./registroAcumulativo";
import { generateRegistroAcumulativoDocx } from "./registroAcumulativoDocx";
import { indiceNombres, nombreCoincide } from "./studentNameMatch";

afterEach(() => vi.unstubAllGlobals());

async function teselaGris() {
  return Buffer.from(await new Jimp({ width: 256, height: 256, color: 0xccccccff }).getBuffer("image/png"));
}

describe("croquis en el mapa", () => {
  it("valida coordenadas y arma el enlace de Google Maps", () => {
    expect(coordenadasValidas(-0.18, -78.47)).toBe(true);
    expect(coordenadasValidas(0, 0)).toBe(false);
    expect(coordenadasValidas(Number.NaN, 1)).toBe(false);
    expect(enlaceGoogleMaps(-0.180653, -78.467834)).toBe("https://www.google.com/maps/search/?api=1&query=-0.180653,-78.467834");
  });

  it("convierte coordenadas a píxeles del mapa web", () => {
    const p = pixelGlobal(0, 0, 1);
    expect(p.x).toBeCloseTo(256);
    expect(p.y).toBeCloseTo(256);
  });

  it("arma un PNG de 640×320 con el marcador al centro", async () => {
    const gris = await teselaGris();
    const fetchMock = vi.fn(async (_url: string) => new Response(new Uint8Array(gris), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const png = await croquisPng(-0.2201, -78.5123);
    expect(png).not.toBeNull();
    const img = await Jimp.read(png as Buffer);
    expect([img.width, img.height]).toEqual([640, 320]);
    expect(img.getPixelColor(320 + 6, 160)).toBe(0xd32f2fff); // rojo del marcador
    expect(img.getPixelColor(10, 10)).toBe(0xccccccff); // tesela
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^https:\/\/tile\.openstreetmap\.org\/17\//);
  });

  it("si el servicio de mapas falla, no hay imagen (el recuadro queda para dibujar a mano)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 503 })));
    expect(await croquisPng(-1.2345, -78.1234)).toBeNull();
  });

  it("descarta resultados que no corresponden a la dirección", () => {
    const q = "Quito, San Antonio de Pichincha";
    expect(resultadoCoincide(q, "Quito, El Vergel, Tababela, Distrito Metropolitano de Quito, Pichincha, Ecuador")).toBe(false);
    expect(resultadoCoincide(q, "San Antonio de Pichincha, Quito, Pichincha, Ecuador")).toBe(true);
    expect(resultadoCoincide("Calle 5 y Lote 3", "Cualquier lugar, Ecuador")).toBe(true); // sin palabras propias
  });

  it("busca la dirección de lo más preciso a lo más general", async () => {
    expect(variantesDireccion("Barrio San Antonio, Calle Los Nogales y Pinos Lote 26, Quito")).toEqual([
      "Barrio San Antonio, Calle Los Nogales y Pinos Lote 26, Quito",
      "Calle Los Nogales y Pinos Lote 26, Quito",
      "Quito",
    ]);
    vi.useFakeTimers();
    const fetchMock = vi.fn(async (url: string) =>
      new Response(JSON.stringify(url.includes("q=Quito") ? [{ lat: "-0.22", lon: "-78.51", display_name: "Quito, Pichincha, Ecuador" }] : []))
    );
    vi.stubGlobal("fetch", fetchMock);
    const p = buscarDireccion("Calle Inventada 123, Quito");
    await vi.runAllTimersAsync();
    expect(await p).toEqual({ lat: -0.22, lng: -78.51, encontrado: "Quito, Pichincha, Ecuador", aproximado: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain("countrycodes=ec");
    vi.useRealTimers();
  });

  it("guarda la ubicación en el registro solo si es válida", () => {
    expect(parseRegistro(JSON.stringify({ croquis_lat: "-0.2201234567", croquis_lng: -78.5 }))).toMatchObject({
      croquis_lat: -0.220123,
      croquis_lng: -78.5,
    });
    expect(parseRegistro(JSON.stringify({ croquis_lat: 120, croquis_lng: -78.5 }))).toMatchObject({ croquis_lat: null, croquis_lng: null });
  });

  it("el Word lleva el mapa, la atribución y el enlace a Google Maps", async () => {
    const png = await teselaGris();
    const student = {
      id: "s1",
      full_name: "ESTUDIANTE DE PRUEBA",
      course: "8VO DE EGB",
      registro_json: JSON.stringify({ croquis_lat: -0.22, croquis_lng: -78.51 }),
    } as any;
    const institution = { id: "i1", name: "U.E. Prueba", amie_code: "00H00000", seal_image: null } as any;
    const zip = await JSZip.loadAsync(await generateRegistroAcumulativoDocx({ student, institution, croquisPng: png }));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(Object.keys(zip.files).filter((n) => n.startsWith("word/media/")).length).toBeGreaterThan(0);
    expect(xml).toContain("colaboradores de OpenStreetMap");
    expect(xml).toContain("Ver en Google Maps");
    const rels = await zip.file("word/_rels/document.xml.rels")!.async("string");
    expect(rels).toContain("google.com/maps/search/?api=1&amp;query=-0.220000,-78.510000");
  });
});

describe("nombre escrito en Atención diaria", () => {
  it("coincide sin importar orden, tildes ni mayúsculas", () => {
    expect(nombreCoincide("nicole negrete", "NEGRETE ALVAREZ NICOLE ESTEFANÍA")).toBe(true);
    expect(nombreCoincide("Martín Alarcón", "ALARCON VILLAVICENCIO MARTIN EDUARDO")).toBe(true);
    expect(nombreCoincide("Nicole", "NEGRETE ALVAREZ NICOLE")).toBe(false); // una sola palabra
    expect(nombreCoincide("Nicole Pérez", "NEGRETE ALVAREZ NICOLE")).toBe(false);
  });

  it("no elige a nadie si el nombre es ambiguo", () => {
    const buscar = indiceNombres([
      { id: "a", full_name: "PEREZ LOOR ANA MARIA" },
      { id: "b", full_name: "PEREZ VERA ANA LUCIA" },
      { id: "c", full_name: "MORA DIAZ LUIS" },
    ]);
    expect(buscar("Ana Pérez")).toBeNull();
    expect(buscar("Ana María Pérez")).toBe("a");
    expect(buscar("luis mora")).toBe("c");
    expect(buscar("")).toBeNull();
  });
});
