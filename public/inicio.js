// Número de WhatsApp de JotaPG para todos los botones de la portada:
// con 591 adelante, sin espacios ni +, por ejemplo "59171234567". Vacío = los botones se esconden.
var NUMERO_WHATSAPP = "";

// Arma el link de cada botón con su propio mensaje (data-whatsapp).
(function () {
  var numero = NUMERO_WHATSAPP.replace(/\D/g, "");
  if (!numero) return;
  var botones = document.querySelectorAll("[data-whatsapp]");
  for (var i = 0; i < botones.length; i++) {
    botones[i].href = "https://wa.me/" + numero + "?text=" + encodeURIComponent(botones[i].getAttribute("data-whatsapp"));
    botones[i].hidden = false;
  }
  var avisos = document.querySelectorAll(".whatsapp-pronto");
  for (var k = 0; k < avisos.length; k++) avisos[k].hidden = true;
})();

// Portada: las confirmaciones van llegando una por una en el dibujo del panel.
// Sin animación (si la persona la tiene desactivada en su aparato) se queda como está en el HTML.
(function () {
  var lista = document.getElementById("llegando");
  var cuenta = document.getElementById("cuenta");
  if (!lista || !cuenta) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var LLEGAN = [
    ["Jorge Mendoza", 1],
    ["Ana Quispe", 1],
    ["Fernando Rojas", 2],
    ["Valeria Rojas", 3],
    ["Andrés Flores", 1],
    ["Sebastián Torres", 1]
  ];
  var MAXIMO = 3;

  // Empieza con dos y la cuenta más baja; el resto llega con la animación.
  var items = lista.querySelectorAll("li");
  var total = parseInt(cuenta.textContent, 10);
  var iniciales = [];
  for (var i = 0; i < items.length; i++) {
    iniciales.push([items[i].querySelector("b").textContent, parseInt(items[i].querySelector("span").textContent, 10)]);
  }
  var cola = iniciales.slice(0, items.length - 2).reverse().concat(LLEGAN);
  for (var j = 0; j < items.length - 2; j++) {
    lista.removeChild(items[j]);
    total -= iniciales[j][1];
  }
  cuenta.textContent = total;

  function fila(nombre, personas) {
    var li = document.createElement("li");
    var b = document.createElement("b");
    b.textContent = nombre;
    var s = document.createElement("span");
    s.textContent = personas + (personas === 1 ? " persona" : " personas");
    li.appendChild(b);
    li.appendChild(document.createTextNode(" confirmó "));
    li.appendChild(s);
    li.className = "nuevo";
    return li;
  }

  var paso = 0;
  function siguiente() {
    if (paso >= cola.length) return;
    var dato = cola[paso++];
    lista.insertBefore(fila(dato[0], dato[1]), lista.firstChild);
    while (lista.children.length > MAXIMO) lista.removeChild(lista.lastChild);
    total += dato[1];
    cuenta.textContent = total;
    setTimeout(siguiente, paso < 3 ? 1400 : 2600);
  }
  setTimeout(siguiente, 1200);
})();

