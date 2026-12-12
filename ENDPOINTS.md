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

Todas las rutas, salvo `GET /`, `GET /health`, `POST /auth/login` y los [endpoints públicos](#9-endpoints-públicos) bajo `/publico`, requieren el header:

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
- `400`: datos inválidos, se envió `numeroItem`, o se intenta cambiar `tipoMenu` de una comida que está en el plan de una reserva abierta (crear un ítem nuevo y desactivar este)
- `409`: cambia `precioActual` y faltan decisiones para reservas afectadas (ver [Cambios de precio](#7-cambios-de-precio-y-reservas))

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
- `409`: la comida está en una reserva abierta (pendiente o aprobada que no ha terminado). Usar `PATCH` con `"activo": false` para retirarla del menú

El borrado es lógico: deja de aparecer en el catálogo, pero las reservas pasadas la conservan (con su nombre y precio) y queda en el historial.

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
  "aplicarPrecioATodas": "nuevo"
}
```

Si cambia `precioActual` y hay reservas abiertas que usan la habitación, hay que decidir para cada una (ver [Cambios de precio](#7-cambios-de-precio-y-reservas)); si no, responde `409`.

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
- `409`: la habitación está en una reserva abierta. Usar `PATCH` con `"activo": false` para que no se ofrezca en nuevas reservas

El borrado es lógico: las reservas pasadas la conservan y queda en el historial.

---

## 3. Reservaciones

Ruta base: `/reservaciones`

### 3.1 Obtener todas las reservas

```http
GET /reservaciones
```

Cada reserva incluye sus `habitaciones`, `comidas` y `costos`, con el mismo formato que en [3.2](#32-obtener-una-reserva-por-id).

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

Cada habitación y comida trae el precio que tiene **en esta reserva** (el vigente cuando se añadió, o el que se decidió al cambiar el precio), y la reserva trae el costo calculado:

```json
{
  "id": 1,
  "nombreIglesia": "Iglesia Vida Nueva",
  "fechaInicio": "2027-02-10",
  "fechaFin": "2027-02-12",
  "cantPersonas": 80,
  "estado": "P",
  "motivoEstado": null,
  "habitaciones": [
    {
      "id": 1,
      "habitacionId": 3,
      "nombre": "Cabaña A",
      "capacidadMax": 20,
      "aireAcondicionado": true,
      "precioNoche": 15.5,
      "noches": 2,
      "subtotal": 31
    }
  ],
  "comidas": [
    {
      "id": 1,
      "comidaId": 1,
      "fecha": "2027-02-10",
      "tipoMenu": "D",
      "ordenDia": 1,
      "numeroItem": 1,
      "nombre": "Desayuno",
      "descripcion": null,
      "precioPersona": 3.25,
      "personas": 80,
      "subtotal": 260
    }
  ],
  "costos": { "noches": 2, "habitaciones": 31, "comidas": 260, "total": 291 }
}
```

### 3.3 Crear una solicitud de reserva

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
  "fechaInicio": "2027-02-10",
  "fechaFin": "2027-02-12",
  "cantPersonas": 80,
  "observaciones": "Grupo juvenil",
  "habitacionesIds": [3],
  "comidasAsignadas": [
    { "fecha": "2027-02-10", "tipoMenu": "D", "ordenDia": 1, "comidaId": 1 }
  ]
}
```

#### Validaciones

- `nombreIglesia`, `nombreContacto` y `telefonoContacto` obligatorios
- `cantPersonas` obligatorio y mínimo 80 (sin máximo, salvo que se configure `campamento.capacidadMaximaTotal`)
- `fechaFin` posterior a `fechaInicio`; no se pueden reservar fechas pasadas
- la reserva siempre se crea en `P` (pendiente); no se envía `estado`
- `habitacionesIds`: enteros sin repetidos; habitaciones existentes y activas
- `comidasAsignadas`: fechas entre la entrada y la salida (ambas incluidas), el tipo de la comida debe coincidir con `tipoMenu`, y no se repite un turno (`fecha + tipoMenu + ordenDia`)
- con `RESERVAS_COINCIDENCIAS=permitir` (por defecto) se aceptan solicitudes aunque se crucen con otras: la exclusividad se comprueba al aprobar. Con `bloquear_aprobadas` se rechazan si se cruzan con una reserva `A`/`F`; con `bloquear_todas`, con cualquier `P`/`A`/`F`

Las fechas funcionan como intervalo `[fechaInicio, fechaFin)`: el día de salida de una reserva puede ser el de entrada de otra.

#### Errores

- `400`: datos inválidos, fechas pasadas, o comida/habitación inactiva
- `404`: comida o habitación inexistente
- `409`: las fechas coinciden con otras reservas y `RESERVAS_COINCIDENCIAS` lo impide. Para el personal incluye qué reservas coinciden:

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Las fechas coinciden con una reserva ya aprobada (modo bloquear_aprobadas): reserva 4 (Iglesia Central, 2027-02-09 a 2027-02-11, estado A)",
  "regla": "bloquear_aprobadas",
  "reservasCoincidentes": [
    { "id": 4, "nombreIglesia": "Iglesia Central", "fechaInicio": "2027-02-09", "fechaFin": "2027-02-11", "estado": "A" }
  ]
}
```

### 3.4 Actualizar una reserva

```http
PATCH /reservaciones/:id
```

Solo para reservas pendientes o aprobadas que no han terminado. Todos los campos son opcionales:

- `habitacionesIds` y `comidasAsignadas` reemplazan la lista completa: lo que ya estaba **conserva su precio**, lo nuevo toma el precio vigente y lo que falta se quita
- `emailContacto` y `observaciones` se borran enviando `null`
- `estado` no se acepta: usar los endpoints de estado

#### Errores

- `400`: reserva cerrada (terminada, rechazada o cancelada), se envió `estado`, o comidas fuera de la estancia (al acortar las fechas hay que quitar las comidas que quedan fuera)
- `409`: es una reserva aprobada y sus nuevas fechas chocan con otra aprobada, o las nuevas fechas coinciden con otras reservas y `RESERVAS_COINCIDENCIAS` lo impide (misma respuesta que en 3.3). Si no cambian las fechas no se comprueba
- `404`: id inexistente

### 3.5 Conflictos de una reserva

```http
GET /reservaciones/:id/conflictos
```

Lista las reservas pendientes, aprobadas o finalizadas cuyas fechas se cruzan con esta. Útil antes de aprobar, para decidir qué solicitudes rechazar.

```json
[
  { "id": 4, "nombreIglesia": "Iglesia Betel", "fechaInicio": "2027-02-11", "fechaFin": "2027-02-13", "estado": "P" }
]
```

### 3.6 Aprobar, rechazar, cancelar y finalizar

| Endpoint | Desde | Hacia | Cuerpo |
|---|---|---|---|
| `POST /reservaciones/:id/aprobar` | `P` | `A` | opcional: `{ "rechazarIds": [4], "motivoRechazo": "..." }` |
| `POST /reservaciones/:id/rechazar` | `P` | `R` | `{ "motivo": "..." }` |
| `POST /reservaciones/:id/cancelar` | `P`, `A` (no terminadas) | `C` | `{ "motivo": "..." }` |
| `POST /reservaciones/:id/finalizar` | `A` (ya iniciada) | `F` | — |

Además, salvo con `FINALIZAR_RESERVAS_AUTOMATICO=false`, la API finaliza sola (al arrancar y cada hora) las reservas aprobadas cuya estancia terminó (hoy ≥ `fechaFin`); en su historial aparecen sin usuario y con el motivo `Finalización automática`.

**Solo una reserva aprobada por fecha.** Aprobar responde `409` si otra reserva aprobada o finalizada ocupa alguna de las fechas (el mensaje y `reservasOcupantes` indican cuál). Las solicitudes pendientes que se cruzan y vienen en `rechazarIds` pasan a `R` con el motivo; las demás quedan pendientes y bloqueadas (si la aprobada se cancela, se puede aprobar otra).

Respuesta de aprobar:

```json
{
  "reserva": { "id": 1, "estado": "A", "...": "..." },
  "rechazadas": [4],
  "pendientesBloqueadas": [
    { "id": 5, "nombreIglesia": "Iglesia Sion", "fechaInicio": "2027-02-09", "fechaFin": "2027-02-11", "estado": "P" }
  ]
}
```

El motivo de rechazo o cancelación queda en `motivoEstado` y en el historial.

### 3.7 Historial de una reserva

```http
GET /reservaciones/:id/historial
```

Todos los cambios de la reserva y de sus habitaciones y comidas, del más reciente al más antiguo, también de reservas eliminadas:

```json
[
  {
    "id": 31,
    "entidad": "reserva_habitacion",
    "entidadId": 1,
    "reservacionId": 1,
    "accion": "actualizar",
    "cambios": { "precioNoche": { "antes": 15.5, "despues": 20 } },
    "actorId": 1,
    "actorEmail": "admin@campamento.local",
    "motivo": "Precio nuevo aplicado: habitación \"Cabaña A\" de 15.5 a 20",
    "fecha": "2027-01-15T14:02:11.000Z"
  }
]
```

`accion` puede ser `crear`, `actualizar`, `eliminar` o `decision_precio` (se mantuvo el precio anterior).

### 3.8 Eliminar una reserva

```http
DELETE /reservaciones/:id
```

Borrado lógico (solo admin): deja de aparecer, pero se conserva con su historial.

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
- `401 Unauthorized`: falta el token o no es válido
- `403 Forbidden`: el rol no tiene permiso, o la función pública está desactivada por configuración
- `404 Not Found`: recurso inexistente
- `409 Conflict`: choque con el estado actual (fechas ocupadas, fechas que coinciden según `RESERVAS_COINCIDENCIAS`, faltan decisiones de precio, elemento en uso…)
- `429 Too Many Requests`: se superó el límite de peticiones por IP (cabecera `Retry-After` con los segundos de espera)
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

---

## 7. Cambios de precio y reservas

Cada reserva guarda el precio de cada habitación y comida. Cuando cambia `precioActual` en el catálogo:

- **reservas cerradas** (ya terminaron, o están rechazadas o canceladas): no cambian nunca
- **reservas abiertas** (pendientes o aprobadas cuya fecha de salida es hoy o posterior) que usan ese elemento: hay que decidir para cada una si toma el precio **nuevo** o mantiene el **anterior**

Flujo recomendado para el frontend:

1. Consultar las reservas afectadas por el precio nuevo:

   ```http
   GET /habitaciones/3/reservas-afectadas?precio=20
   ```

   ```json
   [
     { "reservacionId": 1, "nombreIglesia": "Iglesia Vida Nueva", "fechaInicio": "2027-02-10", "fechaFin": "2027-02-12", "estado": "A", "preciosEnReserva": [15.5], "precioNuevo": 20 },
     { "reservacionId": 3, "nombreIglesia": "Iglesia Betel", "fechaInicio": "2027-03-01", "fechaFin": "2027-03-04", "estado": "P", "preciosEnReserva": [15.5], "precioNuevo": 20 }
   ]
   ```

2. Enviar el cambio con una decisión por reserva (`decisionesPrecio`), una para todas (`aplicarPrecioATodas`), o ambas (`aplicarPrecioATodas` cubre las que no están en la lista):

   ```http
   PATCH /habitaciones/3
   ```

   ```json
   {
     "precioActual": 20,
     "decisionesPrecio": [{ "reservacionId": 1, "precio": "anterior" }],
     "aplicarPrecioATodas": "nuevo"
   }
   ```

Si falta la decisión de alguna reserva afectada, responde `409` sin guardar nada, con la lista en `reservasSinDecision`. Con `"nuevo"` la reserva toma también los datos actuales del elemento (nombre, capacidad, descripción). Todo queda en el historial de cada reserva.

Lo mismo aplica a `PATCH /comidas/:id` y `GET /comidas/:id/reservas-afectadas?precio=`.

Historial de precios de un elemento:

```http
GET /habitaciones/3/historial-precios
```

```json
[
  { "fecha": "2026-12-01T10:00:00.000Z", "precioAnterior": null, "precioNuevo": 15.5, "actorEmail": "admin@campamento.local", "motivo": null },
  { "fecha": "2027-01-15T14:02:11.000Z", "precioAnterior": 15.5, "precioNuevo": 20, "actorEmail": "admin@campamento.local", "motivo": null }
]
```

## 8. Historial general (solo admin)

```http
GET /historial                                  # últimos 100 cambios
GET /historial?entidad=comida                   # últimos 100 de un tipo
GET /historial?entidad=habitacion&entidadId=3   # todo lo de un elemento
```

`entidad`: `comida`, `habitacion`, `reservacion`, `reserva_habitacion`, `reserva_comida` o `usuario`. Las contraseñas aparecen como `[OCULTO]`.

---

## 9. Endpoints públicos

Para el formulario de reservas de la web, **sin sesión** (no se envía `Authorization`). Nunca devuelven nombres de iglesias, contactos ni ids de otras reservas: la disponibilidad se expresa solo con días.

Qué está activo lo decide la configuración del servidor (ver README, «Configuración general del campamento»): el frontend debe leer primero `GET /publico/configuracion` y adaptar el formulario.

Límites por IP (responden `429` con `Retry-After`): por defecto 5 solicitudes por hora en `POST /publico/solicitudes` y 60 consultas por minuto en cada `GET /publico/...` (variables `PUBLICO_*`).

### 9.1 Configuración pública

```http
GET /publico/configuracion
```

```json
{
  "campamento": {
    "nombre": "Campamento Yumuri",
    "direccion": "Calle Principal 123",
    "telefono": "+503 0000-0000",
    "email": "reservas@campamento.local"
  },
  "personasMinimas": 80,
  "capacidadMaximaTotal": null,
  "solicitudPublicaHabilitada": true,
  "disponibilidadPublica": true,
  "preciosPublicos": true,
  "coincidencias": {
    "modo": "permitir",
    "descripcion": "Se aceptan solicitudes aunque coincidan con otras; el campamento decide cuál aprueba. Solo los días ocupados por una reserva aprobada no están disponibles."
  },
  "captcha": { "activo": false, "proveedor": null, "clavePublica": null },
  "maxDiasConsulta": 366
}
```

- `coincidencias.modo`: `permitir`, `bloquear_aprobadas` o `bloquear_todas` (`RESERVAS_COINCIDENCIAS`). `descripcion` se puede mostrar tal cual.
- `captcha.activo`: si es `true`, el formulario debe mostrar el widget de `captcha.proveedor` (`turnstile`, `recaptcha` o `hcaptcha`) con la clave pública `captcha.clavePublica` (site key) y enviar el token en `captchaToken`. Sin CAPTCHA (`CAPTCHA_PROVEEDOR` vacío): `{ "activo": false, "proveedor": null, "clavePublica": null }`. El secreto del proveedor nunca se devuelve. Ejemplo con Turnstile: `{ "activo": true, "proveedor": "turnstile", "clavePublica": "0x4AAAAAAA..." }`.
- `capacidadMaximaTotal`: máximo de personas por reserva, o `null` si no hay límite.

### 9.2 Disponibilidad de un rango

```http
GET /publico/disponibilidad?fechaInicio=2027-03-08&fechaFin=2027-03-14
```

Fechas `YYYY-MM-DD` como intervalo `[fechaInicio, fechaFin)`: el día de salida no ocupa noche. Rango máximo: 366 días.

```json
{
  "fechaInicio": "2027-03-08",
  "fechaFin": "2027-03-14",
  "disponible": false,
  "diasOcupados": ["2027-03-10", "2027-03-11", "2027-03-12"],
  "regla": "permitir",
  "descripcionRegla": "Se aceptan solicitudes aunque coincidan con otras; el campamento decide cuál aprueba. Solo los días ocupados por una reserva aprobada no están disponibles."
}
```

- `diasOcupados`: días cubiertos por una reserva aprobada o finalizada.
- `disponible`: `true` si no hay días ocupados. Con `regla: "bloquear_todas"` las solicitudes pendientes también lo impiden, y la respuesta añade `diasConSolicitudes` (días con una solicitud pendiente que no están ya ocupados):

```json
{
  "fechaInicio": "2027-03-09",
  "fechaFin": "2027-03-15",
  "disponible": false,
  "diasOcupados": ["2027-03-12", "2027-03-13"],
  "diasConSolicitudes": ["2027-03-10", "2027-03-11"],
  "regla": "bloquear_todas",
  "descripcionRegla": "No se aceptan solicitudes en días ocupados por una reserva aprobada ni en días con otra solicitud pendiente."
}
```

Errores:

- `400`: fechas con formato inválido, `fechaFin` no posterior a `fechaInicio` o rango de más de 366 días
- `403`: `DISPONIBILIDAD_PUBLICA=false`

```json
{
  "message": "La consulta pública de disponibilidad está desactivada. Contacta con el campamento para conocer las fechas libres.",
  "error": "Forbidden",
  "statusCode": 403
}
```

### 9.3 Calendario mensual

```http
GET /publico/calendario?mes=2027-03
```

```json
{
  "mes": "2027-03",
  "diasOcupados": ["2027-03-05", "2027-03-06"],
  "regla": "permitir",
  "descripcionRegla": "Se aceptan solicitudes aunque coincidan con otras; …"
}
```

Con `bloquear_todas` añade `diasConSolicitudes`, diferenciados de los ocupados:

```json
{
  "mes": "2027-03",
  "diasOcupados": ["2027-03-05", "2027-03-06"],
  "diasConSolicitudes": ["2027-03-07", "2027-03-08"],
  "regla": "bloquear_todas",
  "descripcionRegla": "No se aceptan solicitudes en días ocupados por una reserva aprobada ni en días con otra solicitud pendiente."
}
```

Errores: `400` si `mes` no es `YYYY-MM`; `403` con `DISPONIBILIDAD_PUBLICA=false`.

### 9.4 Catálogo

```http
GET /publico/catalogo
```

Habitaciones y comidas **activas**, solo con lo necesario para elegir:

```json
{
  "preciosPublicos": true,
  "habitaciones": [
    { "id": 3, "nombre": "Cabaña A", "descripcion": "Junto al lago", "capacidadMax": 20, "aireAcondicionado": false, "precioNoche": 15.5 }
  ],
  "comidas": [
    { "id": 1, "tipoMenu": "D", "numeroItem": 1, "nombre": "Desayuno", "descripcion": null, "precioPersona": 3.25 }
  ]
}
```

Con `PRECIOS_PUBLICOS=false` no aparecen `precioNoche` ni `precioPersona` y `preciosPublicos` es `false`.

### 9.5 Enviar una solicitud

```http
POST /publico/solicitudes
```

Mismo payload y validaciones que `POST /reservaciones` (ver 3.3), incluidos `habitacionesIds` y `comidasAsignadas`, más dos campos opcionales:

```json
{
  "nombreIglesia": "Iglesia Vida Nueva",
  "nombreContacto": "Pastor Juan",
  "telefonoContacto": "+503 0000-0000",
  "emailContacto": "juan@iglesia.org",
  "fechaInicio": "2027-03-10",
  "fechaFin": "2027-03-12",
  "cantPersonas": 80,
  "observaciones": "Grupo juvenil",
  "habitacionesIds": [3],
  "comidasAsignadas": [
    { "fecha": "2027-03-10", "tipoMenu": "D", "ordenDia": 1, "comidaId": 1 }
  ],
  "sitioWeb": "",
  "captchaToken": null
}
```

- `sitioWeb`: **campo trampa**. Debe existir en el formulario pero oculto para las personas (CSS, `tabindex="-1"`, `autocomplete="off"`) y llegar vacío. Si llega relleno, la API responde `201` como si todo fuera bien pero no guarda nada.
- `captchaToken`: solo si `GET /publico/configuracion` indica `captcha.activo: true`.

Respuesta `201`:

```json
{
  "codigo": "SOL-000042",
  "fechaInicio": "2027-03-10",
  "fechaFin": "2027-03-12",
  "cantPersonas": 80,
  "estado": "pendiente",
  "mensaje": "Solicitud recibida. El campamento la revisará y se pondrá en contacto contigo.",
  "costosEstimados": { "noches": 2, "habitaciones": 31, "comidas": 260, "total": 291 },
  "disponibilidad": { "fechasLibres": true, "aviso": "Las fechas están libres." }
}
```

- `codigo`: referencia para hablar con el campamento (`SOL-` + id de la reserva con 6 cifras).
- `costosEstimados`: solo con `PRECIOS_PUBLICOS=true`. Es una estimación con los precios de hoy.
- `disponibilidad`: solo con `DISPONIBILIDAD_PUBLICA=true`. Si hay otras solicitudes o reservas en esas fechas:

```json
{ "fechasLibres": false, "aviso": "Hay otras solicitudes o reservas para esas fechas; la aprobación depende del campamento." }
```

La solicitud queda como una reserva `P` normal para el personal. En su historial aparece con el motivo `"Solicitud pública"`, sin usuario y con la IP de origen (`ip`).

Errores:

- `400`: datos inválidos (mismos mensajes que 3.3), campos desconocidos (p. ej. `estado`) o CAPTCHA no válido
- `403`: `SOLICITUD_PUBLICA_HABILITADA=false`

```json
{
  "message": "Las solicitudes de reserva en línea no están habilitadas. Contacta directamente con el campamento.",
  "error": "Forbidden",
  "statusCode": 403
}
```

- `404`: habitación o comida inexistente
- `409`: las fechas coinciden con otras reservas y `RESERVAS_COINCIDENCIAS` lo impide. Al público no se le dice con qué reserva:

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Las fechas coinciden con una reserva ya aprobada. Elige otras fechas.",
  "regla": "bloquear_aprobadas"
}
```

- `429`: demasiadas solicitudes desde la misma IP
