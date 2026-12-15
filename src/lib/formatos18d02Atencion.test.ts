import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { rellenar18d02 } from "./formatos18d02";
import {
  datosActaSocializacion18d02,
  datosDerivacion18d02,
  datosEntrevistaLibre18d02,
  datosEntrevistaSemi18d02,
  datosOficioDerivacion18d02,
  datosPlanAtencion18d02,
  esDerivacionExterna18d02,
  generoDe,
  iniciales,
  listaConLetras,
  parentescoDe,
  repartirRenglones,
  respuestasPorColumna,
} from "./formatos18d02Atencion";
import type { CaseCarePlanRow, CaseInterviewRow, InstitutionRow, ReferralRow, SocializationActRow, StudentRow, UserRow } from "./types";

const texto = (buf: Buffer) =>
  (new PizZip(buf).file("word/document.xml")!.asText().match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, "")).join("");

const estudiante = {
  id: "s1", full_name: "Ana Prueba Ficticia", document_id: "1800000000", birth_date: "2012-03-01", gender: "F",
  course: "10mo EGB", parallel: "A", jornada: "MATUTINA", representative: "María Ficticia", rep_phone: "0990000000",
  representative_document_id: "1800000001", mother_name: "María Ficticia", mother_document_id: "1800000001",
  father_name: "Pedro Ficticio", father_document_id: "1800000002", nationality: null, disability_card_detail: null, address: "Calle 1",
} as unknown as StudentRow;
const institucion = {
  id: "", name: "Unidad Educativa de Prueba", acronym: "UEP", address: "Av. Ficticia 1", institution_phone: "032000000",
  rector_title: "Mg.", rector_name: "Autoridad Ficticia", rector_role: "Rectora", amie_code: null,
} as unknown as InstitutionRow;
const usuario = { name: "Profesional Ficticio", title_prefix: "Psic.", role: "DECE", job_title: "Analista DECE", email: "p@ejemplo.ec", phone: "0991111111", phone_ext: "" } as unknown as UserRow;

describe("utilidades del lote B", () => {
  it("reconoce el género sin suponerlo", () => {
    expect(generoDe("FEMENINO")).toBe("F");
    expect(generoDe("m")).toBe("M");
    expect(generoDe("")).toBeNull();
  });
  it("iniciales sin títulos", () => {
    expect(iniciales("Psic. Ana María Pérez")).toBe("AMP");
    expect(iniciales("")).toBe("");
  });
  it("reparte el texto en renglones y nunca lo corta", () => {
    const r = repartirRenglones("uno dos tres cuatro cinco seis", 2, 10);
    expect(r).toHaveLength(2);
    expect(r.join(" ")).toBe("uno dos tres cuatro cinco seis");
    expect(repartirRenglones("", 3, 10)).toEqual(["", "", ""]);
  });
  it("numera listas con letras y deja una fila vacía si no hay nada", () => {
    expect(listaConLetras(["• primero", "2) segundo"])).toEqual([{ texto: "a) primero" }, { texto: "b) segundo" }]);
    expect(listaConLetras([""])).toEqual([{ texto: "" }]);
  });
});

