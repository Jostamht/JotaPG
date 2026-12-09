// Panel: pestaña «Recuerdos» (libro de recuerdos, migración 018). Los QR los arma qrcode.js (el mismo de «Busca tu mesa»).
// Los invitados dejan mensajes en /libro: desde su link personal (?i=boda&g=código) o desde el QR del salón (?i=boda).
// Aquí la pareja los lee, los esconde o los borra, descarga una tarjeta con el QR para imprimir y el libro en PDF.
// Solo los mensajes del libro: los que dejaron al confirmar siguen en la lista de invitados, aparte.
// Se ve como un libro de regalo (tapa con los nombres y notitas de papel); «Guardar el libro en PDF» lo imprime con su tapa.
// Usa boton(), pedir(), mensajeDe(), confirmar() y mostrarTexto() de los otros archivos; cargar() llama a dibujarRecuerdos().

let libro = null; // { open, closes_at, memories: [...] }, o null si la boda no tiene el libro o falta la migración 018

// Colores de la tarjeta para imprimir: los de la invitación (diseño «Carta»), los mismos de --libro-* en style.css.
const TARJETA = { papel: "#f2eee9", hondo: "#e5ded5", tinta: "#171514", suave: "#625d57", oro: "#b8975a", oroHondo: "#96763a" };

// "Ana y Luis" -> Ana <em>y</em> Luis, como en la invitación.
function ponerNombresLibro(el, texto) {
  el.textContent = "";
  String(texto).split(/ (y|&) /).forEach((parte, i) => {
    if (i % 2 === 1) {
      const em = document.createElement("em");
      em.textContent = parte;
      el.append(" ", em, " ");
    } else el.append(parte);
  });
}

// El link del libro para el QR del salón (sin código: quien lo abre escribe su nombre).
function enlaceDelLibro() {
  return window.location.origin + "/libro?i=" + encodeURIComponent(idBoda);
}

