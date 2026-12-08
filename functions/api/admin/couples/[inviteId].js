// PUT    /api/admin/couples/:inviteId — cambia los nombres, la dirección, la fecha, el paquete
//                                       (package: "clasico", "boutique" o "a_medida"), el tipo (kind: "real" o "sample"),
//                                       el extra del libro de recuerdos (book_extra: true o false),
//                                       o crea un código de acceso nuevo ({ "regenerate_code": true }).
// DELETE /api/admin/couples/:inviteId — borra la boda con todos sus invitados, mesas, respuestas y recuerdos.
// Solo para el administrador.

import { jsonResponse } from "../../../../lib/session.js";
import { requireAdmin } from "../../../../lib/auth.js";
import { normalizeOrigin, freeAccessCode, parseWeddingDate, parsePackage, parseKind } from "../../../../lib/couples.js";
import { forgetWedding } from "../../../../lib/attempts.js";

export async function onRequestPut({ request, env, params }) {
  const { error } = await requireAdmin(request, env, { write: true });
  if (error) return error;

  const inviteId = String(params.inviteId ?? "");
  const couple = await env.DB
    .prepare("SELECT * FROM couples WHERE invite_id = ?")
    .bind(inviteId)
    .first();
  if (!couple) return jsonResponse({ error: "couple_not_found" }, 404);

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  let names = couple.names;
  let origin = couple.allowed_origin;
  let code = couple.access_code;
  let date = couple.wedding_date ?? null;
  const dateChanged = data.wedding_date !== undefined;
  let pkg = couple.package || "boutique";
  const packageChanged = data.package !== undefined;
  let kind = couple.kind || "real";
  const kindChanged = data.kind !== undefined;
  // Extra «Libro de recuerdos» de una boda Clásico (Boutique y A medida ya lo traen): true o false.
  let bookExtra = Number(couple.book_extra) === 1;
  const bookChanged = data.book_extra !== undefined;
  if (bookChanged && typeof data.book_extra !== "boolean") return jsonResponse({ error: "invalid_book_extra" }, 400);

  if (data.names !== undefined) {
    names = String(data.names).trim().replace(/\s+/g, " ");
    if (!names || names.length > 100) return jsonResponse({ error: "invalid_names" }, 400);
  }

  if (data.allowed_origin !== undefined) {
    origin = normalizeOrigin(data.allowed_origin);
    if (!origin) return jsonResponse({ error: "invalid_origin" }, 400);
    const taken = await env.DB
      .prepare("SELECT 1 FROM couples WHERE allowed_origin = ? AND invite_id != ?")
      .bind(origin, inviteId)
      .first();
    if (taken) return jsonResponse({ error: "origin_in_use" }, 409);
  }

  if (dateChanged) {
    const parsed = parseWeddingDate(data.wedding_date);
    if (!parsed) return jsonResponse({ error: "invalid_date" }, 400);
    date = parsed.value;
  }

  if (packageChanged) {
    const parsed = parsePackage(data.package);
    if (!parsed) return jsonResponse({ error: "invalid_package" }, 400);
    pkg = parsed;
  }

  if (kindChanged) {
    const parsed = parseKind(data.kind);
    if (!parsed) return jsonResponse({ error: "invalid_kind" }, 400);
    kind = parsed;
  }

  if (data.regenerate_code === true) code = await freeAccessCode(env);

  await env.DB
    .prepare("UPDATE couples SET names = ?, allowed_origin = ?, access_code = ? WHERE invite_id = ?")
    .bind(names, origin, code, inviteId)
    .run();

  // La fecha va aparte: si falta la migración 004, lo demás se guarda y se avisa.
  if (dateChanged) {
    try {
      await env.DB
        .prepare("UPDATE couples SET wedding_date = ? WHERE invite_id = ?")
        .bind(date, inviteId)
        .run();
    } catch {
      return jsonResponse({ error: "migration_needed" }, 500);
    }
  }

  // El paquete también va aparte: si falta la migración 016, lo demás se guarda y se avisa.
  // Si no cambió, no se toca (así una boda sigue guardándose aunque la migración no esté).
  if (packageChanged && pkg !== (couple.package || "boutique")) {
    try {
      await env.DB
        .prepare("UPDATE couples SET package = ? WHERE invite_id = ?")
        .bind(pkg, inviteId)
        .run();
    } catch {
      return jsonResponse({ error: "package_migration_needed" }, 500);
    }
  }

  // El tipo también va aparte: si falta la migración 008, lo demás se guarda y se avisa.
  if (kindChanged && kind !== (couple.kind || "real")) {
    try {
      await env.DB
        .prepare("UPDATE couples SET kind = ? WHERE invite_id = ?")
        .bind(kind, inviteId)
        .run();
    } catch {
      return jsonResponse({ error: "kind_migration_needed" }, 500);
    }
  }

  // El extra del libro también va aparte: si falta la migración 018, lo demás se guarda y se avisa.
  if (bookChanged && data.book_extra !== bookExtra) {
    try {
      await env.DB
        .prepare("UPDATE couples SET book_extra = ? WHERE invite_id = ?")
        .bind(data.book_extra ? 1 : 0, inviteId)
        .run();
      bookExtra = data.book_extra;
    } catch {
      return jsonResponse({ error: "book_migration_needed" }, 500);
    }
  }

  return jsonResponse({
    invite_id: inviteId,
    names,
    allowed_origin: origin,
    access_code: code,
    wedding_date: date,
    package: pkg,
    kind,
    book_extra: bookExtra,
  });
}

