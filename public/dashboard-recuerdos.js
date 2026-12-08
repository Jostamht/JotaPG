// Panel: pestaña «Recuerdos» (libro de recuerdos, migración 018). Los QR los arma qrcode.js (el mismo de «Busca tu mesa»).
// Los invitados dejan mensajes en /libro: desde su link personal (?i=boda&g=código) o desde el QR del salón (?i=boda).
// Aquí la pareja los lee, los esconde o los borra, descarga una tarjeta con el QR para imprimir y el libro en PDF.
// También se muestran los mensajes que dejaron al confirmar (vienen en la lista de invitados; no se esconden ni se borran aquí).
// Usa boton(), pedir(), mensajeDe(), confirmar() y mostrarTexto() de los otros archivos; cargar() llama a dibujarRecuerdos().

let libro = null; // { open, closes_at, memories: [...] }, o null si la boda no tiene el libro o falta la migración 018

// Colores de la tarjeta y del PDF: los del papel de la invitación y el violeta de JotaPG en modo claro
// (la tarjeta se imprime, así que no cambia con el modo oscuro). Los mismos de --papel-invitacion, --tinta-invitacion y --violeta.
const TARJETA = { papel: "#f2eee9", tinta: "#171514", violeta: "#6a5793", gris: "#6b6b6b" };
const ORIGENES = { link: "Desde su link", qr: "Desde el QR", rsvp: "Al confirmar" };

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

// Todos los mensajes juntos, del más nuevo al más viejo: los del libro y los que dejaron al confirmar.
function todosLosRecuerdos() {
  const lista = (libro ? libro.memories : []).map((m) => ({
    id: m.id,
    autor: m.author,
    texto: m.message,
    origen: m.source,
    escondido: m.hidden,
    fecha: fechaDeLaBase(m.created_at),
  }));
  for (const g of invitados) {
    if (g.message && g.message.trim()) {
      lista.push({ id: null, autor: g.name, texto: g.message.trim(), origen: "rsvp", escondido: false, fecha: fechaDeLaBase(g.created_at) });
    }
  }
  // Si llegaron en el mismo segundo, el de número más alto es el más nuevo.
  return lista.sort((a, b) => (b.fecha ? b.fecha.getTime() : 0) - (a.fecha ? a.fecha.getTime() : 0) || (b.id || 0) - (a.id || 0));
}

function dibujarRecuerdos() {
  const seccion = document.getElementById("book-section");
  const hay = libro !== null;
  seccion.hidden = !hay;
  document.body.classList.toggle("con-libro", hay);
  if (!hay) return;

  // Abierto o cerrado (se cierra solo 1 mes después de la boda).
  const estado = document.getElementById("book-state");
  const cierre = libro.closes_at ? new Date(libro.closes_at) : null;
  estado.classList.toggle("cerrado", !libro.open);
  estado.textContent = !libro.open
    ? "Cerrado"
    : cierre
      ? "Abierto hasta el " + cierre.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" })
      : "Abierto";

  const enlace = enlaceDelLibro();
  const link = document.getElementById("book-link");
  link.href = enlace;
  link.textContent = enlace.replace(/^https?:\/\//, "");
  const qr = document.getElementById("book-qr");
  const fuente = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgLibroQr(enlace, 2));
  if (qr.getAttribute("src") !== fuente) qr.setAttribute("src", fuente);

  const recuerdos = todosLosRecuerdos();
  const escondidos = recuerdos.filter((r) => r.escondido).length;
  const visibles = recuerdos.length - escondidos;
  document.getElementById("book-count").textContent =
    recuerdos.length === 0
      ? ""
      : (visibles === 1 ? "1 mensaje" : visibles + " mensajes") + (escondidos ? " · " + escondidos + (escondidos === 1 ? " escondido" : " escondidos") : "");
  document.getElementById("book-empty").hidden = recuerdos.length !== 0;
  document.getElementById("book-pdf").disabled = visibles === 0;

  const lista = document.getElementById("book-list");
  lista.replaceChildren(...recuerdos.map(tarjetaDeRecuerdo));
}

