-- Migracion 0057: respuestas de lista del formato MATRIZ RPS-EIS (act. abril 2026) que no tienen
-- columna propia. JSON { clave: opción exacta de la lista } (ver src/lib/matrizRpsEis.ts).
ALTER TABLE case_risk_matrix_entries ADD COLUMN rps_data TEXT;
