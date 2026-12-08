// ------------------------------------------------------------
// La "llave" de sesión.
// Cuando una pareja entra con su código, le damos una cookie firmada
// que dice "esta persona es juancarlos". Sin la firma secreta nadie
// puede inventarse una cookie falsa.
// El administrador (tú) recibe una cookie igual pero que dice "admin".
// La cookie también lleva una "huella" del código con el que se entró (no el código).
// Si la pareja recibe un código nuevo (o cambias ADMIN_CODE), la huella ya no coincide
// y todas las sesiones abiertas con el código anterior dejan de servir al instante.
// ------------------------------------------------------------

const COOKIE_NAME = "jp_session";
const SEVEN_DAYS = 7 * 24 * 60 * 60; // segundos
const ONE_DAY = 24 * 60 * 60;
const THIRTY_DAYS = 30 * 24 * 60 * 60; // con "Recordarme en este equipo"
const enc = new TextEncoder();

function toBase64Url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

// El secreto con el que se firman las cookies: la variable SESSION_SECRET de Cloudflare.
// Si falta, no se inventa otro: se avisa con un error claro (login.js lo muestra como "missing_secret").
async function getSecret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  throw new Error("Falta SESSION_SECRET (ver README, paso del secreto).");
}

async function getKey(env) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(await getSecret(env)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

// Compara dos textos sin que el tiempo que tarda delate cuántas letras coinciden.
export async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(String(a))),
    crypto.subtle.digest("SHA-256", enc.encode(String(b))),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// El código del administrador: la variable ADMIN_CODE de Cloudflare, en minúsculas y sin espacios.
// Si falta queda vacío y nadie puede entrar como administrador.
export async function getAdminCode(env) {
  return String(env.ADMIN_CODE || "").trim().toLowerCase();
}

// "Huella" de un código: sirve para saber si la sesión nació con el código vigente,
// sin guardar el código en la cookie. Se firma con el secreto, así no se puede adivinar.
async function fingerprint(env, code) {
  const sig = await crypto.subtle.sign("HMAC", await getKey(env), enc.encode("codigo:" + String(code)));
  return toBase64Url(new Uint8Array(sig).slice(0, 16));
}

// Crea el texto de la cookie. Para una pareja, inviteId es el de su boda y code su código de acceso.
// Para el administrador: makeSessionCookie(env, null, "admin", codigoDelAdministrador).
// Con remember = true (casilla "Recordarme en este equipo") la sesión dura 30 días, para ambos.
export async function makeSessionCookie(env, inviteId, role = "couple", code = "", remember = false) {
  const maxAge = remember ? THIRTY_DAYS : role === "admin" ? ONE_DAY : SEVEN_DAYS;
  const data = { e: Math.floor(Date.now() / 1000) + maxAge, c: await fingerprint(env, code) };
  if (role === "admin") data.r = "admin";
  else data.i = inviteId;

  const payload = toBase64Url(enc.encode(JSON.stringify(data)));
  const sig = await crypto.subtle.sign("HMAC", await getKey(env), enc.encode(payload));
  const value = `${payload}.${toBase64Url(new Uint8Array(sig))}`;
  return `${COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

// Texto de cookie que borra la sesión (para "Salir").
export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

// Lee y revisa la cookie de la petición. Devuelve lo que dice, o null si no sirve.
async function readSession(request, env) {
  const cookies = request.headers.get("Cookie") || "";
  const match = cookies.split(";").map((c) => c.trim()).find((c) => c.startsWith(COOKIE_NAME + "="));
  if (!match) return null;

  const [payload, sig] = match.slice(COOKIE_NAME.length + 1).split(".");
  if (!payload || !sig) return null;

  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      "HMAC",
      await getKey(env),
      fromBase64Url(sig),
      enc.encode(payload)
    );
  } catch {
    return null;
  }
  if (!valid) return null;

  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    if (!data.e || data.e < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

// Quién hizo el pedido: { role: "admin" }, { role: "couple", inviteId, couple }, o null.
export async function getAuth(request, env) {
  const data = await readSession(request, env);
  if (!data || typeof data.c !== "string") return null; // sin huella (sesión anterior a este cambio): hay que entrar de nuevo

  if (data.r === "admin") {
    const adminCode = await getAdminCode(env);
    if (!adminCode || !(await safeEqual(data.c, await fingerprint(env, adminCode)))) return null;
    return { role: "admin" };
  }

  if (data.i) {
    // Se trae la boda entera: resolveInvite (lib/auth.js) la reusa y no la vuelve a pedir.
    const couple = await env.DB
      .prepare("SELECT * FROM couples WHERE invite_id = ?")
      .bind(data.i)
      .first();
    // Si la boda ya no existe o su código cambió, la sesión ya no vale.
    if (!couple || !(await safeEqual(data.c, await fingerprint(env, couple.access_code)))) return null;
    return { role: "couple", inviteId: data.i, couple };
  }
  return null;
}

// Devuelve el invite_id de la pareja que inició sesión, o null.
// (El administrador no cuenta aquí: usa getAuth.)
export async function getSession(request, env) {
  const auth = await getAuth(request, env);
  return auth && auth.role === "couple" ? auth.inviteId : null;
}

// Respuesta JSON que nunca se guarda en caché.
export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders },
  });
}

// «Busca tu mesa»: la llave de la página pública de una boda (va en el QR que se imprime).
// Es una firma del invite_id con el secreto: no se guarda en la base y nadie la puede adivinar.
// Si algún día se cambia SESSION_SECRET, los QR ya impresos dejan de servir (hay que imprimirlos de nuevo).
export async function tableFinderKey(env, inviteId) {
  const sig = await crypto.subtle.sign("HMAC", await getKey(env), enc.encode("mesa:" + String(inviteId)));
  return toBase64Url(new Uint8Array(sig).slice(0, 9));
}
