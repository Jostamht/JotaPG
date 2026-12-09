# .JotaPG

Invitaciones web de boda con confirmación de asistencia en línea.

Cada pareja tiene su propio sitio de invitación. Cuando un invitado confirma, la respuesta
llega a JotaPG y se guarda en una base de datos. La pareja entra a su panel con un código
y ve solo sus respuestas.

## Cómo funciona

- **Base de datos:** ocho listas. Las tres principales son `couples` (las parejas), `guests` (los invitados de cada
  pareja) y `rsvps` (las respuestas). `seating_tables` guarda las mesas de cada boda, `families` sus familias y `memories` los mensajes del libro de recuerdos. `rsvp_attempts` y `login_attempts` cuentan los intentos equivocados (anti-spam).
  Los secretos no se guardan en la base de datos: viven solo en Cloudflare.
- **API (la recepción):** `functions/api/`. Recibe pedidos, los revisa y lee o escribe en la base de datos.
- **Lista de invitados:** vive en la base de datos, no en la página de la invitación. Cada invitado tiene su link
  personal: la invitación le pregunta a la API quién es por el código del link y la API revisa los pases al confirmar.
  Nadie puede ver la lista completa.
- **Login:** la pareja escribe su código en `/login`. Si existe, recibe una cookie firmada que dice quién es.
- **Panel:** `/dashboard` muestra todos los invitados de la pareja que entró, cada uno como
  sin responder, confirmó o no viene. Desde ahí la pareja agrega (uno o varios a la vez), edita y borra
  sus invitados.
- **Libro de recuerdos:** `/libro?i=<boda>` es una página donde los invitados dejan un mensaje para la pareja. Llegan
  desde su invitación (con su link personal: `/libro?i=<boda>&g=<código>`, ya sabemos quién es) o con el QR que la
  pareja imprime para el salón (escriben su nombre y pasan Turnstile). Solo la pareja los lee, en la pestaña
  «Recuerdos» de su panel: puede esconderlos o borrarlos, descargar la tarjeta con el QR y el libro en PDF.
  Lo traen Boutique y A medida; Clásico solo con el extra (casilla «Libro de recuerdos» al editar la boda en `/admin`).
  Se cierra solo un mes después de la fecha de la boda.
- **Administración:** `/admin` es solo para ti. Entras en `/login` con tu clave de administrador y ves todas
  las bodas: creas una nueva, entras a manejar sus invitados, copias el mensaje para la pareja, creas un
  código nuevo o la borras. No hace falta tocar la base de datos para el trabajo de todos los días.

## Qué hay aquí

