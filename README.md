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
```

Reglas:

- `NODE_ENV=development`: usa SQLite
- `NODE_ENV=production`: usa PostgreSQL
- `DB_FILE`: ruta local del archivo SQLite
- `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`: configuración de PostgreSQL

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

### Swagger

La documentación Swagger queda disponible en:

```text
http://localhost:3000/docs
```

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

La API aplica validaciones para cada entidad:

### Comidas
- `tipoMenu` debe ser `D`, `M` o `C`
- `numeroItem` debe ser mayor o igual a 1
- `nombre` es obligatorio
- `precioActual` debe ser numérico y no negativo
- no permite duplicados por combinación `tipoMenu + numeroItem`

### Habitaciones
- `nombre` es obligatorio
- `capacidadMax` debe ser mayor que 0
- `precioActual` debe ser numérico y no negativo

### Reservaciones
- `nombreIglesia` y `nombreContacto` son obligatorios
- `telefonoContacto` es obligatorio
- `cantPersonas` mínimo 80
- `fechaFin` debe ser posterior a `fechaInicio`
- `estado` debe estar dentro de `P`, `A`, `R`, `C`, `F`

## Endpoints

La documentación detallada de endpoints está en [ENDPOINTS.md](ENDPOINTS.md).

Resumen rápido:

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
