-- Migracion 0051: Ficha de asesoramiento a autoridades / instancias (E.D4.C1.DE14.) del Distrito 18D02.
-- El formato pide el tema y la hora final; los demas datos ya estan en el acta de asesoramiento.
ALTER TABLE authority_advisory_acts ADD COLUMN topic TEXT;
ALTER TABLE authority_advisory_acts ADD COLUMN end_time TEXT;
