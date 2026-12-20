import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import {
  buildTeamReportNumberString,
  shortSchoolYearCode,
  parseReportTypeCodes,
  cleanTypeCode,
  formatInstitutionAcronym,
  parseSiglasSinInstitucion,
} from "./reportNumberingShared";
import { previewNextReportNumber, assignNextReportNumber } from "./reportNumbering";
import { recodifyExistingReports } from "./recodifyReports";

describe("Numeración por equipo y tipo de documento — formato", () => {
  it("arma el número como en los documentos de la U.E. Rumiñahui", () => {
    expect(
      buildTeamReportNumberString({
        zone: "CZ3",
        district: "18D01",
        institution: "UER",
        dece: "DECE",
        typeCode: "IT",
        schoolYear: "2026/2027",
        sequence: 24,
      })
    ).toBe("024-CZ3-18D01-UER-DECE-IT-26/27");
  });

  it("deriva UER del nombre de la institución", () => {
    expect(formatInstitutionAcronym('Unidad Educativa "Rumiñahui"', null)).toBe("UER");
  });

  it("acorta el año lectivo y limpia siglas", () => {
    expect(shortSchoolYearCode("2026/2027")).toBe("26/27");
    expect(cleanTypeCode(" i.t ")).toBe("IT");
    expect(cleanTypeCode("Ínf-01xyz")).toBe("INF01X");
  });

  it("completa las siglas guardadas con las siglas por defecto", () => {
    const codes = parseReportTypeCodes(JSON.stringify({ SITUACIONAL: "it", CIERRE: "" }));
    expect(codes.SITUACIONAL).toBe("IT");
    expect(codes.CIERRE).toBe("ICC");
    expect(parseReportTypeCodes("no-json").SITUACIONAL).toBe("IT");
  });
});

