import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { rellenar18d02 } from "./formatos18d02";
import {
  conAnios,
  datosCirculo18d02,
  datosExtramural18d02,
  datosInformeVictimas18d02,
  datosPlanRestitucion18d02,
  datosSeguimientoBimensual18d02,
  edadAniosMeses,
  factoresDeRiesgo,
  fechaGuiones,
  horasMinutos,
  instanciasLegales18d02,
  lineasEjecutor,
  parseCompromisos,
  parrafos,
} from "./formatos18d02Proteccion";
import type {
  BimonthlyReportRow,
  CaseAccompanimentReportRow,
  CaseRestitutionPlanRow,
  RestorativeCircleFichaRow,
  StudentRow,
} from "./types";

const texto = (buf: Buffer) =>
  (new PizZip(buf).file("word/document.xml")!.asText().match(/<w:t[^>]*>[^<]*<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, ""))
    .join("");

const estudiante = {
  id: "st-1",
  full_name: "PÉREZ LÓPEZ ANA MARÍA",
  document_id: "0000000000",
  birth_date: "2012-05-20",
  gender: "FEMENINO",
  course: "10mo EGB",
  parallel: "A",
  jornada: "MATUTINA",
  representative: "Representante Ficticia",
  rep_phone: "0990000000",
} as unknown as StudentRow;

const institucion = { name: "Unidad Educativa Ficticia", amie_code: "", address: "Calle de prueba" };

describe("utilidades del lote C", () => {
  it("párrafos con un renglón en blanco si no hay texto", () => {
    expect(parrafos("a\n\n b ")).toEqual(["a", "b"]);
    expect(parrafos(null)).toEqual([""]);
  });

  it("edad, fechas y tiempos", () => {
    expect(conAnios("14")).toBe("14 años");
    expect(conAnios("14 años")).toBe("14 años");
    expect(fechaGuiones("2026-12-05")).toBe("05-12-2026");
    expect(fechaGuiones("Hasta finalizar el proceso")).toBe("Hasta finalizar el proceso");
    expect(horasMinutos(75)).toBe("1 hora 15 minutos");
    expect(horasMinutos(40)).toBe("0 horas 40 minutos");
    expect(horasMinutos(null)).toBe("");
    expect(edadAniosMeses("2012-05-20", "2026-12-15")).toEqual({ anios: "14", meses: "6" });
    expect(edadAniosMeses("2012-05-20", "2026-05-19")).toEqual({ anios: "13", meses: "11" });
    expect(edadAniosMeses("", "2026-12-15")).toEqual({ anios: "", meses: "" });
  });

  it("reparte los factores de riesgo en las líneas del formato sin perder texto", () => {
    const f = factoresDeRiesgo(
      "Factores de riesgo individual:\n- Baja autoestima\n- Aislamiento\n\nFactores de riesgo familiar:\n- \n\nFactores de riesgo comunitario:\n- Microtráfico"
    );
    expect(f.riesgo_individual).toBe("Baja autoestima; Aislamiento");
    expect(f.riesgo_familiar).toBe("");
    expect(f.riesgo_otros).toEqual(["Factores de riesgo comunitario: Microtráfico"]);
    // Texto sin rótulos: no se adivina a qué línea va; se conserva aparte.
    expect(factoresDeRiesgo("Vulnerabilidad en el entorno.").riesgo_otros).toEqual(["Vulnerabilidad en el entorno."]);
  });

  it("instancias legales: las cuatro del formato en orden y las demás al final", () => {
    const filas = instanciasLegales18d02([
      { instancia: "FISCALIA", fecha_denuncia: "2026-12-01", numero_denuncia: "N-1", medidas: "Boleta", estado: "EN_TRAMITE" },
      { instancia: "DINAPEN", fecha_denuncia: "", numero_denuncia: "", medidas: "", estado: "" },
    ]);
    expect(filas.map((f) => f.instancia)).toEqual([
      "Distrito Educativo (JDRC)", "Fiscalía", "Junta Cantonal de Protección de Derechos", "Otras Instancias Judiciales", "DINAPEN",
    ]);
    expect(filas[1]).toMatchObject({ fecha_denuncia: "01/12/2026", numero_denuncia: "N-1", estado: "En tramite" });
    expect(filas[0].numero_denuncia).toBe("");
  });

  it("líneas del ejecutor: la viñeta del formato para las que empiezan con •", () => {
    expect(lineasEjecutor("Texto\n• DECE")).toEqual([{ vineta: false, texto: "Texto" }, { vineta: true, texto: "DECE" }]);
    expect(lineasEjecutor("")).toEqual([{ vineta: false, texto: "" }]);
  });

  it("compromisos: hasta tres por grupo y sin filas vacías", () => {
    const c = parseCompromisos(JSON.stringify({ prof: [{ compromiso: "a", plazo: "" }, { compromiso: "", plazo: "" }, {}, { compromiso: "d" }, { compromiso: "e" }, { compromiso: "f" }] }));
    expect(c.prof.map((x) => x.compromiso)).toEqual(["a", "d", "e"]);
    expect(c.est).toEqual([]);
    expect(parseCompromisos("{roto").rep).toEqual([]);
  });
});

