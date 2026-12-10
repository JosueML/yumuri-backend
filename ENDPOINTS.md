# Documentación de endpoints para frontend

Este documento describe cada endpoint del backend para que el equipo de frontend pueda integrarlo sin dudas.

Base URL local:

```text
http://localhost:3000
```

Swagger:

```text
http://localhost:3000/docs
```

## 0. Autenticación y usuarios

Todas las rutas, salvo `GET /`, `GET /health` y `POST /auth/login`, requieren el header:

```http
Authorization: Bearer <access_token>
```

Respuestas comunes: `401` sin token, con token inválido o caducado (8 h), o si el usuario fue eliminado;
`403` si el rol no tiene permiso; `429` si se superan los límites de peticiones.
El rol se lee de la base de datos en cada petición, así que un cambio de rol aplica de inmediato.

### 0.1 Iniciar sesión

```http
POST /auth/login
```

```json
{ "email": "admin@campamento.local", "password": "..." }
```

Respuesta `200`:

```json
{
  "access_token": "eyJhbGciOi...",
  "user": { "id": 1, "email": "admin@campamento.local", "nombre": "Administrador", "rol": "admin" }
}
```

Errores: `401` credenciales inválidas, `429` más de 5 intentos por minuto.

### 0.2 Usuario actual

```http
GET /auth/me
```

Cualquier rol. Devuelve `id`, `email`, `nombre`, `rol`, `fechaCreacion` y `fechaModificacion`.

### 0.3 Cambiar la contraseña propia

```http
PATCH /auth/me/password
```

```json
{ "passwordActual": "clave-actual", "passwordNueva": "clave-nueva-segura" }
```

Cualquier rol. Respuesta `204` sin cuerpo. Errores: `400` si la actual no es correcta o la nueva es igual
o no tiene entre 8 y 72 caracteres; `429` más de 5 intentos por minuto.

### 0.4 Gestión de usuarios (solo admin)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/usuarios` | Listar usuarios |
| `GET` | `/usuarios/:id` | Obtener un usuario |
| `POST` | `/usuarios` | Crear usuario |
| `PATCH` | `/usuarios/:id` | Cambiar email, nombre, rol o restablecer contraseña |
| `DELETE` | `/usuarios/:id` | Eliminar usuario |

Payload de creación (en `PATCH` todos los campos son opcionales):

```json
{
  "email": "recepcion@campamento.local",
  "password": "una-clave-segura",
  "nombre": "María Recepción",
  "rol": "staff"
}
```

- `rol`: `admin`, `staff` o `viewer`. `password`: 8-72 caracteres. El email se guarda en minúsculas.
- Las respuestas nunca incluyen la contraseña ni su hash.
- Errores: `409` email ya registrado; `400` al intentar eliminarte a ti mismo, o al eliminar
  o quitar el rol al último admin; `404` usuario inexistente.

## 1. Comidas

Ruta base: `/comidas`

### 1.1 Obtener todas las comidas

```http
GET /comidas
```

#### Respuesta esperada

```json
[
  {
    "id": 1,
    "tipoMenu": "D",
    "numeroItem": 1,
    "nombre": "Desayuno Americano",
    "descripcion": "Con café y fruta",
    "precioActual": 5.5,
    "activo": true,
    "fechaCreacion": "2026-09-30T12:00:00.000Z",
    "fechaModificacion": "2026-09-30T12:00:00.000Z"
  }
]
```

### 1.2 Obtener una comida por id

```http
GET /comidas/:id
```

#### Ejemplo

```http
GET /comidas/1
```

#### Respuesta esperada

```json
{
  "id": 1,
  "tipoMenu": "D",
  "numeroItem": 1,
  "nombre": "Desayuno Americano",
  "descripcion": "Con café y fruta",
  "precioActual": 5.5,
  "activo": true,
  "fechaCreacion": "2026-09-30T12:00:00.000Z",
  "fechaModificacion": "2026-09-30T12:00:00.000Z"
}
```

#### Errores

- `404`: no existe la comida con ese `id`

### 1.3 Crear una comida

```http
POST /comidas
```

#### Payload

```json
{
  "tipoMenu": "D",
  "numeroItem": 1,
  "nombre": "Desayuno Americano",
  "descripcion": "Con café y fruta",
  "precioActual": 5.5,
  "activo": true
}
```

#### Validaciones

- `tipoMenu` obligatorio y solo acepta `D`, `M`, `C`
- `numeroItem` no se envía: lo asigna el sistema (siguiente número libre dentro del tipo)
- `nombre` obligatorio (se recortan los espacios)
- `precioActual` numérico, mayor o igual a 0 y con máximo 2 decimales
- la base de datos impide dos ítems con igual `tipoMenu + numeroItem`

#### Respuesta esperada

```json
{
  "id": 1,
  "tipoMenu": "D",
  "numeroItem": 1,
  "nombre": "Desayuno Americano",
  "descripcion": "Con café y fruta",
  "precioActual": 5.5,
  "activo": true,
  "fechaCreacion": "2026-09-30T12:00:00.000Z",
  "fechaModificacion": "2026-09-30T12:00:00.000Z"
}
```

