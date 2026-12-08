// «Busca tu mesa»: la página que abre el QR de la entrada del salón (/mesa?b=<boda>&k=<llave>).
// El invitado escribe su nombre y ve su mesa, y en el plano del salón su mesa resaltada.
// Solo recibe nombres y mesas (ver functions/api/mesa.js). El plano se dibuja con las mismas clases que el del panel
// (.plan-floor, .plan-mesa, .plan-extra de style.css) y con la misma lógica para lo que la pareja no ubicó a mano.

const params = new URLSearchParams(window.location.search);
const BODA = params.get("b") || "";
const LLAVE = params.get("k") || "";
const BASE = "/api/mesa?b=" + encodeURIComponent(BODA) + "&k=" + encodeURIComponent(LLAVE);

const $ = (id) => document.getElementById(id);

let plano = null; // lo que manda el servidor sin q: { names, tables, plan_extras, layout_ready, extras_ready }

// --- Plano (copia de solo lectura de dashboard-plano.js) -----------------------------------------

const ANCHO = 1056;
const ALTO = 816;
const COLORES = 10;
const DE_FABRICA = { stage: { x: 50, y: 9 }, head: { x: 50, y: 26 } };
const PUERTAS = [[50, 100], [50, 0], [0, 50], [100, 50]];
const PISTAS = [[22, 24], [78, 24], [50, 52], [50, 80], [20, 80], [80, 80]];
const ALTERNATIVAS = {
  stage: [[50, 9], [18, 9], [82, 9], [50, 91], [18, 91], [82, 91]],
  head: [[50, 26], [50, 50], [22, 50], [78, 50], [50, 74], [22, 74], [78, 74]],
};
const NOMBRES = { stage: "Escenario", head: "Novios", dance: "Pista de baile" };
const CLASES = { stage: "plan-escenario", head: "plan-novios", dance: "plan-pista" };
const VARIABLES = { stage: "--esc-escenario", head: "--esc-novios", dance: "--esc-pista" };

function conExtras() {
  return plano.extras_ready === true;
}
function mesasDelPlano() {
  return conExtras() ? plano.tables.filter((m) => !m.head) : plano.tables;
}
function claseDeColor(id) {
  return "mesa-c" + (((id % COLORES) + COLORES) % COLORES);
}
function choca(posiciones, c, tx, ty) {
  return Object.values(posiciones).some((p) => Math.abs(p.x - c.x) < tx && Math.abs(p.y - c.y) < ty);
}
function enFilas() {
  const lista = mesasDelPlano();
  const arriba = conExtras() ? 40 : 0;
  const alto = 100 - arriba - (conExtras() ? 14 : 0);
  const columnas = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(lista.length * 1.6))));
  const filas = Math.ceil(lista.length / columnas);
  const posiciones = {};
  lista.forEach((mesa, i) => {
    posiciones[mesa.id] = {
      x: Math.round(((i % columnas) + 0.5) * (1000 / columnas)) / 10,
      y: Math.round((arriba + (Math.floor(i / columnas) + 0.5) * (alto / filas)) * 10) / 10,
    };
  });
  return posiciones;
}
function paredDe(p) {
  const d = { izquierda: (p.x * ANCHO) / 100, derecha: ((100 - p.x) * ANCHO) / 100, arriba: (p.y * ALTO) / 100, abajo: ((100 - p.y) * ALTO) / 100 };
  return Object.keys(d).sort((a, b) => d[a] - d[b])[0];
}
function enLaPared(p, pared) {
  if (pared === "arriba" || pared === "abajo") return { x: p.x, y: pared === "arriba" ? 0 : 100 };
  return { x: pared === "izquierda" ? 0 : 100, y: p.y };
}
function puerta(posiciones) {
  const e = plano.plan_extras;
  if (e && e.door) return enLaPared(e.door, paredDe(e.door));
  return PUERTAS.map(([x, y]) => ({ x, y })).find((c) => !choca(posiciones, c, 24, 14)) || { x: 50, y: 100 };
}
function pista(posiciones) {
  const e = plano.plan_extras;
  if (e && e.dance) return { ...e.dance };
  const otros = Object.values(posiciones);
  const lejos = (c) => Math.min(Infinity, ...otros.map((p) => Math.hypot(((c.x - p.x) * ANCHO) / 100, ((c.y - p.y) * ALTO) / 100)));
  return PISTAS.map(([x, y]) => ({ x, y })).reduce((m, c) => (lejos(c) > lejos(m) ? c : m));
}
function posiciones() {
  const e = plano.plan_extras;
  const pos = {};
  const sinUbicar = [];
  for (const m of mesasDelPlano()) {
    if (typeof m.pos_x === "number" && typeof m.pos_y === "number") pos[m.id] = { x: m.pos_x, y: m.pos_y };
    else sinUbicar.push(m);
  }
  if (sinUbicar.length === mesasDelPlano().length) {
    Object.assign(pos, enFilas());
    if (conExtras()) {
      pos.stage = { ...(e ? e.stage : DE_FABRICA.stage) };
      pos.head = { ...(e ? e.head : DE_FABRICA.head) };
      pos.door = puerta(pos);
      pos.dance = pista(pos);
    }
    return pos;
  }
  if (conExtras()) {
    for (const clave of ["stage", "head"]) {
      if (e) pos[clave] = { ...e[clave] };
      else pos[clave] = ALTERNATIVAS[clave].map(([x, y]) => ({ x, y })).find((c) => !choca(pos, c, 18, 14)) || { ...DE_FABRICA[clave] };
    }
    pos.door = puerta(pos);
    pos.dance = pista(pos);
  }
  let intento = 0;
  for (const m of sinUbicar) {
    let lugar = null;
    for (; intento < 60 && !lugar; intento++) {
      const c = { x: 9 + (intento % 6) * 16.4, y: 13 + Math.floor(intento / 6) * 18 };
      if (!choca(pos, c, 14, 17)) lugar = c;
    }
    pos[m.id] = lugar || { x: 50, y: 50 };
  }
  return pos;
}

