// Panel: plano del salón (un borrador). Cada mesa es un círculo de su color que se arrastra; también se arrastran el escenario
// (música y banda), la mesa de los novios (rectangular) y la entrada, que se pega a la pared más cercana, sigue su dirección y
// lleva una flecha hacia adentro. Alrededor de cada mesa hay un círculo por persona (verde = confirmó, gris = sin responder,
// rojo = no viene, vacío = lugar libre).
// Al tocar una mesa, el escenario o los novios aparece un menú chico encima (más grande, más chico, girar, forma de la mesa)
// y una esquina para estirar; con dos dedos (o pellizcando el trackpad) también cambia de tamaño. Todo se guarda en el servidor.
// Las posiciones son porcentajes del plano (0 a 100), así se ve parecido en el celular, en la computadora y en la hoja impresa.

// Las mesas que se dibujan como círculos: todas menos la de los novios, que va en el rectángulo de los novios
// (con su lugar, tamaño y giro de plan_extras.head). Sin la migración 012 no hay rectángulo: va como una mesa más.
function mesasDelPlano() {
  return planoExtrasListos ? mesas.filter((m) => !m.head) : mesas;
}

let planoElegida = null; // lo que se tocó: id de una mesa, "stage", "head" o "dance" (de una mesa, abajo se ve quién está sentado)
let planoPosiciones = {}; // id de mesa (y "stage", "head", "dance", "door") -> { x, y } tal como se ve ahora
let planoGiro = { stage: 0, head: 0, dance: 0 }; // grados (0, 45, 90 o 135) del escenario, de la mesa de los novios y de la pista de baile
let planoEscala = { tables: 1, stage: 1, head: 1, dance: 1 }; // tamaño del escenario, de los novios y de la pista, y de las mesas sin tamaño propio (1 = normal)
let planoMesas = {}; // id de mesa -> { scale, turn, shape } propio de esa mesa (todo opcional; shape "long" = mesa larga)
let planoTemporizador = null;
let planoPellizco = null; // dos dedos sobre el plano: { distancia, escala } al empezar
const planoToques = new Map(); // dedos (o el mouse) apoyados sobre el plano
let planoReglaCarta = null; // la regla @page que se agrega solo mientras se imprime

// Dónde quedan de fábrica el escenario ("stage") y la mesa de los novios ("head"), arriba del plano.
const PLANO_EXTRAS_DE_FABRICA = { stage: { x: 50, y: 9 }, head: { x: 50, y: 26 } };
// La entrada va siempre sobre una pared: x o y valen 0 o 100 (lo otro es dónde, a lo largo de la pared).
const PLANO_PUERTA_DE_FABRICA = { x: 50, y: 100 };
const PLANO_PUERTAS_ALTERNATIVAS = [[50, 100], [50, 0], [0, 50], [100, 50]];
const PLANO_ESCALA_NORMAL = { tables: 1, stage: 1, head: 1, dance: 1 };
const PLANO_GIRO_NORMAL = { stage: 0, head: 0, dance: 0 };
// La pista de baile ("dance") se agregó después: si no está guardada, va al primer lugar libre de estos.
const PLANO_PISTA_ALTERNATIVAS = [[22, 24], [78, 24], [50, 52], [50, 80], [20, 80], [80, 80]];
const PLANO_MOVIBLES = ["stage", "head", "dance"]; // lo que se elige, se agranda y se gira (además de las mesas)
const PLANO_ESCALA_MIN = 0.5;
const PLANO_ESCALA_MAX = 2.5;
const PLANO_GIROS = [0, 45, 90, 135];
const PLANO_EXTRAS_ALTERNATIVAS = {
  stage: [[50, 9], [18, 9], [82, 9], [50, 91], [18, 91], [82, 91]],
  head: [[50, 26], [50, 50], [22, 50], [78, 50], [50, 74], [22, 74], [78, 74]],
};

// El plano es una hoja carta acostada (11 x 8.5 pulgadas a 96 px por pulgada): siempre mide lo mismo por dentro y se
// achica o agranda entero para entrar en la pantalla o en la hoja impresa. Así se ve igual en el celular, en la computadora
// y en papel. En pantallas angostas no baja de PLANO_ESCALA_MINIMA: el plano se corre de costado con el dedo.
const PLANO_ANCHO = 1056;
const PLANO_ALTO = 816;
const PLANO_ESCALA_MINIMA = 0.5;

function limitar(n, minimo, maximo) {
  return Math.min(maximo, Math.max(minimo, n));
}

function hayChoque(posiciones, candidato, toleranciaX, toleranciaY) {
  return Object.values(posiciones).some((p) => Math.abs(p.x - candidato.x) < toleranciaX && Math.abs(p.y - candidato.y) < toleranciaY);
}

// Mesas en filas ordenadas (también sirve de punto de partida cuando todavía no se movió nada).
// Con el escenario y los novios arriba, las filas empiezan más abajo, y abajo se deja lugar para la entrada.
function posicionesEnFilas() {
  const n = mesasDelPlano().length;
  const arriba = planoExtrasListos ? 40 : 0;
  const alto = 100 - arriba - (planoExtrasListos ? 14 : 0);
  const columnas = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(n * 1.6))));
  const filas = Math.ceil(n / columnas);
  const posiciones = {};
  mesasDelPlano().forEach((mesa, i) => {
    posiciones[mesa.id] = {
      x: Math.round(((i % columnas) + 0.5) * (1000 / columnas)) / 10,
      y: Math.round((arriba + (Math.floor(i / columnas) + 0.5) * (alto / filas)) * 10) / 10,
    };
  });
  return posiciones;
}

// Dónde va la entrada: la guardada, o una pared libre (de preferencia abajo, lejos del escenario).
function puertaDelPlano(posiciones) {
  if (planoExtras && planoExtras.door) return entradaEnLaPared(planoExtras.door, paredDe(planoExtras.door));
  const libre = PLANO_PUERTAS_ALTERNATIVAS.map(([x, y]) => ({ x, y })).find((c) => !hayChoque(posiciones, c, 24, 14));
  return libre || { ...PLANO_PUERTA_DE_FABRICA };
}

