// Panel: mensaje de WhatsApp, botones de WhatsApp y de copiar el link personal.

// --- WhatsApp --------------------------------------------------------------
// Los mensajes y el código de país se guardan en este navegador; a quién ya se le envió, en la base (migración 015) y en el navegador.

// Cada invitado tiene su link personal: no escribe nada, el link ya lo identifica.
const MENSAJE_LINK_ORIGINAL =
  "¡Hola {nombre}! Con mucho cariño te invitamos a nuestra boda. Esta es tu invitación personal: {enlace}\n\n" +
  "Ahí mismo puedes confirmar tu asistencia, sin escribir nada más.\n\n{pareja}";
// Recordatorio: para quien ya recibió la invitación por aquí y todavía no responde.
const RECORDATORIO_LINK_ORIGINAL =
  "¡Hola {nombre}! Te escribimos con cariño para recordarte que todavía no tenemos tu confirmación para nuestra boda. Esta es tu invitación personal: {enlace}\n\n" +
  "Ahí mismo puedes confirmar en un momento, sin escribir nada más.\n\n{pareja}";
const CODIGO_ORIGINAL = "591";

// Todas las bodas usan link personal: el mensaje de cada invitado lleva SU link.
// (Las claves terminan en "-link" porque antes había otra forma de confirmar con su propio mensaje.)
function conLinkPersonal() {
  return true;
}
function mensajeOriginal() {
  return MENSAJE_LINK_ORIGINAL;
}
function claveMensaje() {
  return "jp-wa-mensaje-link";
}
function recordatorioOriginal() {
  return RECORDATORIO_LINK_ORIGINAL;
}
function claveRecordatorio() {
  return "jp-wa-recordatorio-link";
}
function enlaceDe(g) {
  return g.guest_code ? `${enlaceInvitacion}/?g=${encodeURIComponent(g.guest_code)}` : enlaceInvitacion;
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
    const recordar = !panelSimple && enviado && g.status === "pending"; // el panel simple (Clásico) no tiene recordatorio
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
    dibujarPendientes(); // y en los pendientes de Inicio
  });
  return a;
}

// Botón "Copiar link": copia el link personal de ese invitado.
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

// --- País de los celulares --------------------------------------------------
// Banderas dibujadas aquí mismo (SVG, 30×20) porque Windows no muestra las banderas emoji y el CSP no deja imágenes de afuera.
function estrella(cx, cy, r, color) {
  const puntos = [];
  for (let i = 0; i < 10; i++) {
    const radio = i % 2 === 0 ? r : r * 0.4;
    const angulo = -Math.PI / 2 + (i * Math.PI) / 5;
    puntos.push((cx + radio * Math.cos(angulo)).toFixed(2) + "," + (cy + radio * Math.sin(angulo)).toFixed(2));
  }
  return `<polygon points="${puntos.join(" ")}" fill="${color}"/>`;
}
const rayas = (colores) => colores.map((c, i) => `<rect y="${(20 / colores.length) * i}" width="30" height="${20 / colores.length + 0.01}" fill="${c}"/>`).join("");
const columnas = (colores) => colores.map((c, i) => `<rect x="${10 * i}" width="10.01" height="20" fill="${c}"/>`).join("");

