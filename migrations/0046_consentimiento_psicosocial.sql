-- Migracion 0046: consentimiento informado para la atención psicosocial
-- (Guía del Modelo de Gestión del DECE, intervención): el representante legal
-- autoriza o no que el estudiante reciba la atención del DECE.
CREATE TABLE IF NOT EXISTS psychosocial_consents (
  id                       TEXT PRIMARY KEY,
  case_file_id             TEXT NOT NULL REFERENCES case_files(id) ON DELETE CASCADE,
  institution_id           TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  professional_id          TEXT REFERENCES users(id) ON DELETE SET NULL,
  consent_date             TEXT,
  student_name             TEXT,
  course                   TEXT,
  jornada                  TEXT,
  representative_name      TEXT,
  representative_document  TEXT,
  representative_phone     TEXT,
  -- AUTORIZO | NO_AUTORIZO | PENDIENTE (el representante lo marca a mano al firmar)
  decision                 TEXT NOT NULL DEFAULT 'PENDIENTE',
  reason                   TEXT,
  created_at               TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at               TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_psychosocial_consents_case ON psychosocial_consents(case_file_id);
