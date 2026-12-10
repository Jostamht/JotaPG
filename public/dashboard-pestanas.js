// Panel: pestañas (Inicio, Invitados, Familias, Mesas y Recuerdos). Mesas muestra juntas la lista de mesas y el plano.
// Inicio (la cuenta regresiva, los pendientes, los QR y las tarjetas del resumen) está siempre; Familias, Mesas y Recuerdos
// aparecen solo cuando lo que muestran está listo (su migración ya se corrió; Recuerdos, si la boda tiene el libro).
// Al abrir el panel se ve Inicio; al recargar la página se queda en la pestaña de antes (sessionStorage, solo mientras la pestaña del navegador siga abierta).
// Las pestañas van en un menú a la izquierda que se abre y se cierra con el botón de las tres rayitas (#menu-toggle, arriba a la izquierda).
// En computadora (1280 px o más) el menú queda abierto al costado y empuja la página; si se cierra, se recuerda en este navegador.
// En pantallas chicas se abre encima de la página (con un fondo oscuro detrás) y se cierra solo al elegir una pestaña, con Escape o tocando afuera.

const PESTANAS = ["inicio", "invitados", "familias", "mesas", "recuerdos"];
const CLAVE_PESTANA = "jp-pestana";
const CLAVE_MENU = "jp-menu";
// Mismo ancho que usa style.css para dejar el menú abierto al costado (mantener los dos iguales).
const PESTANAS_A_UN_LADO = window.matchMedia("(min-width: 1280px)");

function pestanaDeEstaVisita() {
  try {
    return sessionStorage.getItem(CLAVE_PESTANA) || "";
  } catch {
    return "";
  }
}
// La que la persona eligió antes de recargar (puede no estar disponible todavía: mientras no lleguen los datos se ve Inicio).
let pestanaPedida = PESTANAS.includes(pestanaDeEstaVisita()) ? pestanaDeEstaVisita() : "inicio";
let pestanaActiva = pestanaPedida;

// Cada pestaña está disponible según lo mismo que decide si su contenido se ve, así nunca se contradicen.
function pestanaDisponible(nombre) {
  const contenido = { mesas: "tables-section", familias: "families-section", recuerdos: "book-section" }[nombre];
  return contenido ? !document.getElementById(contenido).hidden : true;
}
function planoDisponible() {
  return pestanaDisponible("mesas") && !document.getElementById("plan-box").hidden;
}

function mostrarPestana(nombre) {
  const anterior = pestanaActiva;
  pestanaActiva = nombre;
  for (const boton of document.querySelectorAll(".tabs [role=tab]")) {
    const activa = boton.dataset.tab === nombre;
    boton.setAttribute("aria-selected", String(activa));
    boton.tabIndex = activa ? 0 : -1;
  }
  for (const panel of document.querySelectorAll(".tab-panel")) panel.hidden = panel.dataset.panel !== nombre;
  // En el celular el botón del menú dice en qué parte están.
  const actual = document.querySelector("#tab-" + nombre + " .tab-nombre");
  if (actual) document.getElementById("menu-actual").textContent = actual.textContent;
  // El plano mide su espacio para acomodar el escenario y la entrada: escondido no puede, así que se redibuja al mostrarlo.
  if (nombre === "mesas" && anterior !== "mesas") dibujarPlano();
}

// El menú: abierto o cerrado. En computadora se recuerda lo que eligió la persona; en pantallas chicas empieza cerrado.
function menuAbiertoEnComputadora() {
  try {
    return localStorage.getItem(CLAVE_MENU) !== "cerrado";
  } catch {
    return true;
  }
}
function ponerMenu(abierto) {
  document.body.classList.toggle("menu-abierto", abierto);
  const boton = document.getElementById("menu-toggle");
  boton.setAttribute("aria-expanded", String(abierto));
  boton.setAttribute("aria-label", abierto ? "Cerrar el menú" : "Abrir el menú");
  // El fondo oscuro detrás del menú solo existe en pantallas chicas.
  document.getElementById("menu-fondo").hidden = !abierto || PESTANAS_A_UN_LADO.matches;
}
function cambiarMenu(abierto) {
  ponerMenu(abierto);
  if (PESTANAS_A_UN_LADO.matches) {
    try {
      localStorage.setItem(CLAVE_MENU, abierto ? "abierto" : "cerrado");
    } catch {}
    // El plano mide su espacio: con el menú abierto o cerrado cambia el ancho.
    if (pestanaActiva === "mesas") requestAnimationFrame(() => dibujarPlano());
  }
  if (abierto && !PESTANAS_A_UN_LADO.matches) {
    const activa = document.querySelector(".tabs [aria-selected=true]");
    if (activa) activa.focus();
  }
}

