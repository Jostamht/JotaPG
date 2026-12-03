// Panel: pestañas (Invitados, Familias, Mesas) y el interruptor Lista / Plano dentro de Mesas.
// Familias y Mesas aparecen solo cuando lo que muestran está listo (su migración ya se corrió); el interruptor, solo si el plano está listo.
// La última pestaña y la última vista de Mesas se recuerdan en este equipo. Usa guardado() y guardar() de dashboard-whatsapp.js.
// El resumen de arriba (cuenta regresiva y números) está siempre a la vista; su botón abre y cierra la gráfica.

const PESTANAS = ["invitados", "familias", "mesas"];
const CLAVE_PESTANA = "jp-pestana";
const CLAVE_VISTA = "jp-vista-mesas";

// Lo guardado por la versión anterior: "resumen" ya no es pestaña (se ve siempre) y "plano" ahora es una vista dentro de Mesas.
let pestanaGuardada = guardado(CLAVE_PESTANA, "");
let vistaPedida = guardado(CLAVE_VISTA, "") === "plano" ? "plano" : "lista";
if (pestanaGuardada === "plano") {
  pestanaGuardada = "mesas";
  vistaPedida = "plano";
}
// La que la persona eligió la última vez (puede no estar disponible todavía: mientras no lleguen los datos solo se ve Invitados).
let pestanaPedida = PESTANAS.includes(pestanaGuardada) ? pestanaGuardada : "invitados";
let pestanaActiva = pestanaPedida;
let vistaActiva = vistaPedida;

// Cada pestaña está disponible según lo mismo que decide si su contenido se ve, así nunca se contradicen.
function pestanaDisponible(nombre) {
  const contenido = { mesas: "tables-section", familias: "families-section" }[nombre];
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
  if (nombre === "mesas" && anterior !== "mesas" && vistaActiva === "plano") dibujarPlano();
}

function mostrarVista(vista, dibujar = true) {
  vistaActiva = vista;
  document.getElementById("vista-lista").hidden = vista !== "lista";
  document.getElementById("vista-plano").hidden = vista !== "plano";
  for (const b of document.querySelectorAll("#mesas-vista [data-vista]")) b.setAttribute("aria-pressed", String(b.dataset.vista === vista));
  if (dibujar && vista === "plano" && pestanaActiva === "mesas") dibujarPlano();
}

function elegirVista(vista) {
  vistaPedida = vista;
  guardar(CLAVE_VISTA, vista);
  mostrarVista(vista);
}

// En el celular las pestañas se corren de lado: la activa se trae al centro de la barra.
function centrarPestana(boton) {
  const barra = document.querySelector(".tabs");
  if (!boton || barra.scrollWidth <= barra.clientWidth) return;
  barra.scrollLeft = Math.max(0, boton.offsetLeft - (barra.clientWidth - boton.offsetWidth) / 2);
}

// Se llama después de cada carga de datos (y si la carga falla): muestra u oculta las pestañas, los conteos y el interruptor.
function actualizarPestanas() {
  const cuentas = { invitados: invitados.length, mesas: mesas.length, familias: familias.length };
  for (const boton of document.querySelectorAll(".tabs [role=tab]")) {
    const nombre = boton.dataset.tab;
    boton.hidden = !pestanaDisponible(nombre);
    const contador = document.getElementById("tab-count-" + nombre);
    if (contador) {
      contador.textContent = String(cuentas[nombre]);
      contador.hidden = boton.hidden || cuentas[nombre] === 0;
    }
  }
  const conPlano = planoDisponible();
  document.getElementById("mesas-vista").hidden = !conPlano;
  // Lo elegido no se borra aunque hoy no esté disponible: vuelve cuando haya con qué llenarlo.
  mostrarVista(conPlano ? vistaPedida : "lista", false);
  mostrarPestana(pestanaDisponible(pestanaPedida) ? pestanaPedida : "invitados");
  if (pestanaActiva === "mesas" && vistaActiva === "plano") dibujarPlano();
  centrarPestana(document.querySelector(".tabs [aria-selected=true]"));
}

function elegirPestana(nombre) {
  pestanaPedida = nombre;
  guardar(CLAVE_PESTANA, nombre);
  mostrarPestana(nombre);
  centrarPestana(document.getElementById("tab-" + nombre));
  // Si la página estaba bajada, la pestaña nueva empieza arriba, justo debajo de la barra.
  const arriba = document.getElementById("panel-" + nombre).getBoundingClientRect().top;
  const barra = document.querySelector(".tabs").offsetHeight;
  if (arriba < barra) window.scrollTo(0, Math.max(0, window.scrollY + arriba - barra - 8));
}

for (const boton of document.querySelectorAll(".tabs [role=tab]")) {
  boton.addEventListener("click", () => elegirPestana(boton.dataset.tab));
}
for (const boton of document.querySelectorAll("#mesas-vista [data-vista]")) {
  boton.addEventListener("click", () => elegirVista(boton.dataset.vista));
}

// Teclado: flechas y Inicio/Fin pasan de una pestaña a otra.
document.querySelector(".tabs").addEventListener("keydown", (e) => {
  const visibles = [...document.querySelectorAll(".tabs [role=tab]")].filter((b) => !b.hidden);
  const i = visibles.indexOf(document.activeElement);
  if (i < 0) return;
  const destino = { ArrowRight: (i + 1) % visibles.length, ArrowLeft: (i - 1 + visibles.length) % visibles.length, Home: 0, End: visibles.length - 1 }[e.key];
  if (destino === undefined) return;
  e.preventDefault();
  visibles[destino].focus();
  elegirPestana(visibles[destino].dataset.tab);
});

// Gráfica del resumen: cerrada al abrir el panel; el botón la abre y la cierra.
const botonGrafica = document.getElementById("resumen-btn");
botonGrafica.addEventListener("click", () => {
  const abrir = botonGrafica.getAttribute("aria-expanded") !== "true";
  botonGrafica.setAttribute("aria-expanded", String(abrir));
  botonGrafica.textContent = abrir ? "Ocultar gráfica" : "Ver gráfica";
  document.getElementById("resumen-detalle").hidden = !abrir;
});

// Arranque: se muestra ya la pestaña recordada, para que no salte a otra cuando lleguen los datos.
mostrarVista(vistaPedida, false);
mostrarPestana(pestanaActiva);