// Dónde va la pista de baile: la guardada, o un lugar libre.
function pistaDelPlano(posiciones) {
  if (planoExtras && planoExtras.dance) return { ...planoExtras.dance };
  // El lugar que queda más lejos de lo que ya está (medido en pantalla, así sirve también en el celular).
  const suelo = document.getElementById("plan-floor");
  const ancho = suelo.clientWidth || 160;
  const alto = suelo.clientHeight || 100;
  const otros = Object.values(posiciones);
  const lejania = (c) => Math.min(Infinity, ...otros.map((p) => Math.hypot(((c.x - p.x) * ancho) / 100, ((c.y - p.y) * alto) / 100)));
  return PLANO_PISTA_ALTERNATIVAS.map(([x, y]) => ({ x, y })).reduce((mejor, c) => (lejania(c) > lejania(mejor) ? c : mejor));
}

// Las posiciones guardadas; a lo que todavía no tiene lugar (mesas recién creadas, escenario y novios sin mover) se le busca uno libre.
function posicionesDelPlano() {
  const posiciones = {};
  const sinUbicar = [];
  for (const mesa of mesasDelPlano()) {
    if (typeof mesa.pos_x === "number" && typeof mesa.pos_y === "number") posiciones[mesa.id] = { x: mesa.pos_x, y: mesa.pos_y };
    else sinUbicar.push(mesa);
  }

  // Todavía no se movió ninguna mesa: filas ordenadas, y el escenario y los novios arriba.
  if (sinUbicar.length === mesasDelPlano().length) {
    Object.assign(posiciones, posicionesEnFilas());
    if (planoExtrasListos) {
      posiciones.stage = { ...(planoExtras ? planoExtras.stage : PLANO_EXTRAS_DE_FABRICA.stage) };
      posiciones.head = { ...(planoExtras ? planoExtras.head : PLANO_EXTRAS_DE_FABRICA.head) };
      posiciones.door = puertaDelPlano(posiciones);
      posiciones.dance = pistaDelPlano(posiciones);
    }
    return posiciones;
  }

  if (planoExtrasListos) {
    for (const clave of ["stage", "head"]) {
      if (planoExtras) {
        posiciones[clave] = { ...planoExtras[clave] };
        continue;
      }
      const libre = PLANO_EXTRAS_ALTERNATIVAS[clave].map(([x, y]) => ({ x, y })).find((c) => !hayChoque(posiciones, c, 18, 14));
      posiciones[clave] = libre || { ...PLANO_EXTRAS_DE_FABRICA[clave] };
    }
    posiciones.door = puertaDelPlano(posiciones);
    posiciones.dance = pistaDelPlano(posiciones);
  }

  let intento = 0;
  for (const mesa of sinUbicar) {
    let lugar = null;
    for (; intento < 60 && !lugar; intento++) {
      const candidato = { x: 9 + (intento % 6) * 16.4, y: 13 + Math.floor(intento / 6) * 18 };
      if (!hayChoque(posiciones, candidato, 14, 17)) lugar = candidato;
    }
    posiciones[mesa.id] = lugar || { x: 50, y: 50 };
  }
  return posiciones;
}

// La pared más cercana a un punto del plano ("izquierda", "derecha", "arriba" o "abajo"), medida en pantalla.
function paredDe(p) {
  const suelo = document.getElementById("plan-floor");
  const ancho = suelo.clientWidth || 160;
  const alto = suelo.clientHeight || 100;
  const distancia = { izquierda: (p.x * ancho) / 100, derecha: ((100 - p.x) * ancho) / 100, arriba: (p.y * alto) / 100, abajo: ((100 - p.y) * alto) / 100 };
  return Object.keys(distancia).sort((a, b) => distancia[a] - distancia[b])[0];
}

const PLANO_PARED_ES_HORIZONTAL = { arriba: true, abajo: true, izquierda: false, derecha: false };

// Pega la entrada a su pared: lo de "a lo largo" se queda, lo de "a lo ancho" pasa a 0 o 100.
function entradaEnLaPared(p, pared) {
  if (PLANO_PARED_ES_HORIZONTAL[pared]) return { x: p.x, y: pared === "arriba" ? 0 : 100 };
  return { x: pared === "izquierda" ? 0 : 100, y: p.y };
}

// La entrada se dibuja sobre la pared (el CSS la pega según data-pared) y su flecha apunta hacia adentro del salón.
function colocarEntrada(elemento, p) {
  const pared = paredDe(p);
  elemento.dataset.pared = pared;
  if (PLANO_PARED_ES_HORIZONTAL[pared]) {
    elemento.style.left = p.x + "%";
    elemento.style.removeProperty("top");
  } else {
    elemento.style.top = p.y + "%";
    elemento.style.removeProperty("left");
  }
  elemento.querySelector(".plan-flecha").textContent = { izquierda: "→", derecha: "←", arriba: "↓", abajo: "↑" }[pared];
}

function colocarEnPlano(elemento, p) {
  if (elemento.dataset.extra === "door") return colocarEntrada(elemento, p);
  elemento.style.left = p.x + "%";
  elemento.style.top = p.y + "%";
}


// --- Tamaño, giro y forma ------------------------------------------------------------------------

const PLANO_VARIABLE_DE_ESCALA = { stage: "--esc-escenario", head: "--esc-novios", dance: "--esc-pista" };

function esMesa(clave) {
  return typeof clave === "number";
}

function tamanoDe(clave) {
  if (esMesa(clave)) return (planoMesas[clave] && planoMesas[clave].scale) || planoEscala.tables;
  return planoEscala[clave];
}

function giroDe(clave) {
  if (esMesa(clave)) return formaDe(clave) === "long" ? (planoMesas[clave] && planoMesas[clave].turn) || 0 : 0;
  return planoGiro[clave] || 0;
}

function formaDe(id) {
  return (planoMesas[id] && planoMesas[id].shape) || "round";
}

function ajustesDeMesa(id) {
  if (!planoMesas[id]) planoMesas[id] = {};
  return planoMesas[id];
}

function elementoDelPlano(clave) {
  const suelo = document.getElementById("plan-floor");
  return esMesa(clave) ? suelo.querySelector('.plan-mesa[data-id="' + clave + '"]') : suelo.querySelector('.plan-extra[data-extra="' + clave + '"]');
}

// Pone en el elemento su tamaño (variable de CSS), su giro y, si es mesa, su forma.
function aplicarFormaAlElemento(elemento, clave) {
  elemento.style.setProperty(esMesa(clave) ? "--esc-mesas" : PLANO_VARIABLE_DE_ESCALA[clave], String(tamanoDe(clave)));
  elemento.style.setProperty("--giro", giroDe(clave) + "deg");
  if (esMesa(clave)) elemento.classList.toggle("larga", formaDe(clave) === "long");
}

