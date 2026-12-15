import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { profesionalesSeleccionables } from "./profesionalesSeleccionables";

describe("profesionales seleccionables", () => {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE users (id TEXT, name TEXT, role TEXT, active INTEGER, institution_id TEXT)");
  const ins = db.prepare("INSERT INTO users VALUES (?,?,?,?,?)");
  ins.run("sa", "Cuenta Superadmin", "SUPERADMIN", 1, "ie-1");
  ins.run("d1", "Dece Uno", "DECE", 1, "ie-2");
  ins.run("d2", "Dece Inactivo", "DECE", 0, "ie-2");
  ins.run("doc", "Docente", "DOCENTE", 1, "ie-2");
  ins.run("otro", "Dece Otra IE", "DECE", 1, "ie-3");

  it("una institución atendida solo por SUPERADMIN no queda con la lista vacía", () => {
    expect(profesionalesSeleccionables(db, "ie-1", "sa").map((u) => u.id)).toEqual(["sa"]);
  });

  it("solo DECE/ADMIN activos de la institución, más quien usa el sistema", () => {
    expect(profesionalesSeleccionables(db, "ie-2", "d1").map((u) => u.id)).toEqual(["d1"]);
    expect(profesionalesSeleccionables(db, "ie-2", "sa").map((u) => u.id)).toEqual(["sa", "d1"]);
  });
});
