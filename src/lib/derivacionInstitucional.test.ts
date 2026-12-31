import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "os";
import path from "path";
import PizZip from "pizzip";
import type { InstitutionRow, ReferralRow, StudentRow } from "./types";

// Datos ficticios.
const tmpDb = path.join(os.tmpdir(), `dece-derivacion-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
const INST = "inst-der-1";
const OTRA = "inst-der-2";

let db: import("better-sqlite3").Database;
let mod: typeof import("./derivacionInstitucional");
let docx: typeof import("./derivacionInstitucionalDocx");

beforeAll(async () => {
  vi.stubEnv("DATABASE_FILE", tmpDb);
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
  ({ db } = await import("./db"));
  mod = await import("./derivacionInstitucional");
  docx = await import("./derivacionInstitucionalDocx");
  db.prepare(`INSERT INTO institutions (id, name) VALUES (?, 'Unidad Educativa "Ficticia"'), (?, 'Unidad Educativa Otra')`).run(INST, OTRA);
  db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-1','Analista Inventado','ai@ejemplo.test','h','DECE',?)").run(INST);
});

afterAll(() => {
  vi.unstubAllEnvs();
  try {
    db?.close();
  } catch {}
});

const institucion = {
  id: INST,
  name: 'Unidad Educativa "Ficticia"',
  address: "Av. Inventada y Calle Prueba",
  institution_phone: "032000000",
  dece_coordinator_name: "Coordinadora Inventada",
  seal_image: null,
} as unknown as InstitutionRow;

const estudiante = {
  full_name: "Pruebas Ficticia Zoila Marta",
  document_id: "1799999999",
  birth_date: "2010-05-17",
  gender: "F",
  course: "1ro BGU",
  parallel: "B",
  address: "Calle Imaginaria N12-34",
  nationality: "Ecuatoriana",
  representative: "Representante Inventada",
  rep_phone: "0987654321",
} as unknown as StudentRow;

function derivacion(extra: Partial<ReferralRow> = {}): ReferralRow {
  return {
    id: "ref-1",
    scope: "EXTERNA",
    destination_detail: "SALUD_PUBLICA",
    institution: "Centro de Salud Ficticio",
    referral_date: "2026-12-08",
    referral_number: "001-CZ3-00X00-FIC-DECE-AB-26/27",
    reason: "Motivo ficticio",
    current_situation_history: "Situación inventada, primera línea.\nSegunda línea inventada.",
    background_summary: "Antecedente ficticio.",
    actions_taken: "- Entrevista ficticia\n- Llamada ficticia",
    care_type_required: "Atención ficticia.",
    observations: "Observación ficticia.",
    elaborated_by_name: "Analista Inventado",
    student_age: null,
    student_nationality: null,
    ...extra,
  } as ReferralRow;
}

const usuario = { name: "Analista Inventado", job_title: "Analista DECE", title_prefix: "Psic." };

describe("ficha de derivación de la institución", () => {
  it("se activa solo para la institución que la elige", () => {
    expect(mod.derivacionInstitucionalActiva(INST)).toBe(false);
    mod.setDerivacionInstitucionalActiva(INST, "u-1", true);
    expect(mod.derivacionInstitucionalActiva(INST)).toBe(true);
    expect(mod.derivacionInstitucionalActiva(OTRA)).toBe(false);
    expect(mod.derivacionInstitucionalActiva(null)).toBe(false);
    mod.setDerivacionInstitucionalActiva(INST, "u-1", false);
    expect(mod.derivacionInstitucionalActiva(INST)).toBe(false);
  });

  it("arma los datos del formato desde la derivación, el estudiante y la institución", () => {
    const d = mod.armarDatosDerivacion({ referral: derivacion(), student: estudiante, institution: institucion, elaboradoPor: usuario });
    expect(d.numero).toBe("001-CZ3-00X00-FIC-DECE-AB-26/27");
    expect(d.tipo).toBe("Externa");
    expect(d.articulo).toBe("la estudiante");
    expect(d.institucion).toEqual({ nombre: "Unidad Educativa “Ficticia”", direccionTelefono: "Av. Inventada y Calle Prueba — Telf. 032000000" });
    expect(d.fecha).toBe("08/12/2026");
    expect(d.estudiante).toMatchObject({ edad: "16", fechaNacimiento: "17/05/2010", curso: "1ro BGU “B”", genero: "Femenino", cedula: "1799999999" });
    expect(d.firmas).toEqual({ elaboro: "Psic. Analista Inventado", elaboroCargo: "Analista DECE", autorizo: "Coordinadora Inventada", autorizoCargo: "Coordinador/a DECE" });
    expect(mod.textoIntroduccion(d)).toContain("de la estudiante Pruebas Ficticia Zoila Marta recabada");
  });

  it("marca solo la casilla del destino elegido y pone la entidad a su lado", () => {
    const d = mod.armarDatosDerivacion({ referral: derivacion(), student: estudiante, institution: institucion, elaboradoPor: usuario });
    expect(mod.casilla(d, "SALUD_PUBLICA")).toBe(mod.MARCADA);
    expect(mod.casilla(d, "SALUD_PRIVADA")).toBe(mod.VACIA);
    expect(mod.textoExterna(d, "SALUD_PUBLICA")).toBe("Centro de Salud Ficticio");
    expect(mod.textoExterna(d, "MIES")).toBe("");
    expect(mod.textoOtroInterna(d)).toBe("");

    const interna = mod.armarDatosDerivacion({
      referral: derivacion({ scope: "INTERNA", destination_detail: "RECTORADO_VICERRECTORADO", institution: "" }),
      student: estudiante,
      institution: institucion,
      elaboradoPor: usuario,
    });
    expect(interna.tipo).toBe("Interna");
    expect(mod.casilla(interna, mod.OTROS_INTERNA_IE)).toBe(mod.MARCADA);
    expect(mod.textoOtroInterna(interna)).toBe("Rectorado / Vicerrectorado");
  });

  it("no repite la situación actual como antecedentes y no pierde lo que se escribe en la ficha", () => {
    const armar = (extra: Partial<ReferralRow>, inst: Partial<InstitutionRow> = {}) =>
      mod.armarDatosDerivacion({ referral: derivacion(extra), student: estudiante, institution: { ...institucion, ...inst }, elaboradoPor: usuario });
    // Fichas anteriores: los antecedentes guardaban una copia de la situación actual.
    expect(armar({ background_summary: "Igual.", current_situation_history: "Igual." }).antecedentes).toBe("Familiar: \nSocial: \nAcadémica: ");
    expect(armar({ background_summary: "Familiar: ficticio." }).antecedentes).toBe("Familiar: ficticio.");

    expect(armar({ representative_document_id: "0000000002" }).estudiante.representante).toBe("Representante Inventada — C.I. 0000000002");
    expect(armar({ student_disability: "Visual 40 %" }).estudiante.discapacidad).toBe("Visual 40 %");
    expect(armar({ student_disability: "Ninguna" }).estudiante.discapacidad).toBe("");
    expect(armar({ scope: "INTERNA", destination_detail: "UDAI", institution: "UDAI Ficticia" }).tipo).toBe("Interna — UDAI Ficticia");

    // La coordinación de «Mi institución» manda; sin ella, la autoridad escrita en la ficha.
    expect(armar({ authority_name: "Autoridad Inventada" }).firmas).toMatchObject({ autorizo: "Coordinadora Inventada", autorizoCargo: "Coordinador/a DECE" });
    expect(armar({ authority_name: "Autoridad Inventada" }, { dece_coordinator_name: null }).firmas).toMatchObject({ autorizo: "Autoridad Inventada", autorizoCargo: "Rector/a" });
  });

  it("genera el Word con la estructura del formato", async () => {
    const d = mod.armarDatosDerivacion({ referral: derivacion(), student: estudiante, institution: institucion, elaboradoPor: usuario });
    const buf = await docx.generateDerivacionInstitucionalDocx(d, { nombre: "UNIDAD EDUCATIVA “FICTICIA”", lema: "", anioLectivo: "2026 - 2027", sello: null });
    const xml = new PizZip(buf).file("word/document.xml")!.asText();
    const texto = xml.replace(/<[^>]+>/g, "");
    for (const s of [
      "FICHA DE DERIVACIÓN",
      "Nro. de informe:",
      "DATOS INSTITUCIONALES",
      "INTERNA A LA INSTITUCIÓN EDUCATIVA",
      "INTERNA AL MINISTERIO DE EDUCACIÓN",
      "Unidades especializadas de la policía:",
      "DATOS PERSONALES DE ÉL/LA ESTUDIANTE DERIVADO/A",
      "MOTIVO DE REFERENCIA",
      "Antecedentes familiares, sociales y académicos:",
      "Tipo de atención que se requiere de parte de la entidad interna/externa:",
      "FICHA ELABORADA POR:",
      "AUTORIZADA POR:",
      "RECIBIDA POR:",
      "Centro de Salud Ficticio",
      "Segunda línea inventada.",
      "Coordinadora Inventada",
    ]) {
      expect(texto).toContain(s);
    }
    expect(texto.split(mod.MARCADA).length - 1).toBe(1);
  });
});
