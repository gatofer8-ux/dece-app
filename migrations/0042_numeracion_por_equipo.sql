-- Migracion 0042: numeracion de informes por equipo DECE y por tipo de documento.
-- Algunas instituciones (p. ej. U.E. Rumiñahui) llevan un contador del equipo
-- por cada tipo de documento y ponen la sigla del documento en el numero:
--   024-CZ3-18D01-UER-DECE-IT-26/27
-- Las demas siguen con la numeracion por profesional (modo por defecto):
--   Mineduc-CZ3-18D02-UESR-DECE-MJ-2025/2026-001
-- Solo agrega columnas con valor por defecto y una tabla nueva: no cambia datos.

-- PROFESIONAL (actual) | EQUIPO_TIPO (contador del equipo por tipo de documento)
ALTER TABLE institutions ADD COLUMN report_numbering_mode TEXT NOT NULL DEFAULT 'PROFESIONAL';
-- JSON { "SITUACIONAL": "IT", ... } con la sigla de cada tipo de documento
ALTER TABLE institutions ADD COLUMN report_type_codes TEXT;

-- Contador del equipo por institucion, ano lectivo y sigla de documento.
-- Dos tipos de documento con la misma sigla comparten contador.
CREATE TABLE IF NOT EXISTS report_type_sequences (
  institution_id   TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  school_year_code TEXT NOT NULL,
  type_code        TEXT NOT NULL,
  last_number      INTEGER NOT NULL DEFAULT 0,
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (institution_id, school_year_code, type_code)
);