describe("Numeración por equipo y tipo de documento — base de datos", () => {
  let testDb: Database.Database;
  const inst = "inst-rum";
  const otherInst = "inst-prof";

  beforeEach(() => {
    testDb = new Database(":memory:");
    testDb.exec(`
      CREATE TABLE institutions (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, acronym TEXT, zona TEXT, district TEXT,
        mineduc_code TEXT, zone_code TEXT, district_code TEXT, dece_code TEXT,
        report_numbering_mode TEXT NOT NULL DEFAULT 'PROFESIONAL', report_type_codes TEXT
      );
      CREATE TABLE users (id TEXT PRIMARY KEY, institution_id TEXT, name TEXT NOT NULL, role TEXT NOT NULL, professional_code TEXT);
      CREATE TABLE school_years (id TEXT PRIMARY KEY, institution_id TEXT, name TEXT, is_active INTEGER);
      CREATE TABLE dece_report_sequences (
        institution_id TEXT NOT NULL, school_year_code TEXT NOT NULL, last_number INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL, PRIMARY KEY (institution_id, school_year_code)
      );
      CREATE TABLE report_type_sequences (
        institution_id TEXT NOT NULL, school_year_code TEXT NOT NULL, type_code TEXT NOT NULL,
        last_number INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (institution_id, school_year_code, type_code)
      );
      CREATE TABLE dece_issued_reports (
        id TEXT PRIMARY KEY, institution_id TEXT NOT NULL, school_year_code TEXT NOT NULL,
        sequence_number INTEGER NOT NULL, report_number TEXT NOT NULL UNIQUE, report_type TEXT NOT NULL,
        record_id TEXT, case_file_id TEXT, student_id TEXT, professional_id TEXT, created_at TEXT NOT NULL,
        UNIQUE (institution_id, school_year_code, sequence_number)
      );
      CREATE TABLE situational_reports (
        id TEXT PRIMARY KEY, case_file_id TEXT, institution_id TEXT, report_number TEXT, report_date TEXT,
        created_at TEXT, responsible_name TEXT, preparer_name TEXT
      );
    `);
    testDb
      .prepare("INSERT INTO institutions (id, name, zona, district, report_numbering_mode, report_type_codes) VALUES (?, ?, ?, ?, ?, ?)")
      .run(inst, 'Unidad Educativa "Rumiñahui"', "Zona 3", "18D01", "EQUIPO_TIPO", JSON.stringify({ SITUACIONAL: "IT", BIMENSUAL: "IT" }));
    testDb
      .prepare("INSERT INTO institutions (id, name, zona, district) VALUES (?, ?, ?, ?)")
      .run(otherInst, "Unidad Educativa Santa Rosa", "Zona 3", "18D02");
    testDb.prepare("INSERT INTO users (id, institution_id, name, role) VALUES ('u1', ?, 'Marlon Jácome', 'DECE')").run(inst);
  });

  it("una sigla marcada va sin el código de la institución; las demás no cambian", () => {
    testDb
      .prepare("UPDATE institutions SET report_type_codes = ? WHERE id = ?")
      .run(JSON.stringify({ SITUACIONAL: "IT", _sinInstitucion: ["IC", "ic", 5] }), inst);
    testDb
      .prepare("INSERT INTO report_type_sequences (institution_id, school_year_code, type_code, last_number) VALUES (?, '2026/2027', 'IC', 33)")
      .run(inst);
    const ic = assignNextReportNumber({ institutionId: inst, userId: "u1", schoolYearText: "2026-2027", reportType: "INFORME_CASO" }, testDb);
    expect(ic.reportNumber).toBe("034-CZ3-18D01-DECE-IC-26/27");
    const it_ = assignNextReportNumber({ institutionId: inst, userId: "u1", schoolYearText: "2026-2027", reportType: "SITUACIONAL" }, testDb);
    expect(it_.reportNumber).toBe("001-CZ3-18D01-UER-DECE-IT-26/27");
  });

  it("lee las siglas sin institución sin romper con datos raros", () => {
    expect(parseSiglasSinInstitucion(JSON.stringify({ _sinInstitucion: ["IC", "ic", " ia "] }))).toEqual(["IC", "IA"]);
    expect(parseSiglasSinInstitucion("no es json")).toEqual([]);
    expect(parseSiglasSinInstitucion(JSON.stringify({ IT: "IT" }))).toEqual([]);
    expect(parseReportTypeCodes(JSON.stringify({ SITUACIONAL: "IT", _sinInstitucion: ["IC"] })).SITUACIONAL).toBe("IT");
    expect(buildTeamReportNumberString({ zone: "CZ3", district: "18D01", institution: "UER", dece: "DECE", typeCode: "IC", schoolYear: "2026/2027", sequence: 1, omitInstitution: true })).toBe("001-CZ3-18D01-DECE-IC-26/27");
  });

  it("continúa desde el último número emitido por el equipo, por sigla", () => {
    testDb
      .prepare("INSERT INTO report_type_sequences (institution_id, school_year_code, type_code, last_number) VALUES (?, '2026/2027', 'IT', 23)")
      .run(inst);

    const preview = previewNextReportNumber(
      { institutionId: inst, userId: "u1", schoolYearText: "2026-2027", reportType: "SITUACIONAL" },
      testDb
    );
    expect(preview.reportNumber).toBe("024-CZ3-18D01-UER-DECE-IT-26/27");

    const a = assignNextReportNumber(
      { institutionId: inst, userId: "u1", schoolYearText: "2026-2027", reportType: "SITUACIONAL" },
      testDb
    );
    expect(a.reportNumber).toBe("024-CZ3-18D01-UER-DECE-IT-26/27");

    // Otra sigla lleva su propio contador
    const cierre = assignNextReportNumber(
      { institutionId: inst, userId: "u1", schoolYearText: "2026-2027", reportType: "CIERRE" },
      testDb
    );
    expect(cierre.reportNumber).toBe("001-CZ3-18D01-UER-DECE-ICC-26/27");

    // Dos tipos con la misma sigla comparten contador
    const bim = assignNextReportNumber(
      { institutionId: inst, userId: "u1", schoolYearText: "2026-2027", reportType: "BIMENSUAL" },
      testDb
    );
    expect(bim.reportNumber).toBe("025-CZ3-18D01-UER-DECE-IT-26/27");

    // El contador por profesional de la institución no se toca
    const profSeq = testDb.prepare("SELECT COUNT(*) AS n FROM dece_report_sequences WHERE institution_id = ?").get(inst) as { n: number };
    expect(profSeq.n).toBe(0);
  });

  it("las instituciones por profesional mantienen el formato Mineduc", () => {
    const r = assignNextReportNumber(
      { institutionId: otherInst, userName: "Maria Jose", schoolYearText: "2026-2027", reportType: "SITUACIONAL" },
      testDb
    );
    expect(r.reportNumber).toBe("Mineduc-CZ3-18D02-UESR-DECE-MJ-2026/2027-001");
  });

  it("la recodificación al arrancar respeta los números de las instituciones por equipo", () => {
    testDb.exec(`
      INSERT INTO school_years VALUES ('sy1', 'inst-rum', '2026-2027', 1), ('sy2', 'inst-prof', '2026-2027', 1);
      INSERT INTO situational_reports (id, institution_id, report_number, report_date, created_at, responsible_name)
      VALUES ('r1', 'inst-rum', '024-CZ3-18D01-UER-DECE-IT-26/27', '2026-12-11', '2026-12-11', 'Marlon Jácome'),
             ('r2', 'inst-prof', 'provisional', '2026-12-11', '2026-12-11', 'Maria Jose');
    `);
    recodifyExistingReports(testDb);
    const rows = testDb.prepare("SELECT id, report_number FROM situational_reports ORDER BY id").all() as { id: string; report_number: string }[];
    expect(rows[0].report_number).toBe("024-CZ3-18D01-UER-DECE-IT-26/27");
    expect(rows[1].report_number).toBe("Mineduc-CZ3-18D02-UESR-DECE-MJ-2026/2027-001");
  });
});
