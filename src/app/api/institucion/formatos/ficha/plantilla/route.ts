import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getFichaTemplate } from "@/lib/studentFichaTemplateStore";

export async function GET() {
  const session = await getSession();
  if (!session?.user || !["ADMIN", "DECE"].includes(session.user.role) || !session.user.institution_id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const tpl = getFichaTemplate(session.user.institution_id);
  if (!tpl) return NextResponse.json({ error: "Tu institución no tiene formato propio de ficha." }, { status: 404 });
  return new NextResponse(tpl.data, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${tpl.name.replace(/"/g, "")}"`,
    },
  });
}
