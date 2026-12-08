// ------------------------------------------------------------
// «Busca tu mesa»: un QR impreso en la entrada del salón abre /mesa de esa boda; el invitado escribe su nombre
// y ve su mesa en el plano. Solo para Boutique y A medida (el Clásico no tiene mesas).
// La página es pública: solo devuelve nombre y mesa, nunca celulares, pases ni respuestas.
// ------------------------------------------------------------

import { tableFinderKey, safeEqual } from "./session.js";
import { normalize } from "./invite-api.js";

export const MIN_QUERY_LETTERS = 3;
export const MAX_MATCHES = 6;

// ¿Esta boda tiene «Busca tu mesa»? (Clásico no.)
export function tableFinderAllowed(couple) {
  return (couple.package || "boutique") !== "clasico";
}

// La dirección del QR (sin el dominio): /mesa?b=<invite_id>&k=<llave>
export async function tableFinderPath(env, inviteId) {
  const key = await tableFinderKey(env, inviteId);
  return `/mesa?b=${encodeURIComponent(inviteId)}&k=${key}`;
}

// La boda de esa dirección, o null si no existe, la llave no es la suya o no tiene «Busca tu mesa».
export async function coupleForTableFinder(env, inviteId, key) {
  if (!inviteId || !key || inviteId.length > 40 || key.length > 20) return null;
  const couple = await env.DB.prepare("SELECT * FROM couples WHERE invite_id = ?").bind(inviteId).first();
  if (!couple || !tableFinderAllowed(couple)) return null;
  if (!(await safeEqual(key, await tableFinderKey(env, inviteId)))) return null;
  return couple;
}

// Busca por lo que escribió el invitado: cada palabra tiene que ser el comienzo de una palabra distinta del nombre
// («ana qui» encuentra a «Ana Quispe»; «quispe» a todos los Quispe). Hacen falta al menos 3 letras.
// Devuelve { matches } (hasta MAX_MATCHES) o { too_many: true } si calzan más (que escriba más).
export function searchGuests(guests, query) {
  const text = normalize(query);
  const words = text.split(" ").filter(Boolean);
  if (text.replace(/ /g, "").length < MIN_QUERY_LETTERS) return { matches: [] };

  const exact = guests.filter((g) => normalize(g.name) === text);
  if (exact.length > 0) return { matches: exact.slice(0, MAX_MATCHES) };

  const found = guests.filter((g) => {
    const pending = normalize(g.name).split(" ");
    return words.every((w) => {
      const i = pending.findIndex((p) => p.startsWith(w));
      if (i === -1) return false;
      pending.splice(i, 1);
      return true;
    });
  });
  if (found.length > MAX_MATCHES) return { too_many: true };
  return { matches: found };
}