function tarjetaDeRecuerdo(r) {
  const caja = document.createElement("article");
  caja.className = "recuerdo" + (r.escondido ? " escondido" : "");

  const texto = document.createElement("p");
  texto.className = "recuerdo-texto";
  texto.textContent = r.texto;

  const pie = document.createElement("div");
  pie.className = "recuerdo-pie";
  const autor = document.createElement("span");
  autor.className = "recuerdo-autor";
  autor.textContent = r.autor;
  const origen = document.createElement("span");
  origen.className = "recuerdo-origen";
  origen.textContent = r.escondido ? "Escondido" : ORIGENES[r.origen];
  const fecha = document.createElement("span");
  fecha.textContent = fechaCorta(r.fecha);
  pie.append(autor, origen, fecha);

  caja.append(texto, pie);

  // Los del libro se pueden esconder o borrar; los que dejaron al confirmar no (son parte de su respuesta).
  if (r.id !== null) {
    const acciones = document.createElement("div");
    acciones.className = "recuerdo-acciones";
    acciones.append(
      boton(r.escondido ? "Mostrar" : "Esconder", "btn-ghost", () => esconderRecuerdo(r)),
      boton("Borrar", "btn-ghost", () => borrarRecuerdo(r))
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
  avisoLibro(datos.hidden ? "Mensaje escondido: ya no sale en el PDF. Puedes volver a mostrarlo." : "Mensaje visible otra vez.", true);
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

// Tarjeta para imprimir y poner en las mesas: nombres, «Déjanos un recuerdo» y el QR (imagen PNG de 1200 × 1600, 3:4).
function dibujarTarjetaQr() {
  const ANCHO = 1200, ALTO = 1600;
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO;
  lienzo.height = ALTO;
  const c = lienzo.getContext("2d");
  c.fillStyle = TARJETA.papel;
  c.fillRect(0, 0, ANCHO, ALTO);
  c.strokeStyle = TARJETA.violeta;
  c.lineWidth = 4;
  c.strokeRect(48, 48, ANCHO - 96, ALTO - 96);

  c.textAlign = "center";
  c.fillStyle = TARJETA.violeta;
  c.font = "600 40px 'Plus Jakarta Sans', Arial, sans-serif";
  c.fillText("L I B R O   D E   R E C U E R D O S", ANCHO / 2, 190);

  // Los nombres: se achican si no caben.
  c.fillStyle = TARJETA.tinta;
  let tam = 104;
  do {
    c.font = tam + "px Georgia, 'Times New Roman', serif";
    tam -= 4;
  } while (c.measureText(nombresPareja).width > ANCHO - 200 && tam > 40);
  c.fillText(nombresPareja, ANCHO / 2, 330);

  c.font = "italic 50px Georgia, 'Times New Roman', serif";
  c.fillText("Déjanos un recuerdo", ANCHO / 2, 440);

  // El QR, con su borde blanco.
  const { tam: n, modulos } = matrizLibroQr(enlaceDelLibro());
  const lado = 760;
  const x0 = (ANCHO - lado) / 2, y0 = 510;
  const margen = 4;
  const celda = lado / (n + margen * 2);
  c.fillStyle = "#ffffff";
  c.fillRect(x0, y0, lado, lado);
  c.fillStyle = TARJETA.tinta;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (modulos[y][x]) c.fillRect(x0 + (x + margen) * celda, y0 + (y + margen) * celda, Math.ceil(celda), Math.ceil(celda));
    }
  }

  c.fillStyle = TARJETA.gris;
  c.font = "40px 'Plus Jakarta Sans', Arial, sans-serif";
  c.fillText("Escanea con la cámara de tu celular", ANCHO / 2, 1360);
  c.fillText("y escríbenos un mensaje", ANCHO / 2, 1414);
  return lienzo;
}

document.getElementById("book-card").addEventListener("click", () => {
  const lienzo = dibujarTarjetaQr();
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

// El libro en PDF (hoja carta horizontal, con public/pdf.js): los mensajes visibles, del más viejo al más nuevo.
function descargarLibroPdf() {
  const recuerdos = todosLosRecuerdos().filter((r) => !r.escondido).reverse();
  const archivo = window.crearPdf({
    titulo: "Libro de recuerdos · " + nombresPareja,
    lineas: [(recuerdos.length === 1 ? "1 mensaje" : recuerdos.length + " mensajes") + " de sus invitados"],
    columnas: [
      { texto: "De", peso: 20 },
      { texto: "Mensaje", peso: 66 },
      { texto: "Fecha", peso: 14, centro: true },
    ],
    filas: recuerdos.map((r) => [{ v: r.autor, negrita: true }, r.texto, fechaCorta(r.fecha)]),
    pie: nombresPareja + " · " + new Date().toLocaleDateString("es"),
    colorTitulo: TARJETA.violeta.slice(1),
    fondoEncabezado: TARJETA.violeta.slice(1),
  });
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = "libro-de-recuerdos-" + (idBoda || "boda") + ".pdf";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

document.getElementById("book-pdf").addEventListener("click", descargarLibroPdf);
