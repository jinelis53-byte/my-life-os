# My Life OS — versión PWA (Vercel + Supabase)

Esta carpeta es **tu propia copia independiente** de My Life OS. No depende de Claude para abrirse ni para guardar datos.

- **Vercel** aloja la app (gratis para uso personal).
- **Supabase** guarda tus datos en la nube y controla el inicio de sesión (gratis).
- **Anthropic API** (opcional) hace funcionar el asistente de IA; se paga por uso, normalmente centavos al mes.

Lo que ya está hecho en estos archivos: icono con la J, pantalla de inicio crema y marrón, instalación en Android/iPad/Windows/Mac, pantalla completa tipo app, accesos directos, inicio de sesión, base de datos privada con sincronización automática, funcionamiento sin internet, recordatorios y asistente.

> **Importante, con honestidad:** yo no pude desplegarlo ni probarlo contra tu Supabase y tu Vercel reales. Probé la lógica de inicio de sesión, sincronización entre dos dispositivos, trabajo sin internet y fusión de cambios con un Supabase simulado. Los pasos de abajo son los que van a comprobarlo de verdad; si algo falla, dime en qué paso y qué mensaje ves.

---

## Qué necesitas (todo gratis salvo el asistente)

1. Una cuenta de **GitHub** (github.com)
2. Una cuenta de **Vercel** (vercel.com) — entra con tu cuenta de GitHub
3. Una cuenta de **Supabase** (supabase.com)
4. Opcional: una cuenta de **Anthropic Console** (console.anthropic.com) para el asistente

Tiempo estimado: 30 a 40 minutos la primera vez.

---

## Paso 1 — Crear el repositorio privado en GitHub

1. En GitHub: **New repository** → nombre `my-life-os` → marca **Private** → **Create repository**.
2. Descomprime este .zip en tu computadora.
3. En la página del repositorio vacío pulsa **uploading an existing file**.
4. Arrastra **todo el contenido de la carpeta** (las carpetas `public`, `api`, `supabase` y los archivos `vercel.json`, `package.json`, `README.md`, `.env.example`, `.gitignore`). Si tu navegador no sube las carpetas con sus subcarpetas, hazlo en dos o tres tandas, manteniendo la estructura.
5. Pulsa **Commit changes**.

## Paso 2 — Crear tu base de datos en Supabase

1. En Supabase: **New project** → nombre `my-life-os` → elige una **contraseña de base de datos larga** (guárdala en tu gestor de contraseñas) → región cercana (por ejemplo *East US*) → **Create**.
2. Espera 1 o 2 minutos a que termine.
3. Menú **SQL Editor** → **New query** → abre el archivo `supabase/schema.sql`, copia todo, pégalo y pulsa **Run**. Debe decir *Success*.
   Esto crea tus tablas y la regla de seguridad que hace que **solo tu usuario pueda leer o escribir tus filas**.

## Paso 3 — Crear tu usuario y cerrar el registro

1. Supabase → **Authentication** → **Users** → **Add user** → **Create new user**.
   - Email: el tuyo. Password: una **larga y única de al menos 12 caracteres** (usa el generador de tu gestor de contraseñas).
   - Marca **Auto Confirm User**. **Create user**.
2. Supabase → **Authentication** → **Sign In / Providers** (o *Providers → Email*) → **desactiva "Allow new users to sign up"**. Así nadie más puede crear una cuenta, aunque encuentre la dirección de tu app.
3. Supabase → **Project Settings** → **API**. Copia dos cosas:
   - **Project URL** (algo como `https://abcd1234.supabase.co`)
   - **anon public key** (una clave larga). Esta clave **sí es pública por diseño**; tus datos los protege el inicio de sesión y la regla de seguridad, no esta clave.
   - **No uses ni copies** la `service_role key` en este paso.

## Paso 4 — Poner tus claves en la app

