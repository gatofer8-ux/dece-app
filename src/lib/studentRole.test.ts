import { describe, expect, it } from "vitest";
import { requiereRolEstudiante, rolParaGuardar, sugerirRolEstudiante, orientacionRol, lineaRolEstudiante, STUDENT_ROLES } from "./studentRole";
import { clasificacionDesdeRiesgo } from "./matrizCasosAtendidos";
import { suggestChecklistCategory } from "./checklists";
import { filaCasoRps, filaTipologia, filaVsEmbarazo, type CasoCompleto } from "./matrices18d02";
import { buildCaseContext } from "./caseContext";
import { db } from "./db";
import type { InstitutionRow } from "./types";

describe("rol del estudiante", () => {
  it("se activa solo en violencia o cuando «Otro» la describe", () => {
    expect(requiereRolEstudiante("VIOLENCIA_ESCOLAR_BULLYING")).toBe(true);
    expect(requiereRolEstudiante("SALUD_MENTAL")).toBe(false);
    expect(requiereRolEstudiante("OTRO", "Pelea en el patio")).toBe(true);
    expect(requiereRolEstudiante("OTRO", "Duelo familiar")).toBe(false);
    expect(rolParaGuardar("PRESUNTA_AGRESORA", "SALUD_MENTAL")).toBeNull();
    expect(rolParaGuardar("POR_DETERMINAR", "VIOLENCIA_SEXUAL")).toBeNull();
    expect(rolParaGuardar("INVENTADO", "VIOLENCIA_SEXUAL")).toBeNull();
  });

  it.each([
    ["El estudiante agredió a su compañero en el recreo", "PRESUNTA_AGRESORA"],
    ["La estudiante le pegó a una compañera", "PRESUNTA_AGRESORA"],
    ["La estudiante fue agredida por un compañero", "PRESUNTA_VICTIMA"],
    ["Refiere que le pegan y le insultan en el aula", "PRESUNTA_VICTIMA"],
    ["Un compañero golpeó a la estudiante", null],
    ["Otro estudiante golpeó a su hermano", null],
    ["Se reporta acoso a su hijo", null],
    ["Su compañero fue golpeado por el estudiante", null],
    ["Se agredieron mutuamente a la salida", "IMPLICACION_MUTUA"],
    ["El estudiante fue testigo de la agresión", "TESTIGO"],
    ["", null],
  ])("sugiere con prudencia: %s", (relato, esperado) => expect(sugerirRolEstudiante(relato)).toBe(esperado));

  it("orienta sin documentos de víctima para la presunta persona agresora", () => {
    const rutas = orientacionRol("PRESUNTA_AGRESORA", "VIOLENCIA_ESCOLAR_BULLYING").pasos.map((p) => p.ruta);
    expect(rutas).toContain("atencion/nueva");
    expect(rutas).not.toContain("restitucion/nueva");
    expect(rutas).not.toContain("acompanamiento-tecnico/nueva");
    for (const r of STUDENT_ROLES) expect(orientacionRol(r, "VIOLENCIA_SEXUAL").pasos.length).toBeGreaterThan(0);
    expect(lineaRolEstudiante("PRESUNTA_AGRESORA")).toMatch(/NO es la víctima/);
    expect(lineaRolEstudiante(null)).toBe("");
  });

  it("no lo clasifica como víctima en la matriz de casos ni en el checklist", () => {
    expect(clasificacionDesdeRiesgo("VIOLENCIA_SEXUAL").detalle).toMatch(/VÍCTIMAS/);
    expect(clasificacionDesdeRiesgo("VIOLENCIA_SEXUAL", "PRESUNTA_AGRESORA")).toEqual({ caso: "PSICOSOCIAL", detalle: "DIFICULTADES COMPORTAMENTALES" });
    expect(suggestChecklistCategory("VIOLENCIA_SEXUAL")).toBe("VIOLENCIA_SEXUAL");
    expect(suggestChecklistCategory("VIOLENCIA_SEXUAL", "PRESUNTA_AGRESORA")).toBe("ATENCION_PSICOSOCIAL");
  });
});

describe("matrices del distrito", () => {
  const ie = { name: "UE Prueba", amie_code: "18H00000" } as InstitutionRow;
  const caso = (student_role: string | null, risk_type = "VIOLENCIA_ESCOLAR_BULLYING") =>
    ({
      caso: { risk_type, student_role, detection_date: "2026-10-01", created_at: "2026-10-01" },
      est: { full_name: "Estudiante Ficticia", document_id: "0000000000", gender: "Femenino", birth_date: "2014-01-01", course: "8VO EGB", nee_types: "[]" },
      atenciones: [],
    }) as unknown as CasoCompleto;
  const rector = { nombre: "", cargo: "" };

  it("mueve al estudiante de víctima a persona infractora", () => {
    const v = filaCasoRps(caso(null), ie);
    expect([v.X, v.AN]).toEqual(["Estudiante Ficticia", ""]);
    const a = filaCasoRps(caso("PRESUNTA_AGRESORA"), ie);
    expect([a.X, a.U, a.V, a.AN, a.AM, a.AO]).toEqual(["", "", null, "Estudiante Ficticia", "0000000000", 12]);
  });

  it("violencia sexual: no cuenta como víctima", () => {
    expect(filaTipologia(caso(null, "VIOLENCIA_SEXUAL"), ie, rector)).toMatchObject({ AW: 1, AX: "Estudiante Ficticia", M: "" });
    expect(filaTipologia(caso("PRESUNTA_AGRESORA", "VIOLENCIA_SEXUAL"), ie, rector)).toMatchObject({ AW: null, AX: "", M: "Estudiante Ficticia" });
    expect(filaTipologia(caso("TESTIGO", "VIOLENCIA_SEXUAL"), ie, rector)).toMatchObject({ AW: null, AX: "", M: "" });
    expect(filaVsEmbarazo(caso(null, "VIOLENCIA_SEXUAL"), ie, "2026-10-31", [])).not.toBeNull();
    expect(filaVsEmbarazo(caso("PRESUNTA_AGRESORA", "VIOLENCIA_SEXUAL"), ie, "2026-10-31", [])).toBeNull();
  });
});

describe("contexto de la IA", () => {
  it("incluye el rol sin identificar al estudiante", () => {
    db.prepare("INSERT INTO institutions (id, name) VALUES ('i-rol', 'UE Ficticia')").run();
    db.prepare("INSERT INTO users (id, name, email, password_hash, role, institution_id) VALUES ('u-rol','Profesional','rol@ejemplo.test','h','DECE','i-rol')").run();
    db.prepare("INSERT INTO students (id, institution_id, full_name, course) VALUES ('s-rol', 'i-rol', 'Zutano Ficticio', '8VO EGB')").run();
    db.prepare(
      "INSERT INTO case_files (id, institution_id, code, student_id, opened_by_id, risk_type, student_role, description) VALUES ('c-rol','i-rol','C-1','s-rol','u-rol','VIOLENCIA_ESCOLAR_BULLYING','PRESUNTA_AGRESORA','d')"
    ).run();
    const ctx = buildCaseContext("c-rol", "i-rol");
    expect(ctx).toMatch(/ROL DEL ESTUDIANTE EN EL HECHO \(presunto\): Presunta persona agresora/);
    expect(ctx).not.toMatch(/Zutano/);
  });
});
