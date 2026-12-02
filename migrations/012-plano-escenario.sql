-- Plano del salón: dónde están el escenario (música y banda), la mesa de los novios y la entrada, y el tamaño de cada cosa.
-- Guarda un texto (JSON) con las posiciones en % del plano y los tamaños, ej.
--   {"stage":{"x":50,"y":9},"head":{"x":50,"y":26},"door":{"x":50,"y":94},"scale":{"tables":1,"stage":1,"head":1}}
-- Vacío = todavía no se movieron (el plano los pone en su lugar de fábrica).
ALTER TABLE couples ADD COLUMN plan_extras TEXT;
