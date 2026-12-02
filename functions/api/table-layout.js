// PUT /api/table-layout — guarda dónde está cada mesa en el plano del salón (borrador).
// Cuerpo: { positions: [ { id, x, y }, ... ], extras: { stage: {x, y}, head: {x, y}, door: {x, y}, scale: {...} } }   x e y son porcentajes de 0 a 100 del ancho y del alto del plano.
// extras (opcional) = el escenario de la música y la banda, la mesa de los novios, la entrada del salón (door) y el tamaño
// de cada cosa (scale: tables, stage, head; de 0.7 a 1.8) y si el escenario y los novios están girados (turn: 0 o 90). Ver cleanExtras en lib/tables.js.
// Solo se tocan mesas de la boda de quien pide. Sin la migración 011 no guarda nada (responde 500 layout_migration_needed);
// con extras y sin la 012, tampoco (500 layout_extras_migration_needed).

import { jsonResponse } from "../../lib/session.js";
import { resolveInvite } from "../../lib/auth.js";
import { listTables, layoutReady, cleanPosition, cleanExtras, MAX_TABLES_PER_WEDDING } from "../../lib/tables.js";

export async function onRequestPut({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const incoming = Array.isArray(data.positions) ? data.positions : [];
  if (incoming.length === 0 || incoming.length > MAX_TABLES_PER_WEDDING) return jsonResponse({ error: "invalid_layout" }, 400);

  let extras = null;
  if (data.extras !== undefined) {
    extras = cleanExtras(data.extras);
    if (!extras) return jsonResponse({ error: "invalid_layout" }, 400);
  }

  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  if (!(await layoutReady(env))) return jsonResponse({ error: "layout_migration_needed" }, 500);
  if (extras && !("plan_extras" in couple)) return jsonResponse({ error: "layout_extras_migration_needed" }, 500);

  // Se revisa todo antes de guardar algo: si una posición no sirve, no se guarda ninguna.
  const wanted = new Map();
  for (const raw of incoming) {
    const id = Number(raw?.id);
    const x = cleanPosition(raw?.x);
    const y = cleanPosition(raw?.y);
    if (!Number.isInteger(id) || x === null || y === null) return jsonResponse({ error: "invalid_layout" }, 400);
    if (!tables.some((t) => t.id === id)) return jsonResponse({ error: "table_not_found" }, 404);
    wanted.set(id, { x, y });
  }

  const statements = [...wanted].map(([id, p]) =>
    env.DB
      .prepare("UPDATE seating_tables SET pos_x = ?, pos_y = ? WHERE id = ? AND invite_id = ?")
      .bind(p.x, p.y, id, couple.invite_id)
  );
  if (extras) {
    statements.push(
      env.DB.prepare("UPDATE couples SET plan_extras = ? WHERE invite_id = ?").bind(JSON.stringify(extras), couple.invite_id)
    );
  }
  await env.DB.batch(statements);

  return jsonResponse({ ok: true, saved: wanted.size });
}