#### Errores

- `400`: payload inválido
- `409`: otra petición creó el mismo identificador (p. ej. `D3`) al mismo tiempo; reintentar

### 1.4 Actualizar una comida

```http
PATCH /comidas/:id
```

#### Ejemplo

```http
PATCH /comidas/1
```

#### Payload

```json
{
  "nombre": "Desayuno Americano Deluxe",
  "precioActual": 6.5,
  "activo": true
}
```

#### Respuesta esperada

```json
{
  "id": 1,
  "tipoMenu": "D",
  "numeroItem": 1,
  "nombre": "Desayuno Americano Deluxe",
  "descripcion": "Con café y fruta",
  "precioActual": 6.5,
  "activo": true,
  "fechaCreacion": "2026-09-30T12:00:00.000Z",
  "fechaModificacion": "2026-09-30T12:00:00.000Z"
}
```

#### Errores

- `404`: id inexistente
- `400`: datos inválidos, se envió `numeroItem`, o se intenta cambiar `tipoMenu` de una comida que ya está asignada a días de alguna reserva (crear un ítem nuevo y desactivar este)

### 1.5 Eliminar una comida

```http
DELETE /comidas/:id
```

#### Respuesta esperada

```json
{
  "deleted": true
}
```

#### Errores

- `404`: id inexistente
- `409`: la comida está en uso en alguna reserva (por relación o en `comidasAsignadas`). Usar `PATCH` con `"activo": false` para retirarla del menú

---

## 2. Habitaciones

Ruta base: `/habitaciones`

### 2.1 Obtener todas las habitaciones

```http
GET /habitaciones
```

#### Respuesta esperada

```json
[
  {
    "id": 1,
    "nombre": "Habitación 101",
    "aireAcondicionado": true,
    "capacidadMax": 2,
    "descripcion": "Vista al lago",
    "precioActual": 50,
    "activo": true,
    "fechaCreacion": "2026-09-30T12:00:00.000Z",
    "fechaModificacion": "2026-09-30T12:00:00.000Z"
  }
]
```

### 2.2 Obtener una habitación por id

```http
GET /habitaciones/:id
```

#### Ejemplo

```http
GET /habitaciones/1
```

### 2.3 Crear una habitación

```http
POST /habitaciones
```

#### Payload

```json
{
  "nombre": "Habitación 101",
  "aireAcondicionado": true,
  "capacidadMax": 2,
  "descripcion": "Vista al lago",
  "precioActual": 50,
  "activo": true
}
```

#### Validaciones

- `nombre` obligatorio (se recortan los espacios)
- `capacidadMax` entero mayor o igual a 1
- `precioActual` numérico, mayor o igual a 0 y con máximo 2 decimales

#### Respuesta esperada

```json
{
  "id": 1,
  "nombre": "Habitación 101",
  "aireAcondicionado": true,
  "capacidadMax": 2,
  "descripcion": "Vista al lago",
  "precioActual": 50,
  "activo": true,
  "fechaCreacion": "2026-09-30T12:00:00.000Z",
  "fechaModificacion": "2026-09-30T12:00:00.000Z"
}
```

### 2.4 Actualizar una habitación

```http
PATCH /habitaciones/:id
```

#### Payload ejemplo

```json
{
  "capacidadMax": 3,
  "precioActual": 60,
  "activo": true
}
```

### 2.5 Eliminar una habitación

```http
DELETE /habitaciones/:id
```

#### Respuesta esperada

```json
{
  "deleted": true
}
```

#### Errores

- `404`: id inexistente
- `409`: la habitación está en uso en alguna reserva. Usar `PATCH` con `"activo": false` para que no se ofrezca en nuevas reservas

---

## 3. Reservaciones

Ruta base: `/reservaciones`

### 3.1 Obtener todas las reservas

```http
GET /reservaciones
```

#### Respuesta esperada

```json
[
  {
    "id": 1,
    "nombreIglesia": "Iglesia Vida Nueva",
    "nombreContacto": "Pastor Juan",
    "telefonoContacto": "+503 0000-0000",
    "emailContacto": "juan@iglesia.org",
    "fechaInicio": "2026-10-10",
    "fechaFin": "2026-10-15",
    "cantPersonas": 80,
    "observaciones": "Grupo juvenil",
    "estado": "P",
    "fechaCreacion": "2026-09-30T12:00:00.000Z",
    "fechaModificacion": "2026-09-30T12:00:00.000Z"
  }
]
```

### 3.2 Obtener una reserva por id

```http
GET /reservaciones/:id
```

### 3.3 Crear una reserva

```http
POST /reservaciones
```

#### Payload