```
public/                 Lo que se ve en el navegador
  index.html            Página principal
  login.html / .js      Entrada con código
  dashboard.html / .js  Panel de la pareja (también lo abre el administrador, con ?c=)
  admin.html / .js      Página del administrador: todas las bodas
  libro.html / .js/.css Libro de recuerdos: donde los invitados dejan su mensaje
  dashboard-recuerdos.js  Pestaña «Recuerdos» del panel (mensajes, tarjeta con QR, PDF)
  style.css             Colores y tipografías (las letras se declaran aquí)
  fonts/                Los archivos de las letras (Manrope, Plus Jakarta Sans y, para el libro de recuerdos, Playfair Display, DM Sans y los símbolos de ajedrez de la invitación) con su licencia
  dialog.js             Las ventanas de confirmación del panel (borrar, código nuevo)
  theme.js              El botón de modo claro y oscuro
  year.js               Pone el año en el pie de la página principal
  favicon.svg / .ico    El ícono de la pestaña del navegador (y apple-touch-icon.png, el del celular)
  xlsx.js               Arma el archivo de Excel de la lista de invitados y lee el que sube la pareja
  pdf.js                Arma el PDF de la lista de invitados (hoja carta horizontal)
  mesa.html / .js / .css   «Busca tu mesa»: la página que abre el QR de la entrada del salón
  qrcode.js             Arma los códigos QR (qrcode-generator de Kazuhiko Arase, licencia MIT)
  _headers              Reglas de seguridad que el servidor manda con cada página
functions/api/          La recepción (código que corre en Cloudflare)
  login.js              Revisa el código y da la cookie
  logout.js             Cierra la sesión
  rsvps.js              Devuelve los invitados de la pareja con su estado
  rsvp.js               Recibe la confirmación de un invitado (la usan las invitaciones)
  guest-lookup.js       Busca a un invitado por su nombre o por el código de su link personal (la usan las invitaciones)
  mesa.js               «Busca tu mesa»: el plano y la búsqueda por nombre (solo nombre y mesa)
  guests/               Agregar, editar y borrar invitados (panel de la pareja y del administrador)
  tables/ y seat.js     Crear, editar y borrar mesas, y sentar a los invitados (panel de la pareja y del administrador)
  table-layout.js       Guarda dónde está cada mesa en el plano del salón (y el escenario, la mesa de los novios, la entrada y los tamaños)
  families/ y family-members.js   Crear, renombrar y borrar familias, y meter o sacar invitados de ellas
  libro.js              Recibe los mensajes del libro de recuerdos (la usa la página /libro)
  memories/             Esconder o borrar un mensaje del libro (panel de la pareja y del administrador)
  admin/couples/        Crear, editar y borrar bodas (solo administrador)
lib/session.js          Crea y revisa la cookie de sesión (pareja o administrador)
lib/auth.js             Decide quién pide algo y de qué boda se trata
lib/invite-api.js       Lo que comparten rsvp.js y guest-lookup.js (permisos, búsqueda por nombre y por código del link)
lib/guests.js           Reglas de los invitados (nombre y apellido, pases, celular, sin repetidos)
lib/couples.js          Códigos de acceso, nombres cortos y direcciones de las bodas
lib/tables.js           Reglas de las mesas (nombre, lugares, sin repetidas, su lugar en el plano)
lib/families.js         Reglas de las familias (nombre, sin repetidas)
lib/table-finder.js     «Busca tu mesa»: la llave del QR de cada boda y la búsqueda por nombre
lib/memories.js         Reglas del libro de recuerdos (quién lo tiene, hasta cuándo, límites de mensajes)
lib/turnstile.js        Le pregunta a Cloudflare si la verificación anti-spam de una confirmación es verdadera
lib/attempts.js         Cuenta los celulares equivocados de cada invitado (bloqueo de 15 minutos)
lib/login-attempts.js   Cuenta los códigos equivocados en /login (pausa de 15 minutos)
schema.sql              Las listas de la base de datos (para empezar de cero)
migrations/             Cambios para una base de datos que ya existe
wrangler.toml           Conecta el código con la base de datos
.dev.vars.example       Ejemplo de los secretos para probar en tu computadora (se copia como .dev.vars)
```

## Puesta en marcha (una sola vez)

Los comandos se escriben en una terminal, dentro de la carpeta del proyecto.

### 1. Crear la base de datos

```
npx wrangler d1 create jotapg-db
```

Copia el `database_id` que aparece y pégalo en `wrangler.toml`, en la línea `database_id`.
Sube ese cambio a GitHub. (Ya está puesto el de la base de datos actual.)

### 2. Crear las listas

```
npx wrangler d1 execute jotapg-db --remote --file=schema.sql
```

### 3. Crear los secretos en Cloudflare

Son tres textos privados. Se guardan en **Workers y Pages**, tu proyecto, **Settings**,
**Variables and Secrets**, en el ambiente **Production**, como variables de tipo **Secret**:

- `SESSION_SECRET`: un texto largo y al azar con el que se firman las cookies (40 caracteres o más).
- `ADMIN_CODE`: tu clave de administrador (ver abajo).
- `TURNSTILE_SECRET`: la clave SECRETA del widget de Cloudflare Turnstile (la verificación anti-spam, ver más abajo).

