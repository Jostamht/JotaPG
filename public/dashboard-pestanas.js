// Panel: pestañas. Cada parte del panel (Resumen, Invitados, Mesas, Plano, Familias) va en su propia pantalla.
// Mesas, Plano y Familias aparecen solo cuando lo que muestran está listo (su migración ya se corrió; el plano también pide que haya mesas).
// La última pestaña se recuerda en este equipo. Usa guardado() y guardar() de dashboard-whatsapp.js.

const PESTANAS = ["resumen", "invitados", "mesas", "plano", "familias"];
const CLAVE_PESTANA = "jp-pestana";

// La que la persona eligió la última vez (puede no estar disponible todavía: mientras no lleguen los datos solo se ven Resumen e Invitados).
let pestanaPedida = PESTANAS.includes(guardado(CLAVE_PESTANA, "")) ? guardado(CLAVE_PESTANA, "") : "resumen";
let pestanaActiva = pestanaPedida;

// Cada pestaña está disponible según lo mismo que decide si su contenido se ve, así nunca se contradicen.
function pestanaDisponible(nombre) {
  const contenido = { mesas: "tables-section", plano: "plan-box", familias: "families-section" }[nombre];
  return contenido ? !document.getElementById(contenido).hidden : true;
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
  if (nombre === "plano" && anterior !== "plano") dibujarPlano();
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
  // Si la pestaña pedida no está disponible se ve Resumen, pero lo elegido no se borra: vuelve cuando haya con qué llenarla.
  mostrarPestana(pestanaDisponible(pestanaPedida) ? pestanaPedida : "resumen");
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

// Arranque: se muestra ya la pestaña recordada, para que no salte de Resumen a otra cuando lleguen los datos.
mostrarPestana(pestanaActiva);
