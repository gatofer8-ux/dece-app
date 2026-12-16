-- Migracion 0053: «Planificación de horas complementarias» de los profesionales DECE (Distrito 18D02).
-- Una planificación por profesional y por mes; los días van en days_json.
CREATE TABLE IF NOT EXISTS dece_complementary_hours (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  month TEXT NOT NULL,
  default_entry TEXT,
  default_exit TEXT,
  default_complementary TEXT,
  days_json TEXT NOT NULL DEFAULT '[]',
  reviewed_by_name TEXT,
  reviewed_by_role TEXT,
  approved_by_name TEXT,
  approved_by_role TEXT,
  received_by_name TEXT,
  received_by_role TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (institution_id, user_id, month)
);
CREATE INDEX IF NOT EXISTS idx_dece_complementary_hours_institution ON dece_complementary_hours(institution_id, month);
