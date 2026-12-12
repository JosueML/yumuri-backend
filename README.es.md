# Yumuri Backend

[English](README.md)

Backend del sistema de campamento para gestionar comidas, habitaciones y reservas. Esta API está construida con NestJS, TypeScript, TypeORM y soporte dual para SQLite en desarrollo y PostgreSQL en producción.

## Descripción del proyecto

El sistema permite:

- Administrar el menú del campamento por tipo y número de item.
- Gestionar habitaciones y disponibilidad.
- Registrar reservas de grupos con validación de participantes y fechas.
- Exponer documentación Swagger en entorno local.
- Apoyar desarrollo local con SQLite y despliegue con PostgreSQL.

## Stack tecnológico

- Node.js + NestJS
- TypeScript
- TypeORM
- SQLite (desarrollo)
- PostgreSQL (producción)
- Swagger / OpenAPI
- Jest para pruebas
- pnpm como gestor de paquetes

## Requisitos

- Node.js 22
- pnpm
- Docker (si quieres levantar PostgreSQL localmente)

## Instalación

```bash
pnpm install
cp .env.example .env
```

## Configuración de entorno

La aplicación usa variables de entorno para distinguir el entorno y la base de datos.

Ejemplo de `.env`:

```env
NODE_ENV=development
DB_TYPE=sqlite
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=campamento
DB_FILE=./data/dev.sqlite
DB_SSL=false
JWT_SECRET=un-secreto-largo-y-aleatorio
ADMIN_EMAIL=admin@campamento.local
ADMIN_PASSWORD=una-clave-segura
```

Reglas:

- `NODE_ENV=development`: usa SQLite
- `NODE_ENV=production`: usa PostgreSQL
- `DB_FILE`: ruta local del archivo SQLite
- `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`: configuración de PostgreSQL
- `DATABASE_URL`: alternativa a las anteriores con una sola URL (`postgresql://usuario:clave@host:5432/base`); si está definida tiene prioridad sobre ellas. Ver «Despliegue con una URL de conexión»
- `DB_SSL`: `true` para conectar a PostgreSQL por SSL (también con `DATABASE_URL`)
- `JWT_SECRET`: obligatorio; la app no arranca sin él
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (mín. 8 caracteres), `ADMIN_NOMBRE`: crean el primer admin al arrancar si no hay usuarios
- `TRUST_PROXY`: solo detrás de un proxy inverso (normalmente `1`), para que el límite de peticiones use la IP real
- `CORS_ORIGINS`: orígenes permitidos separados por comas. Sin definir: cualquiera en desarrollo, ninguno en producción
- `SWAGGER_ENABLED`: `/docs` activo por defecto en desarrollo y desactivado en producción
- `DB_SYNCHRONIZE`: ajuste automático del esquema; por defecto `true` en desarrollo y `false` en producción
- `DB_MIGRATIONS_RUN`: aplicar las migraciones pendientes al arrancar (solo PostgreSQL); por defecto activo cuando `DB_SYNCHRONIZE` está desactivado. No pueden estar activos los dos a la vez

### Configuración general del campamento

Se lee y valida al arrancar en `ConfiguracionCampamentoService` (`src/config/`). Las variables de entorno tienen prioridad sobre `src/config/config.yaml`, que queda como valor por defecto. Si un valor no es válido, la app **no arranca** y el error explica qué valores se aceptan.