export async function onRequestDelete({ request, env, params }) {
  const { error } = await requireAdmin(request, env, { write: true });
  if (error) return error;

  const inviteId = String(params.inviteId ?? "");
  const couple = await env.DB
    .prepare("SELECT invite_id FROM couples WHERE invite_id = ?")
    .bind(inviteId)
    .first();
  if (!couple) return jsonResponse({ error: "couple_not_found" }, 404);

  // Sus mesas primero: los invitados las usan y la boda las usa a ellas. Va aparte y se ignora el error
  // porque, si la migración 009 no se corrió, esa tabla no existe y no hay nada que borrar.
  try {
    await env.DB.batch([
      env.DB.prepare("UPDATE guests SET table_id = NULL WHERE invite_id = ?").bind(inviteId),
      env.DB.prepare("DELETE FROM seating_tables WHERE invite_id = ?").bind(inviteId),
    ]);
  } catch {
    // sin migración 009: nada que borrar
  }

  // Sus familias, igual que las mesas (si la migración 010 no se corrió, esa tabla no existe y no hay nada que borrar).
  try {
    await env.DB.batch([
      env.DB.prepare("UPDATE guests SET family_id = NULL WHERE invite_id = ?").bind(inviteId),
      env.DB.prepare("DELETE FROM families WHERE invite_id = ?").bind(inviteId),
    ]);
  } catch {
    // sin migración 010: nada que borrar
  }

  // En este orden porque cada lista depende de la siguiente:
  // respuestas -> invitados -> boda.
  // Sus mensajes del libro de recuerdos (si la migración 018 no se corrió, esa tabla no existe y no hay nada que borrar).
  try {
    await env.DB.prepare("DELETE FROM memories WHERE invite_id = ?").bind(inviteId).run();
  } catch {
    // sin migración 018: nada que borrar
  }

  await env.DB.batch([
    env.DB.prepare("DELETE FROM rsvps WHERE invite_id = ?").bind(inviteId),
    env.DB.prepare("DELETE FROM guests WHERE invite_id = ?").bind(inviteId),
    env.DB.prepare("DELETE FROM couples WHERE invite_id = ?").bind(inviteId),
  ]);
  // Y los intentos de celular equivocado de sus invitados (aparte: si esa tabla no existe, el borrado igual vale).
  await forgetWedding(env, inviteId);

  return jsonResponse({ ok: true });
}