describe("derivación 18D02", () => {
  const referral = {
    id: "r1", destination_detail: "SALUD_PUBLICA", institution: "Centro de Salud Ficticio", referral_date: "2026-12-15",
    reason: "Motivo de prueba", background_summary: "Antecedente", current_situation_history: "Historia", actions_taken: "Acciones",
    care_type_required: "Psicológica", observations: "", elaborated_by_name: "", student_age: null, student_disability: null,
    student_nationality: null, representative_document_id: null, authority_name: null, referral_number: null,
  } as unknown as ReferralRow;

  it("solo la derivación externa usa el formato distrital", () => {
    expect(esDerivacionExterna18d02(referral)).toBe(true);
    expect(esDerivacionExterna18d02({ destination_detail: "UDAI" })).toBe(false);
    expect(esDerivacionExterna18d02({ destination_detail: null })).toBe(false);
  });

  it("marca el destino y no inventa nacionalidad ni discapacidad", () => {
    const d = datosDerivacion18d02({ referral, student: estudiante, institution: institucion, user: usuario });
    expect(d.x_salud_publica).toBe("X");
    expect(d.x_policia).toBe("");
    expect(d.nacionalidad).toBe("");
    expect(d.discapacidad).toBe("");
    expect(d.historia).toBe("Antecedente\nHistoria");
    const repetida = datosDerivacion18d02({ referral: { ...referral, current_situation_history: "Antecedente" }, student: estudiante, institution: institucion, user: usuario });
    expect(repetida.historia).toBe("Antecedente");
    expect(d.genero).toBe("Femenino");
    expect(d.elaborado).toBe("Psic. Profesional Ficticio");
    expect(d.autoridad).toBe("Mg. Autoridad Ficticia");
    const t = texto(rellenar18d02("derivacion", d));
    expect(t).toContain("ANA PRUEBA FICTICIA");
    expect(t).toContain("Motivo de prueba");
  });

  it("el oficio concuerda en género y lleva el destino", () => {
    const d = datosOficioDerivacion18d02({ referral, student: estudiante, institution: institucion, user: usuario });
    expect(d.al_estudiante).toBe("a la estudiante");
    expect(d.destino).toBe("Centro de Salud Ficticio");
    expect(d.cargo_autoridad).toBe("Rectora");
    expect(d.iniciales_elaborado).toBe("PF");
    expect(d.institucion_corta).toBe("UEP");
    const largo = datosOficioDerivacion18d02({ referral, student: estudiante, institution: { ...institucion, rector_role: "Rector(a) de la Unidad Educativa" }, user: usuario });
    expect(largo.institucion_corta).toBe("");
    const t = texto(rellenar18d02("oficio_derivacion", d));
    expect(t).toContain("Derivación a Centro de Salud Ficticio");
    expect(t).not.toMatch(/[{}]/);
  });
});

describe("plan de atención 18D02", () => {
  const plan = {
    plan_date: "2026-12-15", jornada: "MATUTINA", tutor_name: "Tutor Ficticio", diagnosis_summary: "Resumen",
    intervention_types: JSON.stringify(["INDIVIDUAL", "GRUPAL"]),
    actions: JSON.stringify([{ accion: "Sesión individual", profesional: "DECE", tiempo: "1 vez al mes", observaciones: "" }]),
  } as unknown as CaseCarePlanRow;
  it("marca los tipos de intervención y completa las cinco filas del formato", () => {
    const d = datosPlanAtencion18d02({ plan, student: estudiante, institution: institucion, professional: usuario });
    expect([d.x_individual, d.x_familiar, d.x_grupal]).toEqual(["X", "", "X"]);
    expect(d.acciones).toHaveLength(5);
    expect(d.acciones[0].accion).toBe("Sesión individual");
    for (const p of ["plan_atencion", "plan_atencion_nee"] as const) {
      const t = texto(rellenar18d02(p, d));
      expect(t).toContain("Sesión individual");
      expect(t).not.toMatch(/[{}]/);
    }
  });
});