function colocar(el, p) {
  el.style.left = p.x + "%";
  el.style.top = p.y + "%";
}

function dibujarPlano(mesaBuscada) {
  const e = plano.plan_extras || {};
  const escala = e.scale || {};
  const giro = e.turn || {};
  const propias = e.tables || {};
  const pos = posiciones();
  const suelo = $("bm-suelo");
  suelo.replaceChildren();
  suelo.style.setProperty("--esc-mesas", String(escala.tables || 1));

  if (conExtras()) {
    for (const clave of ["dance", "stage", "head"]) {
      const el = document.createElement("div");
      el.className = "plan-extra " + CLASES[clave];
      el.style.setProperty(VARIABLES[clave], String(escala[clave] || 1));
      el.style.setProperty("--giro", (giro[clave] || 0) + "deg");
      const nombre = document.createElement("span");
      nombre.className = "plan-nombre";
      nombre.textContent = NOMBRES[clave];
      el.appendChild(nombre);
      if (clave === "head") {
        const pareja = document.createElement("span");
        pareja.className = "plan-cuenta";
        pareja.textContent = plano.names;
        el.appendChild(pareja);
        if (mesaBuscada && mesaBuscada.head) el.classList.add("bm-buscada");
      }
      colocar(el, pos[clave]);
      suelo.appendChild(el);
    }
    const entrada = document.createElement("div");
    const pared = paredDe(pos.door);
    entrada.className = "plan-extra plan-entrada";
    entrada.dataset.pared = pared;
    const flecha = document.createElement("span");
    flecha.className = "plan-flecha";
    flecha.textContent = { izquierda: "→", derecha: "←", arriba: "↓", abajo: "↑" }[pared];
    const texto = document.createElement("span");
    texto.className = "plan-nombre";
    texto.textContent = "Entrada";
    entrada.append(flecha, texto);
    if (pared === "arriba" || pared === "abajo") entrada.style.left = pos.door.x + "%";
    else entrada.style.top = pos.door.y + "%";
    suelo.appendChild(entrada);
  }

  for (const m of mesasDelPlano()) {
    const propia = propias[m.id] || {};
    const el = document.createElement("div");
    el.className = "plan-mesa " + claseDeColor(m.id) + (propia.shape === "long" ? " larga" : "");
    if (mesaBuscada) el.classList.add(m.id === mesaBuscada.id ? "bm-buscada" : "bm-apagada");
    if (propia.scale) el.style.setProperty("--esc-mesas", String(propia.scale));
    el.style.setProperty("--giro", (propia.shape === "long" ? propia.turn || 0 : 0) + "deg");
    const nombre = document.createElement("span");
    nombre.className = "plan-nombre";
    nombre.textContent = m.name;
    el.appendChild(nombre);
    colocar(el, pos[m.id]);
    suelo.appendChild(el);
  }
  ajustarPlano();
}

