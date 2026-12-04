-- Niños y bebés (opcional): de los pases de cada invitado, cuántos son niños y cuántos bebés; el resto son adultos.
-- Sirve solo para organizarse y para el resumen del panel; 0 = ninguno.
ALTER TABLE guests ADD COLUMN children INTEGER NOT NULL DEFAULT 0 CHECK (children >= 0);
ALTER TABLE guests ADD COLUMN infants INTEGER NOT NULL DEFAULT 0 CHECK (infants >= 0);
