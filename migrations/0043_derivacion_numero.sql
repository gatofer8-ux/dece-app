-- Migracion 0043: numero propio de la ficha de derivacion.
-- Antes el Word y la vista de impresion inventaban el "Ficha No." con los
-- ultimos digitos del codigo del expediente; ahora el DECE registra el numero
-- real (p. ej. 011-CZ3-18D01-UER-DECE-ID-26/27). Si queda vacio se mantiene
-- el comportamiento anterior.
ALTER TABLE referrals ADD COLUMN referral_number TEXT;
