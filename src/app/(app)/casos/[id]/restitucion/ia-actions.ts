"use server";

import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { requireOwnedCase } from "@/lib/scopedDb";
import { logger } from "@/lib/logger";
import { draftRestitutionStrategies, isAiConfigured } from "@/lib/ai";
import { buildCaseContext, caseEntities } from "@/lib/caseContext";
import { pseudonymize, redactName } from "@/lib/aiPrivacy";
import { institucionPorAmie } from "@/lib/catalogoAmie";
import { cargaPorProfesional, consentimientoDelCaso, finDelAnioLectivo } from "@/lib/planIaExpediente";
import { mesAnio } from "@/lib/carePlanAcciones";
import { noEsVictima } from "@/lib/studentRole";
import { armarAcciones, catalogoEstrategias, edadNumero, ejecutoresPorCategoria, leerEstrategias, orientacionPorEdad } from "@/lib/restitucionAcciones";
import { VIOLENCE_MODALITY_OPTIONS, VIOLENCE_TYPE_OPTIONS, legalInstanceLabel, type AccompanimentActionEntry } from "@/lib/restitutionPlan";
import type { CaseFileRow, InstitutionRow, StudentRow } from "@/lib/types";

const titulo = (t: string | null | undefined) =>
  (t || "").toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

const AVISOS = {
  NO_AUTORIZO:
    "El representante NO autorizó la atención psicosocial: en los procesos psicológicos quedan solo la derivación externa, el acta de compromiso, el informe mensual (Art. 21, Acuerdo 00044-A) y la contención en situación de riesgo o de crisis.",
  PENDIENTE: "El consentimiento informado está pendiente de firma: el acompañamiento psicológico del DECE queda sujeto a esa autorización.",
  SIN_REGISTRO: "No hay consentimiento informado registrado: el acompañamiento psicológico del DECE queda sujeto a esa autorización.",
} as const;

export async function generarAccionesRestitucion(params: {
  caseId: string;
  fechaPlan: string;
  victimas: { edad: string; genero: string; nivel: string }[];
  implicados: string[];
  tipos: string[];
  modalidades: string[];
  modalidadOtra: string;
  relacion: string;
  factoresRiesgo: string;
  relato: string;
  /** Instancias legales con fecha o número escritos en el formulario. */
  instancias: string[];
}): Promise<{ acciones?: AccompanimentActionEntry[]; aviso?: string; error?: string }> {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!isAiConfigured()) return { error: "La ayuda de IA todavía no está configurada en este sistema." };
  try {
    requireOwnedCase(params.caseId, institutionId);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Caso no encontrado." };
  }
  const caseFile = db.prepare("SELECT * FROM case_files WHERE id = ?").get(params.caseId) as CaseFileRow;
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(caseFile.student_id) as StudentRow | undefined;
  const institution = db.prepare("SELECT * FROM institutions WHERE id = ?").get(institutionId) as InstitutionRow | undefined;
  const entidades = caseEntities(caseFile, student);
  const nombres = params.implicados.filter((n) => n.trim() && !/desconoc|identific/i.test(n));
  const limpio = (t: string) =>
    nombres.reduce((acc, n) => redactName(acc, n, "[persona implicada]"), pseudonymize((t || "").slice(0, 5000), entidades));

  const fechaPlan = /^\d{4}-\d{2}-\d{2}$/.test(params.fechaPlan) ? params.fechaPlan : new Date().toISOString().slice(0, 10);
  const fin = await finDelAnioLectivo(institutionId, fechaPlan);
  // El consentimiento del caso es el del estudiante: solo rige aquí si es la presunta víctima.
  const otraVictima = noEsVictima(caseFile.student_role);
  const consentimiento = otraVictima ? undefined : consentimientoDelCaso(params.caseId).decision;
  const edades = params.victimas.map((v) => edadNumero(v.edad));
  const etiqueta = (ops: { value: string; label: string }[], v: string[]) => v.map((x) => ops.find((o) => o.value === x)?.label || x).join(", ");
  const violencia = [
    params.tipos.length ? `tipo ${etiqueta(VIOLENCE_TYPE_OPTIONS, params.tipos)}` : "",
    params.modalidades.length ? `modalidad ${etiqueta(VIOLENCE_MODALITY_OPTIONS, params.modalidades)}` : "",
    params.modalidadOtra,
    params.relacion ? `relación de la presunta persona agresora con la víctima: ${params.relacion}` : "",
  ]
    .filter(Boolean)
    .join("; ");

  const res = await draftRestitutionStrategies({
    victimas: limpio(
      params.victimas
        .map((v) => [v.edad ? `${v.edad.replace(/\s*años?/i, "")} años` : "edad no registrada", v.genero, v.nivel].filter(Boolean).join(", "))
        .join(" | ")
    ),
    orientacionEdad: [...new Set(edades.length ? edades : [null])].map((e) => `- ${orientacionPorEdad(e)}`).join("\n"),
    // Con varias víctimas, el catálogo de la menor: sirve para todas.
    catalogo: catalogoEstrategias(edades.length && !edades.includes(null) ? Math.min(...(edades as number[])) : null),
    violencia: limpio(violencia),
    factoresRiesgo: limpio(params.factoresRiesgo),
    relato: limpio(params.relato),
    instancias: params.instancias.map(legalInstanceLabel).join(", "),
    contextoCaso: nombres.reduce((acc, n) => redactName(acc, n, "[persona implicada]"), buildCaseContext(params.caseId, institutionId)),
    estudianteNoEsVictima: otraVictima,
    cargaPorProfesional: cargaPorProfesional(institutionId),
    consentimiento,
  });
  if ("error" in res) {
    logger.warn("plan-restitucion-ia", "la IA no respondió");
    return { error: `La IA no respondió (${res.error}). Puede escribir las estrategias manualmente.` };
  }

  const estrategias = leerEstrategias(res.text, { edades, instancias: params.instancias, sinAutorizacion: consentimiento === "NO_AUTORIZO" });
  if (Object.keys(estrategias).length === 0) return { error: "La IA no devolvió estrategias válidas. Intente de nuevo." };

  const cat = institucionPorAmie(institution?.amie_code);
  const derivacion = otraVictima
    ? undefined
    : (db
        .prepare(
          "SELECT institution FROM referrals WHERE case_file_id = ? AND destination_detail IN ('SALUD_PUBLICA','SALUD_PRIVADA') AND TRIM(COALESCE(institution,'')) <> '' ORDER BY referral_date DESC LIMIT 1"
        )
        .get(params.caseId) as { institution: string } | undefined);
  const acciones = armarAcciones({
    estrategias,
    ejecutores: ejecutoresPorCategoria({
      instancias: params.instancias,
      provincia: titulo(cat?.provincia),
      canton: titulo(cat?.canton),
      distrito: /^\d{2}D\d{2}$/i.exec((institution?.district_code || institution?.district || "").trim())?.[0],
      salud: derivacion?.institution.trim(),
    }),
    numVictimas: params.victimas.length,
    inicio: mesAnio(fechaPlan),
    fin: mesAnio(fin),
  });
  const avisos = [
    consentimiento && consentimiento !== "AUTORIZO" ? AVISOS[consentimiento] : "",
    edades.length === 0 || edades.includes(null) ? "Falta la edad de alguna víctima: escríbala y vuelva a generar para ajustar las estrategias." : "",
    acciones.length < 8 ? "Algún proceso quedó sin propuesta: complételo a mano." : "",
  ].filter(Boolean);
  return { acciones, aviso: avisos.join(" ") || undefined };
}
