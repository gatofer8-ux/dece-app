import { NextResponse } from "next/server";
import { getSession, institucionParaApi } from "@/lib/session";
import { getFichaTemplate } from "@/lib/studentFichaTemplateStore";

export async function GET() {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const institutionId = institucionParaApi(session, ["ADMIN", "DECE"]);
  if (!institutionId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const tpl = getFichaTemplate(institutionId);
  if (!tpl) return NextResponse.json({ error: "Tu institución no tiene formato propio de ficha." }, { status: 404 });
  return new NextResponse(tpl.data, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${tpl.name.replace(/"/g, "")}"`,
    },
  });
}