1. En GitHub abre `public/config.js` → icono del lápiz (**Edit**).
2. Reemplaza `YOUR-PROJECT-ID.supabase.co` y `YOUR-ANON-PUBLIC-KEY` con tus dos valores, entre comillas simples. Deja `VAPID_PUBLIC_KEY` vacío por ahora.
3. **Commit changes**.

## Paso 5 — Publicar en Vercel

1. Vercel → **Add New… → Project** → importa `my-life-os`.
2. Framework Preset: **Other**. No pongas comando de build. Deja todo lo demás igual (`vercel.json` ya indica la carpeta `public`).
3. **Deploy**. Al terminar te da una dirección tipo `https://my-life-os-xxxx.vercel.app`.
4. Opcional: **Settings → Domains** para cambiarla por una más corta o conectar un dominio propio. **Esa dirección es permanente.**
5. Vuelve a Supabase → **Authentication → URL Configuration**: pon esa dirección en **Site URL** y añádela también en **Redirect URLs**. (Sirve para que el enlace de "olvidé mi contraseña" funcione.)

Ábrela en el navegador: debes ver la pantalla de inicio de sesión con tu J. Entra con el email y la contraseña del paso 3.

## Paso 6 — Traer tus datos actuales (haz esto UNA sola vez)

1. En tu app actual dentro de Claude: **Settings → Export JSON** (o *Back up now*). Guarda el archivo.
2. En la app nueva, en **un solo dispositivo**: **Settings → Data & privacy → Import JSON** → elige el archivo → confirma.
3. Espera unos segundos. En **Settings → Account & sync** debe decir *All changes saved to the cloud*.
4. No importes el mismo archivo desde otros dispositivos: ellos recibirán los datos solos al iniciar sesión.

> Regla de seguridad de la sincronización: un dispositivo nuevo que nunca ha sincronizado **no sobrescribe** la nube. Por eso el primer respaldo se importa mientras la nube está vacía.

## Paso 7 — Instalarla en cada dispositivo

Abre tu dirección, inicia sesión una vez y luego instala:

| Dispositivo | Cómo instalar |
|---|---|
| **Android** (Chrome) | Menú ⋮ → **Instalar app** (o *Añadir a pantalla de inicio*). |
| **iPad / iPhone** (Safari) | Botón Compartir → **Añadir a pantalla de inicio**. Debe hacerse desde **Safari**. |
| **Windows** (Chrome o Edge) | Icono de instalar en la barra de direcciones, o menú → *Apps → Instalar*. |
| **macOS** (Chrome o Edge) | Igual que Windows. En Safari: *Archivo → Añadir al Dock*. |

Se abre sola en tu **dashboard de hoy**, sin barras del navegador. Mantén pulsado el icono en Android o haz clic derecho en el de escritorio para ver los **accesos directos** (Today, Planner, Nutrition, Weight).

*Pantalla completa total:* la app abre como ventana propia (modo "standalone"). Si en Android quieres que también esconda la barra de estado, en `public/manifest.webmanifest` cambia `"display": "standalone"` por `"display": "fullscreen"` y `"display_override": ["standalone"]` por `["fullscreen", "standalone"]`. iPad e iPhone no permiten ocultar su barra de estado.

## Paso 8 — Cómo funciona la sincronización, el trabajo sin internet y tus datos

