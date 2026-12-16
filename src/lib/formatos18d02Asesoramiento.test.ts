import { describe, expect, it } from "vitest";
import { datosAsesoramiento18d02, mismaPersona, resumenAsesoramiento, RENGLONES_DE14 } from "./formatos18d02Asesoramiento";
import { datosConstanciasOvp18d02 } from "./formatos18d02Ovp";
import type { AuthorityAdvisoryActRow, StudentRow } from "./types";

const acta = (extra: Partial<AuthorityAdvisoryActRow> = {}): AuthorityAdvisoryActRow =>
  ({
    id: "a1",
    case_file_id: "c1",
    institution_id: "i1",
    act_date: "2026-12-15",
    act_time: "10:00",
    end_time: "11:30",
    act_place: "Rectorado",
    topic: "Cultura de paz",
    issuing_entity: null,
    standard_code: null,
    participants: JSON.stringify([
      { nombre: "Persona Uno", cargo: "Rector/a", funcion: "" },
      { nombre: "Profesional Prueba", cargo: "Analista DECE", funcion: "" },
    ]),
    background: JSON.stringify(["Antecedente uno."]),
    measures: JSON.stringify(["Medida uno", " ", "Medida dos"]),
    advisory_scope: JSON.stringify(["Se revisó la ruta."]),
    conclusion: "Se acogen las recomendaciones.",
    dece_professional_name: "profesional prueba",
    authority_name: "Persona Tres",
    authority_role: "Vicerrector/a",
    created_by: null,
    created_at: "2026-12-15 10:00:00",
    updated_at: "2026-12-15 10:00:00",
    ...extra,
  }) as AuthorityAdvisoryActRow;

describe("ficha de asesoramiento DE14 (18D02)", () => {
  it("llena fecha, horas, personas, renglones, compromisos y firmas sin repetir personas", () => {
    const d = datosAsesoramiento18d02({ act: acta(), numero: 4, ciudad: "Ambato" });
    expect(d).toMatchObject({ numero: "004", ciudad: "Ambato", mes: "diciembre", dia: "15", anio: "2026", tema: "Cultura de paz", hora_inicio: "10h00", hora_fin: "11h30", lugar: "Rectorado" });
    expect(d.personas).toBe("Persona Uno — Rector/a\nProfesional Prueba — Analista DECE");
    expect(d.renglones).toHaveLength(RENGLONES_DE14[0]);
    expect(d.renglones2).toHaveLength(RENGLONES_DE14[1]);
    expect(d.renglones[0].t).toContain("Antecedentes: Antecedente uno.");
    expect(d.compromisos).toHaveLength(7);
    expect(d.compromisos.slice(0, 2)).toEqual([{ texto: "Medida uno", responsable: "", fecha: "" }, { texto: "Medida dos", responsable: "", fecha: "" }]);
    // El profesional DECE ya estaba entre los participantes (sin importar mayúsculas): no se repite.
    expect(d.firmas.slice(0, 3)).toEqual([
      { nombre: "Persona Uno", cargo: "Rector/a" },
      { nombre: "Profesional Prueba", cargo: "Analista DECE" },
      { nombre: "Persona Tres", cargo: "Vicerrector/a" },
    ]);
    expect(d.firmas).toHaveLength(6);
  });

  it("sin datos deja vacío lo que el formato completa a mano", () => {
    const d = datosAsesoramiento18d02({
      act: acta({ topic: null, end_time: null, act_time: null, participants: "[]", background: "[]", advisory_scope: "[]", measures: "[]", conclusion: null, dece_professional_name: null, authority_name: null }),
      numero: 0,
      ciudad: "",
    });
    expect(d.numero).toBe("001");
    expect(d.tema).toBe("");
    expect(d.hora_fin).toBe("");
    expect(d.personas).toBe("");
    expect(d.renglones.every((r) => r.t === "")).toBe(true);
    expect(d.firmas.every((f) => Object.keys(f).length === 0)).toBe(true);
  });

  it("reconoce a la misma persona con o sin títulos y apellidos completos", () => {
    expect(mismaPersona("Dr. Persona Uno", "Persona Uno Ejemplo")).toBe(true);
    expect(mismaPersona("Mgs. Elena Prueba", "elena prueba ficticia")).toBe(true);
    expect(mismaPersona("Persona Uno", "Persona Dos")).toBe(false);
    expect(mismaPersona("Persona", "Persona Dos")).toBe(false);
    const d = datosAsesoramiento18d02({ act: acta({ authority_name: "Dr. Persona Uno Ejemplo", authority_role: "Rector Institucional" }), numero: 1, ciudad: "" });
    expect(d.firmas.slice(0, 3)).toEqual([
      { nombre: "Dr. Persona Uno Ejemplo", cargo: "Rector/a" },
      { nombre: "Profesional Prueba", cargo: "Analista DECE" },
      {},
    ]);
  });

  it("el resumen junta antecedentes, asesoramiento y conclusión", () => {
    expect(resumenAsesoramiento(acta())).toBe("Antecedentes: Antecedente uno.\nAsesoramiento brindado: Se revisó la ruta.\nConclusión: Se acogen las recomendaciones.");
  });
});

describe("constancia OVP (18D02)", () => {
  const est = (extra: Partial<StudentRow>) =>
    ({ id: "s", full_name: "Estudiante Ficticio", document_id: "1800000001", course: "10.° EGB", parallel: "A", jornada: "MATUTINA", representative: "Representante Ficticio", representative_document_id: "1800000000", rep_phone: "0990000000", legal_guardian: null, ...extra }) as StudentRow;

  it("una constancia por estudiante y solo la última sin salto de página", () => {
    const d = datosConstanciasOvp18d02([est({}), est({ full_name: "Otro Ficticio", representative: null, legal_guardian: "Tutor Legal" })], {
      anioLectivo: "2026-2027",
      ciudad: "Ambato",
      fechaFirma: "15 de abril de 2027",
    });
    expect(d.constancias).toHaveLength(2);
    expect(d.constancias[0]).toMatchObject({ rep: "Representante Ficticio", rep_ci: "1800000000", estudiante: "Estudiante Ficticio", paralelo: "A", jornada: "matutina", anio_lectivo: "2026-2027", ultima: false });
    expect(String(d.constancias[0].curso)).toMatch(/^10/);
    expect(d.constancias[1]).toMatchObject({ rep: "Tutor Legal", ultima: true });
  });

  it("sin estudiantes entrega una constancia en blanco", () => {
    const d = datosConstanciasOvp18d02([], { anioLectivo: "2026-2027", ciudad: "", fechaFirma: "" });
    expect(d.constancias).toEqual([{ anio_lectivo: "2026-2027", ciudad: "", fecha_firma: "", ultima: true }]);
  });
});