// Se llama después de cada carga de datos (y si la carga falla): muestra u oculta las pestañas y los conteos.
function actualizarPestanas() {
  const cuentas = {
    invitados: invitados.length,
    mesas: mesas.length,
    familias: familias.length,
    recuerdos: libro ? todosLosRecuerdos().filter((r) => !r.escondido).length : 0,
    inicio: pendientesInicio.length,
  };
  for (const boton of document.querySelectorAll(".tabs [role=tab]")) {
    const nombre = boton.dataset.tab;
    boton.hidden = !pestanaDisponible(nombre);
    const contador = document.getElementById("tab-count-" + nombre);
    if (contador) {
      contador.textContent = String(cuentas[nombre]);
      contador.hidden = boton.hidden || cuentas[nombre] === 0;
    }
  }
  // Marca si Mesas tiene plano (migración 011); el plano va debajo de la lista, a todo el ancho.
  document.getElementById("mesas-cols").classList.toggle("con-plano", planoDisponible());
  mostrarPestana(pestanaDisponible(pestanaPedida) ? pestanaPedida : "inicio");
  if (pestanaActiva === "mesas") dibujarPlano();
}

function elegirPestana(nombre, cerrarMenu = true) {
  pestanaPedida = nombre;
  try {
    sessionStorage.setItem(CLAVE_PESTANA, nombre);
  } catch {}
  mostrarPestana(nombre);
  // En pantallas chicas el menú tapa la página: se cierra al elegir.
  if (cerrarMenu && !PESTANAS_A_UN_LADO.matches && document.body.classList.contains("menu-abierto")) {
    ponerMenu(false);
    document.getElementById("menu-toggle").focus();
  }
  // Si la página estaba bajada, la pestaña nueva empieza arriba.
  const arriba = document.getElementById("panel-" + nombre).getBoundingClientRect().top;
  if (arriba < 0) window.scrollTo(0, Math.max(0, window.scrollY + arriba - 8));
}

for (const boton of document.querySelectorAll(".tabs [role=tab]")) {
  boton.addEventListener("click", () => elegirPestana(boton.dataset.tab));
}

// Teclado: flechas (de lado o arriba y abajo) y Inicio/Fin pasan de una pestaña a otra (sin cerrar el menú; Enter o Espacio eligen y lo cierran en pantallas chicas).
document.querySelector(".tabs").addEventListener("keydown", (e) => {
  const visibles = [...document.querySelectorAll(".tabs [role=tab]")].filter((b) => !b.hidden);
  const i = visibles.indexOf(document.activeElement);
  if (i < 0) return;
  const siguiente = (i + 1) % visibles.length;
  const anterior = (i - 1 + visibles.length) % visibles.length;
  const destino = { ArrowRight: siguiente, ArrowDown: siguiente, ArrowLeft: anterior, ArrowUp: anterior, Home: 0, End: visibles.length - 1 }[e.key];
  if (destino === undefined) return;
  e.preventDefault();
  visibles[destino].focus();
  elegirPestana(visibles[destino].dataset.tab, false);
});

document.getElementById("menu-toggle").addEventListener("click", () => {
  cambiarMenu(!document.body.classList.contains("menu-abierto"));
});
document.getElementById("menu-close").addEventListener("click", () => {
  cambiarMenu(false);
  document.getElementById("menu-toggle").focus();
});
document.getElementById("menu-fondo").addEventListener("click", () => cambiarMenu(false));
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || PESTANAS_A_UN_LADO.matches || !document.body.classList.contains("menu-abierto")) return;
  ponerMenu(false);
  document.getElementById("menu-toggle").focus();
});
// Al pasar de computadora a pantalla chica (o al revés), el menú vuelve a como empieza en cada una.
PESTANAS_A_UN_LADO.addEventListener("change", () => ponerMenu(PESTANAS_A_UN_LADO.matches && menuAbiertoEnComputadora()));

// Arranque: el menú como corresponde (sin animación al cargar) y la pestaña recordada, para que no salte a otra cuando lleguen los datos.
ponerMenu(PESTANAS_A_UN_LADO.matches && menuAbiertoEnComputadora());
mostrarPestana(pestanaActiva);
requestAnimationFrame(() => document.body.classList.add("menu-listo"));
