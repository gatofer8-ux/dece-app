import { db } from "@/lib/db";

/** Nombre (con título) y cédula del profesional DECE que firma el consentimiento. */
export function profesionalConsentimiento(userId: string | null | undefined, fallbackName = ""): { nombre: string; cedula: string } {
  const prof = userId
    ? (db.prepare("SELECT name, title_prefix, document_id FROM users WHERE id = ?").get(userId) as
        | { name: string; title_prefix: string | null; document_id: string | null }
        | undefined)
    : undefined;
  if (!prof) return { nombre: fallbackName, cedula: "" };
  return { nombre: `${prof.title_prefix ? prof.title_prefix + " " : ""}${prof.name}`, cedula: prof.document_id || "" };
}
