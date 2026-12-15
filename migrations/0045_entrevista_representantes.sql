-- Migracion 0045: la entrevista "por preguntas" puede ser a estudiantes o a
-- representantes (formato "Entrevista para representantes" del Modelo DECE).
-- Las entrevistas existentes son a estudiantes.
ALTER TABLE student_question_interviews ADD COLUMN interviewee_type TEXT NOT NULL DEFAULT 'ESTUDIANTE';
