// PUT    /api/tables/:id — cambia el nombre y/o los lugares de una mesa ({ name, capacity }; capacity vacío = sin límite).
//        La mesa de los novios no cambia de nombre y recibe { extra } (lugares además de la pareja, 0 a 20).
// DELETE /api/tables/:id — borra la mesa; sus invitados quedan sin mesa (no se borran).
// Siempre se busca dentro de la boda de quien pide: nadie puede tocar mesas de otra.

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import { cleanTableName, parseCapacity, parseHeadExtra, listTables, findTable } from "../../../lib/tables.js";

function tableId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function onRequestPut({ request, env, params }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  const id = tableId(params);
  if (!id) return jsonResponse({ error: "table_not_found" }, 404);

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  const current = tables.find((t) => t.id === id);
  if (!current) return jsonResponse({ error: "table_not_found" }, 404);

  let name = current.name;
  let capacity = current.capacity;

  if (current.head) {
    const parsed = parseHeadExtra(data.extra);
    if (parsed.error) return jsonResponse({ error: parsed.error }, 400);
    await env.DB
      .prepare("UPDATE seating_tables SET capacity = ? WHERE id = ? AND invite_id = ?")
      .bind(parsed.value, id, couple.invite_id)
      .run();
    return jsonResponse({ id, name, capacity: parsed.value, head: true });
  }

  if (data.name !== undefined) {
    name = cleanTableName(data.name);
    if (!name) return jsonResponse({ error: "invalid_table_name" }, 400);
    if (findTable(tables, name, id)) return jsonResponse({ error: "table_name_taken" }, 409);
  }
  if (data.capacity !== undefined) {
    const parsed = parseCapacity(data.capacity);
    if (parsed.error) return jsonResponse({ error: parsed.error }, 400);
    capacity = parsed.value;
  }

  await env.DB
    .prepare("UPDATE seating_tables SET name = ?, capacity = ? WHERE id = ? AND invite_id = ?")
    .bind(name, capacity, id, couple.invite_id)
    .run();

  return jsonResponse({ id, name, capacity });
}

export async function onRequestDelete({ request, env, params }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  const id = tableId(params);
  if (!id) return jsonResponse({ error: "table_not_found" }, 404);

  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  if (!tables.some((t) => t.id === id)) return jsonResponse({ error: "table_not_found" }, 404);

  // Primero se sueltan sus invitados (quedan sin mesa), luego se borra la mesa.
  await env.DB.batch([
    env.DB.prepare("UPDATE guests SET table_id = NULL WHERE table_id = ? AND invite_id = ?").bind(id, couple.invite_id),
    env.DB.prepare("DELETE FROM seating_tables WHERE id = ? AND invite_id = ?").bind(id, couple.invite_id),
  ]);

  return jsonResponse({ ok: true });
}
