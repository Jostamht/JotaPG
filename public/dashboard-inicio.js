// Panel: pestaña «Inicio», la primera. Junta lo importante: la cuenta regresiva, los pendientes (salen solos de los datos),
// los QR para imprimir (atajos al QR del libro de recuerdos y al de «Busca tu mesa», que viven en sus pestañas) y las tarjetas del resumen.
// cargar() llama a dibujarInicio() al final; los botones de WhatsApp también, porque cambian los pendientes.
// Los atajos buscan en qué pestaña está cada bloque (closest(".tab-panel")), así siguen funcionando si un bloque cambia de pestaña.
// Usa elegirPestana() de dashboard-pestanas.js, enviados() de -whatsapp, personasSinMesa() de -mesas y svgLibroQr()/enlaceDelLibro() de -recuerdos.

let pendientesInicio = [];

// Lleva a la pestaña donde está un bloque, lo trae a la vista y lo marca un momento.
function irAlBloque(id) {
  const bloque = document.getElementById(id);
  const panel = bloque && bloque.closest(".tab-panel");
  if (!panel) return;
  elegirPestana(panel.dataset.panel);
  requestAnimationFrame(() => {
    window.scrollTo(0, Math.max(0, window.scrollY + bloque.getBoundingClientRect().top - 12));
    bloque.classList.remove("resaltado");
    void bloque.offsetWidth; // vuelve a empezar la animación si se toca dos veces
    bloque.classList.add("resaltado");
  });
}

function irAInvitados(estado) {
  filtroEstado = estado || "";
  dibujarTabla();
  elegirPestana("invitados");
}

// Cada pendiente: { tono: "urgente" | "sugerencia", titulo, detalle, boton, accion }.
function calcularPendientes() {
  const lista = [];
  if (invitados.length === 0) {
    lista.push({
      tono: "urgente",
      titulo: "Agreguen a sus invitados",
      detalle: "Uno por uno o todos juntos desde Excel.",
      boton: "Agregar",
      accion: () => irAInvitados(""),
    });
    return lista;
  }

  const mandadas = enviados();
  let porEnviar = 0;
  let esperando = 0;
  for (const g of invitados) {
    if (g.status !== "pending") continue;
    if (mandadas.has(g.id)) esperando++;
    else porEnviar++;
  }
  if (porEnviar > 0) {
    lista.push({
      tono: "urgente",
      titulo: `Envíen ${plural(porEnviar, "invitación", "invitaciones")} por WhatsApp`,
      detalle: "Toquen el botón verde de cada invitado: el mensaje ya va con su link.",
      boton: "Enviar",
      accion: () => irAInvitados("pending"),
    });
  }
  if (esperando > 0) {
    lista.push({
      tono: "sugerencia",
      titulo: `${plural(esperando, "invitado todavía no responde", "invitados todavía no responden")}`,
      detalle: panelSimple
        ? "Ya les llegó la invitación. Si falta poco para la boda, escríbanles."
        : "Mándenles un recordatorio con el botón «Recordar».",
      boton: "Ver",
      accion: () => irAInvitados("pending"),
    });
  }

  if (pestanaDisponible("mesas")) {
    const vienen = invitados.some((g) => g.status === "confirmed");
    if (mesas.length === 0 && vienen) {
      lista.push({
        tono: "sugerencia",
        titulo: "Creen las mesas de la fiesta",
        detalle: "Y sienten a cada invitado. Con las mesas listas, también tienen el QR «Busca tu mesa».",
        boton: "Mesas",
        accion: () => elegirPestana("mesas"),
      });
    } else if (mesas.length > 0) {
      const sinMesa = personasSinMesa();
      if (sinMesa > 0) {
        lista.push({
          tono: "sugerencia",
          titulo: `${plural(sinMesa, "persona todavía no tiene", "personas todavía no tienen")} mesa`,
          detalle: "Siéntenlas a mano o con «Sentar automáticamente».",
          boton: "Mesas",
          accion: () => elegirPestana("mesas"),
        });
      }
    }
  }
  return lista;
}

function dibujarPendientes() {
  pendientesInicio = calcularPendientes();
  const ul = document.getElementById("pend-list");
  ul.replaceChildren(
    ...pendientesInicio.map((p) => {
      const li = document.createElement("li");
      li.className = "pendiente " + p.tono;
      // Cada pendiente es una notita de papel: amarilla si es urgente, lila si es una sugerencia.
      const marca = document.createElement("span");
      marca.className = "pendiente-marca";
      marca.textContent = p.tono === "urgente" ? "Por hacer" : "Sugerencia";
      const texto = document.createElement("div");
      texto.className = "pendiente-texto";
      const t = document.createElement("strong");
      t.textContent = p.titulo;
      const d = document.createElement("span");
      d.textContent = p.detalle;
      texto.append(t, d);
      li.append(marca, texto, boton(p.boton, "btn-small", p.accion, p.boton + ": " + p.titulo));
      return li;
    })
  );
  document.getElementById("pend-listo").hidden = pendientesInicio.length !== 0;
  const contador = document.getElementById("tab-count-inicio");
  contador.textContent = String(pendientesInicio.length);
  contador.hidden = pendientesInicio.length === 0;
}

