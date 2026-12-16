import { beforeEach, describe, expect, it, vi } from "vitest";

// Datos ficticios. Sin institución en el QR, la marcación de pasantes ya no
// muestra por defecto los pasantes de una institución concreta.
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { db } from "@/lib/db";
import { getInstitutionActiveInternsAction } from "./actions";

function institucion(id: string, nombre: string) {
  db.prepare("INSERT INTO institutions (id, name, active) VALUES (?, ?, 1)").run(id, nombre);
  db.prepare(
    "INSERT INTO interns (id, institution_id, full_name, document_id, type, status, university_or_origin, start_date, qr_token) VALUES (?, ?, ?, ?, 'PASANTE', 'ACTIVO', 'Universidad Ficticia', '2026-09-01', ?)"
  ).run(`p-${id}`, id, `Pasante de ${nombre}`, `doc-${id}`, `qr-${id}`);
}

describe("marcación de pasantes sin institución en el QR", () => {
  beforeEach(() => {
    db.exec("DELETE FROM interns; DELETE FROM institutions;");
  });

  it("con varias instituciones activas pide escanear el QR de la institución", async () => {
    institucion("i1", "Unidad Educativa Ficticia Santa Rosa");
    institucion("i2", "Unidad Educativa Ficticia Uno");
    const res = await getInstitutionActiveInternsAction();
    expect(res).toEqual({ error: expect.stringContaining("Escanea el código QR") });
  });

  it("con una sola institución activa la usa", async () => {
    institucion("i1", "Unidad Educativa Ficticia Uno");
    const res = (await getInstitutionActiveInternsAction()) as { success?: boolean; interns?: { full_name: string }[] };
    expect(res.success).toBe(true);
    expect(res.interns?.map((p) => p.full_name)).toEqual(["Pasante de Unidad Educativa Ficticia Uno"]);
  });

  it("con institución en el QR muestra solo sus pasantes", async () => {
    institucion("i1", "Unidad Educativa Ficticia Santa Rosa");
    institucion("i2", "Unidad Educativa Ficticia Uno");
    const res = (await getInstitutionActiveInternsAction("i2")) as { interns?: { full_name: string }[] };
    expect(res.interns?.map((p) => p.full_name)).toEqual(["Pasante de Unidad Educativa Ficticia Uno"]);
  });
});
