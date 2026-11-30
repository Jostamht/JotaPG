// POST /api/tables — crea una mesa de la boda.
// Cuerpo: { name, capacity }  (capacity es opcional: vacío = sin límite de lugares)

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import {
  cleanTableName,
  parseCapacity,
  listTables,
  findTable,
  MAX_TABLES_PER_WEDDING,
} from "../../../lib/tables.js";

export async function onRequestPost({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const name = cleanTableName(data.name);
  if (!name) return jsonResponse({ error: "invalid_table_name" }, 400);
  const capacity = parseCapacity(data.capacity);
  if (capacity.error) return jsonResponse({ error: capacity.error }, 400);

  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  if (findTable(tables, name)) return jsonResponse({ error: "table_name_taken" }, 409);
  if (tables.length >= MAX_TABLES_PER_WEDDING) return jsonResponse({ error: "table_limit" }, 400);

  const result = await env.DB
    .prepare("INSERT INTO seating_tables (invite_id, name, capacity) VALUES (?, ?, ?)")
    .bind(couple.invite_id, name, capacity.value)
    .run();

  return jsonResponse({ id: result.meta.last_row_id, name, capacity: capacity.value }, 201);
}