- **Cada cambio se guarda solo**, medio segundo después de hacerlo, en el dispositivo y en la nube.
- **Sin internet**: la app abre y se puede usar. Tus cambios quedan en el dispositivo y se suben solos al volver la conexión (o con **Settings → Account & sync → Sync now**).
- **Entre dispositivos**: cada dispositivo revisa la nube al abrir la app, al volver a ella y cada 45 segundos. No te interrumpe mientras tienes una ventana o un campo abierto.
- **Si editas en dos dispositivos a la vez**: la fusión es **por sección** (tareas, hábitos, finanzas, cada año de peso o de comidas, etc.). Lo que cambiaste en un dispositivo no pisa lo que cambiaste en otra sección en otro dispositivo. Si **la misma sección** cambió en ambos, gana el último que sube. Evita editar lo mismo sin internet en dos dispositivos.
- **Cerrar sesión** borra la copia local de ese dispositivo (tus datos siguen en la nube). Si hay cambios sin subir, la app te avisa antes.
- **Respaldos**: *Settings → Back up now* descarga un JSON. Hazlo al menos una vez al mes; el dashboard te lo recuerda.
- **Supabase gratis pausa el proyecto tras 7 días sin uso.** No se pierden datos; se reactiva con un clic en su panel. Usarla a diario lo evita. El plan gratis no incluye copias de seguridad automáticas, por eso el respaldo mensual importa.

## Paso 9 — Mantenerla privada y segura

- **Inicio de sesión obligatorio** y **registro de usuarios desactivado** (paso 3): solo existe tu cuenta.
- **Seguridad a nivel de fila en la base de datos**: aunque alguien tuviera tu URL y tu clave pública, la base solo devuelve filas del usuario autenticado dueño.
- La página tiene `noindex` y `robots.txt`: los buscadores no la listan.
- Lo que **sí** es visible para quien conozca la URL: el código de la app (pantalla de inicio de sesión y el programa), pero **no tus datos**. El código trae como valores de ejemplo tu nombre y las fechas del NCLEX y del trabajo; si prefieres que no estén, pídeme una versión sin ellos.
- **Bloqueo con PIN** dentro de la app (*Settings → App lock*): oculta la app en ese dispositivo al abrirla. No es cifrado.
- Usa una contraseña única, larga, guardada en tu gestor. Activa la verificación en dos pasos en GitHub, Vercel y Supabase (estas cuentas controlan tu app).
- Nunca pongas la `service_role key` ni tu clave de Anthropic en `config.js` ni en GitHub. Esas van **solo** en las variables de entorno de Vercel.
- Planes de Vercel: la protección con contraseña del sitio completo es de pago; no hace falta porque tus datos ya exigen inicio de sesión.

### Inicio de sesión y automatizaciones del sistema