describe("informe de acompañamiento a víctimas 18D02", () => {
  const report = {
    report_number: "DECE-001",
    report_date: "2026-12-15",
    student_full_name: "PÉREZ LÓPEZ ANA MARÍA",
    student_age: "14",
    indicators_json: JSON.stringify({ signos_comportamiento: ["Baja autoestima"], conductas_ie_otros: "Se aísla" }),
    risk_protection_json: JSON.stringify({ familiares_proteccion: ["Fomentar el diálogo familiar"], familiares_proteccion_otros: "Abuela presente" }),
    ext_referral_json: JSON.stringify({ selected: ["Fiscalía"] }),
    psychosocial_referral_json: JSON.stringify({ entries: [{ option: "Hospitales", name: "Hospital Ficticio" }] }),
    professional_signing: "Psic. Prueba",
  } as unknown as CaseAccompanimentReportRow;

  it("marca las referencias y conserva los «otros»", () => {
    const d = datosInformeVictimas18d02({ report, institution: { name: "UE Ficticia", amie_code: "18H0" } });
    expect(d.x_fiscalia).toBe("X");
    expect(d.x_juzgados).toBe("");
    expect(d.x_hospitales).toBe("X");
    expect(d.n_hospitales).toBe("Hospital Ficticio");
    expect(d.edad).toBe("14 años");
    expect(d.fisicos).toEqual(["", ""]);
    expect(d.conductas_otros).toBe("Se aísla");
    expect(d.fam_proteccion).toEqual(["Fomentar el diálogo familiar", "Otros: Abuela presente"]);
    expect(d.fecha_firma).toBe("15/12/2026");
  });

  it("se llena con los datos", () => {
    const t = texto(rellenar18d02("informe_victimas", datosInformeVictimas18d02({ report, institution: { name: "UE Ficticia", amie_code: "18H0" } })));
    expect(t).toContain("PÉREZ LÓPEZ ANA MARÍA");
    expect(t).toContain("Hospital Ficticio");
    expect(t).toContain("Otros: Abuela presente");
    expect(t).not.toMatch(/[{}]/);
  });
});

describe("plan de acompañamiento y restitución 18D02", () => {
  const plan = {
    school_year: "2026-2027",
    elaboration_date: "2026-12-15",
    risk_factors: "Factores de riesgo individual:\n- Baja autoestima",
    violence_types: '["PSICOLOGICA"]',
    violence_modality: '["OTROS"]',
    violence_modality_other: "Virtual",
    perpetrator_relation: "Familiar",
    victims: "[]",
    perpetrators: "[]",
    report_narrative: "Primer hecho.\nSegundo hecho.",
    legal_instances: "[]",
    accompaniment_actions: JSON.stringify([
      { categoria: "LEGAL", ejecutor: "* Unidad Jurídica * Junta Cantonal", num_personas: "1", fecha_inicio: "2026-12-05", fecha_fin: "Hasta finalizar el proceso" },
    ]),
    prepared_by_name: "Psic. Prueba",
    prepared_date: "2026-12-15",
  } as unknown as CaseRestitutionPlanRow;

  it("sin víctimas en el plan usa las iniciales de la del caso y no inventa a la persona implicada", () => {
    const d = datosPlanRestitucion18d02({ plan, student: estudiante, institution: institucion });
    expect(d.victimas).toEqual([
      { iniciales: "P.L.A.M.", cedula: "0000000000", edad: "14 años", genero: "Mujer", nivel: expect.stringContaining("jornada matutina") },
    ]);
    expect(d.implicados).toEqual([{}]);
    expect(d.total_victimas).toBe("1");
    expect(d.x_psicologica).toBe("X");
    expect(d.x_fisica).toBe("  ");
    expect(d.x_m_otros).toBe("X");
    expect(d.acciones[0]).toEqual({ titulo: "Acompañamiento legal", ejecutor: "Unidad Jurídica\nJunta Cantonal", personas: "1", inicio: "05-12-2026", fin: "Hasta finalizar el proceso" });
    expect(d.telefono_autoridad).toBe("");
    expect(d.correo_ie).toBe("");
  });

  it("nivel de la víctima: el registrado o, si es el o la estudiante del caso, su curso", () => {
    const victims = JSON.stringify([
      { iniciales: "P.L.", cedula: "0000000000", edad: "14", genero: "F" },
      { iniciales: "X.Y.", cedula: "1111111111", edad: "13", genero: "M" },
      { iniciales: "Z.Z.", cedula: "", edad: "12", genero: "M", nivel_instruccion: "8vo EGB" },
    ]);
    const d = datosPlanRestitucion18d02({ plan: { ...plan, victims } as CaseRestitutionPlanRow, student: estudiante, institution: institucion });
    expect(d.victimas.map((v: { nivel: string }) => v.nivel)).toEqual([expect.stringContaining("jornada matutina"), "", "8vo EGB"]);
  });

  it("se llena con los datos y sin el caso de ejemplo", () => {
    const t = texto(rellenar18d02("plan_restitucion", datosPlanRestitucion18d02({ plan, student: estudiante, institution: institucion })));
    expect(t).toContain("Año lectivo 2026-2027");
    expect(t).toContain("P.L.A.M.");
    expect(t).toContain("Segundo hecho.");
    expect(t).toContain("Fecha de elaboración: 15/12/2026");
    expect(t).toContain("Baja autoestima");
    expect(t).not.toMatch(/Celiano|esposo de la hermana|1111111|[{}]/);
  });
});

