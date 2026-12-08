// POST /api/tables — crea una mesa de la boda.
// Cuerpo: { name, capacity }  (capacity es opcional: vacío = sin límite de lugares)
//   o  { head: true, extra }  para la mesa de los novios (una por boda, migración 017): se llama «Mesa de los novios» y
//   tiene los 2 lugares de la pareja más «extra» (0 a 20) para familia o amigos.

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import {
  cleanTableName,
  parseCapacity,
  listTables,
  findTable,
  MAX_TABLES_PER_WEDDING,
  HEAD_TABLE_NAME,
  headReady,
  parseHeadExtra,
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

  if (data.head === true) return createHeadTable(env, couple, data);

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

async function createHeadTable(env, couple, data) {
  const capacity = parseHeadExtra(data.extra);
  if (capacity.error) return jsonResponse({ error: capacity.error }, 400);
  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  if (!(await headReady(env))) return jsonResponse({ error: "head_table_migration_needed" }, 500);
  if (tables.some((t) => t.head)) return jsonResponse({ error: "head_table_exists" }, 409);
  if (findTable(tables, HEAD_TABLE_NAME)) return jsonResponse({ error: "head_table_name_taken" }, 409);
  if (tables.length >= MAX_TABLES_PER_WEDDING) return jsonResponse({ error: "table_limit" }, 400);

  const result = await env.DB
    .prepare("INSERT INTO seating_tables (invite_id, name, capacity, is_head) VALUES (?, ?, ?, 1)")
    .bind(couple.invite_id, HEAD_TABLE_NAME, capacity.value)
    .run();

  return jsonResponse({ id: result.meta.last_row_id, name: HEAD_TABLE_NAME, capacity: capacity.value, head: true }, 201);
}
