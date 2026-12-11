import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { getSession } from "@/lib/session";
import { resolveAttachmentPath } from "@/lib/uploads";
import { getEvidence, parseEvidencePages } from "@/lib/evidence/store";

export const dynamic = "force-dynamic";

const VIEW_ROLES = new Set(["SUPERADMIN", "ADMIN", "DECE", "AUTORIDAD"]);

/** Descarga (o muestra, con ?inline=1) el archivo original de una evidencia. ?p=N para la página N (0 = primera). */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session?.user?.institution_id || !VIEW_ROLES.has(session.user.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const row = getEvidence(params.id, session.user.institution_id);
  if (!row) return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });

  const pageIdx = Math.max(0, Number(req.nextUrl.searchParams.get("p") || 0) || 0);
  const page =
    pageIdx === 0
      ? { filename: row.filename, path: row.path, mime_type: row.mime_type || "application/octet-stream" }
      : parseEvidencePages(row)[pageIdx - 1];
  if (!page) return NextResponse.json({ error: "Página no encontrada" }, { status: 404 });

  const fullPath = resolveAttachmentPath(page.path);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "El archivo ya no está disponible en el servidor" }, { status: 404 });
  }
  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const buffer = fs.readFileSync(fullPath);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": page.mime_type || "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(page.filename)}`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
