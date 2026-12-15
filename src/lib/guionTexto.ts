// Texto de un guion o planificación de taller subido por el profesional (Word, PowerPoint,
// texto o PDF). Word, PowerPoint y texto se leen aquí mismo; el PDF lo lee la IA.
import PizZip from "pizzip";
import { transcribeDocumentWithAi } from "./ai";

export const MAX_GUION_BYTES = 15 * 1024 * 1024;

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** Texto de un .docx: un párrafo por línea, celdas de tabla separadas por " | ". */
export function textoDeDocx(buf: Buffer): string {
  const xml = new PizZip(buf).file("word/document.xml")?.asText() || "";
  return decode(
    xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
  )
    .split("\n")
    .map((l) => l.replace(/(\s*\|\s*)+$/, "").trim())
    .filter(Boolean)
    .join("\n");
}

/** Texto de un .pptx: diapositiva por diapositiva. */
export function textoDePptx(buf: Buffer): string {
  const zip = new PizZip(buf);
  const slides = Object.keys(zip.files)
    .map((f) => f.match(/^ppt\/slides\/slide(\d+)\.xml$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .sort((a, b) => Number(a[1]) - Number(b[1]));
  return slides
    .map((m) => {
      const xml = zip.file(m[0])!.asText();
      const lineas = (xml.match(/<a:p>[\s\S]*?<\/a:p>/g) || [])
        .map((p) => decode(p.replace(/<[^>]+>/g, "")).trim())
        .filter(Boolean);
      return lineas.length ? `Diapositiva ${m[1]}:\n${lineas.join("\n")}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

export async function textoDelGuion(nombre: string, tipo: string, buf: Buffer): Promise<{ texto: string } | { error: string }> {
  const ext = (nombre.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  try {
    if (ext === "docx") return { texto: textoDeDocx(buf) };
    if (ext === "pptx") return { texto: textoDePptx(buf) };
    if (ext === "txt" || ext === "md" || tipo.startsWith("text/")) return { texto: buf.toString("utf8") };
    if (ext === "pdf" || tipo === "application/pdf") {
      const r = await transcribeDocumentWithAi([{ mimeType: "application/pdf", data: buf }]);
      return "error" in r ? r : { texto: r.text };
    }
  } catch {
    return { error: "No se pudo leer el archivo. Revisa que no esté dañado o protegido con contraseña." };
  }
  if (ext === "doc" || ext === "ppt") return { error: "Guarda el archivo como .docx o .pptx (los formatos antiguos .doc y .ppt no se pueden leer)." };
  return { error: "Formato no admitido. Sube el guion en Word (.docx), PowerPoint (.pptx), PDF o texto (.txt)." };
}
