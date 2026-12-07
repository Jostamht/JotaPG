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