- Los campos de correo y contraseña son estándar, así que **iCloud Keychain, Google Password Manager, 1Password, Bitwarden** y el desbloqueo con huella o Face ID de tu dispositivo los rellenan automáticamente.
- La sesión se mantiene abierta en cada dispositivo, así que normalmente no vuelves a escribir la contraseña.
- **Passkeys y verificación en dos pasos propia de la app no están incluidas**: este tipo de inicio de sesión con Supabase usa correo y contraseña. Se puede ampliar más adelante.
- Para abrirla al iniciar sesión en tu computadora: en Edge (*edge://apps*) y en Chrome recientes hay una opción *"Iniciar la app al iniciar sesión"*; si no la ves, pon el acceso directo de la app en la carpeta de Inicio de Windows o en *Ajustes → General → Ítems de inicio* de macOS. En iPad puedes crear una Automatización en la app Atajos que abra la app a una hora fija; iOS no permite abrirla "al desbloquear".

## Paso 10 — Asistente de IA (opcional)

1. En console.anthropic.com crea una **API key** y pon un límite de gasto mensual.
2. Vercel → tu proyecto → **Settings → Environment Variables**. Agrega:
   - `SUPABASE_URL` = tu Project URL
   - `SUPABASE_ANON_KEY` = tu anon key
   - `OWNER_EMAIL` = tu email (solo esa cuenta puede usar el asistente)
   - `ANTHROPIC_API_KEY` = tu clave
3. **Deployments → ⋯ → Redeploy** para que las variables entren en vigor.

Si no haces este paso, todo funciona menos el asistente; también puedes poner `ASSISTANT: false` en `config.js`. La app envía al asistente solo las categorías de datos que permitas en *Settings → Assistant privacy*, y el asistente solo propone cambios que tú confirmas.

## Paso 11 — Notificaciones y recordatorios

Hay tres niveles, de más simple a más completo:

1. **Con la app abierta** (sin configurar nada del servidor): *Settings → Install & reminders → Turn on reminders*. Acepta el permiso. Te avisa de los eventos con hora unos minutos antes, mientras la app esté abierta o en segundo plano.
2. **Aviso con la app cerrada (push)**: requiere el servidor opcional de abajo.
3. **iPhone y iPad**: las notificaciones solo funcionan si la app está **instalada en la pantalla de inicio** y el sistema es iOS/iPadOS 16.4 o más reciente.

### Activar push con la app cerrada

1. Genera tus claves: abre cualquier página web, pulsa F12 → pestaña **Console**, pega esto y presiona Enter:

```js
(async()=>{const k=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),j=await crypto.subtle.exportKey('jwk',k.privateKey),u8=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0)),pub=new Uint8Array(65);pub[0]=4;pub.set(u8(j.x),1);pub.set(u8(j.y),33);console.log('VAPID_PUBLIC_KEY='+btoa(String.fromCharCode(...pub)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''));console.log('VAPID_PRIVATE_KEY='+j.d)})()
```

2. Pon `VAPID_PUBLIC_KEY` también en `public/config.js` (dentro de las comillas) y haz commit.
3. En Vercel → Environment Variables agrega:
   - `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` (los que generaste)
   - `VAPID_SUBJECT` = `mailto:tu-email`
   - `SUPABASE_SERVICE_ROLE_KEY` = en Supabase → Project Settings → API → **service_role** (secreta: solo aquí)
   - `CRON_SECRET` = una cadena larga inventada por ti
4. Redeploy.
5. En cada dispositivo: *Settings → Install & reminders → Turn on reminders*.
6. **Programación**: el archivo `vercel.json` ya incluye un aviso diario a las **7:00 AM de Puerto Rico** (resumen del día) que funciona en el plan gratis de Vercel. Para avisos de **eventos con hora**, hay que llamar a tu servidor cada 5 minutos. Con un servicio gratis como **cron-job.org**: crea un trabajo cada 5 minutos con la URL `https://TU-APP.vercel.app/api/reminders` y el encabezado `Authorization: Bearer TU_CRON_SECRET`.

Los recordatorios usan la zona horaria de tu dispositivo al activarlos (Puerto Rico no cambia de hora; en Michigan se ajusta al volver a pulsar *Turn on reminders* desde allá).

## Actualizar la app más adelante

Cuando tengamos una versión nueva de la app, te daré un nuevo `public/index.html`. Reemplaza ese archivo en GitHub (**Add file → Upload files**); Vercel publica solo. Tus datos no se tocan, y la próxima vez que abras la app se actualiza sola.

## Si algo falla

| Síntoma | Qué revisar |
|---|---|
| Dice "not connected to its database" | Pasos 3 y 4: `config.js` aún tiene los valores de ejemplo. |
| "Email or password is incorrect" | Usuario creado en Supabase con *Auto Confirm User*; contraseña correcta. |
| Entra pero no guarda en la nube | Ejecutaste `schema.sql` completo (paso 2); *Settings → Account & sync* muestra el estado. |
| El asistente dice que no está disponible | Paso 10 y *Redeploy*. |
| No llegan notificaciones | Permiso del navegador, app instalada (iPad/iPhone) y el paso 11. |
| Vi la versión vieja | Cierra la app por completo y vuélvela a abrir; si persiste, desinstala y reinstala. |

## Contenido de la carpeta

```
public/             la app (index.html), service worker, manifiesto, iconos, pantallas de inicio
public/config.js    TUS dos claves públicas de Supabase (paso 4)
api/assistant.js    asistente de IA (clave guardada en el servidor)
api/reminders.js    recordatorios push (opcional)
supabase/schema.sql tablas + reglas de seguridad (paso 2)
vercel.json         configuración, encabezados de seguridad, aviso diario
```
