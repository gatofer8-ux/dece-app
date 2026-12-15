-- Migracion 0049: datos de la "Ficha para el Acompañamiento psicosocial
-- extramural" (formato de Estándares de Calidad, E.D3.C1.DE12.) que la visita
-- domiciliaria aún no guardaba. Todas las columnas son opcionales: las visitas
-- existentes quedan igual.
ALTER TABLE home_visits ADD COLUMN travel_minutes INTEGER;
ALTER TABLE home_visits ADD COLUMN duration_minutes INTEGER;
ALTER TABLE home_visits ADD COLUMN professionals TEXT;
ALTER TABLE home_visits ADD COLUMN reason TEXT;

-- Acciones de la atención psicosocial: 'SI' / 'NO' (NULL = sin registrar) y resumen.
ALTER TABLE home_visits ADD COLUMN diag_done TEXT;
ALTER TABLE home_visits ADD COLUMN diag_summary TEXT;
ALTER TABLE home_visits ADD COLUMN rep_interview_done TEXT;
ALTER TABLE home_visits ADD COLUMN rep_interview_summary TEXT;
ALTER TABLE home_visits ADD COLUMN student_interview_done TEXT;
ALTER TABLE home_visits ADD COLUMN student_interview_summary TEXT;

-- Tipo de intervención realizada: JSON con INDIVIDUAL / FAMILIAR / GRUPAL / CRISIS.
ALTER TABLE home_visits ADD COLUMN intervention_types TEXT;

-- Compromisos: JSON {"prof":[{"compromiso","plazo"}], "est":[...], "rep":[...]} (hasta 3 por grupo).
ALTER TABLE home_visits ADD COLUMN commitments_json TEXT;

ALTER TABLE home_visits ADD COLUMN observed_behaviors TEXT;
ALTER TABLE home_visits ADD COLUMN identified_alerts TEXT;
ALTER TABLE home_visits ADD COLUMN observations TEXT;
