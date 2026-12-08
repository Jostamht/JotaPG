// GET  /api/libro?i=<invite_id>[&g=<código>] — lo que necesita la página /libro: los nombres de la pareja,
//                                              si el libro está abierto y, con el link personal, el nombre del invitado.
// POST /api/libro — deja un mensaje en el libro de recuerdos.
//   Con el link personal: { invite_id, code, message } (ya se sabe quién es; máximo 3 mensajes por invitado).
//   Con el QR del salón:  { invite_id, author, message, turnstile_token } (Turnstile obligatorio).
// Los llama la página /libro de este mismo sitio. Nunca devuelve mensajes: solo la pareja los ve.
// Si la boda no existe, no tiene el libro o falta la migración 018, la respuesta es la misma: 404 not_found.

import { jsonResponse } from "../../lib/session.js";
import { isSameOrigin } from "../../lib/auth.js";
import { getGuestByCode } from "../../lib/invite-api.js";
import { verifyTurnstile } from "../../lib/turnstile.js";
import { LIMITS, bookReady, bookIncluded, bookOpen, bookClosesAt, cleanText, senderKey } from "../../lib/memories.js";

const notFound = () => jsonResponse({ error: "not_found" }, 404);

// La boda, solo si tiene el libro y la migración ya se corrió.
async function coupleWithBook(env, inviteId) {
  if (!inviteId || inviteId.length > 40) return null;
  const couple = await env.DB.prepare("SELECT * FROM couples WHERE invite_id = ?").bind(inviteId).first();
  if (!couple || !bookIncluded(couple) || !(await bookReady(env))) return null;
  return couple;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const couple = await coupleWithBook(env, String(url.searchParams.get("i") ?? "").trim());
  if (!couple) return notFound();

  const code = String(url.searchParams.get("g") ?? "").trim();
  const guest = code ? await getGuestByCode(env, couple.invite_id, code) : null;
  const closes = bookClosesAt(couple);

  return jsonResponse({
    names: couple.names,
    open: bookOpen(couple),
    closes_at: closes === null ? null : new Date(closes).toISOString(),
    guest: guest ? guest.name : null,
    code_invalid: Boolean(code) && !guest, // el link estaba mal copiado: la página pide el nombre como en el QR
    brand: (couple.package || "boutique") !== "a_medida", // A medida va sin la marca JotaPG
  });
}

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) return jsonResponse({ error: "forbidden" }, 403);

  let data;
  try {
    data = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const couple = await coupleWithBook(env, String(data.invite_id ?? "").trim());
  if (!couple) return notFound();
  const inviteId = couple.invite_id;
  if (!bookOpen(couple)) return jsonResponse({ error: "book_closed" }, 403);

  const message = cleanText(data.message, LIMITS.message, true);
  if (!message) return jsonResponse({ error: "invalid_message" }, 400);

  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM memories WHERE invite_id = ?").bind(inviteId).first();
  if (total.n >= LIMITS.perWedding) return jsonResponse({ error: "book_full" }, 429);

  const code = String(data.code ?? "").trim();

  // Con el link personal: el código dice quién es.
  if (code) {
    const guest = await getGuestByCode(env, inviteId, code);
    if (!guest) return jsonResponse({ error: "guest_not_found" }, 404);
    const mine = await env.DB
      .prepare("SELECT COUNT(*) AS n FROM memories WHERE invite_id = ? AND guest_id = ?")
      .bind(inviteId, guest.id)
      .first();
    if (mine.n >= LIMITS.perGuest) return jsonResponse({ error: "too_many" }, 429);
    await env.DB
      .prepare("INSERT INTO memories (invite_id, guest_id, author, message, source) VALUES (?, ?, ?, ?, 'link')")
      .bind(inviteId, guest.id, guest.name, message)
      .run();
    return jsonResponse({ ok: true, author: guest.name });
  }

  // Con el QR del salón: cualquiera puede escribir, así que primero Turnstile y el límite por conexión.
  const author = cleanText(data.author, LIMITS.author);
  if (!author) return jsonResponse({ error: "invalid_author" }, 400);

  const human = await verifyTurnstile(env, data.turnstile_token, request.headers.get("CF-Connecting-IP"));
  if (human.notConfigured) {
    console.error("libro: falta el secreto TURNSTILE_SECRET en Cloudflare; no se aceptan mensajes del QR.");
    return jsonResponse({ error: "turnstile_not_configured" }, 503);
  }
  if (!human.ok) return jsonResponse({ error: "turnstile_failed" }, 403);

  const sender = await senderKey(env, request, inviteId);
  const recent = await env.DB
    .prepare(
      `SELECT COUNT(*) AS n FROM memories
       WHERE invite_id = ? AND sender = ? AND created_at >= datetime('now', '-1 hour')`
    )
    .bind(inviteId, sender)
    .first();
  if (recent.n >= LIMITS.perSender) return jsonResponse({ error: "too_many" }, 429);

  await env.DB
    .prepare("INSERT INTO memories (invite_id, author, message, source, sender) VALUES (?, ?, ?, 'qr', ?)")
    .bind(inviteId, author, message, sender)
    .run();
  return jsonResponse({ ok: true, author });
}