describe("seguimiento bimensual 18D02", () => {
  it("una fila por proceso con sus líneas", () => {
    const report = {
      school_year_text: "2026-2027",
      period_months: "Noviembre - Diciembre",
      institution_name: "UE Ficticia",
      amie_code: "18H0",
      victim_initials: "A.B.",
      processes_data: JSON.stringify([{ id: "1", process_name: "Acompañamiento legal", executed_by: "Seguimiento:\n• Fiscalía", beneficiaries_count: "1", start_date: "2026-11-02", end_date: "En proceso" }]),
      elaborated_by_name: "Psic. Prueba",
    } as unknown as BimonthlyReportRow;
    const d = datosSeguimientoBimensual18d02({ report });
    expect(d.procesos[0].inicio).toBe("02/11/2026");
    const t = texto(rellenar18d02("seguimiento_bimensual", d));
    expect(t).toContain("Año lectivo 2026-2027 (Meses: Noviembre - Diciembre)");
    expect(t).toContain("Fiscalía");
    expect(t).not.toMatch(/Se debe indicar|[{}]/);
  });
});

describe("ficha de círculo restaurativo 18D02", () => {
  it("cada apartado en su lugar; sin dato, un renglón para escribir", () => {
    const ficha = {
      center_name: "",
      district_name: "18D02",
      facilitator_name: "Psic. Prueba",
      circle_type: "Reactivo",
      circle_modality: "grupal",
      participants_count: "12",
      participant_type: "Estudiantes de 9.º A",
      circle_date: "2026-12-15",
      diagnostico: "Conflicto en el aula",
      q_actions: "¿Cómo reparamos?",
    } as unknown as RestorativeCircleFichaRow;
    const d = datosCirculo18d02({ ficha, institution: { name: "UE Ficticia", dece_coordinator_title: "Mg.", dece_coordinator_name: "Coordinadora Prueba" } });
    expect(d.centro).toBe("UE Ficticia");
    expect(d.coordinador).toBe("Mg. Coordinadora Prueba");
    expect(d.tipo).toBe("Reactivo (grupal)");
    expect(d.objetivo).toEqual([""]);
    const t = texto(rellenar18d02("circulo", d));
    expect(t).toContain("Estudiantes de 9.º A");
    expect(t).toContain("¿Cómo reparamos?");
    expect(t).toContain("Nombre: Mg. Coordinadora Prueba");
    expect(t).not.toMatch(/[{}]/);
  });
});

describe("ficha de acompañamiento extramural 18D02", () => {
  const visit = {
    visit_date: "2026-12-15T10:00",
    address: "Barrio de prueba",
    housing_conditions: "Casa de bloque",
    family_dynamics: "",
    travel_minutes: 40,
    duration_minutes: 75,
    reason: "Inasistencias",
    diag_done: "SI",
    rep_interview_done: "NO",
    intervention_types: '["FAMILIAR"]',
    commitments_json: JSON.stringify({ est: [{ compromiso: "Asistir a clases", plazo: "Permanente" }] }),
    observations: "Sin novedades",
  };

  it("arma la ficha con lo registrado", () => {
    const d = datosExtramural18d02({ visit, student: estudiante, institution: { name: "UE Ficticia", amie_code: "18H0" }, profesional: "Psic. Prueba" });
    expect(d).toMatchObject({
      fecha: "15/12/2026",
      edad_anios: "14",
      edad_meses: "6",
      movilizacion: "0 horas 40 minutos",
      duracion: "1 hora 15 minutos",
      x_diag_si: "X",
      x_diag_no: "",
      x_rep_no: "X",
      x_est_si: "",
      x_est_no: "",
      x_familiar: "X",
      x_individual: "",
      est1: "Asistir a clases",
      est1_plazo: "Permanente",
      prof1: "",
      observaciones: "Sin novedades\nCondiciones de vivienda: Casa de bloque",
    });
    const t = texto(rellenar18d02("extramural", d));
    expect(t).toContain("Asistir a clases");
    expect(t).toContain("Familiar: (X)");
    expect(t).toContain("Individual: (…)");
    expect(t).not.toMatch(/[{}]/);
  });
});
