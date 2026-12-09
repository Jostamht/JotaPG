// Panel: pestañas (Inicio, Invitados, Familias, Mesas y Recuerdos). Mesas muestra juntas la lista de mesas y el plano.
// Inicio (la cuenta regresiva, los pendientes, los QR y las tarjetas del resumen) está siempre; Familias, Mesas y Recuerdos
// aparecen solo cuando lo que muestran está listo (su migración ya se corrió; Recuerdos, si la boda tiene el libro).
// Al abrir el panel se ve Inicio; al recargar la página se queda en la pestaña de antes (sessionStorage, solo mientras la pestaña del navegador siga abierta).
// En computadora las pestañas son una columna a la izquierda; en pantallas chicas, una barra que se queda arriba al bajar la página.

const PESTANAS = ["inicio", "invitados", "familias", "mesas", "recuerdos"];
const CLAVE_PESTANA = "jp-pestana";
// Mismo ancho que usa style.css para pasar las pestañas a la columna de la izquierda (mantener los dos iguales).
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
  // El plano mide su espacio para acomodar el escenario y la entrada: escondido no puede, así que se redibuja al mostrarlo.
  if (nombre === "mesas" && anterior !== "mesas") dibujarPlano();
}

// En el celular las pestañas se corren de lado: la activa se trae al centro de la barra.
function centrarPestana(boton) {
  const barra = document.querySelector(".tabs");
  if (!boton || barra.scrollWidth <= barra.clientWidth) return;
  barra.scrollLeft = Math.max(0, boton.offsetLeft - (barra.clientWidth - boton.offsetWidth) / 2);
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
  centrarPestana(document.querySelector(".tabs [aria-selected=true]"));
}

function elegirPestana(nombre) {
  pestanaPedida = nombre;
  try {
    sessionStorage.setItem(CLAVE_PESTANA, nombre);
  } catch {}
  mostrarPestana(nombre);
  centrarPestana(document.getElementById("tab-" + nombre));
  // Si la página estaba bajada, la pestaña nueva empieza arriba: al borde de la pantalla, o debajo de la barra de pestañas en pantallas chicas.
  const arriba = document.getElementById("panel-" + nombre).getBoundingClientRect().top;
  const barra = PESTANAS_A_UN_LADO.matches ? 0 : document.querySelector(".tabs").offsetHeight;
  if (arriba < barra) window.scrollTo(0, Math.max(0, window.scrollY + arriba - barra - 8));
}

for (const boton of document.querySelectorAll(".tabs [role=tab]")) {
  boton.addEventListener("click", () => elegirPestana(boton.dataset.tab));
}

// Teclado: flechas (de lado o arriba y abajo) y Inicio/Fin pasan de una pestaña a otra.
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
  elegirPestana(visibles[destino].dataset.tab);
});

// Arranque: se muestra ya la pestaña recordada, para que no salte a otra cuando lleguen los datos.
mostrarPestana(pestanaActiva);