const PAISES = [
  { id: "BO", nombre: "Bolivia", codigo: "591", svg: rayas(["#D52B1E", "#F9E300", "#007934"]) },
  { id: "AR", nombre: "Argentina", codigo: "54", svg: rayas(["#74ACDF", "#FFFFFF", "#74ACDF"]) + '<circle cx="15" cy="10" r="2.3" fill="#F6B40E"/>' },
  { id: "BR", nombre: "Brasil", codigo: "55", svg: '<rect width="30" height="20" fill="#009B3A"/><polygon points="15,2.5 27,10 15,17.5 3,10" fill="#FEDF00"/><circle cx="15" cy="10" r="4" fill="#002776"/>' },
  { id: "CL", nombre: "Chile", codigo: "56", svg: '<rect width="30" height="20" fill="#D52B1E"/><rect width="30" height="10" fill="#FFFFFF"/><rect width="10" height="10" fill="#0039A6"/>' + estrella(5, 5, 3, "#FFFFFF") },
  { id: "PE", nombre: "Perú", codigo: "51", svg: columnas(["#D91023", "#FFFFFF", "#D91023"]) },
  { id: "PY", nombre: "Paraguay", codigo: "595", svg: rayas(["#D52B1E", "#FFFFFF", "#0038A8"]) },
  { id: "UY", nombre: "Uruguay", codigo: "598", svg: rayas(["#FFFFFF", "#0038A8", "#FFFFFF", "#0038A8", "#FFFFFF", "#0038A8", "#FFFFFF", "#0038A8", "#FFFFFF"]) + '<rect width="11" height="11.12" fill="#FFFFFF"/><circle cx="5.5" cy="5.5" r="3" fill="#FCD116"/>' },
  { id: "CO", nombre: "Colombia", codigo: "57", svg: '<rect width="30" height="10" fill="#FCD116"/><rect y="10" width="30" height="5" fill="#003893"/><rect y="15" width="30" height="5" fill="#CE1126"/>' },
  { id: "EC", nombre: "Ecuador", codigo: "593", svg: '<rect width="30" height="10" fill="#FFDD00"/><rect y="10" width="30" height="5" fill="#034EA2"/><rect y="15" width="30" height="5" fill="#ED1C24"/><ellipse cx="15" cy="10" rx="2.6" ry="3.2" fill="#6B8E23" stroke="#7A5A1E" stroke-width="0.6"/>' },
  { id: "VE", nombre: "Venezuela", codigo: "58", svg: rayas(["#FFCC00", "#00247D", "#CF142B"]) + [-4, -2.4, -0.8, 0.8, 2.4, 4].map((x, i) => estrella(15 + x * 1.6, 10.6 - Math.cos((i - 2.5) / 3) * 1.8, 0.9, "#FFFFFF")).join("") },
  { id: "MX", nombre: "México", codigo: "52", svg: columnas(["#006847", "#FFFFFF", "#CE1126"]) + '<circle cx="15" cy="10" r="2.4" fill="#8C5A2B"/>' },
  { id: "US", nombre: "Estados Unidos", codigo: "1", svg: rayas(["#B22234", "#FFFFFF", "#B22234", "#FFFFFF", "#B22234", "#FFFFFF", "#B22234", "#FFFFFF", "#B22234", "#FFFFFF", "#B22234", "#FFFFFF", "#B22234"]) + '<rect width="12" height="10.77" fill="#3C3B6E"/>' },
  { id: "ES", nombre: "España", codigo: "34", svg: '<rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/>' },
  { id: "IT", nombre: "Italia", codigo: "39", svg: columnas(["#009246", "#FFFFFF", "#CE2B37"]) },
  { id: "FR", nombre: "Francia", codigo: "33", svg: columnas(["#002395", "#FFFFFF", "#ED2939"]) },
  { id: "DE", nombre: "Alemania", codigo: "49", svg: rayas(["#000000", "#DD0000", "#FFCE00"]) },
];
const MUNDO = '<rect width="30" height="20" fill="#DCE6F2"/><circle cx="15" cy="10" r="7" fill="none" stroke="#5B7BA6" stroke-width="1.2"/><ellipse cx="15" cy="10" rx="3" ry="7" fill="none" stroke="#5B7BA6" stroke-width="1"/><path d="M8 10h14" stroke="#5B7BA6" stroke-width="1"/>';

function banderaSvg(svg) {
  return `<svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true" focusable="false">${svg}</svg>`;
}
function paisDeCodigo(codigo) {
  return PAISES.find((p) => p.codigo === codigo) || null;
}

// Muestra en el botón la bandera y el nombre del país del código escrito (otro código = un globo).
function pintarPais() {
  const codigo = document.getElementById("wa-country").value;
  const pais = paisDeCodigo(codigo);
  document.getElementById("wa-pais-bandera").innerHTML = banderaSvg(pais ? pais.svg : MUNDO);
  document.getElementById("wa-pais-nombre").textContent = pais ? pais.nombre : codigo ? "Otro país" : "Sin código";
  for (const li of document.querySelectorAll("#wa-pais-lista li")) {
    li.setAttribute("aria-selected", li.dataset.codigo === codigo ? "true" : "false");
  }
}