// El tamaño general se pasa al plano como variables de CSS (--esc-mesas, --esc-escenario, --esc-novios).
function aplicarEscalaAlPlano(suelo) {
  suelo.style.setProperty("--esc-mesas", String(planoEscala.tables));
  suelo.style.setProperty("--esc-escenario", String(planoEscala.stage));
  suelo.style.setProperty("--esc-novios", String(planoEscala.head));
  suelo.style.setProperty("--esc-pista", String(planoEscala.dance));
}

// Cuánto del plano (en %) ocupa la mitad de un elemento, ya girado; las mesas suman sus sillas.
function margenesDe(elemento, caja) {
  const sillas = elemento.classList.contains("plan-mesa") || elemento.classList.contains("con-sillas") ? 34 : 0;
  const w = elemento.offsetWidth + sillas;
  const h = elemento.offsetHeight + sillas;
  const angulo = ((parseFloat(elemento.style.getPropertyValue("--giro")) || 0) * Math.PI) / 180;
  const ancho = Math.abs(w * Math.cos(angulo)) + Math.abs(h * Math.sin(angulo));
  const alto = Math.abs(w * Math.sin(angulo)) + Math.abs(h * Math.cos(angulo));
  return { x: Math.min(50, (ancho / 2 / PLANO_ANCHO) * 100 + 1), y: Math.min(50, (alto / 2 / PLANO_ALTO) * 100 + 1) };
}

// Si al crecer o girar algo se sale del plano, se acomoda adentro.
function acomodarAdentro(clave) {
  const elemento = elementoDelPlano(clave);
  const caja = document.getElementById("plan-floor").getBoundingClientRect();
  if (!elemento || !caja.width) return;
  const m = margenesDe(elemento, caja);
  const p = planoPosiciones[clave];
  planoPosiciones[clave] = { x: limitar(p.x, m.x, 100 - m.x), y: limitar(p.y, m.y, 100 - m.y) };
  colocarEnPlano(elemento, planoPosiciones[clave]);
}

function cambiarTamanoDe(clave, valor) {
  const tamano = Math.round(limitar(valor, PLANO_ESCALA_MIN, PLANO_ESCALA_MAX) * 100) / 100;
  if (esMesa(clave)) ajustesDeMesa(clave).scale = tamano;
  else planoEscala[clave] = tamano;
  const elemento = elementoDelPlano(clave);
  if (elemento) aplicarFormaAlElemento(elemento, clave);
  colocarMenu();
}

function girar(clave) {
  const siguiente = PLANO_GIROS[(PLANO_GIROS.indexOf(giroDe(clave)) + 1) % PLANO_GIROS.length];
  if (esMesa(clave)) ajustesDeMesa(clave).turn = siguiente;
  else planoGiro[clave] = siguiente;
  terminarCambio(clave);
}

function cambiarForma(id) {
  const ajustes = ajustesDeMesa(id);
  ajustes.shape = formaDe(id) === "long" ? "round" : "long";
  if (ajustes.shape === "round") delete ajustes.turn;
  terminarCambio(id);
  dibujarMenu(); // el botón cambia (y Girar aparece o se va)
}

// La mesa elegida le pasa su tamaño, forma y giro a todas las demás.
function igualEnTodas(id) {
  const modelo = { ...ajustesDeMesa(id) };
  for (const mesa of mesasDelPlano()) planoMesas[mesa.id] = { ...modelo };
  for (const mesa of mesasDelPlano()) {
    const elemento = elementoDelPlano(mesa.id);
    if (elemento) aplicarFormaAlElemento(elemento, mesa.id);
  }
  for (const mesa of mesasDelPlano()) acomodarAdentro(mesa.id);
  colocarMenu();
  guardarLuego();
  mostrar(document.getElementById("plan-feedback"), "Todas las mesas quedaron igual.", "ok");
}

// Después de girar, cambiar de forma o de tamaño: se redibuja ese elemento, se acomoda adentro y se guarda.
function terminarCambio(clave) {
  const elemento = elementoDelPlano(clave);
  if (elemento) aplicarFormaAlElemento(elemento, clave);
  if (esMesa(clave) && elemento) {
    for (const silla of elemento.querySelectorAll(".plan-silla")) silla.remove();
    const mesa = mesasDelPlano().find((m) => m.id === clave);
    for (const silla of sillasDeLaMesa(mesa)) elemento.appendChild(silla);
  }
  acomodarAdentro(clave);
  colocarMenu();
  guardarLuego();
}

// --- Guardar --------------------------------------------------------------------------------------

function recordarPosicion(id, p) {
  planoPosiciones[id] = p;
  const mesa = mesasDelPlano().find((m) => m.id === id);
  if (mesa) {
    mesa.pos_x = Math.round(p.x * 10) / 10;
    mesa.pos_y = Math.round(p.y * 10) / 10;
  }
}

function extrasParaGuardar() {
  const redondo = (p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
  const propias = {};
  for (const mesa of mesasDelPlano()) {
    const a = planoMesas[mesa.id];
    if (a && (a.scale !== undefined || a.turn !== undefined || a.shape !== undefined)) propias[mesa.id] = { ...a };
  }
  return { stage: redondo(planoPosiciones.stage), head: redondo(planoPosiciones.head), door: redondo(planoPosiciones.door), dance: redondo(planoPosiciones.dance), scale: { ...planoEscala }, turn: { ...planoGiro }, tables: propias };
}

async function guardarPlano() {
  const aviso = document.getElementById("plan-feedback");
  const positions = mesasDelPlano().map((m) => ({
    id: m.id,
    x: Math.round(planoPosiciones[m.id].x * 10) / 10,
    y: Math.round(planoPosiciones[m.id].y * 10) / 10,
  }));
  const cuerpo = { positions };
  if (planoExtrasListos) cuerpo.extras = extrasParaGuardar();
  const { ok, datos } = await pedir("/api/table-layout", "PUT", cuerpo);
  if (!ok) return mostrar(aviso, mensajeDe(datos), "bad");
  // Lo que se guardó queda también en memoria, para que un redibujo no mueva nada.
  for (const m of mesasDelPlano()) recordarPosicion(m.id, planoPosiciones[m.id]);
  if (planoExtrasListos) planoExtras = extrasParaGuardar();
  mostrar(aviso, "", "ok");
}

// Varios cambios seguidos se guardan juntos. Lo nuevo queda en memoria desde ya, por si algo redibuja el plano antes.
function guardarLuego() {
  for (const m of mesasDelPlano()) if (planoPosiciones[m.id]) recordarPosicion(m.id, planoPosiciones[m.id]);
  if (planoExtrasListos && planoPosiciones.stage) planoExtras = extrasParaGuardar();
  clearTimeout(planoTemporizador);
  planoTemporizador = setTimeout(guardarPlano, 500);
}

// --- Elegir y el menú chico -----------------------------------------------------------------------

function elegirEnElPlano(clave) {
  planoElegida = planoElegida === clave ? null : clave;
  marcarElegida();
}

function marcarElegida() {
  const suelo = document.getElementById("plan-floor");
  for (const el of suelo.querySelectorAll(".plan-mesa, .plan-extra")) {
    const clave = el.dataset.id ? Number(el.dataset.id) : el.dataset.extra;
    el.classList.toggle("elegida", clave === planoElegida);
  }
  suelo.classList.toggle("con-eleccion", planoElegida !== null);
  dibujarMenu();
  dibujarDetalleDelPlano();
}

function botonDelMenu(texto, etiqueta, alHacer) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texto;
  b.title = etiqueta;
  b.setAttribute("aria-label", etiqueta);
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    alHacer();
  });
  return b;
}