| Variable | Por defecto | Qué hace |
|---|---|---|
| `CAMPAMENTO_NOMBRE` | `campamento.nombre` de `config.yaml` | Nombre del campamento (se muestra en `GET /publico/configuracion`) |
| `CAMPAMENTO_DIRECCION` | `campamento.direccion` | Dirección de contacto |
| `CAMPAMENTO_TELEFONO` | `campamento.telefono` | Teléfono de contacto |
| `CAMPAMENTO_EMAIL` | `campamento.email` | Correo de contacto |
| `RESERVAS_COINCIDENCIAS` | `permitir` | Qué hacer si una solicitud o un cambio de fechas coincide con otras reservas (ver abajo) |
| `SOLICITUD_PUBLICA_HABILITADA` | `true` | Permite enviar solicitudes sin sesión (`POST /publico/solicitudes`); si es `false`, responde 403 |
| `DISPONIBILIDAD_PUBLICA` | `true` | Permite consultar disponibilidad y calendario sin sesión; si es `false`, responden 403 |
| `PRECIOS_PUBLICOS` | `true` | Muestra precios en el catálogo público y costos estimados en la respuesta de la solicitud |
| `CAPTCHA_PROVEEDOR` | vacío (sin CAPTCHA) | CAPTCHA de la solicitud pública: `turnstile`, `recaptcha` o `hcaptcha`. Ver `src/publico/captcha/README.md` |
| `CAPTCHA_SECRETO` | — | Clave secreta del proveedor. Obligatoria si hay proveedor; solo se usa en el servidor y nunca se devuelve |
| `CAPTCHA_CLAVE_PUBLICA` | — | Clave pública del widget (site key). Obligatoria si hay proveedor; se devuelve en `GET /publico/configuracion` |
| `CAPTCHA_PUNTUACION_MINIMA` | `0.5` | Solo reCAPTCHA v3: puntuación mínima (0 a 1) para aceptar la solicitud |
| `PUBLICO_SOLICITUDES_LIMITE` | `5` | Solicitudes públicas por IP dentro de la ventana |
| `PUBLICO_SOLICITUDES_VENTANA_MINUTOS` | `60` | Ventana del límite anterior, en minutos |
| `PUBLICO_CONSULTAS_LIMITE` | `60` | Consultas públicas (`GET /publico/...`) por IP y por endpoint dentro de la ventana |
| `PUBLICO_CONSULTAS_VENTANA_MINUTOS` | `1` | Ventana del límite anterior, en minutos |
| `FINALIZAR_RESERVAS_AUTOMATICO` | `true` | Finaliza solas las reservas aprobadas cuya estancia terminó (ver «Finalización automática»); `false` la desactiva |

Modos de `RESERVAS_COINCIDENCIAS` (se aplican igual a reservas del personal, solicitudes públicas y cambios de fechas):

- `permitir`: se aceptan solicitudes aunque coincidan con otras (comportamiento histórico).
- `bloquear_aprobadas`: se rechaza con `409` si las fechas coinciden con una reserva aprobada o finalizada (`A`/`F`).
- `bloquear_todas`: se rechaza con `409` si coinciden con cualquier reserva pendiente, aprobada o finalizada (`P`/`A`/`F`).

En todos los modos sigue activa la regla de que solo una reserva aprobada o finalizada ocupa cada fecha.

### Finalización automática

Al arrancar y después cada hora, las reservas aprobadas (`A`) cuya estancia terminó pasan a finalizadas (`F`)
con la misma lógica que `POST /reservaciones/:id/finalizar`. Las fechas son el intervalo `[fechaInicio, fechaFin)`,
así que una estancia **termina cuando hoy ≥ `fechaFin`** (el día de salida ya cuenta como terminada; «hoy» sale de
`TZ`). No se tocan las pendientes, rechazadas, canceladas, finalizadas ni eliminadas, ni las aprobadas en curso o
futuras.

- Cada cambio queda en `historial_cambio` sin usuario (`actorId` y `actorEmail` vacíos, como la carga de datos de
  demostración) y con el motivo `Finalización automática`, que la distingue de la manual (`Reserva: finalizar`).
  No genera registro en `auditoria`, que solo guarda peticiones HTTP; el resumen de cada ejecución va al log.
- Es segura con varias instancias o ejecuciones solapadas: cada reserva se finaliza en su propia transacción
  comprobando de nuevo el estado (en PostgreSQL con la fila bloqueada), así que nunca se finaliza dos veces; si una
  falla, se registra en el log y se sigue con las demás (se reintenta en la siguiente ejecución).
