-- Migracion 0041: evidencias documentales (escaneadas o digitales).
-- Respaldo de cada insumo / medio de verificacion del Plan de Accion y del
-- fisico firmado de cada documento de SADEX. Solo crea tablas nuevas.
CREATE TABLE IF NOT EXISTS evidence_documents (
  id               TEXT PRIMARY KEY,
  institution_id   TEXT NOT NULL REFERENCES institutions(id),
  school_year_id   TEXT,
  -- INSUMO: insumo de una actividad del POA · DOCUMENTO: fisico de un documento de SADEX · GENERAL
  scope            TEXT NOT NULL DEFAULT 'GENERAL',
  action_plan_id   TEXT,
  plan_item_id     TEXT,
  insumo_key       TEXT,
  insumo_text      TEXT,
  document_kind    TEXT,
  standard_code    TEXT,
  -- Vista de SADEX desde donde se subio el fisico (p. ej. /casos/<id>/plan/imprimir)
  source_path      TEXT,
  case_file_id     TEXT,
  title            TEXT NOT NULL,
  document_date    TEXT,
  -- ESCANEO (foto / escaner) o DIGITAL (archivo nativo)
  source           TEXT NOT NULL DEFAULT 'DIGITAL',
  filename         TEXT NOT NULL,
  path             TEXT NOT NULL,
  mime_type        TEXT,
  size             INTEGER,
  page_count       INTEGER,
  -- Paginas adicionales (fotos de un mismo documento): [{filename, path, mime_type, size}]
  pages_json       TEXT,
  -- OCR_LOCAL · IA · TEXTO_DIGITAL · NINGUNO
  text_method      TEXT NOT NULL DEFAULT 'NINGUNO',
  ocr_text         TEXT,
  ocr_confidence   REAL,
  reviewed_text    TEXT,
  -- POR_REVISAR · REVISADA
  status           TEXT NOT NULL DEFAULT 'POR_REVISAR',
  notes            TEXT,
  uploaded_by_id   TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at       TEXT,
  deleted_by_id    TEXT
);
CREATE INDEX IF NOT EXISTS idx_evidence_institution ON evidence_documents(institution_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_evidence_plan_item ON evidence_documents(action_plan_id, plan_item_id);
CREATE INDEX IF NOT EXISTS idx_evidence_kind_source ON evidence_documents(document_kind, source_path);