// El menú chico va encima de lo elegido (o debajo si no hay lugar). Sin la migración 012 no hay nada que cambiar: no aparece.
function dibujarMenu() {
  const suelo = document.getElementById("plan-floor");
  let menu = document.getElementById("plan-menu");
  if (planoElegida === null || !planoExtrasListos) {
    if (menu) menu.remove();
    return;
  }
  if (!menu) {
    menu = document.createElement("div");
    menu.id = "plan-menu";
    menu.className = "plan-menu";
    menu.setAttribute("role", "toolbar");
    menu.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.getElementById("plan-marco").appendChild(menu);
  }
  const clave = planoElegida;
  const mesa = esMesa(clave) ? mesasDelPlano().find((m) => m.id === clave) : null;
  const nombre = mesa ? mesa.name : PLANO_NOMBRES[clave];
  menu.setAttribute("aria-label", "Opciones de " + nombre);
  menu.replaceChildren();
  menu.append(
    botonDelMenu("−", "Más chico", () => {
      cambiarTamanoDe(clave, tamanoDe(clave) - 0.1);
      terminarCambio(clave);
    }),
    botonDelMenu("+", "Más grande", () => {
      cambiarTamanoDe(clave, tamanoDe(clave) + 0.1);
      terminarCambio(clave);
    })
  );
  if (mesa) {
    const larga = formaDe(clave) === "long";
    menu.appendChild(botonDelMenu(larga ? "◯ Redonda" : "▭ Larga", larga ? "Hacerla redonda" : "Hacerla larga", () => cambiarForma(clave)));
  }
  if (!mesa || formaDe(clave) === "long") menu.appendChild(botonDelMenu("↻ Girar", "Girar", () => girar(clave)));
  if (mesa && mesasDelPlano().length > 1) menu.appendChild(botonDelMenu("Igual en todas", "Que todas las mesas tengan este tamaño y forma", () => igualEnTodas(clave)));
  menu.appendChild(
    botonDelMenu("✕", "Cerrar", () => {
      planoElegida = null;
      marcarElegida();
    })
  );
  colocarMenu();
}

function colocarMenu() {
  const menu = document.getElementById("plan-menu");
  const elemento = planoElegida === null ? null : elementoDelPlano(planoElegida);
  if (!menu || !elemento) return;
  const caja = document.getElementById("plan-marco").getBoundingClientRect();
  const r = elemento.getBoundingClientRect();
  const sillas = (esMesa(planoElegida) || (planoElegida === "head" && mesaDeLosNovios()) ? 18 : 6) * planoEscalaEnPantalla;
  const ancho = menu.offsetWidth;
  const alto = menu.offsetHeight;
  // En el celular el plano puede ser más ancho que la pantalla: el menú se queda en la parte que se ve.
  const vista = document.querySelector(".plan-scroll").getBoundingClientRect();
  const desde = Math.max(caja.left, vista.left) - caja.left;
  const hasta = Math.min(caja.right, vista.right) - caja.left;
  const izquierda = limitar(r.left + r.width / 2 - caja.left - ancho / 2, desde + 6, Math.max(desde + 6, hasta - ancho - 6));
  let arriba = r.top - caja.top - sillas - alto - 6;
  if (arriba < 6) arriba = Math.min(r.bottom - caja.top + sillas + 6, caja.height - alto - 6);
  menu.style.left = izquierda + "px";
  menu.style.top = arriba + "px";
}

// La esquina para estirar: agranda o achica según cuánto se aleja del centro.
function crearAsa(elemento, clave) {
  const asa = document.createElement("span");
  asa.className = "plan-asa";
  asa.setAttribute("aria-hidden", "true");
  let inicio = null;
  const distanciaAlCentro = (e) => {
    const r = elemento.getBoundingClientRect();
    return Math.max(8, Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)));
  };
  asa.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    inicio = { distancia: distanciaAlCentro(e), escala: tamanoDe(clave) };
    asa.setPointerCapture(e.pointerId);
  });
  asa.addEventListener("pointermove", (e) => {
    if (!inicio) return;
    e.stopPropagation();
    cambiarTamanoDe(clave, inicio.escala * (distanciaAlCentro(e) / inicio.distancia));
  });
  const soltar = (e) => {
    if (!inicio) return;
    e.stopPropagation();
    inicio = null;
    terminarCambio(clave);
  };
  asa.addEventListener("pointerup", soltar);
  asa.addEventListener("pointercancel", soltar);
  elemento.appendChild(asa);
}

