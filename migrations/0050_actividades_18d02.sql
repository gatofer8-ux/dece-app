-- Formatos de Estándares de Calidad del Distrito 18D02 (fase 2: actividades).
-- Agenda de planificación y registros de asistencia de cada actividad.
ALTER TABLE activities ADD COLUMN standard_18d02 TEXT;
ALTER TABLE activities ADD COLUMN start_time TEXT;
ALTER TABLE activities ADD COLUMN place TEXT;
ALTER TABLE activities ADD COLUMN agenda_json TEXT;
