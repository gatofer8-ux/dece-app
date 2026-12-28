// Archivos de la matriz de casos atendidos: Excel calcado y oficio en Word para la autoridad.
import { db } from "./db";
import { filasDelPeriodo, cursosDeInstitucion, profesionalesDeMatriz, matrizAlDia, type MatrizRow } from "./matrizCasosAtendidosDb";
import { construirExcelMatriz } from "./matrizCasosAtendidosExcel";
import { textoOficioMatriz, normalizar } from "./matrizCasosAtendidos";
import { generateOficioDocx } from "./oficioDocx";
import { getDefaultBodyIntro, OFICIO_DEFAULT_CLOSING_NOTE } from "./oficios";
import type { InstitutionRow, OficioRow } from "./types";

const hoy = () => new Date().toISOString().slice(0, 10);
const institucionDe = (id: string) => db.prepare("SELECT * FROM institutions WHERE id = ?").get(id) as InstitutionRow | undefined;

export function nombreArchivo(m: MatrizRow, ext: string, extra = "", mes: string | null = null) {
  return `MATRIZ_CASOS_ATENDIDOS_DECE_${mes ? `${mes}_` : ""}${m.school_year_name.replace(/[^\w-]+/g, "-")}${extra}_${hoy()}.${ext}`;
}

export async function excelDeMatriz(matriz: MatrizRow, mes: string | null = null): Promise<Buffer> {
  const m = matrizAlDia(matriz);
  const inst = institucionDe(m.institution_id);
  return construirExcelMatriz({
    filas: filasDelPeriodo(m.id, mes),
    cursos: cursosDeInstitucion(m.institution_id, m.id),
    profesionales: profesionalesDeMatriz(m.institution_id, m.id),
    institucion: inst?.name || "",
    anioLectivo: m.school_year_name,
    fechaCorte: hoy(),
    mes,
  });
}

/**
 * Oficio de entrega (para el enlace externo, que no usa el módulo de oficios de SADEX). El número
 * queda punteado: lo asigna el profesional según la numeración de su institución.
 */
export async function oficioDeMatriz(matriz: MatrizRow, firmante: string, soloProfesional?: string, mes: string | null = null): Promise<Buffer> {
  const m = matrizAlDia(matriz);
  const inst = institucionDe(m.institution_id);
  const todas = filasDelPeriodo(m.id, mes);
  const filas = soloProfesional ? todas.filter((f) => normalizar(f.profesional).toUpperCase() === soloProfesional) : todas;
  const t = textoOficioMatriz({
    institucion: inst?.name || "la institución educativa",
    anioLectivo: m.school_year_name,
    fechaCorte: hoy(),
    filas,
    alcance: soloProfesional ? `casos a cargo de ${soloProfesional}` : undefined,
    mes,
  });
  const oficio: OficioRow = {
    id: "matriz",
    institution_id: m.institution_id,
    case_file_id: null,
    student_id: null,
    oficio_number: "……………………………",
    oficio_type: "NOTIFICACION_INFORMATIVA",
    oficio_date: hoy(),
    city: "",
    asunto: t.asunto,
    addressee_name: [inst?.rector_title, inst?.rector_name].filter(Boolean).join(" ") || "……………………………",
    addressee_role: inst?.rector_role || "RECTOR/A",
    addressee_institution: inst?.name || null,
    body_intro: getDefaultBodyIntro("NOTIFICACION_INFORMATIVA"),
    body_content: t.cuerpo,
    closing_note: OFICIO_DEFAULT_CLOSING_NOTE,
    signer_name: firmante,
    signer_role: "PROFESIONAL DECE",
    signatures_json: "[]",
    signature_type: "PENDIENTE",
    created_by: null,
    created_at: hoy(),
    updated_at: hoy(),
  };
  return generateOficioDocx({ oficio, institution: { name: inst?.name } });
}