// Con dos dedos sobre el plano (o pellizcando el trackpad) cambia el tamaño de lo elegido.
// Un toque en el piso vacío (sin arrastrar) quita la elección.
function activarPlanoVacio() {
  const suelo = document.getElementById("plan-floor");
  const distancia = () => {
    const [a, b] = [...planoToques.values()];
    return Math.max(8, Math.hypot(a.x - b.x, a.y - b.y));
  };
  suelo.addEventListener("pointerdown", (e) => {
    planoToques.set(e.pointerId, { x: e.clientX, y: e.clientY, inicioX: e.clientX, inicioY: e.clientY, enPiso: e.target === suelo });
    if (planoToques.size === 2 && planoElegida !== null && planoExtrasListos) {
      planoPellizco = { distancia: distancia(), escala: tamanoDe(planoElegida) };
    }
  });
  suelo.addEventListener("pointermove", (e) => {
    const t = planoToques.get(e.pointerId);
    if (!t) return;
    t.x = e.clientX;
    t.y = e.clientY;
    if (planoPellizco && planoToques.size >= 2 && planoElegida !== null) cambiarTamanoDe(planoElegida, planoPellizco.escala * (distancia() / planoPellizco.distancia));
  });
  const soltar = (e) => {
    const t = planoToques.get(e.pointerId);
    planoToques.delete(e.pointerId);
    if (planoPellizco) {
      if (planoToques.size === 0) {
        planoPellizco = null;
        if (planoElegida !== null) terminarCambio(planoElegida);
      }
      return;
    }
    if (e.type === "pointerup" && t && t.enPiso && planoElegida !== null && Math.hypot(e.clientX - t.inicioX, e.clientY - t.inicioY) < 6) {
      planoElegida = null;
      marcarElegida();
    }
  };
  // En la ventana entera: el dedo o el mouse se puede soltar afuera del plano.
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
  suelo.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey || planoElegida === null || !planoExtrasListos) return;
      e.preventDefault();
      cambiarTamanoDe(planoElegida, tamanoDe(planoElegida) * Math.exp(-e.deltaY * 0.01));
      clearTimeout(planoTemporizador);
      planoTemporizador = setTimeout(() => terminarCambio(planoElegida), 250);
    },
    { passive: false }
  );
}

activarPlanoVacio();

function dibujarDetalleDelPlano() {
  const caja = document.getElementById("plan-detail");
  const mesa = esMesa(planoElegida) ? mesasDelPlano().find((m) => m.id === planoElegida) : planoElegida === "head" ? mesaDeLosNovios() : null;
  caja.hidden = !mesa;
  if (!mesa) return;

  const ocupados = ocupacionDe(mesa);
  caja.className = "plan-detail " + claseDeColorMesa(mesa.id);
  caja.replaceChildren();

  const titulo = document.createElement("h4");
  titulo.textContent = mesa.name + " · " + (mesa.capacity === null ? plural(ocupados, "persona", "personas") : `${ocupados} de ${mesa.capacity}`);
  caja.appendChild(titulo);

  const sentados = invitados.filter((g) => g.table_id === mesa.id);
  if (mesa.head) {
    const lista = document.createElement("ul");
    lista.className = "seat-list";
    lista.appendChild(filaDeLosNovios());
    caja.appendChild(lista);
  }
  if (sentados.length === 0) {
    if (mesa.head) return; // solo la pareja
    const vacia = document.createElement("p");
    vacia.className = "muted";
    vacia.textContent = "Nadie sentado todavía.";
    caja.appendChild(vacia);
    return;
  }
  let lista = mesa.head ? caja.querySelector(".seat-list") : null; // en la de los novios, debajo de la pareja
  if (!lista) {
    lista = document.createElement("ul");
    lista.className = "seat-list";
  }
  for (const g of sentados) {
    const li = document.createElement("li");
    const punto = document.createElement("i");
    punto.className = "seat-dot " + g.status;
    punto.setAttribute("aria-hidden", "true");
    li.appendChild(punto);
    const nombre = document.createElement("span");
    nombre.className = "seat-name";
    nombre.textContent = g.name;
    const detalle = document.createElement("span");
    detalle.className = "seat-people muted";
    detalle.textContent = ESTADOS[g.status] + (g.status === "declined" ? "" : " · " + plural(lugaresQueOcupa(g), "lugar", "lugares"));
    nombre.appendChild(detalle);
    li.appendChild(nombre);
    lista.appendChild(li);
  }
  caja.appendChild(lista);
}

// --- Mover ----------------------------------------------------------------------------------------