// Los QR para imprimir, en tarjetas casi cuadradas con el lenguaje de la invitación «Carta» (papel crema, tinta negra,
// Playfair con «&» en cursiva, letras chicas espaciadas y un solo acento dorado), cada una con su forma:
// - el libro es un libro de verdad: tapa negra con lomo y hojas que asoman, todo alineado a la izquierda, y el QR en un ex libris crema;
// - «Busca tu mesa» es el papel crema de la invitación con su sello negro (las iniciales) arriba, todo centrado, y la fecha como en la invitación.
// Encima de cada tarjeta va para qué es (figcaption). El botón lleva a su bloque (ahí se imprime o se descarga).

// "Ana y Bruno" -> Ana & Bruno (el «&» en cursiva, como en la invitación). Con apilar, el segundo nombre baja de línea.
function ponerNombresInvitacion(el, texto, apilar) {
  el.textContent = "";
  const partes = String(texto).split(/\s+(?:y|&)\s+/);
  if (partes.length !== 2) {
    el.textContent = texto;
    return;
  }
  const y = document.createElement("em");
  y.textContent = "&";
  el.append(partes[0], apilar ? document.createElement("br") : " ", y, " ", partes[1]);
}

// "Ana y Bruno" -> "A + B", para el sello.
function inicialesPareja(texto) {
  const partes = String(texto).split(/\s+(?:y|&)\s+/).filter(Boolean);
  const letras = (partes.length >= 2 ? partes.slice(0, 2) : String(texto).split(/\s+/).slice(0, 2)).map((p) => p.trim().charAt(0).toUpperCase());
  return letras.filter(Boolean).join(" + ");
}

function imagenQrInicio(enlace, nombre, tam) {
  const img = document.createElement("img");
  img.className = "inicio-qr-img";
  img.alt = "Código QR: " + nombre;
  img.width = tam;
  img.height = tam;
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgLibroQr(enlace, 1));
  return img;
}

function tarjetaQrInicio({ enlace, nombre, donde, detalle, boton: textoBoton, bloque, clase }) {
  // Arriba, fuera del diseño: para qué es (dónde va y qué hacen los invitados).
  const figura = document.createElement("figure");
  figura.className = "inicio-qr-item " + clase;
  const para = document.createElement("figcaption");
  para.className = "inicio-qr-para";
  const donde_ = document.createElement("strong");
  donde_.textContent = donde;
  const que = document.createElement("span");
  que.textContent = detalle;
  para.append(donde_, que);

  const art = document.createElement("article");
  art.className = "inicio-qr " + clase;
  const ante = document.createElement("p");
  ante.className = "inicio-qr-nombre";
  ante.textContent = nombre;
  const nombres = document.createElement("h3");
  nombres.className = "inicio-qr-pareja";
  const marco = document.createElement("div");
  marco.className = "inicio-qr-marco";
  const ir = boton(clase === "libro" ? "Imprimir →" : textoBoton, "inicio-qr-boton", () => irAlBloque(bloque), textoBoton + ": " + nombre);

  if (clase === "libro") {
    ponerNombresInvitacion(nombres, nombresPareja, true);
    const raya = document.createElement("span");
    raya.className = "inicio-qr-raya";
    raya.setAttribute("aria-hidden", "true");
    marco.append(imagenQrInicio(enlace, nombre, 84));
    const pie = document.createElement("div");
    pie.className = "inicio-qr-pie";
    pie.append(marco, ir);
    art.append(ante, raya, nombres, pie);
  } else {
    ponerNombresInvitacion(nombres, nombresPareja, false);
    const sello = document.createElement("span");
    sello.className = "inicio-qr-sello";
    sello.setAttribute("aria-hidden", "true");
    sello.textContent = inicialesPareja(nombresPareja);
    const fecha = document.createElement("p");
    fecha.className = "inicio-qr-fecha";
    fecha.textContent = qrFechaCorta;
    fecha.hidden = !qrFechaCorta;
    marco.append(imagenQrInicio(enlace, nombre, 92));
    art.append(sello, ante, nombres, fecha, marco, ir);
  }
  figura.append(para, art);
  return figura;
}

function dibujarQrsInicio() {
  const tarjetas = [];
  if (libro !== null) {
    tarjetas.push(tarjetaQrInicio({
      enlace: enlaceDelLibro(),
      nombre: "Libro de recuerdos",
      donde: "Para poner en cada mesa",
      detalle: "Los invitados lo escanean y les dejan un mensaje.",
      boton: "Ver e imprimir →",
      bloque: "book-share",
      clase: "libro",
    }));
  }
  if (!document.getElementById("qr-box").hidden && qrEnlace) {
    tarjetas.push(tarjetaQrInicio({
      enlace: qrEnlace,
      nombre: "Busca tu mesa",
      donde: "Para la entrada del salón",
      detalle: "Cada invitado escribe su nombre y ve su mesa.",
      boton: "Ver e imprimir →",
      bloque: "qr-box",
      clase: "mesa",
    }));
  }
  const caja = document.getElementById("inicio-qr");
  caja.hidden = tarjetas.length === 0;
  document.getElementById("inicio-qr-list").replaceChildren(...tarjetas);
  document.querySelector(".inicio-cols").classList.toggle("con-qr", tarjetas.length > 0);
}

function dibujarInicio() {
  dibujarPendientes();
  dibujarQrsInicio();
}
