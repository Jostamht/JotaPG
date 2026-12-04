# JotaPG: mapa del repo

Sitio y API en Cloudflare Pages: `public/` (páginas), `functions/api/` (API), `lib/` (ayudas), base D1. Sin build ni bundler.

## Qué hace cada archivo
- Páginas: `index.html` (inicio), `login.html` + `login.js`, `admin.html` + `admin.js` (bodas; `tarjeta()` arma cada tarjeta), `dashboard.html` (panel de la pareja).
- Panel (scripts normales con ámbito global compartido, cargados en este orden desde `dashboard.html`): `dashboard-base.js` (estado, `pedir`, `mensajeDe`, `celda`, `boton`), `-whatsapp` (un solo botón por invitado: «WhatsApp» → si no respondió «Recordar» → «✓ Recordado»; si ya respondió «✓ Enviado»; lo ya enviado se guarda en el navegador; `botonRecordatorio()` queda y devuelve null), `-lista` (`dibujarTabla`), `-excel`, `-pdf` (lista en PDF, usa `pdf.js`), `-resumen` (cuenta regresiva, tarjetas con gráfica, `cargar()`), `-ideas` (ideas para la boda según la mezcla de invitados, debajo de WhatsApp; `dibujarIdeas()` la llama `cargar()`), `-invitados` (agregar, varios, editar, eliminar), `-importar` (agregar desde Excel, arriba de la lista junto a «Descargar la lista» en `.list-tools`, botones violeta `.btn-import`: plantilla, subir, vista previa con `dry_run` de `POST /api/guests` y guardar las filas buenas; lee con `leerXlsx` de `xlsx.js`), `-familias`, `-mesas`, `-plano` (plano del salón: mesas, escenario, novios y entrada arrastrables; pista de baile; al tocar algo, menú chico con tamaño, giro y forma de mesa, esquina para estirar y pellizco con dos dedos; sillas de colores; impresión en carta), `-pestanas` (pestañas Invitados, Familias y Mesas; recuerda la última pestaña; `actualizarPestanas()` se llama al terminar `cargar()`), y al final `dashboard.js` (arranque). El panel usa todo el ancho: desde 1280 px las pestañas van en una columna a la izquierda (`.sidebar`; el mismo ancho está en `PESTANAS_A_UN_LADO` de `-pestanas`), más angosto son una barra fija arriba. Arriba al centro los nombres y la cuenta regresiva (`.top-row`), luego cuatro tarjetas con gráfica circular (`.stats`: Invitaciones, Vienen de N invitados, Personas por edad, Invitados por tipo; `dibujarAnillo()`). En computadora, WhatsApp e Ideas van a la izquierda (`.side-col`) y Agregar invitado a la derecha; en el celular Agregar va primero. La lista tiene filtro por respuesta (`filtroEstado`), buscador y un «Ordenar por» recordado en el navegador (`ordenar()` y `llenarFiltrosDeLista()` en `-lista`); no hay filtros por familia, mesa ni tipo (él los quitó). Arriba de la lista, `.list-bar` en dos filas con todo a 40 px (`--alto-control`); los botones de cada invitado van en `.acciones` con dos grupos (enviar | editar) de 32 px, uno encima del otro hasta 1600 px. En Agregar invitado, «+ Nueva mesa…» y «+ Nueva familia…» mandan el nombre escrito y el servidor la crea (`-invitados`). En Mesas el plano va debajo de la lista, a todo el ancho (`#mesas-cols`). En pantalla se dice «invitados», no «pases» (en el código sigue `passes`).
- Comunes: `theme.js`, `dialog.js` (`confirmar`, `avisar`), `xlsx.js` (`crearXlsx` y `leerXlsx`), `pdf.js`, `year.js`, `style.css`, `fonts/`, `_headers`.
- API: `login.js`, `logout.js`, `rsvps.js` (datos del panel), `guests/`, `tables/`, `families/`, `seat.js`, `table-layout.js` (posición de las mesas en el plano), `family-members.js`, `admin/couples/`; `rsvp.js` y `guest-lookup.js` los llaman las invitaciones.
- `lib/`: `session.js` (cookie, `ADMIN_CODE`), `auth.js` (`resolveInvite`, `requireAdmin`, mismo origen), `guests.js` (reglas, búsqueda por nombre y celular), `tables.js`, `families.js`, `couples.js`, `attempts.js` (celulares equivocados), `login-attempts.js`, `invite-api.js` (CORS), `turnstile.js`.
- `migrations/NNN-*.sql` se pegan en la consola de D1; `schema.sql` es el estado completo actual.

## Dónde están las reglas
- Invitados (nombres, pases, celular): `lib/guests.js`. Sesiones: `lib/session.js`. Modos de confirmación: `rsvp.js` e `invite-api.js`.
- Secretos (`SESSION_SECRET`, `ADMIN_CODE`, `TURNSTILE_SECRET`) solo en Cloudflare; en local van en `.dev.vars` (copia de `.dev.vars.example`). Detalle en `README.md`.

## Cómo probar en local
- No hay suite en el repo; los archivos de prueba van fuera de él.
- Servidor Node pequeño: sirve `public/` con las cabeceras de `_headers` (así el CSP falla igual que en producción) y manda `/api/*` a los handlers reales de `functions/api/` sobre `node:sqlite` en memoria cargado con `schema.sql` (con un shim de D1: `prepare`, `bind`, `first`, `all`, `run`, `batch`).
- Navegador: Playwright en `/opt/npm-tools/node_modules/playwright` (cargar con `createRequire`). Entrar con `POST /api/login`; la URL del handler debe usar el host real, si no el origen no coincide y da 403.
- El buscador del panel solo aparece con 8 o más invitados. Una migración se prueba sobre una base vieja con datos.
- Nunca `pkill -f wrangler` desde la terminal de la herramienta.

## Cosas que cuestan tiempo
1. CSP (`_headers`): solo scripts, estilos, fuentes e imágenes del mismo origen. Nada de `<script>` en línea, `style=` ni `<style>`, tampoco en HTML armado desde JS (`el.style.x = …` sí). Un recurso de afuera necesita su host en `_headers`.
2. Colores solo con variables CSS de `style.css` (claro en `:root`, oscuro en `:root[data-theme="dark"]`).
3. Tabla de invitados en el celular: el diseño de tarjeta usa `data-label` y `nth-child(1)` / `nth-child(4)` (Invitado primero, Estado cuarto); Tipo, Familia y Mesa van después de Personas. No reusar clases genéricas (`.bar` es el encabezado, `.actions` es de la tabla de invitados). En `/admin`, "Eliminar" va último en el HTML de la tarjeta.
4. Migraciones: el código tiene que funcionar antes de correrlas (los helpers devuelven `null`, el panel esconde la sección, guardar responde 500 `<x>_migration_needed` sin guardar a medias). Cada migración se entrega con una consulta de verificación de solo lectura.
5. La rejilla de Familias reusa `.tables-grid`: en selectores y pruebas usar `#tables-grid` (Mesas) y `#families-grid` (Familias).
6. Los scripts del panel comparten ámbito global y el orden en `dashboard.html` importa: un archivo nuevo necesita su `<script>`, y los nombres de funciones e ids no se cambian.

## Git
Autor y committer: `Jostamht <Jostamht@users.noreply.github.com>`, sin atribución a Claude. Después de un push, revisar en Cloudflare → Deployments que sea el commit nuevo.