// Arrastrar con el dedo o el mouse; las flechas del teclado lo mueven de a poco (con Mayús, más); + y − cambian el tamaño, R gira.
// clave: el id de la mesa, o "stage" / "head" / "door". alTocar: qué hacer si solo se toca (sin arrastrar).
function activarMovimiento(elemento, clave, alTocar) {
  const suelo = document.getElementById("plan-floor");
  let agarre = null;

  // Deja el punto donde puede estar: dentro del plano, y la entrada pegada a la pared más cercana.
  function fijar(p, caja) {
    if (clave === "door") {
      const pared = paredDe(p);
      elemento.dataset.pared = pared; // cambia su forma (larga a lo largo de la pared) antes de medir
      const m = margenesDe(elemento, caja);
      const pegada = entradaEnLaPared(p, pared);
      return PLANO_PARED_ES_HORIZONTAL[pared] ? { x: limitar(pegada.x, m.x, 100 - m.x), y: pegada.y } : { x: pegada.x, y: limitar(pegada.y, m.y, 100 - m.y) };
    }
    const m = margenesDe(elemento, caja);
    return { x: limitar(p.x, m.x, 100 - m.x), y: limitar(p.y, m.y, 100 - m.y) };
  }

  elemento.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (planoToques.size > 0) return; // ya hay otro dedo: es un pellizco, no un arrastre
    const caja = suelo.getBoundingClientRect();
    const p = planoPosiciones[clave];
    agarre = {
      x: e.clientX,
      y: e.clientY,
      // dónde del elemento se agarró, para que no salte al centro del dedo
      dx: e.clientX - (caja.left + (p.x / 100) * caja.width),
      dy: e.clientY - (caja.top + (p.y / 100) * caja.height),
      moviendo: false,
      id: e.pointerId,
    };
    elemento.setPointerCapture(e.pointerId);
  });

  elemento.addEventListener("pointermove", (e) => {
    if (!agarre || e.pointerId !== agarre.id) return;
    if (planoPellizco) return;
    if (!agarre.moviendo && Math.hypot(e.clientX - agarre.x, e.clientY - agarre.y) < 5) return;
    agarre.moviendo = true;
    elemento.classList.add("arrastrando");
    const caja = suelo.getBoundingClientRect();
    const p = fijar(
      { x: limitar(((e.clientX - agarre.dx - caja.left) / caja.width) * 100, 0, 100), y: limitar(((e.clientY - agarre.dy - caja.top) / caja.height) * 100, 0, 100) },
      caja
    );
    planoPosiciones[clave] = p;
    colocarEnPlano(elemento, p);
    if (clave === planoElegida) colocarMenu();
  });

  elemento.addEventListener("pointerup", (e) => {
    if (!agarre || e.pointerId !== agarre.id) return;
    const movio = agarre.moviendo;
    const pellizco = planoPellizco !== null;
    agarre = null;
    elemento.classList.remove("arrastrando");
    if (movio) guardarLuego();
    else if (alTocar && !pellizco) alTocar();
  });

  elemento.addEventListener("pointercancel", () => {
    agarre = null;
    elemento.classList.remove("arrastrando");
    dibujarPlano(); // vuelve a donde estaba
  });

  elemento.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && alTocar) {
      e.preventDefault();
      return alTocar();
    }
    if (e.key === "Escape" && planoElegida !== null) {
      planoElegida = null;
      return marcarElegida();
    }
    if (clave !== "door" && planoExtrasListos) {
      if (e.key === "+" || e.key === "=" || e.key === "-") {
        e.preventDefault();
        cambiarTamanoDe(clave, tamanoDe(clave) + (e.key === "-" ? -0.1 : 0.1));
        return terminarCambio(clave);
      }
      if ((e.key === "r" || e.key === "R") && (!esMesa(clave) || formaDe(clave) === "long")) {
        e.preventDefault();
        return girar(clave);
      }
    }
    const paso = e.shiftKey ? 8 : 2;
    const mueve = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
    if (!mueve) return;
    e.preventDefault();
    const caja = suelo.getBoundingClientRect();
    const p = planoPosiciones[clave];
    let nueva;
    if (clave === "door") {
      // La entrada camina por su pared; al llegar a una esquina y seguir empujando, pasa a la pared de al lado.
      const m = margenesDe(elemento, caja);
      const pared = elemento.dataset.pared;
      const horizontal = PLANO_PARED_ES_HORIZONTAL[pared];
      const avance = horizontal ? mueve[0] : mueve[1];
      if (avance === 0) return;
      const posicion = horizontal ? p.x : p.y;
      const limite = horizontal ? m.x : m.y;
      if ((avance < 0 && posicion <= limite + 0.01) || (avance > 0 && posicion >= 100 - limite - 0.01)) {
        nueva = horizontal ? { x: avance < 0 ? 0 : 100, y: pared === "arriba" ? 10 : 90 } : { x: pared === "izquierda" ? 10 : 90, y: avance < 0 ? 0 : 100 };
      } else {
        nueva = horizontal ? { x: p.x + avance, y: p.y } : { x: p.x, y: p.y + avance };
      }
    } else {
      nueva = { x: p.x + mueve[0], y: p.y + mueve[1] };
    }
    nueva = fijar(nueva, caja);
    planoPosiciones[clave] = nueva;
    colocarEnPlano(elemento, nueva);
    if (clave === planoElegida) colocarMenu();
    guardarLuego();
  });
}

// --- Dibujar --------------------------------------------------------------------------------------

// Un círculo por persona alrededor de la mesa, del color de su respuesta; los lugares libres quedan vacíos.
// En una mesa larga van en sus dos lados largos.
function sillasDeLaMesa(mesa) {
  const sentados = invitados.filter((g) => g.table_id === mesa.id);
  const estados = [];
  for (const estado of ["confirmed", "pending"]) {
    for (const g of sentados) if (g.status === estado) for (let i = 0; i < lugaresQueOcupa(g); i++) estados.push(estado);
  }
  const libres = mesa.capacity === null ? 0 : Math.max(0, mesa.capacity - estados.length);
  for (let i = 0; i < libres; i++) estados.push("libre");
  for (const g of sentados) if (g.status === "declined") estados.push("declined");

  const total = Math.min(estados.length, 24);
  const larga = formaDe(mesa.id) === "long";
  const deUnLado = Math.ceil(total / 2);
  return estados.slice(0, total).map((estado, i) => {
    const silla = document.createElement("i");
    silla.className = "plan-silla " + estado;
    silla.setAttribute("aria-hidden", "true");
    if (larga) {
      const arriba = i < deUnLado;
      const enEseLado = arriba ? deUnLado : total - deUnLado;
      const n = arriba ? i : i - deUnLado;
      silla.style.left = ((n + 0.5) * 100) / enEseLado + "%";
      silla.style.top = arriba ? "calc(0% - var(--silla-sep) - var(--silla) / 2)" : "calc(100% + var(--silla-sep) + var(--silla) / 2)";
    } else {
      const angulo = -Math.PI / 2 + (i * 2 * Math.PI) / total;
      silla.style.left = `calc(50% + (50% + var(--silla-sep) + var(--silla) / 2) * ${Math.cos(angulo).toFixed(3)})`;
      silla.style.top = `calc(50% + (50% + var(--silla-sep) + var(--silla) / 2) * ${Math.sin(angulo).toFixed(3)})`;
    }
    return silla;
  });
}

// Las sillas de la mesa de los novios: en el lado de atrás (arriba, mirando al salón) la pareja al centro y su gente
// a los costados; si no entran (más de 12), las que sobran van al frente.
function sillasDeLosNovios(mesa) {
  const estados = [];
  const sentados = invitados.filter((g) => g.table_id === mesa.id);
  for (const estado of ["confirmed", "pending"]) {
    for (const g of sentados) if (g.status === estado) for (let i = 0; i < lugaresQueOcupa(g); i++) estados.push(estado);
  }
  const libres = Math.max(0, mesa.capacity - LUGARES_DE_LOS_NOVIOS - estados.length);
  for (let i = 0; i < libres; i++) estados.push("libre");
  for (const g of sentados) if (g.status === "declined") estados.push("declined");

  const otros = estados.slice(0, 22);
  const atras = otros.slice(0, 10);
  const frente = otros.slice(10);
  const mitad = Math.floor(atras.length / 2); // cada grupo queda junto: la primera mitad a la izquierda, el resto a la derecha
  const izquierda = atras.slice(0, mitad);
  const derecha = atras.slice(mitad);
  const filas = [[...izquierda, "novios", "novios", ...derecha], frente];
  const sillas = [];
  filas.forEach((fila, lado) => {
    fila.forEach((estado, n) => {
      const silla = document.createElement("i");
      silla.className = "plan-silla " + estado;
      silla.setAttribute("aria-hidden", "true");
      silla.style.left = ((n + 0.5) * 100) / fila.length + "%";
      silla.style.top = lado === 0 ? "calc(0% - var(--silla-sep) - var(--silla) / 2)" : "calc(100% + var(--silla-sep) + var(--silla) / 2)";
      sillas.push(silla);
    });
  });
  return sillas;
}

