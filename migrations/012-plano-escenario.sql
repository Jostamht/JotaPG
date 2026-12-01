-- Plano del salón: dónde están el escenario (música y banda) y la mesa de los novios.
-- Guarda un texto con las dos posiciones, en % del plano, ej. {"stage":{"x":50,"y":9},"head":{"x":50,"y":26}}.
-- Vacío = todavía no se movieron (el plano los pone en su lugar de fábrica).
ALTER TABLE couples ADD COLUMN plan_extras TEXT;
