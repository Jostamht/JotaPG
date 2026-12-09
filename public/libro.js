// Libro de recuerdos: la página donde los invitados dejan un mensaje para la pareja.
//   /libro?i=<boda>&g=<código>  → desde el link personal: ya sabemos quién es, solo escribe el mensaje.
//   /libro?i=<boda>             → desde el QR del salón: escribe su nombre y pasa la revisión anti-robots (Turnstile).
// Los mensajes van a /api/libro y solo la pareja los lee en su panel.

(function () {
  const TURNSTILE_SITE_KEY = "0x4AAAAAAGK7zI2py3imlYle"; // la misma clave pública de las invitaciones
  const TURNSTILE_JS = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const MAX = 800;

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const boda = (params.get("i") || "").trim();
  let codigo = (params.get("g") || "").trim();
  let nombres = "";
  let token = "";
  let widget = null;

  const MENSAJES = {
    invalid_message: "Escribe tu mensaje (al menos 2 letras).",
    invalid_author: "Escribe tu nombre.",
    turnstile_failed: "No pudimos comprobar que no eres un robot. Inténtalo otra vez.",
    turnstile_not_configured: "El libro no puede recibir mensajes en este momento. Inténtalo más tarde.",
    too_many: "Ya dejaste varios mensajes. ¡Gracias por tanto cariño!",
    book_full: "Este libro ya está lleno.",
    book_closed: "Este libro de recuerdos ya se cerró.",
    guest_not_found: "Tu link no funcionó. Revisa que esté completo.",
    not_found: "No encontramos este libro de recuerdos.",
  };

  // "Ana y Luis" -> Ana <em>y</em> Luis, como en la invitación.
  function ponerNombres(el, texto) {
    el.textContent = "";
    const partes = texto.split(/ (y|&) /);
    partes.forEach((parte, i) => {
      if (i % 2 === 1) {
        const em = document.createElement("em");
        em.textContent = parte;
        el.append(" ", em, " ");
      } else el.append(parte);
    });
  }
  // Iniciales para el sello: "Ana y Luis" -> "A & L".
  function iniciales(texto) {
    const lados = texto.split(/ (?:y|&) /).map((t) => t.trim()[0]).filter(Boolean);
    return lados.length >= 2 ? lados[0].toUpperCase() + " & " + lados[1].toUpperCase() : (texto.trim()[0] || "♥").toUpperCase();
  }

  function mostrar(id) {
    for (const parte of ["libro-cargando", "libro-cerrado", "libro-form", "libro-gracias"]) $(parte).hidden = parte !== id;
  }

  function aviso(texto) {
    $("libro-cerrado").textContent = texto;
    mostrar("libro-cerrado");
  }

  // Revisión anti-robots: solo para quien entra por el QR (sin link personal).
  function cargarTurnstile() {
    $("libro-turnstile").hidden = false;
    if (window.turnstile) return dibujarTurnstile();
    const s = document.createElement("script");
    s.src = TURNSTILE_JS;
    s.async = true;
    s.addEventListener("load", dibujarTurnstile);
    s.addEventListener("error", () => {
      $("libro-error").textContent = "No se pudo cargar la revisión anti-robots. Revisa tu conexión y vuelve a abrir la página.";
    });
    document.head.appendChild(s);
  }
  function dibujarTurnstile() {
    if (widget !== null || !window.turnstile) return;
    widget = window.turnstile.render("#libro-turnstile", {
      sitekey: TURNSTILE_SITE_KEY,
      language: "es",
      callback: (t) => (token = t),
      "expired-callback": () => (token = ""),
      "error-callback": () => (token = ""),
    });
  }
  function reiniciarTurnstile() {
    token = "";
    if (widget !== null && window.turnstile) window.turnstile.reset(widget);
  }

  function contar() {
    const n = [...$("libro-mensaje").value].length;
    $("libro-cuenta").textContent = n + " / " + MAX;
  }

  // Pide los datos del libro y arma la página.
  async function abrir() {
    if (!boda) return aviso(MENSAJES.not_found);
    let res, datos;
    try {
      res = await fetch("/api/libro?i=" + encodeURIComponent(boda) + (codigo ? "&g=" + encodeURIComponent(codigo) : ""));
      datos = await res.json();
    } catch {
      return aviso("No se pudo abrir el libro. Revisa tu conexión y vuelve a intentarlo.");
    }
    if (!res.ok) return aviso(MENSAJES.not_found);

    nombres = datos.names;
    ponerNombres($("libro-nombres"), nombres);
    $("libro-sello").textContent = iniciales(nombres);
    document.title = "Libro de recuerdos · " + nombres;
    $("libro-marca").hidden = !datos.brand;

    if (!datos.open) return aviso("El libro de recuerdos de " + nombres + " ya se cerró. ¡Gracias por acompañarlos!");

    const saludo = $("libro-saludo");
    saludo.textContent = "";
    if (datos.guest) {
      // Link personal: ya sabemos quién es.
      saludo.append("Hola, ");
      const em = document.createElement("em");
      em.textContent = datos.guest;
      saludo.append(em, ". Déjales un mensaje que puedan guardar para siempre.");
    } else {
      // QR del salón (o un link personal mal copiado): pide el nombre y la revisión anti-robots.
      codigo = "";
      saludo.textContent = "Déjales un mensaje que puedan guardar para siempre.";
      $("libro-autor-label").hidden = false;
      $("libro-autor").required = true;
      cargarTurnstile();
    }
    mostrar("libro-form");
  }

  $("libro-mensaje").addEventListener("input", contar);

  $("libro-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const error = $("libro-error");
    error.textContent = "";
    if (!codigo && !token) {
      error.textContent = "Espera un momento a que termine la revisión anti-robots (el cuadro de arriba).";
      return;
    }
    const cuerpo = { invite_id: boda, message: $("libro-mensaje").value };
    if (codigo) cuerpo.code = codigo;
    else {
      cuerpo.author = $("libro-autor").value;
      cuerpo.turnstile_token = token;
    }

    const boton = $("libro-enviar");
    boton.disabled = true;
    boton.firstChild.textContent = "Enviando… ";
    let res, datos;
    try {
      res = await fetch("/api/libro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      datos = await res.json().catch(() => ({}));
    } catch {
      datos = null;
    }
    boton.disabled = false;
    boton.firstChild.textContent = "Dejar mi mensaje ";
    if (!codigo) reiniciarTurnstile(); // cada revisión sirve para un solo mensaje

    if (!res || !res.ok) {
      const clave = datos && datos.error;
      if (clave === "book_closed" || clave === "not_found") return aviso(MENSAJES[clave]);
      error.textContent = (clave && MENSAJES[clave]) || "No se pudo enviar. Revisa tu conexión y vuelve a intentarlo.";
      return;
    }

    $("libro-gracias-texto").textContent = "Tu mensaje ya está en el libro de " + nombres + ".";
    $("libro-mensaje").value = "";
    contar();
    mostrar("libro-gracias");
  });

  $("libro-otro").addEventListener("click", () => {
    $("libro-error").textContent = "";
    mostrar("libro-form");
    $("libro-mensaje").focus();
  });

  abrir();
})();
