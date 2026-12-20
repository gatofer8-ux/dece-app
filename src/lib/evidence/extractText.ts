import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import JSZip from "jszip";
import { processDocumentOcr } from "@/lib/ocr/localOcrService";

const execFileAsync = promisify(execFile);

export type TextMethod = "OCR_LOCAL" | "IA" | "TEXTO_DIGITAL" | "NINGUNO";

export interface ExtractedText {
  method: TextMethod;
  text: string;
  /** 0-100 para OCR; null si el texto vino del propio archivo. */
  confidence: number | null;
  pageCount: number | null;
  /** Motivo cuando no se pudo leer texto (se guarda el archivo igual). */
  warning?: string;
  /** El archivo es una imagen o un PDF escaneado y se pidió no hacer OCR en esta pasada. */
  necesitaOcr?: boolean;
}

export interface ExtractOptions {
  /** false: no hace OCR (lento); devuelve necesitaOcr para hacerlo después. Por defecto true. */
  ocr?: boolean;
}

const SIN_OCR: ExtractedText = {
  method: "NINGUNO",
  text: "",
  confidence: null,
  pageCount: null,
  necesitaOcr: true,
  warning: "Documento escaneado o imagen: requiere reconocimiento de texto (OCR).",
};

const OCR_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
/** Promedio mínimo de caracteres por página para considerar que un PDF trae texto propio. */
const MIN_CHARS_PER_PAGE = 40;

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
}

export async function docxText(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) return "";
  const text = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeXml(text).replace(/\n{3,}/g, "\n\n").trim();
}

async function xlsxText(buffer: Buffer): Promise<string> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);
  const out: string[] = [];
  wb.eachSheet((sheet) => {
    out.push(`# ${sheet.name}`);
    sheet.eachRow((row) => {
      const cells = (row.values as any[])
        .slice(1)
        .map((v) => {
          if (v == null) return "";
          if (typeof v === "object") return String(v.text ?? v.result ?? (v.richText ? v.richText.map((r: any) => r.text).join("") : ""));
          return String(v);
        })
        .map((s) => s.trim());
      if (cells.some(Boolean)) out.push(cells.join(" | "));
    });
  });
  return out.join("\n").trim();
}

/** Texto propio de un PDF (no escaneado). pdftotext (poppler) y, si no está, pdfjs-dist. */
async function pdfText(buffer: Buffer): Promise<{ text: string; pages: number }> {
  const tmp = path.join(os.tmpdir(), `evid-${randomUUID()}.pdf`);
  try {
    fs.writeFileSync(tmp, buffer);
    const { stdout } = await execFileAsync("pdftotext", ["-layout", "-enc", "UTF-8", tmp, "-"], {
      maxBuffer: 32 * 1024 * 1024,
      timeout: 60_000,
    });
    const pages = stdout.split("\f").filter((p, i, arr) => i < arr.length - 1 || p.trim()).length || 1;
    return { text: stdout.replace(/\f/g, "\n\n").trim(), pages };
  } catch {
    // Sin poppler: pdfjs-dist
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true }).promise;
  const parts: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    parts.push(content.items.map((it: any) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join(""));
  }
  return { text: parts.join("\n\n").trim(), pages: doc.numPages };
}

/** Tiempo máximo de OCR por documento: nunca dejar al usuario esperando sin respuesta. */
const OCR_TIMEOUT_MS = 150_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("tiempo de OCR agotado")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

/**
 * Convierte la salida TSV de Tesseract en texto por líneas y su confianza
 * media (promedio de las palabras reconocidas).
 */
export function parseTesseractTsv(tsv: string): { text: string; confidence: number } {
  const lines = new Map<string, string[]>();
  const order: string[] = [];
  let confSum = 0;
  let confN = 0;
  let lastPar = "";
  for (const row of tsv.split(/\r?\n/).slice(1)) {
    const c = row.split("\t");
    if (c.length < 12 || c[0] !== "5") continue;
    const word = c.slice(11).join("\t").trim();
    const conf = Number(c[10]);
    if (!word) continue;
    const par = `${c[1]}.${c[2]}.${c[3]}`;
    const key = `${par}.${c[4]}`;
    if (!lines.has(key)) {
      if (lastPar && par !== lastPar) order.push("");
      lastPar = par;
      lines.set(key, []);
      order.push(key);
    }
    lines.get(key)!.push(word);
    if (conf >= 0) {
      confSum += conf;
      confN++;
    }
  }
  const text = order.map((k) => (k ? lines.get(k)!.join(" ") : "")).join("\n");
  return { text: text.replace(/\n{3,}/g, "\n\n").trim(), confidence: confN ? Math.round(confSum / confN) : 0 };
}

let tesseractCli: boolean | null = null;
async function hasTesseractCli(): Promise<boolean> {
  if (tesseractCli !== null) return tesseractCli;
  try {
    const { stdout } = await execFileAsync("tesseract", ["--list-langs"], { timeout: 10_000 });
    tesseractCli = /\bspa\b/.test(stdout);
  } catch {
    tesseractCli = false;
  }
  return tesseractCli;
}

