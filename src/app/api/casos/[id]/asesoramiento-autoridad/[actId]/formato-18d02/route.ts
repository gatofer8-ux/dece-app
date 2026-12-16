import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/lib/db";
import { datosInstitucion18d02, rellenar18d02, respuestaDocx18d02, usaFormatos18d02 } from "@/lib/formatos18d02";
import { datosAsesoramiento18d02 } from "@/lib/formatos18d02Asesoramiento";
import type { AuthorityAdvisoryActRow, InstitutionRow } from "@/lib/types";

/** Ficha de asesoramientos a autoridades / instancias (E.D4.C1.DE14.) del Distrito 18D02. */
export async function GET(_req: Request, { params }: { params: { id: string; actId: string } }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!["ADMIN", "DECE"].includes(session.user.role)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const institutionId = session.user.institution_id;
  if (!usaFormatos18d02(institutionId)) {
    return NextResponse.json({ error: "Este formato es el del Distrito 18D02." }, { status: 404 });
  }
  const act = db
    .prepare("SELECT * FROM authority_advisory_acts WHERE id = ? AND case_file_id = ? AND institution_id = ?")
    .get(params.actId, params.id, institutionId) as AuthorityAdvisoryActRow | undefined;
  if (!act) return NextResponse.json({ error: "Acta no encontrada" }, { status: 404 });

  // Nº de ficha: orden del acta entre las de la institución (por fecha y registro).
  const { n } = db
    .prepare(
      `SELECT COUNT(*) AS n FROM authority_advisory_acts
       WHERE institution_id = ? AND (act_date < ? OR (act_date = ? AND (created_at < ? OR (created_at = ? AND id <= ?))))`
    )
    .get(institutionId, act.act_date, act.act_date, act.created_at, act.created_at, act.id) as { n: number };

  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined;
  const buf = rellenar18d02("asesoramiento_autoridad", datosAsesoramiento18d02({ act, numero: n, ciudad: datosInstitucion18d02(ie).ciudad }));
  return respuestaDocx18d02(buf, `Ficha_Asesoramiento_Autoridad_${String(n).padStart(3, "0")}_${act.act_date.slice(0, 10)}.docx`);
}