- `FINALIZAR_RESERVAS_AUTOMATICO=false` la desactiva y las reservas se finalizan solo a mano. El intervalo es
  `INTERVALO_FINALIZACION_MS` en `src/reservaciones/finalizacion-automatica.service.ts`.

### Correo (SMTP)

El correo está **desactivado** mientras `SMTP_HOST` esté vacía: al arrancar se avisa en el log y no se envía nada.
Con `SMTP_HOST` definida, si falta un valor obligatorio o no es válido la app **no arranca** y el error dice qué
variable revisar. La contraseña nunca se escribe en el log.

| Variable | Por defecto | Qué hace |
|---|---|---|
| `SMTP_HOST` | vacía (sin correo) | Servidor SMTP |
| `SMTP_PORT` | `587` | Puerto SMTP |
| `SMTP_SECURE` | `true` con el puerto 465; si no, `false` | `true` = TLS directo (465); `false` = STARTTLS si el servidor lo ofrece (587) |
| `SMTP_USER`, `SMTP_PASSWORD` | vacías | Credenciales. Las dos o ninguna (servidor sin autenticación) |
| `EMAIL_REMITENTE` | obligatoria con `SMTP_HOST` | Dirección «De», p. ej. `Campamento Yumuri <reservas@ejemplo.com>` |
| `EMAIL_AVISOS_PERSONAL` | vacía | Direcciones del personal, separadas por comas, que reciben las nuevas solicitudes públicas |

Qué se envía (en español, texto y HTML sencillo, firmado con el nombre y contacto del campamento de las variables
`CAMPAMENTO_*`; `CAMPAMENTO_EMAIL` se usa como dirección de respuesta):

- A la iglesia, solo si la reserva tiene `emailContacto`: solicitud pública recibida, aprobada, rechazada (con el
  motivo) y cancelada (con el motivo). También se avisa a las pendientes que se rechazan al aprobar otra. Las
  reservas que crea el personal no reciben el correo de «recibida».
- Al personal (`EMAIL_AVISOS_PERSONAL`): cada nueva solicitud pública.

El envío se hace después de guardar, en segundo plano: un error solo queda en el log y nunca hace fallar ni
retrasa la operación.

