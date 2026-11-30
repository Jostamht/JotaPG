// PUT /api/seat — sienta a un invitado en una mesa, o lo deja sin mesa.
// Cuerpo: { guest_id, table_id }  (table_id null = sin mesa)
// El invitado y la mesa tienen que ser de la boda de quien pide.

import { jsonResponse } from "../../lib/session.js";
import { resolveInvite } from "../../lib/auth.js";
import { listTables } from "../../lib/tables.js";

export async function onRequestPut({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const guestId = Number(data.guest_id);
  if (!Number.isInteger(guestId) || guestId < 1) return jsonResponse({ error: "guest_not_found" }, 404);

  let tableId = null;
  if (data.table_id !== null && data.table_id !== undefined && data.table_id !== "") {
    tableId = Number(data.table_id);
    if (!Number.isInteger(tableId) || tableId < 1) return jsonResponse({ error: "table_not_found" }, 404);
  }

  const guest = await env.DB
    .prepare("SELECT id FROM guests WHERE id = ? AND invite_id = ?")
    .bind(guestId, couple.invite_id)
    .first();
  if (!guest) return jsonResponse({ error: "guest_not_found" }, 404);

  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  if (tableId !== null && !tables.some((t) => t.id === tableId)) {
    return jsonResponse({ error: "table_not_found" }, 404);
  }

  await env.DB
    .prepare("UPDATE guests SET table_id = ? WHERE id = ? AND invite_id = ?")
    .bind(tableId, guestId, couple.invite_id)
    .run();

  return jsonResponse({ ok: true });
}
