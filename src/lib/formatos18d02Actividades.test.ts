import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { rellenar18d02 } from "./formatos18d02";
import {
  TIPOS_ACTIVIDAD_18D02,
  claveGrupo,
  datosAgenda18d02,
  datosRegistro18d02,
  filasRegistro,
  horaTexto,
  ordenarEstudiantes,
  parseAgenda,
  sugerirTipo18d02,
  tipoActividad18d02,
} from "./formatos18d02Actividades";
import { estandar } from "./guiaArchivoFisico";
import type { ActivityRow, StudentRow } from "./types";

const texto = (buf: Buffer) =>
  (new PizZip(buf).file("word/document.xml")!.asText().match(/<w:t[^>]*>[^<]*<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, ""))
    .join("");

const actividad = {
  id: "a1",
  institution_id: "ie",
  title: "Proyecto de vida",
  axis: "PREVENCION",
  prevention_theme: null,
  description: null,
  target_audience: "Estudiantes de 10.º EGB",
  courses: "10.º A",
  date: "2026-09-09",
  responsible_id: "u1",
  participants_count: null,
  evidence_notes: null,
  standard_18d02: "OVP",
  start_time: "08:30",
  place: "Auditorio",
  agenda_json: JSON.stringify([{ tiempo: "08h30", actividades: "Bienvenida", recursos: "", responsables: "DECE" }, { tiempo: "", actividades: "" }]),
  created_at: "2026-09-02 10:00:00",
  updated_at: "2026-09-02 10:00:00",
} as ActivityRow;

const est = (o: Partial<StudentRow>) =>
  ({ full_name: "", course: "10mo EGB", parallel: "A", jornada: "MATUTINA", birth_date: "2012-03-01", representative: null, representative_document_id: null, ...o }) as StudentRow;

describe("tipos de actividad 18D02", () => {
  it("cada tipo apunta a un estándar de la Matriz y a plantillas distintas", () => {
    for (const t of TIPOS_ACTIVIDAD_18D02) expect(estandar(t.estandar), t.valor).toBeTruthy();
    const plantillas = TIPOS_ACTIVIDAD_18D02.flatMap((t) => [t.agenda, ...t.registros.map((r) => r.plantilla)]).filter(Boolean);
    expect(new Set(plantillas).size).toBe(plantillas.length);
  });

  it("propuesta inicial según eje y temática", () => {
    expect(sugerirTipo18d02({ axis: "PROMOCION", prevention_theme: null })).toBe("DERECHOS");
    expect(sugerirTipo18d02({ axis: "PREVENCION", prevention_theme: "SOCIOEMOCIONAL" })).toBe("SOCIOEMOCIONAL");
    expect(sugerirTipo18d02({ axis: "CONVIVENCIA", prevention_theme: null })).toBe("PROMOCION_PREVENCION");
    expect(tipoActividad18d02("NADA")).toBeNull();
  });
});

describe("agenda 18D02", () => {
  it("hora, filas vacías descartadas y tabla completada hasta las 6 filas del formato", () => {
    expect(horaTexto("8:30")).toBe("08h30");
    expect(horaTexto(null)).toBe("");
    expect(parseAgenda(actividad.agenda_json)).toHaveLength(1);
    expect(parseAgenda("{roto")).toEqual([]);
    const d = datosAgenda18d02({ activity: actividad, responsable: { name: "Psic. Prueba", job_title: "Analista DECE" } });
    expect(d).toMatchObject({ taller: "Proyecto de vida", dirigido: "Estudiantes de 10.º EGB — 10.º A", fecha: "9 de septiembre de 2026", hora: "08h30", lugar: "Auditorio", elaborado: "Psic. Prueba", cargo: "Analista DECE" });
    expect(d.agenda).toHaveLength(6);
    const t = texto(rellenar18d02("agenda_ovp", d));
    expect(t).toContain("TALLER Proyecto de vida");
    expect(t).toContain("Bienvenida");
    expect(t).toContain("Analista DECE");
    expect(t).not.toMatch(/[{}]|Coordinador\/a DECE\//);
  });

  it("sin datos conserva las líneas punteadas y el cargo del formato", () => {
    const t = texto(rellenar18d02("agenda_derechos", { agenda: [{}] }));
    expect(t).toContain("(temática)");
    expect(t).toContain("Coordinador/a DECE/ Analista DECE/Profesional DECE");
  });
});

describe("registros de asistencia 18D02", () => {
  const lista = ordenarEstudiantes([
    est({ full_name: "ZAMORA ANA", parallel: "B" }),
    est({ full_name: "ARIAS LUIS", representative: "ARIAS PEDRO", representative_document_id: "0000000001" }),
  ]);

  it("ordena por curso, paralelo y apellidos", () => {
    expect(lista.map((s) => s.full_name)).toEqual(["ARIAS LUIS", "ZAMORA ANA"]);
    expect(claveGrupo(lista[0])).toBe("10mo EGB|A|MATUTINA");
  });

  it("estudiantes: curso y paralelo en columnas separadas, más filas en blanco numeradas", () => {
    const f = filasRegistro({ quienes: "estudiantes", plantilla: "registro_ovp", estudiantes: lista, filasEnBlanco: 2, fechaActividad: "2026-09-09" });
    expect(f.map((x) => x.n)).toEqual(["1", "2", "3", "4"]);
    expect(f[0]).toMatchObject({ nombre: "ARIAS LUIS", paralelo: "A" });
    expect(f[0].curso).not.toContain(" A");
    expect(f[3].nombre).toBeUndefined();
  });

  it("promoción: edad a la fecha de la actividad y teléfono en blanco", () => {
    const [f] = filasRegistro({ quienes: "estudiantes", plantilla: "registro_estudiantes_promocion", estudiantes: lista, filasEnBlanco: 0, fechaActividad: "2026-09-09" });
    expect(f.edad).toBe("14");
    expect(f.telefono).toBeUndefined();
  });

  it("familias: representante y su cédula; docentes: solo filas en blanco", () => {
    const [f] = filasRegistro({ quienes: "familias", plantilla: "registro_familias", estudiantes: lista, filasEnBlanco: 0, fechaActividad: "2026-09-09" });
    expect(f).toMatchObject({ representante: "ARIAS PEDRO", cedula: "0000000001" });
    const d = filasRegistro({ quienes: "docentes", plantilla: "registro_lineamientos", estudiantes: lista, filasEnBlanco: 3, fechaActividad: "2026-09-09" });
    expect(d).toEqual([{ n: "1" }, { n: "2" }, { n: "3" }]);
  });

  it("el Word lleva los datos y una fila por asistente", () => {
    const filas = filasRegistro({ quienes: "familias", plantilla: "registro_familias", estudiantes: lista, filasEnBlanco: 1, fechaActividad: "2026-09-09" });
    const buf = rellenar18d02("registro_familias", datosRegistro18d02({ activity: actividad, filas }));
    const t = texto(buf);
    expect(t).toContain("Proyecto de vida");
    expect(t).toContain("ARIAS PEDRO");
    expect(t).toContain("08h30");
    const xml = new PizZip(buf).file("word/document.xml")!.asText();
    expect((xml.match(/<w:tr[ >]/g) || []).length).toBe(1 + 3);
    expect(xml).toContain("<w:tblHeader/>");
  });
});
