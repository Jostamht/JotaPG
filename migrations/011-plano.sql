-- Plano del salón: cada mesa puede tener su lugar en el plano (borrador para ubicar las mesas).
-- pos_x y pos_y son porcentajes del ancho y del alto del plano (0 a 100); vacío = todavía sin ubicar.
ALTER TABLE seating_tables ADD COLUMN pos_x REAL;
ALTER TABLE seating_tables ADD COLUMN pos_y REAL;