// Escenarios de diseños: tres celulares por paquete. El del centro (data-pos 0) se ve entero;
// tocar un costado, las flechas, las flechas del teclado o deslizar el dedo lo cambian.
(function () {
  var quieto = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finoMouse = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  Array.prototype.forEach.call(document.querySelectorAll("[data-carrusel]"), function (c) {
    var pista = c.querySelector(".carrusel-pista");
    var items = Array.prototype.slice.call(pista.children);
    var n = items.length;
    if (!n) return;
    var centro = 0;

    function poner(nuevo) {
      centro = (nuevo + n) % n;
      items.forEach(function (li, i) {
        var d = i - centro;
        if (d > n / 2) d -= n;
        if (d < -n / 2) d += n;
        li.setAttribute("data-pos", String(d));
        li.setAttribute("aria-hidden", d === 0 ? "false" : "true");
        var enlace = li.querySelector("a");
        if (enlace) enlace.tabIndex = d === 0 ? 0 : -1;
        if (d !== 0) soltar(li);
      });
    }
    poner(0);

    var flechas = c.querySelector(".carrusel-flechas");
    if (flechas) {
      flechas.hidden = n < 2;
      Array.prototype.forEach.call(flechas.querySelectorAll(".carrusel-flecha"), function (b) {
        b.addEventListener("click", function () { poner(centro + parseInt(b.getAttribute("data-dir"), 10)); });
      });
    }

    // Tocar un costado lo trae al centro (sin abrir su link).
    items.forEach(function (li, i) {
      li.addEventListener("click", function (e) {
        if (li.getAttribute("data-pos") !== "0") { e.preventDefault(); poner(i); }
      });
    });

    pista.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); poner(centro - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); poner(centro + 1); }
    });

    // Deslizar con el dedo.
    var x0 = null, y0 = null;
    pista.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    pista.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) poner(centro + (dx < 0 ? 1 : -1));
    }, { passive: true });

    // El del centro se inclina siguiendo el mouse.
    if (quieto || !finoMouse) return;
    pista.addEventListener("pointermove", function (e) {
      var li = pista.querySelector('li[data-pos="0"]');
      var cel = li && li.querySelector(".diseno-celular");
      if (!cel) return;
      var r = cel.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      if (Math.abs(px) > 0.7 || Math.abs(py) > 0.6) { soltar(li); return; }
      li.classList.add("inclinando");
      li.style.setProperty("--inc-y", (px * 14).toFixed(2) + "deg");
      li.style.setProperty("--inc-x", (-py * 10).toFixed(2) + "deg");
    });
    function soltar(li) {
      li.classList.remove("inclinando");
      li.style.removeProperty("--inc-x");
      li.style.removeProperty("--inc-y");
    }
    pista.addEventListener("pointerleave", function () {
      items.forEach(soltar);
    });
  });
})();

// Movimiento: la línea de "De hoy al día de tu boda".
(function () {
  var quieto = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (quieto) return;

  // Portada: el sobre del celular se abre solo, como cuando un invitado toca el sello.
  var pantalla = document.querySelector(".celular-pantalla");
  if (pantalla) setTimeout(function () { pantalla.classList.add("abierta"); }, 2600);

  // Línea del camino: se dibuja paso a paso cuando la sección aparece.
  var camino = document.querySelector(".camino");
  if (camino && "IntersectionObserver" in window) {
    camino.classList.add("anima");
    var mirar = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) {
          camino.classList.add("visto");
          mirar.disconnect();
        }
      });
    }, { threshold: 0.35 });
    mirar.observe(camino);
  }
})();

// Vitrina del panel: cada botón muestra su captura (pestañas accesibles, con flechas del teclado).
(function () {
  var vitrina = document.querySelector("[data-vitrina]");
  if (!vitrina) return;
  var botones = Array.prototype.slice.call(vitrina.querySelectorAll('[role="tab"]'));

  function elegir(boton, enfocar) {
    botones.forEach(function (b) {
      var activo = b === boton;
      b.setAttribute("aria-selected", activo ? "true" : "false");
      b.tabIndex = activo ? 0 : -1;
      var panel = document.getElementById(b.getAttribute("aria-controls"));
      panel.hidden = !activo;
      panel.classList.toggle("entra", activo);
    });
    if (enfocar) boton.focus();
  }

  botones.forEach(function (b, i) {
    b.addEventListener("click", function () { elegir(b, false); });
    b.addEventListener("keydown", function (e) {
      var paso = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!paso) return;
      e.preventDefault();
      elegir(botones[(i + paso + botones.length) % botones.length], true);
    });
  });
})();

// Preguntas: cada respuesta se abre y se cierra deslizando (sin movimiento si la persona lo pidió).
(function () {
  if (!window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var DURACION = 280;
  Array.prototype.forEach.call(document.querySelectorAll(".preguntas details"), function (d) {
    var resumen = d.querySelector("summary");
    var anim = null;

    function mover(desde, hasta, alTerminar) {
      if (anim) anim.cancel();
      d.classList.add("moviendo");
      anim = d.animate({ height: [desde + "px", hasta + "px"] }, { duration: DURACION, easing: "cubic-bezier(.2,.7,.2,1)" });
      anim.onfinish = function () {
        anim = null;
        d.classList.remove("moviendo", "cerrando");
        if (alTerminar) alTerminar();
      };
      anim.oncancel = function () { d.classList.remove("moviendo", "cerrando"); };
    }

    resumen.addEventListener("click", function (e) {
      e.preventDefault();
      var alto = d.offsetHeight;
      if (d.open && !d.classList.contains("cerrando")) {
        d.classList.add("cerrando");
        mover(alto, resumen.offsetHeight, function () { d.open = false; });
      } else {
        d.classList.remove("cerrando");
        d.open = true;
        mover(alto, d.scrollHeight);
      }
    });
  });
})();
