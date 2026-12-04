// Panel: mensaje de WhatsApp, botones de WhatsApp y de copiar el link personal.

// --- WhatsApp --------------------------------------------------------------
// Los mensajes y el código de país se guardan en este navegador; a quién ya se le envió, en la base (migración 015) y en el navegador.

const MENSAJE_ORIGINAL =
  "¡Hola {nombre}! Con mucho cariño te invitamos a nuestra boda. Aquí está tu invitación: {enlace}\n\n" +
  "Para confirmar tu asistencia, escribe tu nombre y tu número de celular completo.\n\n{pareja}";
// Para las bodas con link personal: el invitado no escribe nada, el link ya lo identifica.
const MENSAJE_LINK_ORIGINAL =
  "¡Hola {nombre}! Con mucho cariño te invitamos a nuestra boda. Esta es tu invitación personal: {enlace}\n\n" +
  "Ahí mismo puedes confirmar tu asistencia, sin escribir nada más.\n\n{pareja}";
// Recordatorio: para quien ya recibió la invitación por aquí y todavía no responde. Cada forma guarda también su propio texto.
const RECORDATORIO_ORIGINAL =
  "¡Hola {nombre}! Te escribimos con cariño para recordarte que todavía no tenemos tu confirmación para nuestra boda. Aquí está tu invitación: {enlace}\n\n" +
  "Para confirmar, escribe tu nombre y tu número de celular completo.\n\n{pareja}";
const RECORDATORIO_LINK_ORIGINAL =
  "¡Hola {nombre}! Te escribimos con cariño para recordarte que todavía no tenemos tu confirmación para nuestra boda. Esta es tu invitación personal: {enlace}\n\n" +
  "Ahí mismo puedes confirmar en un momento, sin escribir nada más.\n\n{pareja}";
const CODIGO_ORIGINAL = "591";

// Con link personal (boda "link" o "both") el mensaje de cada invitado lleva SU link; si no,
// lleva el link general de la invitación. Cada forma guarda su propio mensaje en este navegador.
function conLinkPersonal() {
  return modoConfirmacion === "link" || modoConfirmacion === "both";
}
function mensajeOriginal() {
  return conLinkPersonal() ? MENSAJE_LINK_ORIGINAL : MENSAJE_ORIGINAL;
}
function claveMensaje() {
  return conLinkPersonal() ? "jp-wa-mensaje-link" : "jp-wa-mensaje";
}
function recordatorioOriginal() {
  return conLinkPersonal() ? RECORDATORIO_LINK_ORIGINAL : RECORDATORIO_ORIGINAL;
}
function claveRecordatorio() {
  return conLinkPersonal() ? "jp-wa-recordatorio-link" : "jp-wa-recordatorio";
}
function enlaceDe(g) {
  if (conLinkPersonal() && g.guest_code) return `${enlaceInvitacion}/?g=${encodeURIComponent(g.guest_code)}`;
  return enlaceInvitacion;
}

function guardado(clave, porDefecto) {
  try {
    return localStorage.getItem(clave) ?? porDefecto;
  } catch {
    return porDefecto;
  }
}
function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento el mensaje funciona igual, solo no se recuerda.
  }
}

// A quién ya se le mandó la invitación y el recordatorio: lo guardado en la base (migración 015) más lo de este navegador
// (así no se pierde lo que se marcó antes de la migración; sincronizarEnviados() lo sube a la base).
function marcadosEnNavegador(clave) {
  try {
    return new Set(JSON.parse(guardado(clave + idBoda, "[]")));
  } catch {
    return new Set();
  }
}

function enviados() {
  const lista = marcadosEnNavegador("jp-wa-enviados-");
  if (whatsappEnBase) for (const g of invitados) if (g.invite_sent_at) lista.add(g.id);
  return lista;
}

function recordados() {
  const lista = marcadosEnNavegador("jp-wa-recordados-");
  if (whatsappEnBase) for (const g of invitados) if (g.reminder_sent_at) lista.add(g.id);
  return lista;
}

// Anota un envío: en este navegador siempre, y en la base si ya se puede.
function anotarEnvio(g, paso) {
  const clave = paso === "recordar" ? "jp-wa-recordados-" : "jp-wa-enviados-";
  const lista = marcadosEnNavegador(clave);
  lista.add(g.id);
  guardar(clave + idBoda, JSON.stringify([...lista]));
  if (!whatsappEnBase) return;
  const ahora = new Date().toISOString();
  if (paso === "recordar") g.reminder_sent_at = g.reminder_sent_at || ahora;
  else g.invite_sent_at = g.invite_sent_at || ahora;
  pedir("/api/whatsapp-sent", "POST", { step: paso === "recordar" ? "reminder" : "invite", guest_ids: [g.id] });
}

// Una vez por carga: lo marcado en este navegador que la base todavía no tiene se sube.
async function sincronizarEnviados() {
  if (!whatsappEnBase) return;
  for (const [clave, campo, paso] of [
    ["jp-wa-enviados-", "invite_sent_at", "invite"],
    ["jp-wa-recordados-", "reminder_sent_at", "reminder"],
  ]) {
    const locales = marcadosEnNavegador(clave);
    const faltan = invitados.filter((g) => locales.has(g.id) && !g[campo]);
    if (faltan.length === 0) continue;
    const { ok } = await pedir("/api/whatsapp-sent", "POST", { step: paso, guest_ids: faltan.map((g) => g.id) });
    if (ok) for (const g of faltan) g[campo] = new Date().toISOString();
  }
}