```json
{
  "nombreIglesia": "Iglesia Vida Nueva",
  "nombreContacto": "Pastor Juan",
  "telefonoContacto": "+503 0000-0000",
  "emailContacto": "juan@iglesia.org",
  "fechaInicio": "2026-10-10",
  "fechaFin": "2026-10-15",
  "cantPersonas": 80,
  "observaciones": "Grupo juvenil",
  "estado": "P"
}
```

#### Validaciones

- `nombreIglesia` obligatorio
- `nombreContacto` obligatorio
- `telefonoContacto` obligatorio
- `cantPersonas` obligatorio y mínimo 80
- `fechaInicio` y `fechaFin` obligatorias
- `fechaFin` debe ser posterior a `fechaInicio`
- `estado` opcional; una reserva nueva solo puede crearse en `P` (pendiente)
- `emailContacto` si viene, debe ser válido
- `comidasIds` y `habitacionesIds`: enteros mayores o iguales a 1, sin repetidos
- no se pueden añadir comidas ni habitaciones con `activo: false`
- **habitaciones sin solapamiento:** una habitación no puede estar en dos reservas cuyas fechas se crucen
- **capacidad del campamento:** hoy no hay límite de personas por día. Si se configura `campamento.capacidadMaximaTotal` en `src/config/config.yaml`, la suma de personas de las reservas que coinciden en un mismo día no puede superarlo (409)

Para el solapamiento (y la capacidad, si está configurada) solo cuentan las reservas en `P`, `A` o `F`; las `R` (rechazadas) y `C` (canceladas) liberan sus fechas.
Las fechas funcionan como intervalo `[fechaInicio, fechaFin)`: el día de salida de una reserva puede ser el de entrada de otra.

#### Respuesta esperada

```json
{
  "id": 1,
  "nombreIglesia": "Iglesia Vida Nueva",
  "nombreContacto": "Pastor Juan",
  "telefonoContacto": "+503 0000-0000",
  "emailContacto": "juan@iglesia.org",
  "fechaInicio": "2026-10-10",
  "fechaFin": "2026-10-15",
  "cantPersonas": 80,
  "observaciones": "Grupo juvenil",
  "estado": "P",
  "fechaCreacion": "2026-09-30T12:00:00.000Z",
  "fechaModificacion": "2026-09-30T12:00:00.000Z"
}
```

#### Errores

- `400`: faltan campos, estado inicial distinto de `P`, o comida/habitación inactiva o inexistente
- `409`: habitación ocupada en esas fechas (el mensaje indica la habitación y la reserva con la que choca) o, si hay un límite configurado, capacidad del campamento superada (indica el día y las personas)

### 3.4 Actualizar una reserva

```http
PATCH /reservaciones/:id
```

#### Payload ejemplo

```json
{
  "estado": "A",
  "observaciones": "Reserva confirmada por coordinación"
}
```

#### Cambios de estado permitidos

| Desde | Hacia |
|---|---|
| `P` pendiente | `A` aprobada, `R` rechazada, `C` cancelada |
| `A` aprobada | `C` cancelada, `F` finalizada |
| `R`, `C`, `F` | ninguno (estados finales) |

#### Errores

- `400`: transición de estado no permitida, o se añade una comida/habitación inactiva (las que la reserva ya tenía se conservan aunque se hayan desactivado)
- `409`: mismas reglas de solapamiento y capacidad que al crear; solo se comprueban si cambian las fechas, las personas o las habitaciones
- `404`: id inexistente

### 3.5 Eliminar una reserva

```http
DELETE /reservaciones/:id
```

#### Respuesta esperada

```json
{
  "deleted": true
}
```

---

## 4. Manejo de errores

El backend responde con códigos HTTP estándar:

- `200 OK`: éxito en lectura
- `201 Created`: creación exitosa
- `400 Bad Request`: payload inválido o reglas de negocio no se cumplen
- `404 Not Found`: recurso inexistente
- `500 Internal Server Error`: error inesperado del servidor

Ejemplo de error:

```json
{
  "message": "La cantidad mínima de participantes es 80",
  "error": "Bad Request",
  "statusCode": 400
}
```

---

## 5. Recomendaciones para frontend

- Usar `fetch` o `axios` con `Content-Type: application/json`.
- Convertir los `id` a `number` antes de enviarlos en filtros o edición.
- Para fechas, mantener el formato ISO `YYYY-MM-DD`.
- Tratar errores `400` como validaciones del usuario.
- Mostrar mensajes de `404` para recursos inexistentes.
- La documentación oficial del contrato se encuentra en Swagger: `/docs`.

---

## Salud: `GET /health`

Pública y sin límite de peticiones. Comprueba la base de datos con `SELECT 1`.

```json
{ "status": "ok", "db": "ok" }
```

`200` si todo responde; `503` con `{ "status": "error", "db": "error" }` si la base de datos no contesta.

## 6. Notas importantes

- La API tiene validación real con `class-validator` y `class-transformer`.
- El backend usa SQLite para desarrollo local y PostgreSQL para producción.
- El equipo frontend debe considerar que los campos opcionales pueden venir como `null` o `undefined` según el flujo del formulario.
