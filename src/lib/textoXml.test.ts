import { describe, expect, it } from "vitest";
import { limpiarDatosXml, limpiarTextoXml } from "./textoXml";

describe("limpiarTextoXml", () => {
  it("convierte en salto de línea la tabulación vertical y el salto de página que deja pegar desde Word o un PDF", () => {
    expect(limpiarTextoXml("uno\u000Bdos\u000Ctres\u2028cuatro")).toBe("uno\ndos\ntres\ncuatro");
  });

  it("quita los controles que el XML no admite y conserva tabulación, saltos, tildes, eñes y emojis", () => {
    expect(limpiarTextoXml("a\u0000b\u0001c\u001Fd\uFFFE")).toBe("abcd");
    expect(limpiarTextoXml("Rumiñahui\tPeña\r\nañó 😀")).toBe("Rumiñahui\tPeña\r\nañó 😀");
  });

  it("quita sustitutos UTF-16 sueltos", () => {
    expect(limpiarTextoXml("x\uD83Dy\uDE00z")).toBe("xyz");
  });
});

describe("limpiarDatosXml", () => {
  it("limpia textos dentro de objetos y listas sin tocar números, null ni Buffer", () => {
    const buf = Buffer.from([1, 2, 3]);
    const out = limpiarDatosXml({ a: "x\u000By", n: 3, z: null, l: [{ t: "\u0001ok" }], buf });
    expect(out).toEqual({ a: "x\ny", n: 3, z: null, l: [{ t: "ok" }], buf });
    expect(out.buf).toBe(buf);
  });
});