// La hoja del plano (1056 × 816) se achica entera para entrar en el ancho del celular.
function ajustarPlano() {
  const caja = $("bm-plano");
  if (caja.hidden) return;
  const escala = Math.min(1, caja.clientWidth / ANCHO);
  $("bm-suelo").style.setProperty("--escala-plano", String(escala));
  $("bm-marco").style.width = ANCHO * escala + "px";
  $("bm-marco").style.height = ALTO * escala + "px";
}
window.addEventListener("resize", ajustarPlano);

// --- Buscar -----------------------------------------------------------------------------------

function aviso(texto) {
  $("bm-aviso").textContent = texto;
}

function mostrarMesa(m) {
  $("bm-opciones").hidden = true;
  $("bm-form").hidden = true;
  aviso("");
  $("bm-quien").textContent = m.name;
  const caja = $("bm-resultado");
  caja.hidden = false;
  caja.classList.toggle("sin-mesa", !m.table);
  $("bm-ayuda").hidden = !!m.table;
  if (!m.table) {
    $("bm-mesa").textContent = "Todavía sin asignar";
    $("bm-plano").hidden = true;
  } else {
    $("bm-mesa").textContent = m.table.name;
    const conPlano = plano.layout_ready === true && plano.tables.length > 0;
    $("bm-plano").hidden = !conPlano;
    if (conPlano) dibujarPlano(m.table);
  }
  caja.scrollIntoView({ behavior: "smooth", block: "start" });
}

function mostrarOpciones(lista) {
  const ul = $("bm-opciones");
  ul.replaceChildren();
  for (const m of lista) {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-ghost";
    b.textContent = m.name;
    b.addEventListener("click", () => mostrarMesa(m));
    li.appendChild(b);
    ul.appendChild(li);
  }
  ul.hidden = false;
  aviso("¿Cuál eres tú?");
}

$("bm-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const q = $("bm-q").value.trim();
  $("bm-opciones").hidden = true;
  if (q.replace(/\s/g, "").length < 3) return aviso("Escribe al menos 3 letras de tu nombre.");
  const boton = $("bm-form").querySelector("button");
  boton.disabled = true;
  aviso("Buscando…");
  let datos = null;
  try {
    const res = await fetch(BASE + "&q=" + encodeURIComponent(q));
    datos = res.ok ? await res.json() : null;
  } catch {}
  boton.disabled = false;
  if (!datos) return aviso("No pudimos conectarnos. Revisa tu internet e inténtalo otra vez.");
  if (datos.too_many) return aviso("Hay muchas personas con ese nombre. Escribe también tu apellido.");
  if (!datos.matches.length) return aviso("No te encontramos. Prueba con tu apellido o como aparece en tu invitación.");
  if (datos.matches.length === 1) return mostrarMesa(datos.matches[0]);
  mostrarOpciones(datos.matches);
});

$("bm-otra").addEventListener("click", () => {
  $("bm-resultado").hidden = true;
  $("bm-form").hidden = false;
  $("bm-q").value = "";
  $("bm-q").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

async function empezar() {
  let res = null;
  try {
    res = await fetch(BASE);
  } catch {}
  if (!res || !res.ok) {
    $("bm-nombres").textContent = "No encontramos esta boda";
    document.querySelector(".bm-antetitulo").hidden = true;
    document.querySelector(".bm-titulo").hidden = true;
    aviso(res ? "Revisa que el código QR sea el de la entrada del salón." : "No pudimos conectarnos. Revisa tu internet y vuelve a escanear.");
    return;
  }
  plano = await res.json();
  $("bm-nombres").textContent = plano.names;
  document.title = "Busca tu mesa · " + plano.names;
  $("bm-form").hidden = false;
}

empezar();