// El QR como cuadritos: { tam, modulos: [[true/false…]…] } (true = negro). Nivel M: aguanta ~15 % manchado.
function matrizLibroQr(texto) {
  const qr = qrcode(0, "M");
  qr.addData(texto);
  qr.make();
  const tam = qr.getModuleCount();
  const modulos = Array.from({ length: tam }, (_, f) => Array.from({ length: tam }, (_, c) => qr.isDark(f, c)));
  return { tam, modulos };
}
function svgLibroQr(texto, margen) {
  const { tam, modulos } = matrizLibroQr(texto);
  const total = tam + margen * 2;
  let camino = "";
  modulos.forEach((fila, y) => fila.forEach((negro, x) => { if (negro) camino += `M${x + margen} ${y + margen}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${camino}" fill="#000000"/></svg>`;
}

// "2026-12-08 19:56:35" (hora UTC de la base) -> fecha en hora de este aparato.
function fechaDeLaBase(texto) {
  const d = new Date(String(texto || "").replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? null : d;
}
function fechaCorta(d) {
  return d ? d.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" }) : "";
}

// Los mensajes del libro, del más nuevo al más viejo.
function todosLosRecuerdos() {
  return (libro ? libro.memories : [])
    .map((m) => ({ id: m.id, autor: m.author, texto: m.message, escondido: m.hidden, fecha: fechaDeLaBase(m.created_at) }))
    // Si llegaron en el mismo segundo, el de número más alto es el más nuevo.
    .sort((a, b) => (b.fecha ? b.fecha.getTime() : 0) - (a.fecha ? a.fecha.getTime() : 0) || b.id - a.id);
}

function cuantosMensajes(n) {
  return n === 1 ? "1 mensaje" : n + " mensajes";
}

function dibujarRecuerdos() {
  const seccion = document.getElementById("book-section");
  const compartir = document.getElementById("book-share");
  const hay = libro !== null;
  seccion.hidden = !hay;
  compartir.hidden = !hay;
  document.body.classList.toggle("con-libro", hay);
  if (!hay) return;

  ponerNombresLibro(document.getElementById("book-title"), nombresPareja);

  // Abierto o cerrado (se cierra solo 1 mes después de la boda).
  const estado = document.getElementById("book-state");
  const cierre = libro.closes_at ? new Date(libro.closes_at) : null;
  estado.classList.toggle("cerrado", !libro.open);
  estado.textContent = !libro.open
    ? "Cerrado: ya no recibe mensajes"
    : cierre
      ? "Recibe mensajes hasta el " + cierre.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" })
      : "Recibiendo mensajes";

  const enlace = enlaceDelLibro();
  const link = document.getElementById("book-link");
  link.href = enlace;
  link.textContent = enlace.replace(/^https?:\/\//, "");
  const qr = document.getElementById("book-qr");
  const fuente = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgLibroQr(enlace, 2));
  if (qr.getAttribute("src") !== fuente) qr.setAttribute("src", fuente);

  const recuerdos = todosLosRecuerdos();
  const visibles = recuerdos.filter((r) => !r.escondido);
  const escondidos = recuerdos.filter((r) => r.escondido);

  document.getElementById("book-subtitle").textContent =
    visibles.length === 0 ? "Un libro para guardar los buenos deseos de su boda" : cuantosMensajes(visibles.length) + " de quienes los quieren";
  document.getElementById("book-pdf").hidden = visibles.length === 0;
  document.getElementById("book-empty").hidden = visibles.length !== 0;
  document.getElementById("book-list").replaceChildren(...visibles.map((r) => tarjetaDeRecuerdo(r)));
  document.getElementById("book-hidden").hidden = escondidos.length === 0;
  document.getElementById("book-hidden-count").textContent = String(escondidos.length);
  document.getElementById("book-hidden-list").replaceChildren(...escondidos.map((r) => tarjetaDeRecuerdo(r)));
}

// Una notita del libro: el mensaje, la firma y la fecha. Con acciones = en el panel (esconder o borrar); sin ellas = para imprimir.
function tarjetaDeRecuerdo(r, conAcciones = true) {
  const caja = document.createElement("article");
  caja.className = "recuerdo";

  const texto = document.createElement("p");
  texto.className = "recuerdo-texto";
  texto.textContent = r.texto;
  const firma = document.createElement("p");
  firma.className = "recuerdo-firma";
  firma.textContent = "— " + r.autor;
  const fecha = document.createElement("p");
  fecha.className = "recuerdo-fecha";
  fecha.textContent = fechaCorta(r.fecha);
  caja.append(texto, firma, fecha);

  if (conAcciones === true) {
    const acciones = document.createElement("div");
    acciones.className = "recuerdo-acciones";
    acciones.append(
      boton(r.escondido ? "Mostrar en el libro" : "Esconder", "recuerdo-accion", () => esconderRecuerdo(r)),
      boton("Borrar", "recuerdo-accion", () => borrarRecuerdo(r))
    );
    caja.appendChild(acciones);
  }
  return caja;
}

function avisoLibro(texto, bien) {
  const aviso = document.getElementById("book-feedback");
  aviso.className = "feedback " + (bien ? "ok" : "bad");
  aviso.textContent = texto;
}

async function esconderRecuerdo(r) {
  const { ok, datos } = await pedir("/api/memories/" + r.id, "PUT", { hidden: !r.escondido });
  if (!ok) return avisoLibro(mensajeDe(datos), false);
  const m = libro.memories.find((x) => x.id === r.id);
  if (m) m.hidden = datos.hidden;
  avisoLibro(datos.hidden ? "Mensaje escondido: ya no sale en el libro ni en el PDF. Está abajo, en «Mensajes escondidos»." : "El mensaje volvió al libro.", true);
  dibujarRecuerdos();
  actualizarPestanas();
}

async function borrarRecuerdo(r) {
  const seguro = await confirmar({
    titulo: "Borrar el mensaje de " + r.autor,
    mensaje: "Se borra para siempre. Si solo no quieres verlo en el libro, mejor escóndelo.",
    confirmar: "Borrar",
    peligro: true,
  });
  if (!seguro) return;
  const { ok, datos } = await pedir("/api/memories/" + r.id, "DELETE");
  if (!ok) return avisoLibro(mensajeDe(datos), false);
  libro.memories = libro.memories.filter((x) => x.id !== r.id);
  avisoLibro("Mensaje borrado.", true);
  dibujarRecuerdos();
  actualizarPestanas();
}

document.getElementById("book-copy").addEventListener("click", async (evento) => {
  const b = evento.currentTarget;
  try {
    await navigator.clipboard.writeText(enlaceDelLibro());
    const antes = b.textContent;
    b.textContent = "✓ Copiado";
    setTimeout(() => { b.textContent = antes; }, 2000);
  } catch {
    await mostrarTexto("Copia el link del libro", enlaceDelLibro());
  }
});

// Tarjeta para imprimir y poner en cada mesa (PNG de 1200 × 1600, 3:4), con el estilo de la invitación:
// papel crema, «Libro de recuerdos», los nombres, el adorno dorado, el QR con marco dorado y cómo usarlo.
async function dibujarTarjetaQr() {
  // Las letras tienen que estar cargadas antes de dibujar en el lienzo.
  try {
    await Promise.all([
      document.fonts.load('500 100px "Playfair Display"'),
      document.fonts.load('italic 400 100px "Playfair Display"'),
      document.fonts.load('700 40px "DM Sans"'),
      document.fonts.load('400 40px "Chess"', "♙♗"),
    ]);
  } catch {}
  const ANCHO = 1200, ALTO = 1600;
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO;
  lienzo.height = ALTO;
  const c = lienzo.getContext("2d");
  c.fillStyle = TARJETA.papel;
  c.fillRect(0, 0, ANCHO, ALTO);
  c.strokeStyle = TARJETA.oro;
  c.lineWidth = 3;
  c.strokeRect(46, 46, ANCHO - 92, ALTO - 92);

  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillStyle = TARJETA.tinta;
  // «LIBRO DE RECUERDOS» con letras separadas, como los títulos chicos de la invitación.
  c.font = "700 34px 'DM Sans', Arial, sans-serif";
  if ("letterSpacing" in c) c.letterSpacing = "6px";
  c.fillText("LIBRO DE RECUERDOS", ANCHO / 2, 175);
  if ("letterSpacing" in c) c.letterSpacing = "0px";

  // Los nombres, con la «y» en cursiva más chica; se achican si no caben.
  const partes = String(nombresPareja).split(/ (y|&) /);
  let tam = 132;
  const medir = () => {
    let w = 0;
    partes.forEach((p, i) => {
      c.font = i % 2 ? `italic 400 ${tam * 0.62}px 'Playfair Display', Georgia, serif` : `500 ${tam}px 'Playfair Display', Georgia, serif`;
      w += c.measureText(i % 2 ? " " + p + " " : p).width;
    });
    return w;
  };
  while (medir() > ANCHO - 200 && tam > 50) tam -= 4;
  let x = (ANCHO - medir()) / 2;
  c.textAlign = "left";
  partes.forEach((p, i) => {
    c.font = i % 2 ? `italic 400 ${tam * 0.62}px 'Playfair Display', Georgia, serif` : `500 ${tam}px 'Playfair Display', Georgia, serif`;
    const t = i % 2 ? " " + p + " " : p;
    c.fillText(t, x, 335);
    x += c.measureText(t).width;
  });
  c.textAlign = "center";

  c.fillStyle = TARJETA.oro;
  c.font = "400 44px Chess, 'Segoe UI Symbol', serif";
  c.fillText("♙  ♗  ♙", ANCHO / 2, 420);

  // El QR con marco blanco y anillo dorado.
  const { tam: n, modulos } = matrizLibroQr(enlaceDelLibro());
  const lado = 640;
  const x0 = (ANCHO - lado) / 2, y0 = 500;
  c.fillStyle = TARJETA.oro;
  c.fillRect(x0 - 18, y0 - 18, lado + 36, lado + 36);
  c.fillStyle = TARJETA.papel;
  c.fillRect(x0 - 15, y0 - 15, lado + 30, lado + 30);
  c.fillStyle = "#ffffff";
  c.fillRect(x0, y0, lado, lado);
  const margen = 3;
  const celda = lado / (n + margen * 2);
  c.fillStyle = TARJETA.tinta;
  for (let y = 0; y < n; y++) {
    for (let xx = 0; xx < n; xx++) {
      if (modulos[y][xx]) c.fillRect(x0 + (xx + margen) * celda, y0 + (y + margen) * celda, Math.ceil(celda), Math.ceil(celda));
    }
  }

  c.fillStyle = TARJETA.tinta;
  c.font = "italic 400 64px 'Playfair Display', Georgia, serif";
  c.fillText("Déjanos un recuerdo", ANCHO / 2, 1290);
  c.fillStyle = TARJETA.suave;
  c.font = "400 36px 'DM Sans', Arial, sans-serif";
  c.fillText("Escanea el código con la cámara de tu celular", ANCHO / 2, 1375);
  c.fillText("y escríbenos unas palabras.", ANCHO / 2, 1425);
  return lienzo;
}

document.getElementById("book-card").addEventListener("click", async () => {
  const lienzo = await dibujarTarjetaQr();
  lienzo.toBlob((archivo) => {
    if (!archivo) return avisoLibro(GENERICO, false);
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(archivo);
    enlace.download = "libro-de-recuerdos-qr-" + (idBoda || "boda") + ".png";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  }, "image/png");
});

// El libro en PDF: se imprime (el navegador ofrece «Guardar como PDF») con una tapa en la primera hoja y los mensajes
// visibles en dos columnas, del más viejo al más nuevo. El resto de la página se esconde con style.css (html.imprimir-libro).
let libroReglaHoja = null;
function terminarImpresionLibro() {
  for (const hoja of document.querySelectorAll(".libro-impreso")) hoja.remove();
  document.documentElement.classList.remove("imprimir-libro");
  if (libroReglaHoja) {
    try {
      const hoja = libroReglaHoja.parentStyleSheet;
      const i = [...hoja.cssRules].indexOf(libroReglaHoja);
      if (i >= 0) hoja.deleteRule(i);
    } catch {}
    libroReglaHoja = null;
  }
}

function imprimirLibro() {
  terminarImpresionLibro();
  const recuerdos = todosLosRecuerdos().filter((r) => !r.escondido).reverse();
  const hoja = document.createElement("section");
  hoja.className = "libro-impreso";

  const tapa = document.createElement("div");
  tapa.className = "libro-impreso-tapa";
  const arriba = document.createElement("p");
  arriba.className = "libro-tapa-arriba";
  arriba.textContent = "Libro de recuerdos";
  const nombres = document.createElement("h1");
  nombres.className = "libro-tapa-nombres";
  ponerNombresLibro(nombres, nombresPareja);
  const adorno = document.createElement("p");
  adorno.className = "libro-adorno";
  adorno.textContent = "♙\u00a0♗\u00a0♙";
  const texto = document.createElement("p");
  texto.className = "libro-tapa-texto";
  texto.textContent = cuantosMensajes(recuerdos.length) + " de quienes los quieren";
  tapa.append(arriba, nombres, adorno, texto);

  const lista = document.createElement("div");
  lista.className = "recuerdos";
  lista.append(...recuerdos.map((r) => tarjetaDeRecuerdo(r, false)));
  const pie = document.createElement("p");
  pie.className = "libro-impreso-pie";
  pie.textContent = nombresPareja + " · " + new Date().toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
  hoja.append(tapa, lista, pie);
  document.body.appendChild(hoja);

  // Hoja carta parada solo mientras se imprime (el plano usa carta acostada).
  try {
    const estilos = [...document.styleSheets].find((h) => h.href && /style\.css/.test(h.href));
    if (estilos) {
      estilos.insertRule("@page { size: letter portrait; margin: 0.6in; }", estilos.cssRules.length);
      libroReglaHoja = estilos.cssRules[estilos.cssRules.length - 1];
    }
  } catch {}
  document.documentElement.classList.add("imprimir-libro");
  window.addEventListener("afterprint", terminarImpresionLibro, { once: true });
  window.print();
}

document.getElementById("book-pdf").addEventListener("click", imprimirLibro);
