// Panel: pestañas (Invitados, Familias y Mesas). Mesas muestra juntas la lista de mesas y el plano.
// Familias y Mesas aparecen solo cuando lo que muestran está listo (su migración ya se corrió).
// La última pestaña se recuerda en este equipo. Usa guardado() y guardar() de dashboard-whatsapp.js.
// El resumen (cuenta regresiva, gráfica y números) está siempre a la vista, en la columna de la izquierda; en pantallas chicas su gráfica se abre con un botón.

const PESTANAS = ["invitados", "familias", "mesas"];
const CLAVE_PESTANA = "jp-pestana";
// Mismo ancho que usa style.css para pasar las pestañas y el resumen a una columna a la izquierda.
const COLUMNA_A_UN_LADO = window.matchMedia("(min-width: 1200px)");

// Lo guardado por versiones anteriores: "resumen" ya no es pestaña (se ve siempre) y "plano" ahora se ve dentro de Mesas.
let pestanaGuardada = guardado(CLAVE_PESTANA, "");
if (pestanaGuardada === "plano") pestanaGuardada = "mesas";
// La que la persona eligió la última vez (puede no estar disponible todavía: mientras no lleguen los datos solo se ve Invitados).
let pestanaPedida = PESTANAS.includes(pestanaGuardada) ? pestanaGuardada : "invitados";
let pestanaActiva = pestanaPedida;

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
  // Con plano, la lista y el plano van lado a lado; sin plano (migración 011), la lista ocupa todo el ancho.
  document.getElementById("mesas-cols").classList.toggle("con-plano", planoDisponible());
  mostrarPestana(pestanaDisponible(pestanaPedida) ? pestanaPedida : "invitados");
  if (pestanaActiva === "mesas") dibujarPlano();
  centrarPestana(document.querySelector(".tabs [aria-selected=true]"));
}

function elegirPestana(nombre) {
  pestanaPedida = nombre;
  guardar(CLAVE_PESTANA, nombre);
  mostrarPestana(nombre);
  centrarPestana(document.getElementById("tab-" + nombre));
  // Si la página estaba bajada, la pestaña nueva empieza arriba: debajo de la barra de pestañas en pantallas chicas, o al borde de la pantalla si las pestañas van a un lado.
  const arriba = document.getElementById("panel-" + nombre).getBoundingClientRect().top;
  const barra = COLUMNA_A_UN_LADO.matches ? 0 : document.querySelector(".tabs").offsetHeight;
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

// Gráfica del resumen en pantallas chicas: cerrada al abrir el panel; el botón la abre y la cierra (en computadora siempre se ve y el botón no aparece).
const botonGrafica = document.getElementById("resumen-btn");
botonGrafica.addEventListener("click", () => {
  const abrir = botonGrafica.getAttribute("aria-expanded") !== "true";
  botonGrafica.setAttribute("aria-expanded", String(abrir));
  botonGrafica.textContent = abrir ? "Ocultar gráfica" : "Ver gráfica";
  document.getElementById("resumen-detalle").classList.toggle("abierta", abrir);
  document.getElementById("hogares").classList.toggle("abierta", abrir);
  document.getElementById("edades").classList.toggle("abierta", abrir);
});

// Arranque: se muestra ya la pestaña recordada, para que no salte a otra cuando lleguen los datos.
mostrarPestana(pestanaActiva);
