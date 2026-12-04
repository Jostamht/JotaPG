// PUT    /api/guests/:id — corrige el nombre, los pases o el celular de un invitado
//                          (y, si viene "table", su mesa: el nombre de una mesa que ya existe, o vacío para dejarlo sin mesa;
//                          y, si viene "family", su familia: igual, el nombre de una que ya existe, o vacío para dejarlo sin familia;
//                          y, si viene "household", su tipo: familia, pareja o soltero, o vacío para quitarlo;
//                          y, si vienen "children" o "infants", cuántos de sus pases son niños y bebés).
// DELETE /api/guests/:id — borra al invitado (y su respuesta, si ya había confirmado).
// Siempre se busca dentro de la boda de quien pide: nadie puede tocar invitados de otra.

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import { cleanGuest, findDuplicate, listGuests } from "../../../lib/guests.js";
import { forgetGuest } from "../../../lib/attempts.js";
import { cleanTableName, findTable, listTables } from "../../../lib/tables.js";
import { cleanFamilyName, findFamily, listFamilies } from "../../../lib/families.js";

function guestId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function onRequestPut({ request, env, params }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  const id = guestId(params);
  if (!id) return jsonResponse({ error: "guest_not_found" }, 404);

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const { guest, error: reason } = cleanGuest(data);
  if (reason) return jsonResponse({ error: reason }, 400);

  const current = await env.DB
    .prepare("SELECT id FROM guests WHERE id = ? AND invite_id = ?")
    .bind(id, couple.invite_id)
    .first();
  if (!current) return jsonResponse({ error: "guest_not_found" }, 404);

  if (findDuplicate(await listGuests(env, couple.invite_id), guest.name, id)) {
    return jsonResponse({ error: "duplicate_name" }, 409);
  }

  // No se puede bajar los pases por debajo de lo que el invitado ya confirmó.
  const rsvp = await env.DB
    .prepare("SELECT attending, guests_count FROM rsvps WHERE guest_id = ?")
    .bind(id)
    .first();
  if (rsvp && rsvp.attending === 1 && rsvp.guests_count > guest.passes) {
    return jsonResponse({ error: "passes_below_confirmed", confirmed: rsvp.guests_count }, 409);
  }

  // La mesa (opcional): si no viene "table", no se toca. Se revisa antes de guardar nada,
  // para que un error no deje el cambio a medias.
  let tableChange = null; // { id } = sentar en esa mesa
  if (data.table !== undefined) {
    const wanted = data.table === null ? "" : String(data.table).trim();
    if (wanted === "") {
      tableChange = { id: null };
    } else {
      const tables = await listTables(env, couple.invite_id);
      if (tables === null) return jsonResponse({ error: "tables_migration_needed" }, 500);
      const tableName = cleanTableName(wanted);
      const table = tableName ? findTable(tables, tableName) : null;
      if (!table) return jsonResponse({ error: "table_not_found" }, 400);
      tableChange = { id: table.id };
    }
  }

  // La familia (opcional), igual que la mesa.
  let familyChange = null; // { id } = meter en esa familia
  if (data.family !== undefined) {
    const wanted = data.family === null ? "" : String(data.family).trim();
    if (wanted === "") {
      familyChange = { id: null };
    } else {
      const families = await listFamilies(env, couple.invite_id);
      if (families === null) return jsonResponse({ error: "families_migration_needed" }, 500);
      const familyName = cleanFamilyName(wanted);
      const family = familyName ? findFamily(families, familyName) : null;
      if (!family) return jsonResponse({ error: "family_not_found" }, 400);
      familyChange = { id: family.id };
    }
  }

  const statements = [
    env.DB
      .prepare("UPDATE guests SET name = ?, passes = ?, phone = ? WHERE id = ? AND invite_id = ?")
      .bind(guest.name, guest.passes, guest.phone, id, couple.invite_id),
    // La respuesta guarda también el nombre; se mantiene al día.
    env.DB.prepare("UPDATE rsvps SET guest_name = ? WHERE guest_id = ?").bind(guest.name, id),
  ];
  if (tableChange) {
    statements.push(
      env.DB
        .prepare("UPDATE guests SET table_id = ? WHERE id = ? AND invite_id = ?")
        .bind(tableChange.id, id, couple.invite_id)
    );
  }
  if (familyChange) {
    statements.push(
      env.DB
        .prepare("UPDATE guests SET family_id = ? WHERE id = ? AND invite_id = ?")
        .bind(familyChange.id, id, couple.invite_id)
    );
  }
  // El tipo (opcional): solo si viene; sin la migración 013 el lote falla entero y no se guarda nada.
  if (guest.household !== undefined) {
    statements.push(
      env.DB
        .prepare("UPDATE guests SET household = ? WHERE id = ? AND invite_id = ?")
        .bind(guest.household, id, couple.invite_id)
    );
  }
  // Niños y bebés (opcional): solo si vienen; sin la migración 014 el lote falla entero y no se guarda nada.
  if (guest.children !== undefined) {
    statements.push(
      env.DB
        .prepare("UPDATE guests SET children = ?, infants = ? WHERE id = ? AND invite_id = ?")
        .bind(guest.children, guest.infants, id, couple.invite_id)
    );
  }
  try {
    await env.DB.batch(statements);
  } catch (err) {
    // Sin la migración 009 no existe la columna de la mesa; el resto de los cambios no se guardó (el lote es todo o nada).
    if (tableChange && /table_id/i.test(String(err?.message ?? err))) {
      return jsonResponse({ error: "tables_migration_needed" }, 500);
    }
    if (familyChange && /family_id/i.test(String(err?.message ?? err))) {
      return jsonResponse({ error: "families_migration_needed" }, 500);
    }
    if (guest.household !== undefined && /household/i.test(String(err?.message ?? err))) {
      return jsonResponse({ error: "household_migration_needed" }, 500);
    }
    if (guest.children !== undefined && /children|infants/i.test(String(err?.message ?? err))) {
      return jsonResponse({ error: "ages_migration_needed" }, 500);
    }
    throw err;
  }

  return jsonResponse({ ok: true });
}

export async function onRequestDelete({ request, env, params }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  const id = guestId(params);
  if (!id) return jsonResponse({ error: "guest_not_found" }, 404);

  const current = await env.DB
    .prepare("SELECT id FROM guests WHERE id = ? AND invite_id = ?")
    .bind(id, couple.invite_id)
    .first();
  if (!current) return jsonResponse({ error: "guest_not_found" }, 404);

  // Primero su respuesta (depende del invitado), luego el invitado.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM rsvps WHERE guest_id = ?").bind(id),
    env.DB.prepare("DELETE FROM guests WHERE id = ? AND invite_id = ?").bind(id, couple.invite_id),
  ]);
  // Y sus intentos de celular equivocado (aparte: si esa tabla no existe, el borrado igual vale).
  await forgetGuest(env, couple.invite_id, id);

  return jsonResponse({ ok: true });
}
