-- Casos de SADEX que el DECE quitó de la matriz: quedan marcados (no se borran) para que la
-- actualización automática desde los expedientes no los vuelva a agregar. Reversible: columna nueva.
ALTER TABLE vulnerability_matrix_rows ADD COLUMN excluded INTEGER NOT NULL DEFAULT 0;
