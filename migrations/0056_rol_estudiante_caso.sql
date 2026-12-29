-- Migracion 0056: rol del estudiante del expediente en casos de violencia (presunta víctima,
-- presunta persona agresora, implicación mutua o testigo). NULL = no aplica o por determinar;
-- los casos ya registrados quedan en NULL y se comportan igual que antes.
ALTER TABLE case_files ADD COLUMN student_role TEXT;
