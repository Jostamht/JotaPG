// Arma un archivo PDF (una tabla que se parte en hojas) en el navegador, sin librerías; no se manda nada al servidor.
// Igual que xlsx.js arma el .xlsx a mano: aquí se escribe el PDF a mano (letra Helvetica, hoja carta horizontal).
//   window.crearPdf({ titulo, lineas: [texto, ...], columnas: [{ texto, peso, centro }], filas, pie, colorTitulo, fondoEncabezado }) -> Blob
// "peso" es el ancho relativo de cada columna. El encabezado de la tabla se repite en cada hoja y abajo va "Página 1 de N".
// Una fila es [celda, ...] o { celdas: [...], fondo, linea }; una celda es un texto o { v, fondo, color, negrita }.
// Los colores van como "RRGGBB" (fondo de la fila o la celda, color de las letras, color de la línea de abajo).
(function () {
  const ANCHO = 792; // carta horizontal, en puntos (1 pulgada = 72)
  const ALTO = 612;
  const MARGEN = 36;
  const TAM = 9; // letra de la tabla
  const INTERLINEA = 11.5;
  const RELLENO_X = 4;
  const RELLENO_Y = 4;
  const MAX_LINEAS = 30; // una celda no pasa de esto (un mensaje larguísimo se corta con "…")

  // Letras fuera de ASCII/Latin-1 que sí existen en la codificación WinAnsi del PDF (comillas, guiones largos, €, …).
  const WIN = { 8364: 128, 8218: 130, 402: 131, 8222: 132, 8230: 133, 8224: 134, 8225: 135, 710: 136, 8240: 137, 352: 138, 8249: 139, 338: 140, 381: 142, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8211: 150, 8212: 151, 732: 152, 8482: 153, 353: 154, 8250: 155, 339: 156, 382: 158, 376: 159 };

  function codigoWin(c) {
    const n = c.codePointAt(0);
    if ((n >= 32 && n < 127) || (n >= 160 && n <= 255)) return n;
    return WIN[n] || null;
  }

  // Deja solo letras que la hoja sabe dibujar (los emojis y símbolos raros se quitan); conserva los saltos de línea.
  function limpiar(texto) {
    let salida = "";
    for (const c of String(texto === null || texto === undefined ? "" : texto).replace(/\r/g, "").replace(/\t/g, " ")) {
      if (c === "\n" || codigoWin(c) !== null) salida += c;
    }
    return salida;
  }

  let lienzo = null;
  function ancho(texto, tam, negrita) {
    if (lienzo === null) {
      const c = document.createElement("canvas");
      lienzo = c.getContext ? c.getContext("2d") : false;
    }
    if (!lienzo) return texto.length * tam * 0.56;
    lienzo.font = (negrita ? "bold " : "") + "100px Arial, Helvetica, sans-serif";
    return ((lienzo.measureText(texto).width * tam) / 100) * 1.02; // 2 % de margen
  }

  function hex(texto) {
    let h = "";
    for (const c of texto) h += codigoWin(c).toString(16).padStart(2, "0");
    return "<" + h + ">";
  }

  // Parte un texto en renglones que quepan en "max" puntos; una palabra más larga que la celda se corta.
  function partir(texto, max, tam, negrita) {
    const renglones = [];
    for (const parrafo of limpiar(texto).split("\n")) {
      let actual = "";
      for (let palabra of parrafo.split(/ +/).filter(Boolean)) {
        while (ancho(palabra, tam, negrita) > max) {
          if (actual) {
            renglones.push(actual);
            actual = "";
          }
          const letras = Array.from(palabra);
          let n = 1;
          while (n < letras.length && ancho(letras.slice(0, n + 1).join(""), tam, negrita) <= max) n++;
          renglones.push(letras.slice(0, n).join(""));
          palabra = letras.slice(n).join("");
        }
        if (!palabra) continue;
        const prueba = actual ? actual + " " + palabra : palabra;
        if (ancho(prueba, tam, negrita) <= max) actual = prueba;
        else {
          renglones.push(actual);
          actual = palabra;
        }
      }
      renglones.push(actual);
    }
    if (renglones.length > MAX_LINEAS) {
      renglones.length = MAX_LINEAS;
      renglones[MAX_LINEAS - 1] = renglones[MAX_LINEAS - 1].replace(/.{0,2}$/, "") + "…";
    }
    return renglones;
  }

  const n2 = (n) => n.toFixed(2);

  // "RRGGBB" -> "r g b" (de 0 a 1), como lo pide el PDF.
  const rgb = (h) => [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");

  // color: "RRGGBB", o true para gris, o nada para negro.
  function texto(x, y, tam, negrita, contenido, color) {
    const tinta = typeof color === "string" ? rgb(color) + " rg" : color ? "0.42 g" : "0 g";
    return `BT ${tinta} /${negrita ? "F2" : "F1"} ${tam} Tf ${n2(x)} ${n2(y)} Td ${hex(contenido)} Tj ET\n`;
  }

  const rectangulo = (x, y, w, h, color) => `${rgb(color)} rg ${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re f\n`;

  window.crearPdf = function crearPdf({ titulo, lineas = [], columnas, filas, pie = "", colorTitulo, fondoEncabezado }) {
    const util = ANCHO - 2 * MARGEN;
    const total = columnas.reduce((suma, c) => suma + c.peso, 0);
    const cols = columnas.map((c) => ({ ...c, ancho: (util * c.peso) / total }));
    const paginas = [];
    let hoja = null;
    let y = 0;

    function dibujarEncabezado() {
      const celdas = cols.map((c) => partir(c.texto, c.ancho - 2 * RELLENO_X, TAM, true));
      const alto = Math.max(...celdas.map((r) => r.length)) * INTERLINEA + 2 * RELLENO_Y;
      hoja.push(rectangulo(MARGEN, y - alto, util, alto, fondoEncabezado || "EBEBEB"));
      let x = MARGEN;
      cols.forEach((c, i) => {
        celdas[i].forEach((r, k) => {
          const izquierda = c.centro ? x + (c.ancho - ancho(r, TAM, true)) / 2 : x + RELLENO_X;
          hoja.push(texto(izquierda, y - RELLENO_Y - TAM - k * INTERLINEA, TAM, true, r, fondoEncabezado ? "FFFFFF" : undefined));
        });
        x += c.ancho;
      });
      hoja.push(`0.55 G 0.8 w ${n2(MARGEN)} ${n2(y - alto)} m ${n2(MARGEN + util)} ${n2(y - alto)} l S\n`);
      y -= alto;
    }

    function nuevaHoja(primera) {
      hoja = [];
      paginas.push(hoja);
      y = ALTO - MARGEN;
      if (primera) {
        hoja.push(texto(MARGEN, y - 16, 16, true, titulo, colorTitulo));
        y -= 24;
        for (const linea of lineas) {
          hoja.push(texto(MARGEN, y - 10, 10, false, linea, true));
          y -= 14;
        }
        y -= 8;
      }
      dibujarEncabezado();
    }

    nuevaHoja(true);
    for (const fila of filas) {
      const { celdas: valores, fondo, linea } = Array.isArray(fila) ? { celdas: fila } : fila;
      const celdasConEstilo = cols.map((_, i) => {
        const v = valores[i];
        return v !== null && typeof v === "object" ? v : { v };
      });
      const celdas = cols.map((c, i) => partir(celdasConEstilo[i].v, c.ancho - 2 * RELLENO_X, TAM, celdasConEstilo[i].negrita));
      const alto = Math.max(...celdas.map((r) => r.length)) * INTERLINEA + 2 * RELLENO_Y;
      if (y - alto < MARGEN + 6) nuevaHoja(false);
      if (fondo) hoja.push(rectangulo(MARGEN, y - alto, util, alto, fondo));
      let x = MARGEN;
      cols.forEach((c, i) => {
        const e = celdasConEstilo[i];
        if (e.fondo) hoja.push(rectangulo(x, y - alto, c.ancho, alto, e.fondo));
        celdas[i].forEach((r, k) => {
          const izquierda = c.centro ? x + (c.ancho - ancho(r, TAM, e.negrita)) / 2 : x + RELLENO_X;
          hoja.push(texto(izquierda, y - RELLENO_Y - TAM - k * INTERLINEA, TAM, e.negrita, r, e.color));
        });
        x += c.ancho;
      });
      hoja.push(`${linea ? rgb(linea) + " RG 1 w" : "0.85 G 0.5 w"} ${n2(MARGEN)} ${n2(y - alto)} m ${n2(MARGEN + util)} ${n2(y - alto)} l S\n`);
      y -= alto;
    }

    // Pie de cada hoja: el pie a la izquierda y "Página n de N" a la derecha.
    paginas.forEach((contenido, i) => {
      const numero = `Página ${i + 1} de ${paginas.length}`;
      contenido.push(texto(MARGEN, 20, 8, false, pie, true));
      contenido.push(texto(ANCHO - MARGEN - ancho(limpiar(numero), 8, false), 20, 8, false, numero, true));
    });

    // Objetos del PDF: 1 catálogo, 2 páginas, 3 y 4 letras, 5 datos del archivo, luego (hoja, contenido) por cada página.
    const objetos = [];
    objetos[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objetos[2] = `<< /Type /Pages /Kids [${paginas.map((_, i) => `${6 + 2 * i} 0 R`).join(" ")}] /Count ${paginas.length} >>`;
    objetos[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objetos[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    let tituloUtf16 = "FEFF";
    for (const c of limpiar(titulo).replace(/\n/g, " ")) tituloUtf16 += c.charCodeAt(0).toString(16).padStart(4, "0");
    objetos[5] = `<< /Title <${tituloUtf16}> /Producer (JotaPG) >>`;
    paginas.forEach((contenido, i) => {
      const flujo = contenido.join("");
      objetos[6 + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + 2 * i} 0 R >>`;
      objetos[7 + 2 * i] = `<< /Length ${flujo.length} >>\nstream\n${flujo}endstream`;
    });

    // Todo es ASCII (las letras van en hexadecimal), así que cada carácter es un byte y los desplazamientos son exactos.
    let archivo = "%PDF-1.4\n";
    const desplazamientos = [];
    for (let i = 1; i < objetos.length; i++) {
      desplazamientos[i] = archivo.length;
      archivo += `${i} 0 obj\n${objetos[i]}\nendobj\n`;
    }
    const inicioTabla = archivo.length;
    archivo += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < objetos.length; i++) archivo += String(desplazamientos[i]).padStart(10, "0") + " 00000 n \n";
    archivo += `trailer\n<< /Size ${objetos.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${inicioTabla}\n%%EOF\n`;
    return new Blob([archivo], { type: "application/pdf" });
  };
})();
