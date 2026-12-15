-- Migracion 0047: segundo formato del informe de taller, "Actividades - Comunidad
-- educativa" (formato institucional con proyecto, objetivo, ejes, estándar,
-- participantes, desarrollo y acuerdos). Sus datos van en community_json.
ALTER TABLE activity_reports ADD COLUMN report_format TEXT NOT NULL DEFAULT 'TALLER';
ALTER TABLE activity_reports ADD COLUMN community_json TEXT;