function prepararSelectorPais(alElegir) {
  const boton = document.getElementById("wa-pais-boton");
  const lista = document.getElementById("wa-pais-lista");
  const caja = boton.parentElement;
  for (const p of PAISES) {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    li.dataset.codigo = p.codigo;
    li.tabIndex = -1;
    li.innerHTML = `<span class="bandera">${banderaSvg(p.svg)}</span><span class="wa-pais-li-nombre"></span><span class="wa-pais-li-codigo">+${p.codigo}</span>`;
    li.querySelector(".wa-pais-li-nombre").textContent = p.nombre;
    li.addEventListener("click", () => { alElegir(p.codigo); cerrar(true); });
    lista.append(li);
  }
  const otro = document.createElement("li");
  otro.setAttribute("role", "option");
  otro.tabIndex = -1;
  otro.className = "wa-pais-otro";
  otro.innerHTML = `<span class="bandera">${banderaSvg(MUNDO)}</span><span class="wa-pais-li-nombre">Otro: escribe el código</span>`;
  otro.addEventListener("click", () => {
    cerrar(false);
    const campo = document.getElementById("wa-country");
    campo.focus();
    campo.select();
  });
  lista.append(otro);

  const opciones = () => [...lista.querySelectorAll("li")];
  function abrir() {
    lista.hidden = false;
    boton.setAttribute("aria-expanded", "true");
    (lista.querySelector('[aria-selected="true"]') || opciones()[0]).focus();
  }
  function cerrar(devolverFoco) {
    if (lista.hidden) return;
    lista.hidden = true;
    boton.setAttribute("aria-expanded", "false");
    if (devolverFoco) boton.focus();
  }
  boton.addEventListener("click", () => (lista.hidden ? abrir() : cerrar(true)));
  boton.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); abrir(); }
  });
  lista.addEventListener("keydown", (e) => {
    const todas = opciones();
    const i = todas.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); todas[Math.min(i + 1, todas.length - 1)].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); todas[Math.max(i - 1, 0)].focus(); }
    else if (e.key === "Home") { e.preventDefault(); todas[0].focus(); }
    else if (e.key === "End") { e.preventDefault(); todas[todas.length - 1].focus(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); document.activeElement.click(); }
    else if (e.key === "Escape") { e.preventDefault(); cerrar(true); }
    else if (e.key === "Tab") cerrar(false);
  });
  document.addEventListener("click", (e) => { if (!caja.contains(e.target)) cerrar(false); });
}

// --- Vista previa de cada mensaje -------------------------------------------
// Un invitado de ejemplo: el primero de la lista con celular, o uno inventado si la lista está vacía.
function invitadoDeEjemplo() {
  return invitados.find((g) => g.phone && g.guest_code) || invitados[0] || { name: "Juan Pérez", phone: "71234567", guest_code: "" };
}