Genera el primero con un administrador de contraseñas o con `openssl rand -hex 32`.
Cloudflare no vuelve a mostrar el valor de un secreto, así que guárdalos también en tu administrador
de contraseñas. No los subas a GitHub ni los compartas.

Los secretos solo llegan a los despliegues que se hacen **después** de guardarlos: haz un despliegue
nuevo (**Deployments**, el último, **Retry deployment**) y espera a que diga Success.

### 4. Publicar

Cloudflare publica solo cada vez que subes algo a GitHub. Si cambiaste un secreto,
haz un nuevo despliegue para que lo tome.

## Tu clave de administrador

Es el secreto `ADMIN_CODE` de Cloudflare (paso 3). Con ella entras en `/login` y llegas a `/admin`.
Reglas: mínimo 12 caracteres, solo minúsculas y números (el login pasa lo que escribes a minúsculas),
por ejemplo varias palabras sueltas unidas con guiones. Guárdala en tu administrador de contraseñas.

Para cambiarla: edita el secreto `ADMIN_CODE` en Cloudflare y haz un despliegue nuevo.
Dura 1 día de sesión; después se vuelve a escribir (30 días si marcas "Recordarme en este equipo").

`ADMIN_CODE` es obligatorio: sin él nadie puede entrar como administrador. El sitio ya no guarda
ninguna copia de las claves en la base de datos. Si tu base de datos es anterior a este cambio y todavía
tiene la lista `settings` (la creaba la migración 002), el sitio ya no la lee; se puede dejar o borrar
con `DROP TABLE IF EXISTS settings;`.

## Crear una boda nueva

1. Entra en `/login` con tu clave de administrador.
2. En **Nueva boda** escribe los nombres de la pareja y la dirección de su invitación
   (por ejemplo `https://juancarla.pages.dev`). El código de la pareja y el nombre corto se crean solos.
3. Al crearla aparecen tres líneas (`lookupUrl`, `rsvpUrl` e `inviteId`). Pégalas en el `invite.js`
   de su invitación (el resto de los pasos para armar la invitación está en el README de la plantilla,
   `Muestra-1-Invitacion`).
4. **Agregar invitados** te lleva a su lista. Ahí los agregas tú o se lo dejas a la pareja.
5. **Copiar mensaje para la pareja** te deja listo el texto con el enlace y su código para enviarlo.

La dirección de la invitación debe ser exactamente la misma que la del sitio publicado
(https, sin ruta). Si pegas un enlace con ruta o con una barra al final, se limpia solo.

## Los invitados

Los agrega la pareja (o tú) desde el panel, sin tocar la base de datos:

- **Agregar invitado:** nombre y apellido, pases (1 a 10) y celular completo (de 7 a 15 dígitos; se
  aceptan espacios, guiones y el +). El invitado lo escribe para confirmar, así que debe ser su número.
- **Agregar varios a la vez:** una línea por invitado (`Juan Pérez, 2, 71234567`). Se puede pegar directo
  desde Excel o Google Sheets. Los que tengan algún problema se quedan en el cuadro con la explicación,
  para corregirlos y volver a enviar.
- **Agregar desde Excel** (arriba de la lista, en violeta, junto a «Descargar la lista» en gris): «Descargar plantilla» baja un Excel con los títulos (nombre y apellido, invitados,
  celular, mesa, familia, tipo, niños y bebés). Al subirlo lleno se ve una vista previa: qué filas están listas,
  cuáles tienen algo que corregir (con el número de fila) y qué mesas y familias nuevas se van a crear. Solo se
  guardan las filas que están bien. También acepta la lista descargada del panel o un `.csv`.
- **Editar:** corrige el nombre, los pases o el celular. No deja bajar los pases por debajo de lo que ya
  confirmó.
