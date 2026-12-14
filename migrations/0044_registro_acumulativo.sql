-- Migracion 0044: datos del "Registro acumulativo general" (ficha de datos
-- informativos del estudiante) que la ficha de SADEX no tenia: edad y estado
-- civil de los padres, estructura familiar, vivienda, anamnesis, antecedentes
-- academicos, grados anteriores, etc. Se guardan como JSON para no agregar
-- decenas de columnas; ver src/lib/registroAcumulativo.ts.
ALTER TABLE students ADD COLUMN registro_json TEXT;