/** OCR con el Tesseract nativo del servidor (rápido, sin descargas). PDF -> imágenes con pdftoppm. */
async function ocrCli(buffer: Buffer, mime: string): Promise<ExtractedText> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "evid-ocr-"));
  try {
    const images: string[] = [];
    if (mime === "application/pdf") {
      const pdf = path.join(dir, "in.pdf");
      fs.writeFileSync(pdf, buffer);
      await execFileAsync("pdftoppm", ["-png", "-r", "200", pdf, path.join(dir, "p")], { timeout: 120_000 });
      images.push(
        ...fs
          .readdirSync(dir)
          .filter((f) => f.startsWith("p") && f.endsWith(".png"))
          .sort()
          .map((f) => path.join(dir, f))
      );
    } else {
      const img = path.join(dir, "in" + (mime === "image/png" ? ".png" : mime === "image/webp" ? ".webp" : ".jpg"));
      fs.writeFileSync(img, buffer);
      images.push(img);
    }
    const pages: { text: string; confidence: number }[] = [];
    for (const img of images) {
      const { stdout } = await execFileAsync("tesseract", [img, "stdout", "-l", "spa", "--psm", "3", "tsv"], {
        timeout: 90_000,
        maxBuffer: 32 * 1024 * 1024,
      });
      pages.push(parseTesseractTsv(stdout));
    }
    const text = pages.map((p) => p.text).join("\n\n").trim();
    return {
      method: "OCR_LOCAL",
      text,
      confidence: pages.length ? Math.round(pages.reduce((a, p) => a + p.confidence, 0) / pages.length) : 0,
      pageCount: pages.length,
      warning: text ? undefined : "No se reconoció texto en la imagen.",
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function ocr(buffer: Buffer, mime: string, filename: string): Promise<ExtractedText> {
  if (await hasTesseractCli()) {
    try {
      return await withTimeout(ocrCli(buffer, mime), OCR_TIMEOUT_MS);
    } catch (err: any) {
      console.warn("[evidencias] OCR nativo falló, se usa tesseract.js:", err?.message);
    }
  }
  const r = await withTimeout(processDocumentOcr(buffer, mime, filename), OCR_TIMEOUT_MS);
  return {
    method: "OCR_LOCAL",
    text: r.fullText.trim(),
    confidence: r.averageConfidence,
    pageCount: r.pages.length,
    warning: r.fullText.trim() ? undefined : "No se reconoció texto en la imagen.",
  };
}

/**
 * Obtiene el texto de un archivo subido, todo dentro del servidor:
 * - Word / Excel / PDF con texto: se lee el texto del propio archivo.
 * - Fotos y PDF escaneados: OCR local en español (Tesseract).
 * Nunca lanza: si algo falla, devuelve método NINGUNO con un aviso.
 */
export async function extractEvidenceText(buffer: Buffer, mime: string, filename: string, opts: ExtractOptions = {}): Promise<ExtractedText> {
  const conOcr = opts.ocr !== false;
  try {
    if (mime === DOCX) return { method: "TEXTO_DIGITAL", text: await docxText(buffer), confidence: null, pageCount: null };
    if (mime === XLSX) return { method: "TEXTO_DIGITAL", text: await xlsxText(buffer), confidence: null, pageCount: null };
    if (mime === "application/pdf") {
      let own: { text: string; pages: number } | null = null;
      try {
        own = await pdfText(buffer);
      } catch {
        own = null;
      }
      if (own && own.text.replace(/\s+/g, "").length >= MIN_CHARS_PER_PAGE * Math.max(1, own.pages) * 0.5) {
        return { method: "TEXTO_DIGITAL", text: own.text, confidence: null, pageCount: own.pages };
      }
      if (!conOcr) return { ...SIN_OCR, pageCount: own?.pages ?? null };
      return await ocr(buffer, mime, filename);
    }
    if (OCR_IMAGE_TYPES.has(mime)) return conOcr ? await ocr(buffer, mime, filename) : { ...SIN_OCR };
    return {
      method: "NINGUNO",
      text: "",
      confidence: null,
      pageCount: null,
      warning: "Este formato se guarda tal cual; su texto no se lee automáticamente (usa PDF, Word, Excel, JPG o PNG).",
    };
  } catch (err: any) {
    console.error("[evidencias] No se pudo leer el texto:", err?.message || err);
    return { method: "NINGUNO", text: "", confidence: null, pageCount: null, warning: "No se pudo leer el texto automáticamente. El archivo quedó guardado; puedes escribir o pegar el texto." };
  }
}

/** Une el texto de varias páginas (fotos) y promedia la confianza. */
export function mergeExtracted(parts: ExtractedText[]): ExtractedText {
  if (parts.length === 1) return parts[0];
  const withText = parts.filter((p) => p.text);
  const confs = parts.map((p) => p.confidence).filter((c): c is number => typeof c === "number");
  return {
    method: withText.length ? withText[0].method : "NINGUNO",
    text: parts.map((p, i) => `— Página ${i + 1} —\n${p.text}`).join("\n\n").trim(),
    confidence: confs.length ? Math.round(confs.reduce((a, b) => a + b, 0) / confs.length) : null,
    pageCount: parts.length,
    warning: parts.find((p) => p.warning)?.warning,
  };
}
