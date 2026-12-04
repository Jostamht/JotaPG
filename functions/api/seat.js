// PUT /api/seat — sienta a un invitado (o a toda una familia) en una mesa, o lo deja sin mesa.
// Cuerpo: { guest_id, table_id }  o  { family_id, table_id }  (table_id null = sin mesa)
//   o  { seats: [ { guest_id, table_id }, ... ] }  para sentar a varios de una vez (botón «Sentar automáticamente» y su «Deshacer»).
// Con family_id se mueven todos los miembros de la familia a la vez; después cada uno se puede mover solo.
// El invitado (o la familia) y la mesa tienen que ser de la boda de quien pide.

import { jsonResponse } from "../../lib/session.js";
import { resolveInvite } from "../../lib/auth.js";
import { listTables } from "../../lib/tables.js";
import { listFamilies } from "../../lib/families.js";
import { MAX_PER_REQUEST } from "../../lib/guests.js";

export async function onRequestPut({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  if (Array.isArray(data.seats)) return seatMany(env, couple, data.seats);

  const wholeFamily = data.family_id !== undefined && data.family_id !== null && data.family_id !== "";
  const guestId = Number(data.guest_id);
  const familyId = Number(data.family_id);
  if (wholeFamily) {
    if (!Number.isInteger(familyId) || familyId < 1) return jsonResponse({ error: "family_not_found" }, 404);
  } else if (!Number.isInteger(guestId) || guestId < 1) {
    return jsonResponse({ error: "guest_not_found" }, 404);
  }

  let tableId = null;
  if (data.table_id !== null && data.table_id !== undefined && data.table_id !== "") {
    tableId = Number(data.table_id);
    if (!Number.isInteger(tableId) || tableId < 1) return jsonResponse({ error: "table_not_found" }, 404);
  }

  if (wholeFamily) {
    const families = await listFamilies(env, couple.invite_id);
    if (families === null) return jsonResponse({ error: "families_migration_needed" }, 500);
    if (!families.some((f) => f.id === familyId)) return jsonResponse({ error: "family_not_found" }, 404);
  } else {
    const guest = await env.DB
      .prepare("SELECT id FROM guests WHERE id = ? AND invite_id = ?")
      .bind(guestId, couple.invite_id)
      .first();
    if (!guest) return jsonResponse({ error: "guest_not_found" }, 404);
  }

  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  if (tableId !== null && !tables.some((t) => t.id === tableId)) {
    return jsonResponse({ error: "table_not_found" }, 404);
  }

  await (wholeFamily
    ? env.DB
        .prepare("UPDATE guests SET table_id = ? WHERE family_id = ? AND invite_id = ?")
        .bind(tableId, familyId, couple.invite_id)
    : env.DB
        .prepare("UPDATE guests SET table_id = ? WHERE id = ? AND invite_id = ?")
        .bind(tableId, guestId, couple.invite_id)
  ).run();

  return jsonResponse({ ok: true });
}

// Varios a la vez: se revisa todo antes de guardar; si algo no sirve, no se guarda nada.
async function seatMany(env, couple, seats) {
  if (seats.length === 0 || seats.length > MAX_PER_REQUEST) return jsonResponse({ error: "invalid_seats" }, 400);
  const tables = await listTables(env, couple.invite_id);
  if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
  const { results } = await env.DB.prepare("SELECT id FROM guests WHERE invite_id = ?").bind(couple.invite_id).all();
  const guestIds = new Set(results.map((g) => g.id));

  const statements = [];
  for (const seat of seats) {
    const guestId = Number(seat?.guest_id);
    if (!Number.isInteger(guestId) || !guestIds.has(guestId)) return jsonResponse({ error: "guest_not_found" }, 404);
    let tableId = null;
    if (seat.table_id !== null && seat.table_id !== undefined && seat.table_id !== "") {
      tableId = Number(seat.table_id);
      if (!Number.isInteger(tableId) || !tables.some((t) => t.id === tableId)) return jsonResponse({ error: "table_not_found" }, 404);
    }
    statements.push(
      env.DB.prepare("UPDATE guests SET table_id = ? WHERE id = ? AND invite_id = ?").bind(tableId, guestId, couple.invite_id)
    );
  }
  await env.DB.batch(statements);
  return jsonResponse({ ok: true, seated: statements.length });
}