Ejemplo con Gmail: activa la verificación en dos pasos y crea una
[contraseña de aplicación](https://myaccount.google.com/apppasswords); úsala como `SMTP_PASSWORD`, no tu contraseña
normal.

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=reservas.campamento@gmail.com
SMTP_PASSWORD=tu-contraseña-de-aplicación
EMAIL_REMITENTE="Campamento Yumuri <reservas.campamento@gmail.com>"
EMAIL_AVISOS_PERSONAL=recepcion@ejemplo.com,pastor@ejemplo.com
```

Con otros proveedores es igual: Outlook/Microsoft 365 usa `smtp.office365.com` en el puerto 587; servicios como
Brevo, Mailgun o SendGrid dan un host, puerto, usuario y clave para las mismas variables.

## Autenticación y permisos

Todas las rutas, salvo `/`, `GET /health`, `POST /auth/login` y las de `/publico`, requieren el header `Authorization: Bearer <token>`.
El token se obtiene en `POST /auth/login` y caduca a las 8 horas. En Swagger usa el botón **Authorize**.

| Acción | admin | staff | viewer |
|---|:-:|:-:|:-:|
| Consultar comidas, habitaciones y reservaciones | ✅ | ✅ | ✅ |
| Crear y editar reservaciones; aprobar, rechazar, cancelar y finalizar | ✅ | ✅ | ❌ |
| Ver el historial de una reserva y las reservas afectadas por un precio | ✅ | ✅ | ❌ |
| Eliminar reservaciones | ✅ | ❌ | ❌ |
| Crear, editar y eliminar comidas y habitaciones | ✅ | ❌ | ❌ |
| Ver la auditoría y el historial general (`/historial`) | ✅ | ❌ | ❌ |
| Gestionar usuarios (`/usuarios`) | ✅ | ❌ | ❌ |
| Ver su perfil y cambiar su contraseña (`/auth/me`) | ✅ | ✅ | ✅ |

Protecciones: nadie puede eliminarse a sí mismo y siempre debe quedar al menos un admin.

Para cambiar permisos usa `@Roles(...)` en el controlador. Una ruta nueva sin `@Roles()` queda solo para admin.

Límites de peticiones por IP: 100 por minuto en general, 5 intentos de login por minuto y los de `/publico` (por defecto 5 solicitudes por hora y 60 consultas por minuto, configurables). Al superarlos responde `429`.

### Endpoints públicos (sin sesión)

Para que las iglesias soliciten el campamento desde la web sin cuenta. Nunca devuelven nombres de iglesias, contactos ni ids de otras reservas: solo días.

- **Límite por IP** en solicitudes y consultas (variables `PUBLICO_*`).
- **Campo trampa** `sitioWeb`: el formulario lo oculta y debe llegar vacío. Si llega relleno se responde como un éxito pero no se guarda nada, y se registra en el log.
- **CAPTCHA opcional**: Cloudflare Turnstile, Google reCAPTCHA (v2 y v3, con puntuación mínima) o hCaptcha, elegido con `CAPTCHA_PROVEEDOR`. El servidor verifica `captchaToken` con el proveedor (timeout de 5 s; cualquier fallo rechaza la solicitud con 400). Cómo activarlo: `src/publico/captcha/README.md`.
- **Auditoría**: la reserva creada queda en el historial con el motivo «Solicitud pública» y la IP de origen (columna `ip` de `historial_cambio`). Detrás de un proxy define `TRUST_PROXY` para que la IP sea la real.

## Ejecutar la aplicación

### Desarrollo local

```bash
pnpm run start:dev
```

### Producción

```bash
pnpm run build
pnpm run start:prod
```

### Ruta de salud

`GET /health` es pública y no cuenta para el límite de peticiones. Ejecuta `SELECT 1` contra la base de datos:
responde `200 {"status":"ok","db":"ok"}` si contesta y `503 {"status":"error","db":"error"}` si no.
La usan el `HEALTHCHECK` de Docker y los balanceadores.

### Swagger

La documentación Swagger queda disponible en:

```text
http://localhost:3000/docs
```

## Despliegue con Docker

El `Dockerfile` es multi-etapa (`node:22-alpine`, pnpm vía corepack): compila con `pnpm run build` y la imagen final
solo lleva las dependencias de producción, `dist/` y `config.yaml`. Corre como usuario `node` (no root), con
`NODE_ENV=production`, expone el puerto 3000 y trae un `HEALTHCHECK` contra `/health`.

```bash
docker build -t yumuri-backend .
```

`docker-compose.prod.yml` es un ejemplo con la API y PostgreSQL 16 (volumen persistente, base de datos sin puerto
publicado al exterior; la API espera a que Postgres esté sano). Las migraciones se aplican solas al arrancar.
Crea un `.env` junto al compose (parte de `.env.example`) y levanta todo:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Variables que necesita el compose (si falta una obligatoria, `docker compose` se detiene con un mensaje):

| Variable | Obligatoria | Descripción |
|---|:-:|---|
| `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` | ✅ | Credenciales de PostgreSQL (se usan para crear la base y para conectar la API) |
| `JWT_SECRET` | ✅ | Cadena larga y aleatoria para firmar los tokens |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | ✅ | Crean el primer administrador |
| `CORS_ORIGINS` | ✅ | Orígenes del frontend, separados por comas |
| `TZ` | | Zona horaria del servidor (por defecto `America/Havana`) |
| `API_PORT` | | Puerto del host donde se publica la API (por defecto 3000) |
| `ADMIN_NOMBRE`, `TRUST_PROXY`, `SWAGGER_ENABLED` | | Ver «Configuración de entorno» |

> **`TZ` debe ser la zona horaria del campamento.** La API decide qué es «hoy» con la hora del servidor; con otra zona,
> las reservas «de hoy» cambiarían de día a una hora equivocada.

Con la imagen sola (sin compose) pasa las mismas variables con `-e` y apunta `DB_HOST` a tu PostgreSQL
(o usa `DATABASE_URL`, ver la sección siguiente).

## Despliegue con una URL de conexión (Dokploy y similares)

Si la plataforma ya te da la base PostgreSQL, basta con **una sola variable**, `DATABASE_URL`, en lugar de
`DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` y `DB_NAME`:

```env
NODE_ENV=production
DATABASE_URL=postgresql://usuario:clave@host:5432/base
JWT_SECRET=un-secreto-largo-y-aleatorio
ADMIN_EMAIL=admin@campamento.local
ADMIN_PASSWORD=una-clave-segura
CORS_ORIGINS=https://app.campamento.com
```

- Con `NODE_ENV=production` y sin `DB_TYPE` se usa PostgreSQL; también vale `DB_TYPE=postgres` explícito.
- `DATABASE_URL` tiene prioridad: si está definida, las `DB_HOST`/`DB_PORT`/`DB_USERNAME`/`DB_PASSWORD`/`DB_NAME`
  se ignoran (no se mezclan con la URL). Sin `DATABASE_URL` todo funciona como antes.
- Debe empezar por `postgres://` o `postgresql://`. Si no es válida, la app no arranca y explica el motivo
  en el log, sin mostrar la URL (contiene la contraseña).
- Si la contraseña tiene caracteres especiales (`@`, `:`, `/`, `#`…), deben ir codificados en la URL
  (`@` → `%40`, por ejemplo). Las URL que genera Dokploy ya vienen bien formadas.
- Para SSL añade `DB_SSL=true` (cifra la conexión sin verificar el certificado, igual que con las `DB_*`).
  La URL interna de Dokploy no necesita SSL. Evita poner `?sslmode=...` en la URL: el driver `pg` lo aplicaría
  por su cuenta y puede contradecir `DB_SSL`.
- Los comandos de migración (`pnpm migration:*`) también leen `DATABASE_URL`.

**En Dokploy:** abre la base PostgreSQL del proyecto, copia la **«Internal Connection URL»** y pégala como valor de
`DATABASE_URL` en las variables de entorno (*Environment*) de la aplicación. La URL interna usa la red de Docker
de Dokploy, así que la base no necesita puerto expuesto. Las migraciones se aplican solas al arrancar;
comprueba que todo va bien con `GET /health` (`"db":"ok"`).

## Datos de demostración

Para probar la API (o el frontend) en un entorno vacío hay un conjunto de datos de ejemplo:

- **8 habitaciones** (cabañas, albergues, dormitorio y habitaciones pequeñas), con y sin aire acondicionado y
  precios por noche de 20 a 60 USD.
- **Menú** de desayunos (`D`), almuerzos (`M`) y cenas (`C`) con precios por persona.
- **Usuarios de ejemplo**, uno por rol distinto de admin: `recepcion@campamento.local` (`staff`) y
  `consulta@campamento.local` (`viewer`). Su contraseña es la de `DATOS_DEMO_PASSWORD`; si no está definida
  (o no tiene entre 8 y 72 caracteres) no se crean y se avisa en el log. Nunca hay contraseñas fijas en el código.
- **21 reservas** de iglesias de la zona, repartidas unos seis meses antes y después de hoy, todas con
  habitaciones, plan de comidas e historial. Las fechas se calculan cada vez respecto al día de la carga
  (en la zona horaria del servidor, `TZ`):
  - en el pasado, 5 ya **finalizadas** (`F`), una rechazada y una cancelada después de aprobarse;
  - una **aprobada en curso** (empezó ayer y termina pasado mañana);
  - **aprobadas futuras**; con la primera se cruzan dos **pendientes** que también se cruzan entre sí
    (para probar la aprobación con conflictos), y otras pendientes sin conflicto;
  - **rechazadas** (una al aprobar otra reserva) y **canceladas** (una pendiente y una aprobada), todas con
    `motivoEstado`.
- **Un cambio de precio**: la «Cabaña Los Mangos» sube de 35 a 40 USD; las reservas pendientes que la usan
  toman el precio nuevo y las aprobadas mantienen el anterior (se ve en su historial de precios).

Todo se crea con los mismos servicios que usa la API, así que respeta las validaciones (incluida la
restricción de una sola reserva aprobada o finalizada por fecha, que en PostgreSQL es además una restricción de
exclusión) y deja historial. Las reservas pasadas se crean y se deciden «el día de su entrada» para pasar las
mismas reglas que habrían tenido entonces, y las que terminaron quedan ya en `F` (no dependen de ninguna
finalización automática).

`DATOS_DEMO_PASSWORD` solo hace falta para los usuarios de ejemplo: sin ella se cargan igualmente las
habitaciones, el menú y las reservas, y el log avisa de que no se crearon los usuarios.

**Solo se carga si la base no tiene ninguna habitación, comida ni reserva** (contando las eliminadas). Si ya
hay datos no hace nada y lo dice en el log, así que es seguro repetirlo.

### Al arrancar (sin terminal, p. ej. en Dokploy)

Añade en las variables de entorno de la aplicación y vuelve a desplegar:

```env
DATOS_DEMO=true
DATOS_DEMO_PASSWORD=una-clave-de-prueba
```

En el log verás `Datos de demostración cargados: ...` (o `no cargados: la base ya tiene datos`). Si la carga
falla, la API arranca igualmente y el error queda en el log. Por defecto `DATOS_DEMO` es `false`, también en
producción: solo se activa con la variable explícita. Cuando ya no la necesites puedes quitarla.

Con `RESERVAS_COINCIDENCIAS=bloquear_aprobadas` se carga todo igual. Con `bloquear_todas` las solicitudes que
se cruzan no se pueden crear: se omiten (avisando en el log) y se carga el resto.

### Desde la línea de comandos

```bash
pnpm datos:demo
```

Usa la misma configuración que la app (`.env`, `DATABASE_URL` o `DB_*`) y prepara el esquema igual que al arrancar
(migraciones o synchronize). En el contenedor de producción (solo con el build, la imagen no trae pnpm):
`node dist/datos-demo/cli` (o `pnpm datos:demo:prod` donde haya pnpm).

## Base de datos

### SQLite (desarrollo)

Se usa por defecto en local para velocidad y simplicidad. El archivo se crea solo al arrancar la aplicación en desarrollo, en la ruta indicada por `DB_FILE` (por defecto):

```text
./data/dev.sqlite
```

Este archivo no forma parte del repositorio (está en `.gitignore`), así que no hace falta versionarlo ni descargarlo: basta con arrancar la app.

### PostgreSQL (producción)

Para levantar PostgreSQL con Docker:

```bash
docker compose up -d
```

Esto crea la base de datos `campamento` con usuario `postgres` y contraseña `postgres`.

### Migraciones

En producción el esquema se gestiona con migraciones de TypeORM (`src/migrations/`), no con `synchronize`.
Al arrancar con `NODE_ENV=production` y `DB_TYPE=postgres`, la app aplica sola las migraciones pendientes,
así que una base de datos nueva queda lista sin pasos manuales. Las migraciones son SQL de PostgreSQL:
en desarrollo con SQLite se sigue usando `synchronize`.

Los comandos usan la conexión `DATABASE_URL` o, si no está, las `DB_*` del `.env` (las variables del entorno tienen prioridad):

| Comando | Qué hace |
|---|---|
| `pnpm migration:generate src/migrations/NombreDelCambio` | Genera una migración comparando las entidades con la base de datos |
| `pnpm migration:create src/migrations/NombreDelCambio` | Crea una migración vacía para escribirla a mano |
| `pnpm migration:run` | Aplica las migraciones pendientes |
| `pnpm migration:revert` | Deshace la última migración aplicada |
| `pnpm migration:show` | Lista las migraciones y cuáles están aplicadas |
| `pnpm migration:run:prod` | Igual que `migration:run`, pero con el código compilado de `dist/` (tras `pnpm run build`) |

Flujo al cambiar una entidad:

1. Modifica la entidad en `src/**/entities`.
2. Con un Postgres que tenga aplicadas todas las migraciones anteriores, ejecuta
   `pnpm migration:generate src/migrations/NombreDelCambio`.
3. Revisa el SQL generado y haz commit junto con el cambio de la entidad.

Si una base de datos de producción se creó antes con `synchronize`, ya tiene las tablas:
marca la migración inicial como aplicada en vez de ejecutarla (o recrea la base de datos).

## Estructura principal

```text
src/
  auth/           login, JWT y roles
  usuarios/       gestión de usuarios
  comidas/        menú
  habitaciones/   habitaciones
  reservaciones/  reservas, estados y decisiones de precio
  publico/        endpoints públicos para las iglesias
  historial/      historial de cambios (antes y después)
  auditoria/      auditoría de peticiones
  config/         configuración del campamento (config.yaml + entorno)
  correo/         avisos por correo (SMTP)
  database/       conexión de TypeORM
  migrations/     migraciones de PostgreSQL
  datos-demo/     datos de demostración
  health/         ruta /health
```

### Módulos principales

- `comidas`: menú del campamento
- `habitaciones`: gestión de habitaciones
- `reservaciones`: reservas del campamento
- `datos-demo`: datos de demostración (`DATOS_DEMO=true` o `pnpm datos:demo`)

## Validaciones de negocio

### Comidas
- `tipoMenu` debe ser `D`, `M` o `C`; `numeroItem` lo asigna el sistema y nunca se reutiliza
- `nombre` obligatorio; `precioActual` no negativo, máximo 2 decimales (se guarda como `decimal(10,2)`)
- la base de datos impide duplicar `tipoMenu + numeroItem`
- no se puede eliminar ni cambiar de tipo una comida que está en reservas abiertas: se desactiva con `activo: false`

### Habitaciones
- `nombre` obligatorio; `capacidadMax` entero mayor que 0; `precioActual` no negativo, máximo 2 decimales
- no se puede eliminar una habitación que está en reservas abiertas: se desactiva con `activo: false`

### Reservaciones
- `nombreIglesia`, `nombreContacto` y `telefonoContacto` obligatorios; `cantPersonas` mínimo 80
- `fechaFin` posterior a `fechaInicio`; no se reservan fechas pasadas; fechas como intervalo `[inicio, fin)`
- **una sola reserva por fecha:** varias iglesias pueden solicitar (`P`) fechas que se cruzan, pero solo una reserva aprobada o finalizada (`A`/`F`) puede ocupar cada fecha. En PostgreSQL lo garantiza además una restricción de exclusión de la base de datos, aunque dos aprobaciones lleguen a la vez
- al aprobar se indican qué solicitudes pendientes que se cruzan se rechazan; las demás quedan pendientes y bloqueadas hasta que la aprobada se cancele
- el estado cambia solo con `aprobar`, `rechazar`, `cancelar` y `finalizar` (no con `PATCH`): `P→A|R|C`, `A→C|F`; `R`, `C` y `F` son finales
- las aprobadas pasan solas a `F` cuando hoy ≥ `fechaFin` (ver «Finalización automática»; se desactiva con `FINALIZAR_RESERVAS_AUTOMATICO=false`)
- con `RESERVAS_COINCIDENCIAS=bloquear_aprobadas` o `bloquear_todas`, las solicitudes y cambios de fechas que coinciden con otras reservas se rechazan con 409 (ver «Configuración general del campamento»)
- sin límite de personas. Opcionalmente se puede fijar un máximo por reserva con `campamento.capacidadMaximaTotal` en `config.yaml`
- no se pueden añadir comidas ni habitaciones inactivas

### Precios y trazabilidad
- cada habitación y comida de una reserva guarda el precio y las condiciones que tenía al añadirse (nombre, capacidad, menú…)
- costo: habitación = precio por noche × noches; comida = precio por persona × personas, cada vez que se sirve en el plan
- **reservas cerradas** (ya terminaron, o están rechazadas o canceladas): sus precios y datos no cambian nunca
- **reservas abiertas** (pendientes o aprobadas que no han terminado): al cambiar el precio de una habitación o comida que usan, el `PATCH` exige decidir para cada una si toma el precio nuevo o mantiene el anterior (`decisionesPrecio` y/o `aplicarPrecioATodas`); si falta alguna decisión responde 409 con la lista y no guarda nada
- cada alta, cambio y baja de reservas, habitaciones, comidas y usuarios queda en `historial_cambio` con los valores antes y después, quién lo hizo, cuándo y por qué
- los borrados son lógicos: lo eliminado deja de mostrarse, pero se conserva con su historial

## Endpoints

La documentación detallada de endpoints está en [ENDPOINTS.md](ENDPOINTS.md).

Resumen rápido:

### Autenticación
- `POST /auth/login`
- `GET /auth/me`
- `PATCH /auth/me/password`

### Usuarios (solo admin)
- `GET /usuarios`
- `GET /usuarios/:id`
- `POST /usuarios`
- `PATCH /usuarios/:id`
- `DELETE /usuarios/:id`

### Comidas
- `GET /comidas`
- `GET /comidas/:id`
- `GET /comidas/:id/reservas-afectadas?precio=`
- `GET /comidas/:id/historial-precios`
- `POST /comidas`
- `PATCH /comidas/:id`
- `DELETE /comidas/:id`

### Habitaciones
- `GET /habitaciones`
- `GET /habitaciones/:id`
- `GET /habitaciones/:id/reservas-afectadas?precio=`
- `GET /habitaciones/:id/historial-precios`
- `POST /habitaciones`
- `PATCH /habitaciones/:id`
- `DELETE /habitaciones/:id`

### Reservaciones
- `GET /reservaciones`
- `GET /reservaciones/:id`
- `GET /reservaciones/:id/conflictos`
- `GET /reservaciones/:id/historial`
- `POST /reservaciones`
- `PATCH /reservaciones/:id`
- `POST /reservaciones/:id/aprobar`
- `POST /reservaciones/:id/rechazar`
- `POST /reservaciones/:id/cancelar`
- `POST /reservaciones/:id/finalizar`
- `DELETE /reservaciones/:id`

### Historial (solo admin)
- `GET /historial?entidad=&entidadId=`

### Públicos (sin sesión)
- `GET /publico/configuracion`
- `GET /publico/disponibilidad?fechaInicio=&fechaFin=`
- `GET /publico/calendario?mes=YYYY-MM`
- `GET /publico/catalogo`
- `POST /publico/solicitudes`

## Pruebas

```bash
pnpm exec jest --runInBand
```

También se incluye cobertura de validación de negocio y casos principales de CRUD.

## Comandos útiles

```bash
pnpm install
pnpm run start:dev
pnpm run build
pnpm exec jest --runInBand
pnpm exec eslint .
pnpm exec tsc --noEmit
pnpm datos:demo
```

## Notas para frontend

- Todos los IDs del backend llegan como números enteros.
- Las fechas se manejan como strings ISO (`YYYY-MM-DD`).
- El payload de creación y actualización debe seguir estrictamente los DTOs del Swagger.
- Los errores de validación responden con 400 y mensajes explicativos.
- Los errores de recurso no encontrado responden con 404.

## Licencia

[MIT](LICENSE) © JosueML
