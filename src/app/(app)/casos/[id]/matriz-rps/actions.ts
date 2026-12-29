"use server";

import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { cargarCaso } from "@/lib/matrices18d02";
import { buscarEstudiantesRps, type EstudianteRps } from "@/lib/matrizRpsEis";
import type { InstitutionRow } from "@/lib/types";

/** Estudiantes de la propia institución para el bloque de la otra persona del hecho. */
export async function buscarEstudianteParaMatriz(caseId: string, texto: string): Promise<EstudianteRps[]> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const caso = cargarCaso(String(caseId), institutionId);
  if (!caso) return [];
  const ie = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow;
  return buscarEstudiantesRps(caso, ie, String(texto).slice(0, 100));
}
