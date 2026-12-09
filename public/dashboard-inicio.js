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
    const barra = PESTANAS_A_UN_LADO.matches ? 0 : document.querySelector(".tabs").offsetHeight;
    window.scrollTo(0, Math.max(0, window.scrollY + bloque.getBoundingClientRect().top - barra - 12));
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
      const marca = document.createElement("span");
      marca.className = "pendiente-marca";
      marca.setAttribute("aria-hidden", "true");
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

// Un QR para imprimir: el dibujo, para qué es, dónde va y el botón que lleva a su bloque (ahí se imprime o se descarga).
function tarjetaQrInicio({ enlace, nombre, titulo, detalle, boton: textoBoton, bloque, clase }) {
  const art = document.createElement("article");
  art.className = "inicio-qr " + clase;
  const img = document.createElement("img");
  img.className = "inicio-qr-img";
  img.alt = "Código QR: " + nombre;
  img.width = 112;
  img.height = 112;
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgLibroQr(enlace, 2));
  const texto = document.createElement("div");
  texto.className = "inicio-qr-texto";
  const n = document.createElement("p");
  n.className = "inicio-qr-nombre";
  n.textContent = nombre;
  const h = document.createElement("h3");
  h.textContent = titulo;
  const d = document.createElement("p");
  d.className = "muted";
  d.textContent = detalle;
  texto.append(n, h, d, boton(textoBoton, "btn-small", () => irAlBloque(bloque), textoBoton + ": " + nombre));
  art.append(img, texto);
  return art;
}

function dibujarQrsInicio() {
  const tarjetas = [];
  if (libro !== null) {
    tarjetas.push(tarjetaQrInicio({
      enlace: enlaceDelLibro(),
      nombre: "Libro de recuerdos",
      titulo: "Imprímanlo y pónganlo en cada mesa",
      detalle: "Los invitados lo escanean y les dejan un mensaje en su libro.",
      boton: "Ver e imprimir",
      bloque: "book-share",
      clase: "libro",
    }));
  }
  if (!document.getElementById("qr-box").hidden && qrEnlace) {
    tarjetas.push(tarjetaQrInicio({
      enlace: qrEnlace,
      nombre: "Busca tu mesa",
      titulo: "Imprímanlo para la entrada del salón",
      detalle: "Cada invitado escribe su nombre y ve su mesa en el plano.",
      boton: "Ver e imprimir",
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