- **Eliminar:** borra al invitado y, si ya había respondido, también su respuesta.
- **Mesas:** la sección «Mesas» del panel (la ven la pareja y el administrador, nunca los invitados) deja crear mesas con
  su número de lugares (o sin límite), sentar a cada invitado y moverlo de una mesa a otra, y ver quiénes no tienen mesa.
  Cada mesa muestra cuántas personas tiene contra sus lugares y avisa si está llena o se pasa. Cuentan las personas que
  confirmaron; de quien aún no responde, sus pases; quien no viene no ocupa lugar. Al sentar a alguien en una mesa que se
  pasaría, el panel pregunta antes. También se puede poner la mesa al agregar o editar un invitado, o como cuarta columna
  al agregar varios (si la mesa no existe, se crea sin límite). Las mesas no salen en `/api/guest-lookup` ni en `/api/rsvp`.
- **Plano del salón:** dentro de «Mesas» hay un plano simple, un borrador para ubicar las mesas en la recepción. Cada mesa es un círculo
  de su color, con su nombre y cuántas personas tiene; se arrastra a donde quieras (o con las flechas del teclado) y su lugar se guarda solo.
  También están el **escenario** de la música y la banda y la **mesa de los novios** (un rectángulo con los nombres de la pareja), que se mueven igual,
  y la **entrada** del salón: una franja pegada a la pared más cercana, que sigue su dirección y lleva una flecha hacia adentro; al arrastrarla cambia de pared
  (con el teclado, al llegar a una esquina pasa a la pared de al lado). No cuentan como mesas ni llevan invitados.
  Alrededor de cada mesa hay un círculo por persona: verde si confirmó, gris si no ha respondido, rojo si no viene y vacío si el lugar está libre (hay una leyenda debajo del plano y en la hoja impresa).
  Tres controles cambian el tamaño de las mesas, del escenario y de la mesa de los novios, y dos botones, «Girar el escenario» y «Girar la mesa de los novios», los paran o los acuestan (también en la hoja impresa). Tocar una mesa muestra quiénes están sentados, y «Acomodar en filas» ordena todo de nuevo.
  El botón «Imprimir o guardar PDF (carta)» arma una hoja carta horizontal solo con el plano (en colores claros aunque el sitio esté en
  modo oscuro); en el cuadro de impresión se elige la impresora o «Guardar como PDF». Lo ven solo la pareja y el administrador.
- **Busca tu mesa (Boutique y A medida):** debajo del plano está la tarjeta «QR «Busca tu mesa»» con los nombres de la pareja,
  la fecha y un código QR, en tres estilos (Blanco, Marfil y Noche). Se imprime en una hoja carta para la entrada del salón.
  El invitado lo escanea, escribe su nombre y ve su mesa, con el plano y su mesa resaltada. Solo ve su nombre y su mesa:
  nunca celulares, pases ni respuestas, y quien dijo que no viene no aparece. Cada QR lleva una llave firmada con
  `SESSION_SECRET` (no hace falta ninguna migración); si algún día se cambia ese secreto, hay que imprimir los QR de nuevo.
- **Familias:** la sección «Familias» del panel (la ven la pareja y el administrador, nunca los invitados) junta a los
  invitados de una misma familia. Es solo para organizarse: cada invitado conserva sus pases, su celular y su respuesta.
  Se puede poner la familia al agregar o editar un invitado, como quinta columna al agregar varios (si no existe, se
  crea) o desde la tarjeta de la familia, donde también se quita a alguien. La lista de invitados tiene la columna
  «Familia» y un filtro por familia. Desde la tarjeta se puede sentar a toda la familia en una mesa de una vez (si la mesa
  se pasaría, el panel pregunta), y después cada miembro se puede mover solo desde «Mesas». Borrar una familia no borra a
  nadie. Las familias no salen en `/api/guest-lookup` ni en `/api/rsvp`.