function crearMesaDelPlano(mesa, interactiva) {
  const ocupados = ocupacionDe(mesa);
  const sePasa = mesa.capacity !== null && ocupados > mesa.capacity;
  const cuenta = mesa.capacity === null ? String(ocupados) : `${ocupados}/${mesa.capacity}`;

  const elemento = document.createElement("div");
  elemento.className = "plan-mesa " + claseDeColorMesa(mesa.id) + (sePasa ? " over" : "") + (interactiva && mesa.id === planoElegida ? " elegida" : "");
  elemento.dataset.id = String(mesa.id);
  aplicarFormaAlElemento(elemento, mesa.id);

  const nombre = document.createElement("span");
  nombre.className = "plan-nombre";
  nombre.textContent = mesa.name;
  const numero = document.createElement("span");
  numero.className = "plan-cuenta";
  numero.textContent = cuenta;
  elemento.append(nombre, numero);
  for (const silla of sillasDeLaMesa(mesa)) elemento.appendChild(silla);

  colocarEnPlano(elemento, planoPosiciones[mesa.id]);
  if (interactiva) {
    elemento.tabIndex = 0;
    elemento.setAttribute("role", "button");
    elemento.title = `${mesa.name}: ${cuenta}`;
    elemento.setAttribute("aria-label", `${mesa.name}, ${cuenta}${sePasa ? ", se pasa de sus lugares" : ""}. Arrástrala o usa las flechas para moverla; Enter para ver quién está sentado y sus opciones.`);
    activarMovimiento(elemento, mesa.id, () => elegirEnElPlano(mesa.id));
    if (planoExtrasListos) crearAsa(elemento, mesa.id);
  }
  return elemento;
}

const PLANO_NOMBRES = { stage: "Escenario", head: "Novios", dance: "Pista de baile" };
const PLANO_CLASES = { stage: "plan-escenario", head: "plan-novios", dance: "plan-pista" };

// El escenario de la música y la banda ("stage"), la mesa de los novios ("head") o la pista de baile ("dance").
function crearExtraDelPlano(clave, interactivo) {
  if (clave === "door") return crearEntradaDelPlano(interactivo);
  const elemento = document.createElement("div");
  elemento.className = "plan-extra " + PLANO_CLASES[clave] + (interactivo && clave === planoElegida ? " elegida" : "");
  elemento.dataset.extra = clave;
  aplicarFormaAlElemento(elemento, clave);

  const nombre = document.createElement("span");
  nombre.className = "plan-nombre";
  nombre.textContent = PLANO_NOMBRES[clave];
  elemento.appendChild(nombre);
  if (clave !== "dance") {
    const detalle = document.createElement("span");
    detalle.className = "plan-cuenta";
    detalle.textContent = clave === "stage" ? "Música y banda" : nombresPareja;
    elemento.appendChild(detalle);
  }
  // La mesa de los novios con lugares (migración 017): sus sillas y cuántos son.
  const conLugares = clave === "head" ? mesaDeLosNovios() : null;
  if (conLugares) {
    const ocupados = ocupacionDe(conLugares);
    elemento.classList.add("con-sillas");
    if (ocupados > conLugares.capacity) elemento.classList.add("over");
    elemento.lastChild.textContent = `${nombresPareja} · ${ocupados}/${conLugares.capacity}`;
    for (const silla of sillasDeLosNovios(conLugares)) elemento.appendChild(silla);
  }

  colocarEnPlano(elemento, planoPosiciones[clave]);
  if (interactivo) {
    elemento.tabIndex = 0;
    elemento.setAttribute("role", "button");
    let etiqueta = { stage: "Escenario de la música y la banda", head: "Mesa de los novios, " + nombresPareja, dance: "Pista de baile" }[clave];
    if (conLugares) etiqueta += `, ${ocupacionDe(conLugares)} de ${conLugares.capacity}`;
    elemento.setAttribute("aria-label", etiqueta + ". Arrástralo o usa las flechas para moverlo; Enter para girarlo o cambiar su tamaño" + (conLugares ? " y ver quién está sentado." : "."));
    activarMovimiento(elemento, clave, () => elegirEnElPlano(clave));
    crearAsa(elemento, clave);
  }
  return elemento;
}

// La entrada del salón: un letrero con una flecha hacia adentro.
function crearEntradaDelPlano(interactivo) {
  const elemento = document.createElement("div");
  elemento.className = "plan-extra plan-entrada";
  elemento.dataset.extra = "door";
  const flecha = document.createElement("span");
  flecha.className = "plan-flecha";
  flecha.setAttribute("aria-hidden", "true");
  const nombre = document.createElement("span");
  nombre.className = "plan-nombre";
  nombre.textContent = "Entrada";
  elemento.append(flecha, nombre);

  colocarEnPlano(elemento, planoPosiciones.door);
  if (interactivo) {
    elemento.tabIndex = 0;
    elemento.setAttribute("role", "button");
    elemento.setAttribute("aria-label", "Entrada del salón, pegada a una pared. Arrástrala o usa las flechas para moverla a lo largo de la pared; al llegar a una esquina pasa a la pared de al lado.");
    activarMovimiento(elemento, "door", null);
  }
  return elemento;
}

// Dibuja todo el plano dentro de "suelo": en pantalla (interactivo) o para la hoja impresa (sin eventos).
function rellenarPlano(suelo, interactivo) {
  suelo.replaceChildren();
  aplicarEscalaAlPlano(suelo);
  if (planoExtrasListos) {
    suelo.appendChild(crearExtraDelPlano("dance", interactivo)); // primero: queda debajo de todo, es el piso
    suelo.appendChild(crearExtraDelPlano("stage", interactivo));
    suelo.appendChild(crearExtraDelPlano("head", interactivo));
    suelo.appendChild(crearExtraDelPlano("door", interactivo));
  }
  for (const mesa of mesasDelPlano()) suelo.appendChild(crearMesaDelPlano(mesa, interactivo));
}

let planoEscalaEnPantalla = 1;

