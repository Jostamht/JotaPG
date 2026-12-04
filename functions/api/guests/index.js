// POST /api/guests — agrega uno o varios invitados a la boda.
// Cuerpo: { guests: [ { line, name, passes, phone, table, family, household, children, infants }, ... ] }   (table, family, household, children e infants son opcionales: el nombre de la mesa y de la familia, el tipo: familia, pareja o soltero, y cuántos de sus pases son niños y bebés)
// Los que están bien se guardan; de los demás se devuelve el motivo (con su "line"
// para que la pantalla pueda decir cuál línea falló). Si traen una mesa que todavía no existe, se crea
// (sin límite de lugares) y se devuelve en "tables_created"; con la familia pasa igual ("families_created").
// Con "dry_run": true solo se revisa: no se guarda nada y se devuelve lo mismo, más "ok_lines" (las líneas que sí se
// guardarían). Lo usa la subida de Excel para mostrar la vista previa antes de guardar.

import { jsonResponse } from "../../../lib/session.js";
import { resolveInvite } from "../../../lib/auth.js";
import {
  cleanGuest,
  findDuplicate,
  agesReady,
  householdReady,
  insertGuests,
  listGuests,
  MAX_GUESTS_PER_WEDDING,
  MAX_PER_REQUEST,
} from "../../../lib/guests.js";
import { cleanTableName, findTable, listTables, MAX_TABLES_PER_WEDDING } from "../../../lib/tables.js";
import { cleanFamilyName, findFamily, listFamilies, MAX_FAMILIES_PER_WEDDING } from "../../../lib/families.js";

const CHUNK = 50;

