# Yumuri Backend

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

- Node.js 20+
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
DB_TYPE=better-sqlite3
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
- `JWT_SECRET`: obligatorio; la app no arranca sin él
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (mín. 8 caracteres), `ADMIN_NOMBRE`: crean el primer admin al arrancar si no hay usuarios
- `TRUST_PROXY`: solo detrás de un proxy inverso (normalmente `1`), para que el límite de peticiones use la IP real
- `CORS_ORIGINS`: orígenes permitidos separados por comas. Sin definir: cualquiera en desarrollo, ninguno en producción
- `SWAGGER_ENABLED`: `/docs` activo por defecto en desarrollo y desactivado en producción
- `DB_SYNCHRONIZE`: ajuste automático del esquema; por defecto `true` en desarrollo y `false` en producción
- `DB_MIGRATIONS_RUN`: aplicar las migraciones pendientes al arrancar (solo PostgreSQL); por defecto activo cuando `DB_SYNCHRONIZE` está desactivado. No pueden estar activos los dos a la vez

## Autenticación y permisos

Todas las rutas, salvo `/`, `GET /health` y `POST /auth/login`, requieren el header `Authorization: Bearer <token>`.
El token se obtiene en `POST /auth/login` y caduca a las 8 horas. En Swagger usa el botón **Authorize**.

| Acción | admin | staff | viewer |
|---|:-:|:-:|:-:|
| Consultar comidas, habitaciones y reservaciones | ✅ | ✅ | ✅ |
| Crear y editar reservaciones | ✅ | ✅ | ❌ |
| Eliminar reservaciones | ✅ | ❌ | ❌ |
| Crear, editar y eliminar comidas y habitaciones | ✅ | ❌ | ❌ |
| Ver la auditoría | ✅ | ❌ | ❌ |
| Gestionar usuarios (`/usuarios`) | ✅ | ❌ | ❌ |
| Ver su perfil y cambiar su contraseña (`/auth/me`) | ✅ | ✅ | ✅ |

Protecciones: nadie puede eliminarse a sí mismo y siempre debe quedar al menos un admin.

Para cambiar permisos usa `@Roles(...)` en el controlador. Una ruta nueva sin `@Roles()` queda solo para admin.

Límites de peticiones por IP: 100 por minuto en general y 5 intentos de login por minuto (responde `429`).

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

Con la imagen sola (sin compose) pasa las mismas variables con `-e` y apunta `DB_HOST` a tu PostgreSQL.

## Base de datos

### SQLite (desarrollo)

Se usa por defecto en local para velocidad y simplicidad. El archivo se crea en:

```text
./data/dev.sqlite
```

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

Los comandos usan la conexión `DB_*` del `.env` (las variables del entorno tienen prioridad):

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
  app.module.ts
  main.ts
  config/
  comidas/
  habitaciones/
  reservaciones/
  test/
```

### Módulos principales

- `comidas`: menú del campamento
- `habitaciones`: gestión de habitaciones
- `reservaciones`: reservas del campamento

## Validaciones de negocio

### Comidas
- `tipoMenu` debe ser `D`, `M` o `C`; `numeroItem` lo asigna el sistema
- `nombre` obligatorio; `precioActual` no negativo, máximo 2 decimales (se guarda como `decimal(10,2)`)
- la base de datos impide duplicar `tipoMenu + numeroItem`
- no se puede eliminar una comida usada en reservas ni cambiarle el tipo si está asignada a días: se desactiva con `activo: false`

### Habitaciones
- `nombre` obligatorio; `capacidadMax` entero mayor que 0; `precioActual` no negativo, máximo 2 decimales
- no se puede eliminar una habitación usada en reservas: se desactiva con `activo: false`

### Reservaciones
- `nombreIglesia`, `nombreContacto` y `telefonoContacto` obligatorios; `cantPersonas` mínimo 80
- `fechaFin` posterior a `fechaInicio`; fechas como intervalo `[inicio, fin)`
- una habitación no puede estar en dos reservas que se crucen en fechas (409)
- sin límite de personas por día. Opcionalmente se puede fijar uno con `campamento.capacidadMaximaTotal` en `config.yaml` (409 si se supera)
- solo ocupan fechas las reservas en `P`, `A` y `F`; `R` y `C` las liberan
- no se pueden añadir comidas ni habitaciones inactivas
- estados: se crea en `P`; `P→A|R|C`, `A→C|F`; `R`, `C` y `F` son finales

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
- `POST /comidas`
- `PATCH /comidas/:id`
- `DELETE /comidas/:id`

### Habitaciones
- `GET /habitaciones`
- `GET /habitaciones/:id`
- `POST /habitaciones`
- `PATCH /habitaciones/:id`
- `DELETE /habitaciones/:id`

### Reservaciones
- `GET /reservaciones`
- `GET /reservaciones/:id`
- `POST /reservaciones`
- `PATCH /reservaciones/:id`
- `DELETE /reservaciones/:id`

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
```

## Notas para frontend

- Todos los IDs del backend llegan como números enteros.
- Las fechas se manejan como strings ISO (`YYYY-MM-DD`).
- El payload de creación y actualización debe seguir estrictamente los DTOs del Swagger.
- Los errores de validación responden con 400 y mensajes explicativos.
- Los errores de recurso no encontrado responden con 404.

## Licencia

Proyecto interno del campamento. Los términos de uso deben coordinarse con el equipo responsable del proyecto.
