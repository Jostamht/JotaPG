-- Tipo de invitado (opcional): cada invitado puede marcarse como Familia, Pareja o Soltero.
-- Sirve solo para organizarse y para el resumen del panel; vacío = sin marcar.
ALTER TABLE guests ADD COLUMN household TEXT CHECK (household IN ('family', 'couple', 'single'));
