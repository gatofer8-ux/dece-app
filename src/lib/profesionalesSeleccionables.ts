import type { Database } from "better-sqlite3";
import type { UserRow } from "./types";

/**
 * Profesionales que se pueden elegir como responsables (casos, citas): los DECE y
 * administradores activos de la institución y, siempre, quien está usando el sistema.
 * Sin esto, una institución atendida solo por una cuenta SUPERADMIN veía la lista vacía.
 */
export function profesionalesSeleccionables(db: Database, institutionId: string, usuarioActualId: string): UserRow[] {
  return db
    .prepare(
      `SELECT * FROM users
       WHERE active = 1 AND ((institution_id = ? AND role IN ('DECE','ADMIN')) OR id = ?)
       ORDER BY name ASC`
    )
    .all(institutionId, usuarioActualId) as UserRow[];
}
