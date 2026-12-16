import { NextResponse } from "next/server";
import { getSession, institucionParaApi } from "@/lib/session";
import { getInterviewTemplate } from "@/lib/entrevistaPreguntasFormat";

export async function GET() {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const institutionId = institucionParaApi(session, ["ADMIN", "DECE"]);
  if (!institutionId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const tpl = getInterviewTemplate(institutionId);
  if (!tpl) return NextResponse.json({ error: "Tu institución no tiene plantilla propia." }, { status: 404 });
  return new NextResponse(tpl.data, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${tpl.name.replace(/"/g, "")}"`,
    },
  });
}
