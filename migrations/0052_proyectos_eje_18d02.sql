-- Migracion 0052: «Proyecto por cada eje» (E.D1.C1.DE1.) del Distrito 18D02.
CREATE TABLE IF NOT EXISTS dece_projects (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  school_year_text TEXT,
  axis TEXT NOT NULL,
  title TEXT NOT NULL,
  topic TEXT,
  diagnosis TEXT,
  delimitation TEXT,
  objective_general TEXT,
  objectives_specific TEXT,
  planning TEXT,
  schedule_json TEXT NOT NULL DEFAULT '[]',
  expected_results TEXT,
  elaborated_by_name TEXT,
  elaborated_by_role TEXT,
  approved_by_name TEXT,
  approved_by_role TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_dece_projects_institution ON dece_projects(institution_id);
