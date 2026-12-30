-- Migracion 0058: informes mensuales del representante sobre el acompañamiento psicológico
-- externo, cuando no autorizó la atención del DECE (Art. 21, Acuerdo MINEDEC-MINEDEC-2026-00044-A).
CREATE TABLE IF NOT EXISTS external_care_reports (
  id              TEXT PRIMARY KEY,
  case_file_id    TEXT NOT NULL REFERENCES case_files(id) ON DELETE CASCADE,
  institution_id  TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  created_by      TEXT REFERENCES users(id) ON DELETE SET NULL,
  -- Mes que informa (AAAA-MM) y día en que el representante lo entregó
  report_month    TEXT NOT NULL,
  received_date   TEXT NOT NULL,
  -- Institución o profesional externo que brinda la atención
  provider        TEXT,
  notes           TEXT,
  -- Entrada de la bitácora creada con el registro
  action_id       TEXT REFERENCES case_actions(id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_external_care_reports_case ON external_care_reports(case_file_id, report_month);