function escaparHtml(texto) {
  return texto.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

// Dibuja la burbuja de WhatsApp: lo que se cambia solo va resaltado, así se ve qué viene del texto y qué no.
function pintarVista(idTexto) {
  const g = invitadoDeEjemplo();
  const valores = {
    "{nombre}": { valor: g.name.trim().split(/\s+/)[0], clase: "wa-dato" },
    "{enlace}": { valor: enlaceDe(g) || "https://…", clase: "wa-dato wa-enlace" },
    "{pareja}": { valor: nombresPareja || "Ana y Luis", clase: "wa-dato" },
  };
  const texto = document.getElementById(idTexto).value;
  const html = escaparHtml(texto).replace(/\{(nombre|enlace|pareja)\}/g, (ph) => `<span class="${valores[ph].clase}">${escaparHtml(valores[ph].valor)}</span>`);
  const burbuja = document.getElementById("wa-vista-" + idTexto.replace(/^wa-/, ""));
  burbuja.innerHTML = (html.trim() ? html : '<span class="wa-vacio">(mensaje vacío)</span>') + '<span class="wa-hora" aria-hidden="true">12:30 ✓✓</span>';

  const aviso = document.getElementById("wa-aviso-" + idTexto.replace(/^wa-/, ""));
  aviso.textContent = texto.includes("{enlace}") ? "" : "Falta {enlace}: sin él, el invitado no recibe su link para confirmar.";

  const pais = paisDeCodigo(document.getElementById("wa-country").value);
  const numero = numeroWhatsApp(g.phone || "");
  document.getElementById("wa-ejemplo").textContent = invitados.length
    ? `Vista previa con ${g.name}${numero ? " (+" + numero + (pais ? ", " + pais.nombre : "") + ")" : ""}.`
    : "Vista previa con un invitado de ejemplo.";
}
// El cuadro crece con el texto, así se lee entero sin scroll.
function ajustarAlto(campo) {
  campo.style.height = "auto";
  campo.style.height = campo.scrollHeight + 2 + "px";
}

function pintarVistas() {
  pintarVista("wa-message");
  pintarVista("wa-reminder-message");
}

// Botones para poner {nombre}, {enlace} o {pareja} donde está el cursor.
function prepararInsertar() {
  const etiquetas = { "{nombre}": "nombre", "{enlace}": "link", "{pareja}": "pareja" };
  for (const caja of document.querySelectorAll(".wa-insertar")) {
    const campo = document.getElementById(caja.dataset.para);
    const titulo = document.createElement("span");
    titulo.className = "wa-insertar-titulo";
    titulo.textContent = "Agregar:";
    caja.append(titulo);
    for (const [ph, etiqueta] of Object.entries(etiquetas)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wa-chip";
      b.textContent = "+ " + etiqueta;
      b.title = "Pone " + ph + " donde está el cursor";
      b.addEventListener("click", () => {
        const ini = campo.selectionStart ?? campo.value.length;
        const fin = campo.selectionEnd ?? ini;
        campo.setRangeText(ph, ini, fin, "end");
        campo.focus();
        campo.dispatchEvent(new Event("input"));
      });
      caja.append(b);
    }
  }
}

function prepararWhatsApp() {
  const mensaje = document.getElementById("wa-message");
  const pais = document.getElementById("wa-country");
  const recordatorio = document.getElementById("wa-reminder-message");
  mensaje.value = guardado(claveMensaje(), mensajeOriginal());
  recordatorio.value = guardado(claveRecordatorio(), recordatorioOriginal());
  pais.value = guardado("jp-wa-pais", CODIGO_ORIGINAL);
  prepararInsertar();
  const cambiarPais = (codigo) => {
    pais.value = codigo;
    guardar("jp-wa-pais", pais.value);
    pintarPais();
    pintarVistas();
    dibujarTabla();
  };
  prepararSelectorPais(cambiarPais);
  pintarPais();
  pintarVistas();
  requestAnimationFrame(() => { ajustarAlto(mensaje); ajustarAlto(recordatorio); });
  window.addEventListener("resize", () => { ajustarAlto(mensaje); ajustarAlto(recordatorio); });
  document.getElementById("tab-invitados").addEventListener("click", () => requestAnimationFrame(() => { ajustarAlto(mensaje); ajustarAlto(recordatorio); }));
  // Plegado no tiene alto: se mide al abrirlo.
  document.getElementById("wa-plegable").addEventListener("toggle", () => { ajustarAlto(mensaje); ajustarAlto(recordatorio); });
  mensaje.addEventListener("input", () => {
    ajustarAlto(mensaje);
    guardar(claveMensaje(), mensaje.value);
    pintarVista("wa-message");
    dibujarTabla();
  });
  recordatorio.addEventListener("input", () => {
    ajustarAlto(recordatorio);
    guardar(claveRecordatorio(), recordatorio.value);
    pintarVista("wa-reminder-message");
    dibujarTabla();
  });
  pais.addEventListener("input", () => cambiarPais(pais.value.replace(/\D/g, "")));
  document.getElementById("wa-reset").addEventListener("click", () => {
    mensaje.value = mensajeOriginal();
    guardar(claveMensaje(), mensajeOriginal());
    recordatorio.value = recordatorioOriginal();
    guardar(claveRecordatorio(), recordatorioOriginal());
    ajustarAlto(mensaje);
    ajustarAlto(recordatorio);
    pintarVistas();
    dibujarTabla();
  });
}