export async function onRequestPost({ request, env }) {
  const { error, couple } = await resolveInvite(request, env, { write: true });
  if (error) return error;

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const incoming = Array.isArray(data.guests) ? data.guests : [];
  if (incoming.length === 0) return jsonResponse({ error: "no_guests" }, 400);
  if (incoming.length > MAX_PER_REQUEST) return jsonResponse({ error: "too_many" }, 400);

  const existing = await listGuests(env, couple.invite_id);
  const known = [...existing];
  const toInsert = [];
  const okLines = [];
  const failed = [];

  // Las mesas de la boda (null = la migración 009 todavía no se corrió) y las que se crean en este envío.
  const tables = await listTables(env, couple.invite_id);
  const knownTables = tables ? [...tables] : [];
  const newTableNames = [];

  // Las familias de la boda (null = la migración 010 todavía no se corrió) y las que se crean en este envío.
  const families = await listFamilies(env, couple.invite_id);
  const knownFamilies = families ? [...families] : [];
  const newFamilyNames = [];

  // El tipo de invitado (null = la migración 013 todavía no se corrió); solo se revisa si alguien trae tipo.
  const wantsHousehold = incoming.some((raw) => String(raw?.household ?? "").trim() !== "");
  const householdsReady = wantsHousehold ? await householdReady(env) : true;

  // Niños y bebés (la migración 014 puede faltar); solo se revisa si alguien trae alguno.
  const wantsAges = incoming.some((raw) => Number(raw?.children) > 0 || Number(raw?.infants) > 0);
  const agesAreReady = wantsAges ? await agesReady(env) : true;

  incoming.forEach((raw, index) => {
    const line = Number.isInteger(raw?.line) ? raw.line : index + 1;
    const { guest, error: reason } = cleanGuest(raw);
    if (reason) {
      failed.push({ line, name: String(raw?.name ?? ""), error: reason });
      return;
    }
    if (guest.household && !householdsReady) {
      failed.push({ line, name: guest.name, error: "household_migration_needed" });
      return;
    }
    if ((guest.children || guest.infants) && !agesAreReady) {
      failed.push({ line, name: guest.name, error: "ages_migration_needed" });
      return;
    }
    if (findDuplicate(known, guest.name)) {
      failed.push({ line, name: guest.name, error: "duplicate_name" });
      return;
    }
    if (existing.length + toInsert.length >= MAX_GUESTS_PER_WEDDING) {
      failed.push({ line, name: guest.name, error: "guest_limit" });
      return;
    }

    // La mesa va al final de las revisiones: solo se crea una mesa nueva para un invitado que sí se guarda.
    const wantedTable = String(raw?.table ?? "").trim();
    if (wantedTable) {
      const tableName = cleanTableName(wantedTable);
      if (!tableName) {
        failed.push({ line, name: guest.name, error: "invalid_table_name" });
        return;
      }
      if (tables === null) {
        failed.push({ line, name: guest.name, error: "tables_migration_needed" });
        return;
      }
      let table = findTable(knownTables, tableName);
      if (!table) {
        if (knownTables.length >= MAX_TABLES_PER_WEDDING) {
          failed.push({ line, name: guest.name, error: "table_limit" });
          return;
        }
        table = { id: null, name: tableName, capacity: null };
        knownTables.push(table);
        newTableNames.push(tableName);
      }
      guest.table_name = table.name;
    }

    // La familia, igual que la mesa: solo se crea una nueva para un invitado que sí se guarda.
    const wantedFamily = String(raw?.family ?? "").trim();
    if (wantedFamily) {
      const familyName = cleanFamilyName(wantedFamily);
      if (!familyName) {
        failed.push({ line, name: guest.name, error: "invalid_family_name" });
        return;
      }
      if (families === null) {
        failed.push({ line, name: guest.name, error: "families_migration_needed" });
        return;
      }
      let family = findFamily(knownFamilies, familyName);
      if (!family) {
        if (knownFamilies.length >= MAX_FAMILIES_PER_WEDDING) {
          failed.push({ line, name: guest.name, error: "family_limit" });
          return;
        }
        family = { id: null, name: familyName };
        knownFamilies.push(family);
        newFamilyNames.push(familyName);
      }
      guest.family_name = family.name;
    }

    known.push({ id: null, name: guest.name });
    toInsert.push(guest);
    okLines.push(line);
  });

  if (data.dry_run === true) {
    return jsonResponse({
      dry_run: true,
      added: 0,
      ok_lines: okLines,
      failed,
      tables_created: newTableNames,
      families_created: newFamilyNames,
    });
  }

  // Se crean las mesas nuevas y cada invitado recibe el id de la suya.
  if (newTableNames.length > 0) {
    await env.DB.batch(
      newTableNames.map((name) =>
        env.DB
          .prepare("INSERT INTO seating_tables (invite_id, name, capacity) VALUES (?, ?, NULL)")
          .bind(couple.invite_id, name)
      )
    );
  }
  if (toInsert.some((g) => g.table_name)) {
    const idsByName = new Map((await listTables(env, couple.invite_id)).map((t) => [t.name, t.id]));
    for (const g of toInsert) if (g.table_name) g.table_id = idsByName.get(g.table_name) ?? null;
  }

  if (newFamilyNames.length > 0) {
    await env.DB.batch(
      newFamilyNames.map((name) =>
        env.DB.prepare("INSERT INTO families (invite_id, name) VALUES (?, ?)").bind(couple.invite_id, name)
      )
    );
  }
  if (toInsert.some((g) => g.family_name)) {
    const idsByName = new Map((await listFamilies(env, couple.invite_id)).map((f) => [f.name, f.id]));
    for (const g of toInsert) if (g.family_name) g.family_id = idsByName.get(g.family_name) ?? null;
  }

  for (let i = 0; i < toInsert.length; i += CHUNK) {
    await insertGuests(env, couple.invite_id, toInsert.slice(i, i + CHUNK));
  }

  return jsonResponse(
    { added: toInsert.length, failed, tables_created: newTableNames, families_created: newFamilyNames },
    toInsert.length > 0 ? 201 : 200
  );
}
