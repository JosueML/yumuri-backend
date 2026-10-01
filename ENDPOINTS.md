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
- `numeroItem` obligatorio, entero y mayor o igual a 1
- `nombre` obligatorio
- `precioActual` numérico y mayor o igual a 0
- no puede existir otro item con igual `tipoMenu + numeroItem`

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

- `400`: payload inválido o duplicado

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
- `400`: datos inválidos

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

- `nombre` obligatorio
- `capacidadMax` entero y mayor a 0
- `precioActual` numérico y no negativo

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
- `estado` opcional, solo acepta `P`, `A`, `R`, `C`, `F`
- `emailContacto` si viene, debe ser válido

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

- `400`: faltan campos o validaciones de negocio no cumplen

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

## 6. Notas importantes

- La API tiene validación real con `class-validator` y `class-transformer`.
- El backend usa SQLite para desarrollo local y PostgreSQL para producción.
- El equipo frontend debe considerar que los campos opcionales pueden venir como `null` o `undefined` según el flujo del formulario.
