-- Migracion 0048: datos que piden los formatos de "Estándares de Calidad" del
-- Distrito 18D02 y que SADEX aún no guardaba.
--
-- 1) Consentimiento informado: el formato distrital tiene tres autorizaciones
--    (atención psicosocial, círculos restaurativos y uso de material
--    fotográfico/grabado). La primera ya existía en `decision`.
ALTER TABLE psychosocial_consents ADD COLUMN decision_circulos TEXT NOT NULL DEFAULT 'PENDIENTE';
ALTER TABLE psychosocial_consents ADD COLUMN decision_imagen TEXT NOT NULL DEFAULT 'PENDIENTE';

-- 2) Ficha de notificación de alerta (docentes-tutores): categorías del formato
--    distrital que no tenían casilla propia, más lugar y fecha del hecho por
--    separado (la ficha general los pide en líneas distintas).
ALTER TABLE case_alert_notifications ADD COLUMN alerta_desaparicion_trata INTEGER NOT NULL DEFAULT 0;
ALTER TABLE case_alert_notifications ADD COLUMN alerta_nee_discapacidad INTEGER NOT NULL DEFAULT 0;
ALTER TABLE case_alert_notifications ADD COLUMN alerta_enfermedad_catastrofica INTEGER NOT NULL DEFAULT 0;
ALTER TABLE case_alert_notifications ADD COLUMN alerta_rezago_desercion INTEGER NOT NULL DEFAULT 0;
ALTER TABLE case_alert_notifications ADD COLUMN alerta_adolescente_ppl INTEGER NOT NULL DEFAULT 0;
ALTER TABLE case_alert_notifications ADD COLUMN lugar_hecho TEXT;
ALTER TABLE case_alert_notifications ADD COLUMN fecha_hecho TEXT;