// Achica (o agranda) la hoja del plano para el ancho que hay; el marco toma el tamaño ya achicado.
function ajustarEscalaDelPlano() {
  const marco = document.getElementById("plan-marco");
  const disponible = marco.parentElement.clientWidth;
  if (!disponible) return;
  const escala = Math.max(PLANO_ESCALA_MINIMA, Math.min(disponible / PLANO_ANCHO, (window.innerHeight * 0.82) / PLANO_ALTO, 1.3));
  planoEscalaEnPantalla = escala;
  document.getElementById("plan-floor").style.setProperty("--escala-plano", String(escala));
  marco.style.width = PLANO_ANCHO * escala + "px";
  marco.style.height = PLANO_ALTO * escala + "px";
  colocarMenu();
}

document.querySelector(".plan-scroll").addEventListener("scroll", () => colocarMenu(), { passive: true });

window.addEventListener("resize", () => {
  if (!document.getElementById("plan-box").hidden) ajustarEscalaDelPlano();
});

function dibujarPlano() {
  const caja = document.getElementById("plan-box");
  caja.hidden = !(mesasListas && planoListo && mesasDelPlano().length > 0);
  if (caja.hidden) return;

  document.getElementById("plan-legend-novios").hidden = !(planoExtrasListos && mesaDeLosNovios());
  planoPosiciones = posicionesDelPlano();
  planoEscala = { ...PLANO_ESCALA_NORMAL, ...(planoExtras && planoExtras.scale ? planoExtras.scale : {}) };
  planoGiro = { ...PLANO_GIRO_NORMAL, ...(planoExtras && planoExtras.turn ? planoExtras.turn : {}) };
  planoMesas = {};
  if (planoExtras && planoExtras.tables) for (const [id, a] of Object.entries(planoExtras.tables)) planoMesas[Number(id)] = { ...a };
  if (esMesa(planoElegida) && !mesasDelPlano().some((m) => m.id === planoElegida)) planoElegida = null;
  if (!esMesa(planoElegida) && !planoExtrasListos) planoElegida = null;

  const sueloPlano = document.getElementById("plan-floor");
  ajustarEscalaDelPlano();
  rellenarPlano(sueloPlano, true);
  // En una pantalla más chica algo grande o girado puede quedar medio afuera: se acomoda adentro (sin guardar).
  if (sueloPlano.getBoundingClientRect().width) {
    if (planoExtrasListos) for (const clave of PLANO_MOVIBLES) acomodarAdentro(clave);
  }
  marcarElegida();
}

// --- Imprimir o guardar como PDF (hoja carta, horizontal) ---------------------------------------
// Se arma una hoja aparte solo para imprimir (el resto de la página se esconde con las reglas de impresión de style.css).

function terminarImpresion() {
  for (const hoja of document.querySelectorAll(".plan-print")) hoja.remove();
  document.documentElement.classList.remove("imprimir-plano");
  if (planoReglaCarta) {
    try {
      const hoja = planoReglaCarta.parentStyleSheet;
      const i = [...hoja.cssRules].indexOf(planoReglaCarta);
      if (i >= 0) hoja.deleteRule(i);
    } catch {}
    planoReglaCarta = null;
  }
}

// En la hoja va la misma hoja del plano que en pantalla, achicada entera para que entre con el título y la leyenda.
const PLANO_HOJA_ANCHO = 960; // 10 pulgadas: carta acostada menos los márgenes
const PLANO_HOJA_ALTO = 620; // 7.5 pulgadas menos el título y la leyenda

function enMarcoParaLaHoja(suelo) {
  const escala = Math.min(PLANO_HOJA_ANCHO / PLANO_ANCHO, PLANO_HOJA_ALTO / PLANO_ALTO);
  suelo.style.setProperty("--escala-plano", String(escala));
  const marco = document.createElement("div");
  marco.className = "plan-marco";
  marco.style.width = PLANO_ANCHO * escala + "px";
  marco.style.height = PLANO_ALTO * escala + "px";
  marco.appendChild(suelo);
  return marco;
}

function prepararImpresion() {
  terminarImpresion();

  const hoja = document.createElement("section");
  hoja.className = "plan-print";
  const titulo = document.createElement("h1");
  titulo.textContent = "Plano del salón · " + nombresPareja;
  const subtitulo = document.createElement("p");
  subtitulo.textContent = plural(mesasDelPlano().length, "mesa", "mesas") + " · borrador";
  const suelo = document.createElement("div");
  suelo.className = "plan-floor";
  rellenarPlano(suelo, false);
  const leyenda = document.getElementById("plan-legend").cloneNode(true);
  leyenda.removeAttribute("id");
  hoja.append(titulo, subtitulo, enMarcoParaLaHoja(suelo), leyenda);
  document.body.appendChild(hoja);
  document.documentElement.classList.add("imprimir-plano");

  // Hoja carta (8.5 x 11 pulgadas) acostada. La regla se agrega solo ahora para no cambiar cómo se imprime el resto del sitio.
  try {
    const estilos = [...document.styleSheets].find((h) => h.href && /style\.css/.test(h.href));
    if (estilos) {
      estilos.insertRule("@page { size: letter landscape; margin: 0.5in; }", estilos.cssRules.length);
      planoReglaCarta = estilos.cssRules[estilos.cssRules.length - 1];
    }
  } catch {}
}

function imprimirPlano() {
  prepararImpresion();
  window.addEventListener("afterprint", terminarImpresion, { once: true });
  window.print();
}

document.getElementById("plan-print-btn").addEventListener("click", imprimirPlano);

document.getElementById("plan-reset").addEventListener("click", async () => {
  clearTimeout(planoTemporizador);
  const yaUbicadas = mesasDelPlano().some((m) => typeof m.pos_x === "number") || planoExtras !== null;
  if (yaUbicadas) {
    const seguro = await confirmar({
      titulo: "Acomodar en filas",
      mensaje: "Todo vuelve a su lugar y a su tamaño normal, sin girar. Se pierde lo que armaste en el plano.",
      confirmar: "Acomodar",
    });
    if (!seguro) return;
  }
  for (const [id, p] of Object.entries(posicionesEnFilas())) recordarPosicion(Number(id), p);
  if (planoExtrasListos) planoExtras = { stage: { ...PLANO_EXTRAS_DE_FABRICA.stage }, head: { ...PLANO_EXTRAS_DE_FABRICA.head }, door: { ...PLANO_PUERTA_DE_FABRICA }, scale: { ...PLANO_ESCALA_NORMAL }, turn: { ...PLANO_GIRO_NORMAL }, tables: {} };
  planoElegida = null;
  dibujarPlano();
  guardarPlano();
});