- **Descargar la lista:** el botón «Descargar la lista (Excel)» baja un archivo `.xlsx` con todos los invitados
  (nombre, celular, pases, estado, cuántas personas vienen, su familia, su mesa y su mensaje), con el encabezado en negrita, la primera
  fila fija y un filtro. Se arma en el navegador con lo que ya está en pantalla (`public/xlsx.js`), sin librerías
  de afuera y sin nada nuevo en el servidor. El celular se guarda como texto para que Excel no le cambie el formato,
  y los mensajes que escriben los invitados quedan siempre como texto: aunque empiecen con `=`, Excel no los toma
  como fórmula.
  Al lado está «Descargar la lista (PDF)»: el mismo contenido en una tabla lista para imprimir en hoja carta horizontal, con el encabezado
  repetido en cada hoja y «Página n de N» abajo (se arma en el navegador con `public/pdf.js`; los emojis no se dibujan y se quitan).

Reglas: hace falta nombre y apellido (la invitación busca por los dos). Las tildes y las mayúsculas no
importan («Juan Perez» es lo mismo que «Juan Pérez»), y por eso no puede haber dos invitados con el mismo
nombre en una boda: si dos personas se llaman igual, agrega un apellido o una inicial a una de ellas.
Para encontrarse basta con escribir el comienzo de cada palabra («Luis Quis» encuentra a «Luis Quispe»), pero
con al menos dos palabras de 3 letras o más; así nadie puede sacar nombres probando letras sueltas.

## Actualizar una base de datos que ya existe

Los cambios de la base de datos están en `migrations/`. Se corren una sola vez, en orden,
**antes** de publicar el código que los usa:

```
npx wrangler d1 execute jotapg-db --remote --file=migrations/001-invitados.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/002-administrador.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/003-celular-completo.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/004-fecha-de-la-boda.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/005-bloqueo-por-intentos.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/006-limite-de-entradas.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/007-link-personal.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/008-muestras.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/009-mesas.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/010-familias.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/011-plano.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/012-plano-escenario.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/013-tipo-de-invitado.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/014-edades.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/015-whatsapp-enviados.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/016-paquete.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/017-mesa-de-los-novios.sql
npx wrangler d1 execute jotapg-db --remote --file=migrations/018-libro-de-recuerdos.sql
```

- La `001` crea la lista de invitados y carga dos de la muestra (`muestra-3`, la boda de la invitación de ejemplo).
  Los invitados que se ven hoy en la demo (Invitado 1, 2 y 3) se agregaron después desde `/admin`.
- La `002` creaba una clave de administrador de respaldo en la lista `settings`. Ya no se usa: la clave es el secreto `ADMIN_CODE` de Cloudflare.
- La `003` cambia los últimos 4 dígitos del celular por el número completo.
- La `004` agrega la fecha de la boda, que se escribe en /admin y alimenta la cuenta regresiva del panel.
- La `005` crea la tabla del bloqueo por celulares equivocados (anti-spam).
- La `006` crea la tabla del límite de intentos al entrar (`/login`).
- La `007` agrega el modo de confirmación de cada boda (`couples.rsvp_mode`: `typed`, `link` o `both`) y un código privado por invitado (`guests.guest_code`) para su link personal. Las bodas que ya existen quedan en `typed`, como siempre, y a los invitados que ya existen se les crea su código.
- La `008` agrega el tipo de cada boda (`couples.kind`: `real` o `sample`), que separa las muestras de las bodas reales en `/admin`. Las que ya existen quedan como `real`, salvo las que se llaman `muestra…`, que pasan a `sample`.
- La `009` crea la lista de mesas (`seating_tables`) y agrega `guests.table_id`. Mientras no se corra, el sitio sigue funcionando igual y la sección «Mesas» queda escondida.
- La `010` crea la lista de familias (`families`) y agrega `guests.family_id`. Mientras no se corra, el sitio sigue funcionando igual y la sección «Familias» queda escondida.
- La `011` agrega el lugar de cada mesa en el plano del salón (`seating_tables.pos_x` y `pos_y`). Mientras no se corra, el sitio sigue funcionando igual y el plano queda escondido.
- La `012` agrega dónde están el escenario, la mesa de los novios y la entrada en el plano, y el tamaño de cada cosa (`couples.plan_extras`). Mientras no se corra, el plano funciona igual pero sin esas cosas.
- La `013` agrega el tipo de cada invitado, si es familia, pareja o soltero (`guests.household`). Es opcional. Mientras no se corra, el sitio sigue funcionando igual y el panel esconde el tipo.
- La `014` agrega, de los pases de cada invitado, cuántos son niños y cuántos bebés (`guests.children` y `guests.infants`; el resto son adultos). Es opcional. Mientras no se corra, el sitio sigue funcionando igual y el panel esconde esos campos.
- La `015` guarda en la base a quién ya se le mandó la invitación y el recordatorio por WhatsApp (`guests.invite_sent_at` y `guests.reminder_sent_at`), así se ve igual desde cualquier aparato. Mientras no se corra, eso se guarda solo en el navegador, como antes.
- La `016` agrega el paquete de cada boda (`couples.package`: `clasico`, `boutique` o `a_medida`), que se elige en `/admin`. Con Clásico la pareja ve un panel simple: su lista, el link de cada invitado y quién confirmó. Las bodas que ya existen quedan en Boutique (panel completo). Mientras no se corra, todas tienen el panel completo.
- La `017` marca la mesa de los novios (`seating_tables.is_head`). Con ella la pareja puede sentar a familia o amigos con ellos: la mesa siempre tiene sus 2 lugares y se le agregan más desde «Mesas». «Sentar automáticamente» no la usa. Mientras no se corra, la mesa de los novios del plano es solo un dibujo, como antes.
- La `018` crea el libro de recuerdos (la lista `memories`) y agrega `couples.book_extra` (el extra del libro para una boda Clásico). Mientras no se corra, el sitio sigue funcionando igual: no hay pestaña «Recuerdos» y `/libro` dice que el libro no existe.