describe("entrevistas 18D02", () => {
  it("libre relato: marca casillas y solo pone cédula del representante registrado", () => {
    const interview = {
      interviewee_full_name: "Ana Prueba Ficticia", interviewee_cedula: "", age: "", application_date: "2026-12-15",
      family_relation: "Regular", emotional_state: "Triste, Llanto fácil", social_relations: "Aislado", bullying_history: 1,
      academic_history: "Bueno", summary: "Resumen de prueba", recommendations: "Recomendación", commitment: "Compromiso",
      representative_name: "María Ficticia",
    } as unknown as CaseInterviewRow;
    const d = datosEntrevistaLibre18d02({ interview, student: estudiante, institutionId: null, professionalName: "Profesional Ficticio" });
    expect(d.f_regular).toBe("X");
    expect(d.f_buena).toBe(" ");
    expect(d.e_llanto).toBe("X");
    expect(d.acoso).toBe("X");
    expect(d.firma_ci).toBe("1800000001");
    expect(d.edad).toBe("14 años");
    const otro = datosEntrevistaLibre18d02({ interview: { ...interview, representative_name: "Otra Persona" }, student: estudiante, institutionId: null, professionalName: "" });
    expect(otro.firma_ci).toBe("");
    expect(texto(rellenar18d02("entrevista_libre", d))).toContain("Resumen de prueba");
    const libre = datosEntrevistaLibre18d02({
      interview: { ...interview, family_relation: "Convive con sus padres", emotional_state: "Tranquila, colaboradora" },
      student: estudiante, institutionId: null, professionalName: "",
    });
    const resumen = Array.from({ length: 24 }, (_, i) => libre[`r${i + 1}`]).join(" ");
    expect(resumen).toContain("Relación familiar: Convive con sus padres");
    expect(resumen).toContain("Estado emocional: Tranquila, colaboradora");
    expect(libre.f_buena).toBe(" ");
  });

  it("semiestructurada: cada respuesta va bajo su sección y las vacías dejan renglones", () => {
    const structure = {
      title: "",
      sections: [
        { id: "A", title: "", visible: true, questions: [{ id: "a1", text: "¿Motivo?", visible: true }] },
        { id: "B", title: "", visible: false, questions: [{ id: "b1", text: "¿Oculta?", visible: true }] },
        { id: "C", title: "", visible: true, questions: [{ id: "c1", text: "¿Hogar?", visible: true }] },
      ],
    };
    const cols = respuestasPorColumna(structure, { a1: "Respuesta A", b1: "No debe salir", c1: "Respuesta C" });
    expect(cols.a).toEqual([{ pregunta: "¿Motivo?", respuesta: "Respuesta A" }]);
    expect(cols.b.every((r) => !r.respuesta)).toBe(true);
    expect(cols.c[0].respuesta).toBe("Respuesta C");
    const rep = datosEntrevistaSemi18d02({ tipo: "REPRESENTANTE", structure, answers: { a1: "Respuesta A" }, entrevistado: "Pedro Ficticio", student: estudiante, fechaIso: "2026-12-15" });
    expect(rep.parentesco).toBe("Padre");
    expect(rep.cedula).toBe("1800000002");
    expect(rep.representante).toBe("");
    expect(parentescoDe("Desconocido", estudiante)).toBe("");
    const t = texto(rellenar18d02("entrevista_representantes", rep));
    expect(t).toContain("Respuesta A");
    expect(t).not.toContain("No debe salir");
    const est = datosEntrevistaSemi18d02({ tipo: "ESTUDIANTE", structure, answers: {}, entrevistado: "", student: estudiante, fechaIso: null });
    expect(texto(rellenar18d02("entrevista_estudiantes", est))).toContain("Ana Prueba Ficticia");
  });
});

describe("acta de socialización 18D02", () => {
  const act = {
    act_date: "2026-12-15", act_place: "Sala de profesores", vulnerability_type: "Riesgo de prueba", curricular_adaptation_grade: "Ninguna",
    agreements: JSON.stringify(["Acuerdo uno", "Acuerdo dos"]), normative_text: "Base legal", psychosocial_strategies: "- Estrategia uno\n- Estrategia dos",
    teacher_signatures: JSON.stringify([{ asignatura: "Matemática", docente: "Docente Uno" }, { asignatura: "Lengua", docente: "Docente Dos" }, { asignatura: "", docente: "" }]),
    prepared_by_name: "Psic. Profesional Ficticio", received_by_name: "Tutor Ficticio", received_by_role: "Tutor del curso",
  } as unknown as SocializationActRow;
  it("arma asistentes, listas y la respuesta educativa del formato", () => {
    const d = datosActaSocializacion18d02({ act, student: estudiante, institution: institucion, user: usuario });
    expect(d.ajuste).toBe("NO REQUIERE");
    expect(d.tutor).toBe("Tutor Ficticio");
    expect(d.docente1).toBe("Docente Uno");
    expect(d.docentes[0].docente).toBe("Docente Dos");
    expect(d.docentes.length).toBeGreaterThanOrEqual(4);
    expect(d.acuerdos[1].texto).toBe("b) Acuerdo dos");
    expect(d.recomendaciones[0].texto).toBe("a) Estrategia uno");
    expect(d.de_estudiante).toBe("de la estudiante");
    const t = texto(rellenar18d02("acta_socializacion", d));
    expect(t).toContain("ANA PRUEBA FICTICIA");
    expect(t).toContain("b) Acuerdo dos");
    expect(t).not.toMatch(/EXTORSION|OTROS EJEMPLOS|XXXX|[{}]/);
  });
});
