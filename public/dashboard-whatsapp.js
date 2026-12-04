// Panel: mensaje de WhatsApp, botones de WhatsApp y de copiar el link personal.

// --- WhatsApp --------------------------------------------------------------
// Los mensajes, el código de país y a quién ya se le envió (la invitación y el recordatorio) se guardan en este navegador.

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

function enviados() {
  try {
    return new Set(JSON.parse(guardado("jp-wa-enviados-" + idBoda, "[]")));
  } catch {
    return new Set();
  }
}

function recordados() {
  try {
    return new Set(JSON.parse(guardado("jp-wa-recordados-" + idBoda, "[]")));
  } catch {
    return new Set();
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

function botonWhatsApp(g) {
  const numero = numeroWhatsApp(g.phone);
  if (!numero) return null;
  const a = document.createElement("a");
  a.className = "btn-small btn-wa";
  a.href = `https://wa.me/${numero}?text=${encodeURIComponent(mensajePara(g))}`;
  a.target = "_blank";
  a.rel = "noopener";
  a.setAttribute("aria-label", "Enviar invitación por WhatsApp a " + g.name);
  const yaSeEnvio = enviados().has(g.id);
  const marcarEnviado = () => {
    a.textContent = "✓ Enviado";
    a.classList.add("sent");
    a.title = "Ya se abrió el mensaje para esta persona. Toca para enviarlo otra vez.";
  };
  if (yaSeEnvio) marcarEnviado();
  else a.textContent = "WhatsApp";
  a.addEventListener("click", () => {
    const lista = enviados();
    lista.add(g.id);
    guardar("jp-wa-enviados-" + idBoda, JSON.stringify([...lista]));
    marcarEnviado();
    dibujarInvitaciones(); // pasa de «Por enviar» a «Esperando» en la tarjeta de Invitaciones
  });
  return a;
}

// Botón "Recordar": aparece junto al de WhatsApp cuando esa persona ya recibió la invitación por aquí y todavía no responde.
// Al tocar el de WhatsApp aparece al instante, sin volver a dibujar la lista.
function botonRecordatorio(g, botonInvitacion) {
  if (g.status !== "pending") return null;
  const a = document.createElement("a");
  a.className = "btn-small btn-recordar";
  a.href = `https://wa.me/${numeroWhatsApp(g.phone)}?text=${encodeURIComponent(mensajePara(g, true))}`;
  a.target = "_blank";
  a.rel = "noopener";
  a.setAttribute("aria-label", "Enviar recordatorio por WhatsApp a " + g.name);
  a.hidden = !enviados().has(g.id);
  const marcarRecordado = () => {
    a.textContent = "✓ Recordado";
    a.classList.add("sent");
    a.title = "Ya se abrió el recordatorio para esta persona. Toca para enviarlo otra vez.";
  };
  if (recordados().has(g.id)) marcarRecordado();
  else a.textContent = "Recordar";
  a.addEventListener("click", () => {
    const lista = recordados();
    lista.add(g.id);
    guardar("jp-wa-recordados-" + idBoda, JSON.stringify([...lista]));
    marcarRecordado();
  });
  botonInvitacion.addEventListener("click", () => { a.hidden = false; });
  return a;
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