También se pueden pegar en la consola de `jotapg-db` en Cloudflare, una por una.

## Si prefieres usar la terminal

Todo lo de arriba también se puede hacer con SQL. Por ejemplo, una pareja:

```
npx wrangler d1 execute jotapg-db --remote --command "INSERT INTO couples (invite_id, names, allowed_origin, access_code) VALUES ('prueba', 'Pareja de prueba', 'https://prueba.pages.dev', lower(hex(randomblob(8))))"
```

y sus invitados:

```
npx wrangler d1 execute jotapg-db --remote --command "INSERT INTO guests (invite_id, name, passes, phone) VALUES ('prueba', 'Juan Pérez', 2, '71234567')"
```

## Probar que todo funciona

1. Abre la invitación de prueba con el link personal de un invitado (botón «Copiar link» del panel) y confirma.
2. Abre `jotapg.pages.dev/login` y escribe el código de la pareja de prueba (o tu clave de administrador y entra a su boda).
3. En el panel, el invitado debe aparecer como confirmó (o no viene) y los números de arriba deben cambiar.
4. Agrega, edita y borra un invitado desde el panel.
5. Cuando termines, borra el invitado de prueba desde el panel.

## Cosas a tener en cuenta

- El código de acceso funciona como una contraseña: quien lo tenga ve y maneja la lista de esa pareja.
  Se envía en privado a cada pareja. Si se filtra, en `/admin` usa **Código nuevo**: el anterior deja de servir.
- Tu clave de administrador da acceso a todas las bodas: no la compartas.
- **Límite al entrar:** tras 10 códigos equivocados desde la misma conexión, el acceso desde ahí se pausa 15 minutos
  (`lib/login-attempts.js`, tabla `login_attempts`, migración 006). Mientras está pausado, ni el código correcto
  entra. Una entrada correcta borra el conteo. Para levantar la pausa de todos: `DELETE FROM login_attempts;` en la
  consola de `jotapg-db`. Si la tabla no existe todavía, no se limita nada.
- La sesión de las parejas dura 7 días; la tuya, 1 día. Con la casilla **Recordarme en este equipo** del login, 30 días para ambos (solo en ese equipo). Si cambias un código (**Código nuevo** en `/admin`, o
  `ADMIN_CODE` en Cloudflare), las sesiones que ya estaban abiertas con el código anterior se cierran al instante.
