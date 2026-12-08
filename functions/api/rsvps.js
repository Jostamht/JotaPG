// GET /api/rsvps
// Devuelve todos los invitados de la boda con su estado: pendiente, confirmado o no viene.
// Una pareja solo ve los suyos (el invite_id sale de la cookie, no de lo que mande el
// navegador). El administrador indica la boda con ?c=invite_id.

import { jsonResponse } from "../../lib/session.js";
import { resolveInvite } from "../../lib/auth.js";
import { listTables, layoutReady, headReady, parseExtras } from "../../lib/tables.js";
import { listFamilies } from "../../lib/families.js";
import { agesReady, householdReady, whatsappReady } from "../../lib/guests.js";
import { tableFinderAllowed, tableFinderPath } from "../../lib/table-finder.js";
import { bookReady, bookIncluded, bookOpen, bookClosesAt, listMemories } from "../../lib/memories.js";

export async function onRequestGet({ request, env }) {
  const { error, auth, couple } = await resolveInvite(request, env);
  if (error) return error;
  const inviteId = couple.invite_id;

  // Todo se pide a la vez (no uno tras otro): así el panel carga más rápido.
  const [
    { results: rows },
    { results: others },
    tables, // las mesas; null = la migración 009 todavía no se corrió (el panel esconde la sección)
    families, // las familias; null = la migración 010 todavía no se corrió (el panel esconde esa parte)
    layout,
    ages,
    whatsapp,
    households,
    head,
    book,
  ] = await Promise.all([
    // Todos los invitados de la lista, con su respuesta si ya la enviaron.
    env.DB
      .prepare(
        `SELECT g.*,
                r.attending, r.guests_count, r.dietary, r.message, r.created_at
         FROM guests g
         LEFT JOIN rsvps r ON r.guest_id = g.id
         WHERE g.invite_id = ?
         ORDER BY g.name COLLATE NOCASE`
      )
      .bind(inviteId)
      .all(),
    // Respuestas que no están enlazadas a ningún invitado de la lista
    // (por ejemplo, las de prueba). Se muestran aparte para que no se pierdan.
    env.DB
      .prepare(
        `SELECT id, guest_name, attending, guests_count, dietary, message, created_at
         FROM rsvps WHERE invite_id = ? AND guest_id IS NULL ORDER BY id DESC`
      )
      .bind(inviteId)
      .all(),
    listTables(env, inviteId),
    listFamilies(env, inviteId),
    layoutReady(env),
    agesReady(env),
    whatsappReady(env),
    householdReady(env),
    headReady(env),
    // El libro de recuerdos (null = la migración 018 todavía no se corrió o la boda no lo tiene: el panel esconde la pestaña).
    bookIncluded(couple)
      ? bookReady(env).then((ready) => (ready ? listMemories(env, inviteId) : null))
      : Promise.resolve(null),
  ]);

  const guests = rows.map((r) => ({
    id: r.id,
    name: r.name,
    passes: r.passes,
    phone: r.phone,
    // El código del link personal (null si la migración 007 todavía no se corrió).
    guest_code: r.guest_code ?? null,
    // La mesa donde está sentado (null si no tiene o si la migración 009 todavía no se corrió).
    table_id: r.table_id ?? null,
    // Su familia (null si no tiene o si la migración 010 todavía no se corrió).
    family_id: r.family_id ?? null,
    // Su tipo: family, couple o single (null si no lo marcaron o si la migración 013 todavía no se corrió).
    household: r.household ?? null,
    // De sus pases, cuántos son niños y bebés (0 si no los marcaron o si la migración 014 todavía no se corrió).
    children: r.children ?? 0,
    infants: r.infants ?? 0,
    // Si ya se le mandó la invitación y el recordatorio por WhatsApp (null = no, o la migración 015 todavía no se corrió).
    invite_sent_at: r.invite_sent_at ?? null,
    reminder_sent_at: r.reminder_sent_at ?? null,
    status: r.attending === null ? "pending" : r.attending === 1 ? "confirmed" : "declined",
    guests_count: r.attending === 1 ? r.guests_count : 0,
    dietary: r.dietary,
    message: r.message,
    created_at: r.created_at,
  }));

  return jsonResponse({
    role: auth.role,
    invite_id: inviteId,
    names: couple.names,
    invite_url: couple.allowed_origin,
    wedding_date: couple.wedding_date ?? null,
    // Todas las bodas confirman con link personal. El paquete decide qué ve la pareja en su panel.
    package: couple.package || "boutique",
    seating_ready: tables !== null,
    layout_ready: tables !== null && layout,
    extras_ready: "plan_extras" in couple, // false = la migración 012 todavía no se corrió: el plano no muestra escenario ni novios
    plan_extras: parseExtras(couple.plan_extras),
    // «Busca tu mesa»: la dirección del QR de la entrada (sin el dominio); null en el Clásico o sin la migración 009.
    table_finder_path: tables !== null && tableFinderAllowed(couple) ? await tableFinderPath(env, inviteId) : null,
    tables: tables ?? [], // cada una con head: true si es la mesa de los novios
    head_ready: tables !== null && head, // false = la migración 017 todavía no se corrió: no hay mesa de los novios con lugares
    ages_ready: ages, // false = la migración 014 todavía no se corrió: el panel esconde niños y bebés
    whatsapp_ready: whatsapp, // false = la migración 015 todavía no se corrió: lo enviado se guarda solo en el navegador
    households_ready: households, // false = la migración 013 todavía no se corrió: el panel esconde el tipo
    families_ready: families !== null,
    families: families ?? [],
    guests,
    others,
    // Libro de recuerdos: null si la boda no lo tiene (Clásico sin el extra) o la migración 018 todavía no se corrió.
    book:
      book === null
        ? null
        : {
            open: bookOpen(couple),
            closes_at: bookClosesAt(couple) === null ? null : new Date(bookClosesAt(couple)).toISOString(),
            memories: book,
          },
  });
}
