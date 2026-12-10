// Panel: QR «Busca tu mesa» (pestaña Mesas, debajo del plano). La tarjeta con el QR se imprime en una hoja carta
// para la entrada del salón; el QR abre /mesa de esta boda (mesa.js), donde cada invitado busca su nombre y ve su mesa.
// La dirección la manda el servidor (table_finder_path en /api/rsvps; null en el Clásico). El QR lo arma qrcode.js.
// El estilo elegido (Blanco, Marfil o Noche) se recuerda en este navegador.

const QR_ESTILOS = ["blanco", "marfil", "noche"];
const QR_CLAVE_ESTILO = "jp-qr-estilo";
let qrEnlace = "";
let qrFecha = "";
let qrFechaCorta = ""; // "20 · 03 · 2027", como en la invitación (la usa la tarjeta de Inicio)

function qrEstilo() {
  try {
    const e = localStorage.getItem(QR_CLAVE_ESTILO);
    return QR_ESTILOS.includes(e) ? e : "blanco";
  } catch {
    return "blanco";
  }
}

// El QR como dibujo SVG (un solo camino con un cuadrado por punto), con el margen blanco que piden los lectores.
function qrSvg(texto) {
  const qr = qrcode(0, "M");
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  const margen = 4;
  let d = "";
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (qr.isDark(f, c)) d += `M${c + margen} ${f + margen}h1v1h-1z`;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${n + margen * 2} ${n + margen * 2}`);
  svg.setAttribute("class", "qr-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Código QR para buscar tu mesa");
  const fondo = document.createElementNS(ns, "rect");
  fondo.setAttribute("width", "100%");
  fondo.setAttribute("height", "100%");
  fondo.setAttribute("class", "qr-fondo");
  const puntos = document.createElementNS(ns, "path");
  puntos.setAttribute("d", d);
  puntos.setAttribute("class", "qr-puntos");
  svg.append(fondo, puntos);
  return svg;
}

function qrFechaBonita(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto || "");
  if (!m) return "";
  const fecha = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return fecha.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
}

// La tarjeta: los nombres de la pareja, la fecha, el QR y cómo usarlo.
function qrTarjeta() {
  const tarjeta = document.createElement("div");
  tarjeta.className = "qr-tarjeta qr-" + qrEstilo();
  const ante = document.createElement("p");
  ante.className = "qr-ante";
  ante.textContent = "Bienvenidos a la boda de";
  const nombres = document.createElement("p");
  nombres.className = "qr-nombres";
  nombres.textContent = nombresPareja;
  const fecha = document.createElement("p");
  fecha.className = "qr-fecha";
  fecha.textContent = qrFecha;
  fecha.hidden = !qrFecha;
  const titulo = document.createElement("p");
  titulo.className = "qr-titulo";
  titulo.textContent = "Busca tu mesa";
  const codigo = document.createElement("div");
  codigo.className = "qr-codigo";
  codigo.appendChild(qrSvg(qrEnlace));
  const texto = document.createElement("p");
  texto.className = "qr-texto";
  texto.textContent = "Escanea el código con la cámara de tu celular y escribe tu nombre.";
  tarjeta.append(ante, nombres, fecha, titulo, codigo, texto);
  return tarjeta;
}

function dibujarQrMesa(ruta, fechaBoda) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaBoda || "");
  qrFechaCorta = m ? `${m[3]} · ${m[2]} · ${m[1]}` : "";
  const caja = document.getElementById("qr-box");
  caja.hidden = !(ruta && mesasListas && mesas.length > 0);
  if (caja.hidden) return;
  qrEnlace = window.location.origin + ruta;
  qrFecha = qrFechaBonita(fechaBoda);
  document.getElementById("qr-open").href = qrEnlace;
  for (const b of document.querySelectorAll(".qr-estilos .chip")) b.setAttribute("aria-checked", String(b.dataset.estilo === qrEstilo()));
  document.getElementById("qr-preview").replaceChildren(qrTarjeta());
}

for (const b of document.querySelectorAll(".qr-estilos .chip")) {
  b.addEventListener("click", () => {
    try {
      localStorage.setItem(QR_CLAVE_ESTILO, b.dataset.estilo);
    } catch {}
    for (const otro of document.querySelectorAll(".qr-estilos .chip")) otro.setAttribute("aria-checked", String(otro === b));
    document.getElementById("qr-preview").replaceChildren(qrTarjeta());
  });
}

document.getElementById("qr-copy").addEventListener("click", async () => {
  const aviso = document.getElementById("qr-feedback");
  try {
    await navigator.clipboard.writeText(qrEnlace);
    aviso.className = "feedback ok";
    aviso.textContent = "Link copiado.";
  } catch {
    aviso.className = "feedback";
    aviso.textContent = qrEnlace;
  }
});

// Imprimir: una hoja carta parada con la tarjeta al centro (el resto de la página se esconde con style.css).
function terminarImpresionQr() {
  for (const hoja of document.querySelectorAll(".qr-print")) hoja.remove();
  document.documentElement.classList.remove("imprimir-qr");
}

document.getElementById("qr-print").addEventListener("click", () => {
  terminarImpresionQr();
  const hoja = document.createElement("section");
  hoja.className = "qr-print";
  hoja.appendChild(qrTarjeta());
  document.body.appendChild(hoja);
  document.documentElement.classList.add("imprimir-qr");
  window.addEventListener("afterprint", terminarImpresionQr, { once: true });
  window.print();
});
