import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { coveragePct, insumoKey, parseInsumos } from "./insumos";
import { DOCUMENT_KIND_INFO, detectDocumentDate, detectDocumentKind, documentKindLabel, primaryStandard } from "./classify";
import { DOCUMENT_STANDARDS } from "@/lib/documentStandards";
import { caseIdFromPath, sanitizeSourcePath, standardCodeFromText } from "./store";
import { docxText, extractEvidenceText, mergeExtracted, parseTesseractTsv } from "./extractText";

describe("insumos del Plan de Acción", () => {
  it("separa una línea por insumo, quita la numeración y no repite", () => {
    const raw =
      "1. Registro de asistencia\nRegistro fotográfico\n2. Oficio y cronograma\n- Registro de Asistencia\n\n•  Matriz de Toma de Decisión.";
    const list = parseInsumos(raw);
    expect(list.map((i) => i.text)).toEqual([
      "Registro de asistencia",
      "Registro fotográfico",
      "Oficio y cronograma",
      "Matriz de Toma de Decisión.",
    ]);
  });

  it("la clave es estable ante mayúsculas, tildes y orden", () => {
    expect(insumoKey("Registro fotográfico")).toBe(insumoKey("  registro FOTOGRAFICO "));
    const a = parseInsumos("Oficio\nRegistro de asistencia");
    const b = parseInsumos("Registro de asistencia\nOficio");
    expect(a.find((i) => i.text === "Oficio")!.key).toBe(b.find((i) => i.text === "Oficio")!.key);
  });

  it("vacío o nulo no tiene insumos", () => {
    expect(parseInsumos("")).toEqual([]);
    expect(parseInsumos(null)).toEqual([]);
  });

  it("calcula el porcentaje de respaldo", () => {
    expect(coveragePct(0, 0)).toBe(0);
    expect(coveragePct(4, 1)).toBe(25);
    expect(coveragePct(3, 5)).toBe(100);
  });
});

describe("clasificación de documentos escaneados", () => {
  it("tiene nombre para cada tipo de documento con estándar", () => {
    for (const k of Object.keys(DOCUMENT_STANDARDS)) {
      expect(DOCUMENT_KIND_INFO[k as keyof typeof DOCUMENT_KIND_INFO]?.label).toBeTruthy();
    }
  });

  it("detecta el tipo por el encabezado, sin importar tildes", () => {
    const text = "UNIDAD EDUCATIVA FICTICIA\nACTA DE COMPROMISO Y CORRESPONSABILIDAD\nEn la ciudad de ...";
    expect(detectDocumentKind(text)?.kind).toBe("acta_corresponsabilidad");
    expect(detectDocumentKind("FICHA DE NOTIFICACIÓN DE ALERTA\nDatos del estudiante")?.kind).toBe("alerta_notificacion");
    expect(detectDocumentKind("texto sin pistas")).toBeNull();
  });

  it("da el estándar principal y la etiqueta", () => {
    expect(primaryStandard("acta_reunion")).toBe("E.D4.C1.DE14");
    expect(primaryStandard("nada")).toBeNull();
    expect(documentKindLabel(null)).toBe("Otro documento");
  });

  it("detecta la fecha del documento", () => {
    expect(detectDocumentDate("Fecha: 5/11/2026")).toBe("2026-11-05");
    expect(detectDocumentDate("Santa Rosa, 3 de diciembre de 2026")).toBe("2026-12-03");
    expect(detectDocumentDate("sin fecha")).toBeNull();
    expect(detectDocumentDate("40/13/2026")).toBeNull();
  });
});

describe("rutas y estándares", () => {
  it("acepta solo rutas internas", () => {
    expect(sanitizeSourcePath("/casos/abc12345-x/plan/imprimir?x=1")).toBe("/casos/abc12345-x/plan/imprimir");
    expect(sanitizeSourcePath("https://evil.example/x")).toBeNull();
    expect(sanitizeSourcePath("//evil.example")).toBeNull();
    expect(sanitizeSourcePath(42)).toBeNull();
  });

  it("reconoce el caso de la ruta", () => {
    expect(caseIdFromPath("/casos/2f1c9a7e-1111-4c2b-9d0e-123456789abc/plan/imprimir")).toBe("2f1c9a7e-1111-4c2b-9d0e-123456789abc");
    expect(caseIdFromPath("/casos/nuevo")).toBeNull();
    expect(caseIdFromPath("/actas-reunion/1/imprimir")).toBeNull();
  });

  it("toma el código base del estándar de la actividad", () => {
    expect(standardCodeFromText("E.D2.C1.DE6.c Implementa procesos…")).toBe("E.D2.C1.DE6");
    expect(standardCodeFromText("sin código")).toBeNull();
  });
});

describe("texto de archivos digitales", () => {
  it("lee el texto de un Word", async () => {
    const zip = new JSZip();
    zip.file(
      "word/document.xml",
      '<w:document><w:body><w:p><w:r><w:t>Acta de reunión</w:t></w:r></w:p><w:p><w:r><w:t>Asistentes &amp; firmas</w:t></w:r></w:p></w:body></w:document>'
    );
    const buf = await zip.generateAsync({ type: "nodebuffer" });
    expect(await docxText(buf)).toBe("Acta de reunión\nAsistentes & firmas");
    const r = await extractEvidenceText(buf, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "a.docx");
    expect(r.method).toBe("TEXTO_DIGITAL");
  });

  it("un formato sin lector se guarda sin texto y con aviso", async () => {
    const r = await extractEvidenceText(Buffer.from("x"), "application/msword", "viejo.doc");
    expect(r.method).toBe("NINGUNO");
    expect(r.warning).toBeTruthy();
  });

  it("une varias páginas y promedia la confianza", () => {
    const m = mergeExtracted([
      { method: "OCR_LOCAL", text: "uno", confidence: 80, pageCount: 1 },
      { method: "OCR_LOCAL", text: "dos", confidence: 60, pageCount: 1 },
    ]);
    expect(m.pageCount).toBe(2);
    expect(m.confidence).toBe(70);
    expect(m.text).toContain("Página 2");
  });
});

describe("salida del Tesseract nativo", () => {
  it("arma líneas y párrafos y promedia la confianza", () => {
    const H = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext";
    const w = (b: number, par: number, l: number, n: number, conf: number, text: string) => [5, 1, b, par, l, n, 0, 0, 0, 0, conf, text].join("\t");
    const tsv = [H, "4\t1\t1\t1\t1\t0\t0\t0\t0\t0\t-1\t", w(1, 1, 1, 1, 90, "ACTA"), w(1, 1, 1, 2, 80, "DE"), w(1, 1, 1, 3, 70, "REUNIÓN"), w(1, 1, 2, 1, 60, "Fecha:"), w(2, 1, 1, 1, 100, "Asistentes")].join("\n");
    const r = parseTesseractTsv(tsv);
    expect(r.text).toBe("ACTA DE REUNIÓN\nFecha:\n\nAsistentes");
    expect(r.confidence).toBe(80);
  });
});