- Cada pareja solo puede tocar su propia boda, aunque alguien cambie la dirección del navegador.
- Al confirmar, la API reconoce al invitado por el código de su link y revisa que los pases estén entre 1 y los suyos
  (si no viene, no se cuentan). Si el mismo invitado vuelve a confirmar, su respuesta nueva reemplaza a la anterior.

## Protección contra spam

Dos protecciones en la confirmación de asistencia (`/api/rsvp`):

- **Turnstile (Cloudflare):** la invitación muestra una verificación casi invisible y manda su resultado al
  confirmar; JotaPG le pregunta a Cloudflare si es verdadero (`lib/turnstile.js`). La clave PÚBLICA del widget va
  en el `invite.js` de cada invitación (`turnstileSiteKey`, es la misma para todas) y la clave SECRETA es el secreto
  `TURNSTILE_SECRET` de Cloudflare. Si ese secreto no existe, no se acepta ninguna confirmación (error 503)
  hasta que se ponga: es mejor que una invitación no confirme por un rato a que quede abierta a los robots.
  El widget solo funciona en las direcciones que tenga en su lista de hostnames: **cada invitación nueva
  hay que agregarla ahí** (Cloudflare, Turnstile, el widget, Hostname Management). `/admin` te muestra la
  dirección lista para copiar al crear la boda (y en un botón de cada boda); si cambias la dirección de una
  boda, también te lo recuerda. Sin ese paso la invitación avisa que no pudo comprobar que eres una persona.
  El plan gratis permite
  10 por widget y 20 widgets.
- **Link personal:** todas las bodas confirman con el link personal de cada invitado (`…/?g=código`): no escribe
  nada y no se acepta nombre y celular. El código es privado, de 16 letras y números al azar (`guests.guest_code`,
  migración 007), así que no se puede adivinar probando. El panel lo manda con el botón de WhatsApp (paquete
  completo) o con «Copiar link». La búsqueda por nombre no devuelve nada, así nadie puede probar nombres.
- **Libro de recuerdos (`/api/libro`):** con el link personal no hace falta Turnstile (el código ya dice quién es),
  pero cada invitado deja como máximo 3 mensajes. Desde el QR del salón cualquiera puede escribir, así que pide
  Turnstile y acepta hasta 20 mensajes por hora desde una misma conexión (alto a propósito: en el salón muchos
  comparten el wifi). Cada boda guarda como máximo 1000 mensajes. Nadie ve los mensajes salvo la pareja, así que
  un mensaje feo solo le llega a ella y lo borra desde su panel. `/libro` está en `jotapg.pages.dev`, que ya está en
  la lista de hostnames del widget.
- **La muestra, mientras tanto:** una muestra guardada como `both` acepta también nombre y celular (con el bloqueo
  de 5 celulares equivocados por 15 minutos, `lib/attempts.js`, migración 005) hasta que su plantilla quite ese formulario.

## Reglas de seguridad del navegador

`public/_headers` lo lee Cloudflare Pages solo y agrega unas instrucciones a cada página: que nadie pueda
mostrar JotaPG dentro de otro sitio (`X-Frame-Options`), que el navegador no adivine tipos de archivo, que se
mande menos información al hacer clic en un enlace, y una lista de dónde puede cargar código la página
(`Content-Security-Policy`): todo viene solo de JotaPG, incluidas las tipografías (están en `public/fonts/`, no se
piden a Google). Si algún día agregas algo que venga de otro sitio (un script, una tipografía, imágenes de afuera),
la página lo va a bloquear hasta que lo agregues a esa lista. Por la misma razón las páginas no llevan scripts ni estilos escritos dentro del HTML:
van en archivos aparte (por eso existe `year.js`). Si algo se ve roto después de un cambio, abre la consola del
navegador (F12): el mensaje dice qué regla lo bloqueó. La única excepción es `/libro`: tiene su propia regla que
deja cargar Turnstile desde `challenges.cloudflare.com` (el `!` de `_headers` quita la regla general para esa página).
