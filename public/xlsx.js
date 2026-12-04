// Arma un archivo de Excel (.xlsx) de una sola hoja, sin librerías de afuera.
// Un .xlsx es un ZIP con unos cuantos archivos XML adentro; aquí se escribe ese ZIP "sin comprimir".
//
// crearXlsx({ hoja: "Invitados", anchos: [28, 16, ...], filas: [[...], ...] }) -> Blob
// leerXlsx(arrayBuffer) -> Promise<[{ fila, celdas: [texto, ...] }, ...]>: lee la primera hoja de un .xlsx
// (de Excel, Google Sheets o Numbers). "fila" es el número de fila de la hoja, para poder decir dónde hay un error.
// La primera fila es el encabezado (negrita, con color y fija al desplazarse). Un número se guarda
// como número; cualquier otra cosa, como texto (los textos nunca se leen como fórmula).

(function () {
  const codificador = new TextEncoder();

  // --- CRC32, que el formato ZIP pide para cada archivo ---
  const TABLA_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // --- ZIP sin compresión ---
  function crearZip(archivos) {
    const ahora = new Date();
    const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
    const fecha = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();

    const partes = [];
    const central = [];
    let posicion = 0;

    for (const [nombre, contenido] of archivos) {
      const nom = codificador.encode(nombre);
      const datos = codificador.encode(contenido);
      const crc = crc32(datos);

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true); // versión mínima
      local.setUint16(6, 0, true); // sin opciones especiales
      local.setUint16(8, 0, true); // método 0 = guardado sin comprimir
      local.setUint16(10, hora, true);
      local.setUint16(12, fecha, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, datos.length, true);
      local.setUint32(22, datos.length, true);
      local.setUint16(26, nom.length, true);
      local.setUint16(28, 0, true);
      partes.push(new Uint8Array(local.buffer), nom, datos);

      const ficha = new DataView(new ArrayBuffer(46));
      ficha.setUint32(0, 0x02014b50, true);
      ficha.setUint16(4, 20, true);
      ficha.setUint16(6, 20, true);
      ficha.setUint16(8, 0, true);
      ficha.setUint16(10, 0, true);
      ficha.setUint16(12, hora, true);
      ficha.setUint16(14, fecha, true);
      ficha.setUint32(16, crc, true);
      ficha.setUint32(20, datos.length, true);
      ficha.setUint32(24, datos.length, true);
      ficha.setUint16(28, nom.length, true);
      ficha.setUint32(42, posicion, true); // dónde empieza este archivo
      central.push(new Uint8Array(ficha.buffer), nom);

      posicion += 30 + nom.length + datos.length;
    }

    const tamanoCentral = central.reduce((s, p) => s + p.length, 0);
    const fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true);
    fin.setUint16(8, archivos.length, true);
    fin.setUint16(10, archivos.length, true);
    fin.setUint32(12, tamanoCentral, true);
    fin.setUint32(16, posicion, true);

    return [...partes, ...central, new Uint8Array(fin.buffer)];
  }

  // --- XML ---
  function escapar(texto) {
    return String(texto)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "") // caracteres que Excel no acepta
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function letraDeColumna(n) {
    let letra = "";
    for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) letra = String.fromCharCode(65 + ((n - 1) % 26)) + letra;
    return letra;
  }

  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const NS_PAQUETE = "http://schemas.openxmlformats.org/package/2006/relationships";

  function celda(valor, columna, fila, estilo) {
    const ref = letraDeColumna(columna) + fila;
    if (valor === null || valor === undefined || valor === "") return "";
    if (typeof valor === "number" && Number.isFinite(valor)) return `<c r="${ref}" s="${estilo}"><v>${valor}</v></c>`;
    return `<c r="${ref}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${escapar(valor)}</t></is></c>`;
  }

  function crearXlsx({ hoja, anchos, filas }) {
    const columnas = filas[0].length;
    const ultima = letraDeColumna(columnas - 1) + filas.length;

    const cuerpo = filas
      .map((fila, i) => {
        const n = i + 1;
        // estilo 1 = encabezado; estilo 2 = texto que se ajusta a la celda; 0 = normal
        const celdas = fila.map((v, c) => celda(v, c, n, i === 0 ? 1 : c === columnas - 1 ? 2 : 0)).join("");
        return `<row r="${n}">${celdas}</row>`;
      })
      .join("");

    const columnasXml = anchos
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join("");

    const hojaXml =
      XML +
      `<worksheet xmlns="${NS}">` +
      `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<cols>${columnasXml}</cols>` +
      `<sheetData>${cuerpo}</sheetData>` +
      `<autoFilter ref="A1:${ultima}"/>` +
      `</worksheet>`;

    const archivos = [
      [
        "[Content_Types].xml",
        XML +
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
          `<Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
          `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
          `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
          `</Types>`,
      ],
      [
        "_rels/.rels",
        XML +
          `<Relationships xmlns="${NS_PAQUETE}">` +
          `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>` +
          `</Relationships>`,
      ],
      [
        "xl/workbook.xml",
        XML +
          `<workbook xmlns="${NS}" xmlns:r="${NS_REL}">` +
          `<sheets><sheet name="${escapar(hoja)}" sheetId="1" r:id="rId1"/></sheets>` +
          `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${escapar(hoja)}!$A$1:$${letraDeColumna(columnas - 1)}$${filas.length}</definedName></definedNames>` +
          `</workbook>`,
      ],
      [
        "xl/_rels/workbook.xml.rels",
        XML +
          `<Relationships xmlns="${NS_PAQUETE}">` +
          `<Relationship Id="rId1" Type="${NS_REL}/worksheet" Target="worksheets/sheet1.xml"/>` +
          `<Relationship Id="rId2" Type="${NS_REL}/styles" Target="styles.xml"/>` +
          `</Relationships>`,
      ],
      [
        "xl/styles.xml",
        XML +
          `<styleSheet xmlns="${NS}">` +
          `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
          `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
          `<fill><patternFill patternType="solid"><fgColor rgb="FFEDE9FE"/><bgColor indexed="64"/></patternFill></fill></fills>` +
          `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
          `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
          `<cellXfs count="3">` +
          `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
          `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
          `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>` +
          `</cellXfs>` +
          `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
          `</styleSheet>`,
      ],
      ["xl/worksheets/sheet1.xml", hojaXml],
    ];

    return new Blob(crearZip(archivos), {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }


  // --- Leer un .xlsx -------------------------------------------------------

  // Abre el ZIP: devuelve un Map nombre -> función que entrega el texto del archivo.
  function abrirZip(buffer) {
    const vista = new DataView(buffer);
    let fin = -1;
    for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) {
      if (vista.getUint32(i, true) === 0x06054b50) {
        fin = i;
        break;
      }
    }
    if (fin < 0) throw new Error("no_zip");
    const total = vista.getUint16(fin + 10, true);
    let p = vista.getUint32(fin + 16, true);
    const decodificador = new TextDecoder();
    const archivos = new Map();
    for (let n = 0; n < total; n++) {
      if (vista.getUint32(p, true) !== 0x02014b50) throw new Error("no_zip");
      const metodo = vista.getUint16(p + 10, true);
      const tamano = vista.getUint32(p + 20, true);
      const largoNombre = vista.getUint16(p + 28, true);
      const largoExtra = vista.getUint16(p + 30, true);
      const largoComentario = vista.getUint16(p + 32, true);
      const local = vista.getUint32(p + 42, true);
      const nombre = decodificador.decode(new Uint8Array(buffer, p + 46, largoNombre));
      archivos.set(nombre, async () => {
        const inicio = local + 30 + vista.getUint16(local + 26, true) + vista.getUint16(local + 28, true);
        const datos = new Uint8Array(buffer, inicio, tamano);
        if (metodo === 0) return decodificador.decode(datos);
        if (metodo !== 8) throw new Error("zip_method");
        const flujo = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return await new Response(flujo).text();
      });
      p += 46 + largoNombre + largoExtra + largoComentario;
    }
    return archivos;
  }

  function xml(texto) {
    return new DOMParser().parseFromString(texto, "application/xml");
  }
  function todos(nodo, etiqueta) {
    return Array.from(nodo.getElementsByTagNameNS("*", etiqueta));
  }
  // El texto de un <si> o un <is>, juntando sus partes con formato y sin la guía de pronunciación (<rPh>).
  function textoDe(nodo) {
    return todos(nodo, "t")
      .filter((t) => t.parentNode.localName !== "rPh")
      .map((t) => t.textContent)
      .join("");
  }
  function numeroDeColumna(ref) {
    const letras = (ref.match(/^[A-Z]+/i) || [""])[0].toUpperCase();
    let n = 0;
    for (const l of letras) n = n * 26 + (l.charCodeAt(0) - 64);
    return n - 1;
  }
  // 59171234567 puede venir como "5.9171234567E+10" y 2 como "2.0000000000000004": se deja el número limpio.
  function numeroComoTexto(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return v;
    if (Math.abs(n - Math.round(n)) < 1e-9 && Math.abs(n) < 1e15) return String(Math.round(n));
    return String(n);
  }

  async function leerXlsx(buffer) {
    const zip = abrirZip(buffer);
    const leer = async (nombre) => (zip.has(nombre) ? await zip.get(nombre)() : null);

    // La primera hoja según el libro (no siempre es sheet1.xml).
    let rutaHoja = "xl/worksheets/sheet1.xml";
    const libro = await leer("xl/workbook.xml");
    const relaciones = await leer("xl/_rels/workbook.xml.rels");
    if (libro && relaciones) {
      const primera = todos(xml(libro), "sheet")[0];
      const id = primera && (primera.getAttribute("r:id") || primera.getAttributeNS(NS_REL, "id"));
      const rel = todos(xml(relaciones), "Relationship").find((r) => r.getAttribute("Id") === id);
      if (rel) {
        const destino = rel.getAttribute("Target");
        rutaHoja = destino.startsWith("/") ? destino.slice(1) : "xl/" + destino.replace(/^\.\//, "");
      }
    }
    const hojaXml = await leer(rutaHoja);
    if (!hojaXml) throw new Error("no_sheet");

    const compartidosXml = await leer("xl/sharedStrings.xml");
    const compartidos = compartidosXml ? todos(xml(compartidosXml), "si").map(textoDe) : [];

    const filas = [];
    todos(xml(hojaXml), "row").forEach((row, i) => {
      const celdas = [];
      todos(row, "c").forEach((c, j) => {
        const ref = c.getAttribute("r");
        const col = ref ? numeroDeColumna(ref) : j;
        const tipo = c.getAttribute("t");
        const v = todos(c, "v")[0];
        let valor = "";
        if (tipo === "inlineStr") valor = todos(c, "is")[0] ? textoDe(todos(c, "is")[0]) : "";
        else if (!v) valor = "";
        else if (tipo === "s") valor = compartidos[Number(v.textContent)] ?? "";
        else if (tipo === "b") valor = v.textContent === "1" ? "VERDADERO" : "FALSO";
        else if (tipo === "str" || tipo === "e") valor = v.textContent;
        else valor = numeroComoTexto(v.textContent);
        celdas[col] = String(valor).trim();
      });
      for (let k = 0; k < celdas.length; k++) if (celdas[k] === undefined) celdas[k] = "";
      filas.push({ fila: Number(row.getAttribute("r")) || i + 1, celdas });
    });
    return filas;
  }

  window.crearXlsx = crearXlsx;
  window.leerXlsx = leerXlsx;
})();
