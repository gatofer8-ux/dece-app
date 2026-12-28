-- Migracion 0054: matriz de casos atendidos por el DECE (Registro de Casos de Riesgo
-- Psicosocial, estándar E.D1.C1.DE2), una por institución y año lectivo.
-- Solo crea tablas nuevas; no modifica registros existentes. Reversible con DROP TABLE.
CREATE TABLE IF NOT EXISTS vulnerability_matrices (
  id               TEXT PRIMARY KEY,
  institution_id   TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  school_year_id   TEXT,
  school_year_name TEXT NOT NULL,
  -- 1 = matriz cerrada: no se sincroniza ni se edita (sí se descarga)
  locked           INTEGER NOT NULL DEFAULT 0,
  locked_at        TEXT,
  last_sync_at     TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (institution_id, school_year_name)
);

-- Profesionales del DECE que no usan SADEX: acceso por enlace con código.
CREATE TABLE IF NOT EXISTS vulnerability_matrix_access (
  id                TEXT PRIMARY KEY,
  matrix_id         TEXT NOT NULL REFERENCES vulnerability_matrices(id) ON DELETE CASCADE,
  institution_id    TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  professional_name TEXT NOT NULL,
  access_code       TEXT NOT NULL UNIQUE,
  active            INTEGER NOT NULL DEFAULT 1,
  expires_at        TEXT,
  created_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at      TEXT,
  uses              INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_vm_access_matrix ON vulnerability_matrix_access(matrix_id);

CREATE TABLE IF NOT EXISTS vulnerability_matrix_rows (
  id              TEXT PRIMARY KEY,
  matrix_id       TEXT NOT NULL REFERENCES vulnerability_matrices(id) ON DELETE CASCADE,
  institution_id  TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  -- SADEX (desde el expediente) | EXTERNO (profesional con enlace) | MANUAL (usuario de SADEX)
  source          TEXT NOT NULL DEFAULT 'MANUAL',
  case_file_id    TEXT REFERENCES case_files(id) ON DELETE SET NULL,
  access_id       TEXT REFERENCES vulnerability_matrix_access(id) ON DELETE SET NULL,
  student_name    TEXT NOT NULL,
  course          TEXT,
  parallel        TEXT,
  jornada         TEXT,
  caso            TEXT,
  detalle         TEXT,
  observacion     TEXT,
  profesional     TEXT,
  -- 1 = fila bloqueada: la sincronización no la cambia y no se edita
  locked          INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_vm_rows_matrix ON vulnerability_matrix_rows(matrix_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_vm_rows_case ON vulnerability_matrix_rows(matrix_id, case_file_id) WHERE case_file_id IS NOT NULL;