function numeroWhatsApp(celular) {
  const codigo = document.getElementById("wa-country").value.replace(/\D/g, "");
  let d = celular.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length < 7) return "";
  if (codigo && !(d.startsWith(codigo) && d.length >= codigo.length + 7)) d = codigo + d;
  return d;
}

function mensajePara(g, recordatorio = false) {
  const primerNombre = g.name.trim().split(/\s+/)[0];
  return document
    .getElementById(recordatorio ? "wa-reminder-message" : "wa-message")
    .value.replaceAll("{nombre}", primerNombre)
    .replaceAll("{enlace}", enlaceDe(g))
    .replaceAll("{pareja}", nombresPareja);
}

// Un solo botón por invitado que cambia según lo que ya pasó (lo enviado y recordado se guarda en este navegador):
//   sin enviar → «WhatsApp» (verde, manda la invitación)
//   enviada y sin responder → «Recordar» (ámbar, manda el recordatorio); ya recordado → «✓ Recordado» (lo manda otra vez)
//   enviada y ya respondió (vienen o no vienen) → «✓ Enviado» (manda la invitación otra vez)
function botonWhatsApp(g) {
  const numero = numeroWhatsApp(g.phone);
  if (!numero) return null;
  const a = document.createElement("a");
  a.target = "_blank";
  a.rel = "noopener";

  const pintar = () => {
    const enviado = enviados().has(g.id);
    const recordar = enviado && g.status === "pending";
    a.href = `https://wa.me/${numero}?text=${encodeURIComponent(mensajePara(g, recordar))}`;
    a.dataset.paso = recordar ? "recordar" : "invitar";
    if (recordar) {
      const yaRecordado = recordados().has(g.id);
      a.className = "btn-small btn-recordar" + (yaRecordado ? " sent" : "");
      a.textContent = yaRecordado ? "✓ Recordado" : "Recordar";
      a.title = yaRecordado ? "Ya se abrió el recordatorio. Toca para enviarlo otra vez." : "";
      a.setAttribute("aria-label", "Enviar recordatorio por WhatsApp a " + g.name);
    } else {
      a.className = "btn-small btn-wa" + (enviado ? " sent" : "");
      a.textContent = enviado ? "✓ Enviado" : "WhatsApp";
      a.title = enviado ? "Ya se abrió el mensaje para esta persona. Toca para enviarlo otra vez." : "";
      a.setAttribute("aria-label", "Enviar invitación por WhatsApp a " + g.name);
    }
  };
  pintar();

  a.addEventListener("click", () => {
    // El link ya se abrió con el mensaje de este paso; después se anota y el botón pasa al siguiente.
    anotarEnvio(g, a.dataset.paso);
    setTimeout(pintar, 0);
    dibujarInvitaciones(); // pasa de «Por enviar» a «Esperando» en la tarjeta de Invitaciones
  });
  return a;
}

// Antes era un botón aparte; ahora «Recordar» es el mismo botón de WhatsApp. Se deja para no cambiar nombres.
function botonRecordatorio() {
  return null;
}

// Botón "Copiar link": copia el link personal de ese invitado (solo en bodas con link personal).
function botonCopiarLink(g) {
  if (!conLinkPersonal() || !g.guest_code) return null;
  return boton(
    "Copiar link",
    "btn-ghost",
    async (evento) => {
      const enlace = enlaceDe(g);
      const b = evento.currentTarget;
      try {
        await navigator.clipboard.writeText(enlace);
        const antes = b.textContent;
        b.textContent = "✓ Copiado";
        setTimeout(() => { b.textContent = antes; }, 2000);
      } catch {
        // Si el navegador no deja copiar solo, se muestra el link para copiarlo a mano.
        await mostrarTexto("Copia el link de " + g.name, enlace);
      }
    },
    "Copiar el link personal de " + g.name
  );
}

function prepararWhatsApp() {
  const mensaje = document.getElementById("wa-message");
  const pais = document.getElementById("wa-country");
  const recordatorio = document.getElementById("wa-reminder-message");
  mensaje.value = guardado(claveMensaje(), mensajeOriginal());
  recordatorio.value = guardado(claveRecordatorio(), recordatorioOriginal());
  pais.value = guardado("jp-wa-pais", CODIGO_ORIGINAL);
  mensaje.addEventListener("input", () => {
    guardar(claveMensaje(), mensaje.value);
    dibujarTabla();
  });
  recordatorio.addEventListener("input", () => {
    guardar(claveRecordatorio(), recordatorio.value);
    dibujarTabla();
  });
  pais.addEventListener("input", () => {
    pais.value = pais.value.replace(/\D/g, "");
    guardar("jp-wa-pais", pais.value);
    dibujarTabla();
  });
  document.getElementById("wa-reset").addEventListener("click", () => {
    mensaje.value = mensajeOriginal();
    guardar(claveMensaje(), mensajeOriginal());
    recordatorio.value = recordatorioOriginal();
    guardar(claveRecordatorio(), recordatorioOriginal());
    dibujarTabla();
  });
}
