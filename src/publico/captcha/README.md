# CAPTCHA en la solicitud pública

`POST /publico/solicitudes` puede exigir un CAPTCHA de uno de estos
proveedores:

| `CAPTCHA_PROVEEDOR` | Servicio                 | Verificación en el servidor                                 |
| ------------------- | ------------------------ | ----------------------------------------------------------- |
| `turnstile`         | Cloudflare Turnstile     | `https://challenges.cloudflare.com/turnstile/v0/siteverify` |
| `recaptcha`         | Google reCAPTCHA v2 o v3 | `https://www.google.com/recaptcha/api/siteverify`           |
| `hcaptcha`          | hCaptcha                 | `https://api.hcaptcha.com/siteverify`                       |

Vacío (por defecto) = sin CAPTCHA: se usa `VerificadorCaptchaNulo`, que acepta
todas las peticiones.

## Variables

| Variable                    | Obligatoria      | Qué es                                                                                                           |
| --------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `CAPTCHA_PROVEEDOR`         | no               | `turnstile`, `recaptcha`, `hcaptcha` o vacío                                                                     |
| `CAPTCHA_SECRETO`           | si hay proveedor | Clave secreta del proveedor. Solo se usa para llamar a `siteverify`; nunca se devuelve ni se escribe en los logs |
| `CAPTCHA_CLAVE_PUBLICA`     | si hay proveedor | Clave pública del widget (site key). El frontend la recibe en `GET /publico/configuracion`                       |
| `CAPTCHA_PUNTUACION_MINIMA` | no (`0.5`)       | Solo reCAPTCHA v3: puntuación mínima, de 0 a 1                                                                   |

Se validan al arrancar en `resolverConfiguracionCampamento`
(`src/config/configuracion-campamento.ts`). Si hay proveedor y falta el
secreto o la clave pública, si el proveedor no existe o si la puntuación no
está entre 0 y 1, la app **no arranca** y el error dice qué falta (sin mostrar
el secreto).

## Cómo activar cada proveedor

Las claves se crean en el panel de cada servicio; registra ahí el dominio del
frontend. Guarda el secreto solo en el `.env` del servidor (o en los secretos
de tu plataforma), nunca en el repositorio.

- **Cloudflare Turnstile**: panel de Cloudflare → Turnstile → _Add widget_.
  Copia la _Site Key_ y la _Secret Key_.

  ```env
  CAPTCHA_PROVEEDOR=turnstile
  CAPTCHA_CLAVE_PUBLICA=<site key>
  CAPTCHA_SECRETO=<secret key>
  ```

- **Google reCAPTCHA**: https://www.google.com/recaptcha/admin → crea un sitio
  v2 («No soy un robot» o invisible) o v3. Copia la clave del sitio y la clave
  secreta. En v3 la respuesta trae `score` (0.0 = bot, 1.0 = humano) y se
  rechazan las solicitudes por debajo de `CAPTCHA_PUNTUACION_MINIMA`; en v2 no
  hay `score` y basta `success`.

  ```env
  CAPTCHA_PROVEEDOR=recaptcha
  CAPTCHA_CLAVE_PUBLICA=<clave del sitio>
  CAPTCHA_SECRETO=<clave secreta>
  # Solo v3:
  CAPTCHA_PUNTUACION_MINIMA=0.5
  ```

- **hCaptcha**: https://dashboard.hcaptcha.com → _Sites_ (site key) y
  _Settings_ (secret).

  ```env
  CAPTCHA_PROVEEDOR=hcaptcha
  CAPTCHA_CLAVE_PUBLICA=<site key>
  CAPTCHA_SECRETO=<secret>
  ```

Todos los proveedores ofrecen claves de prueba que siempre aceptan o siempre
rechazan; sirven para probar el frontend en local.

## Flujo

1. El frontend pide `GET /publico/configuracion` y recibe
   `captcha: { activo, proveedor, clavePublica }`. Si `activo` es `true`,
   muestra el widget de `proveedor` con `clavePublica`.
2. Envía el token del widget en `captchaToken` dentro de
   `POST /publico/solicitudes`.
3. `PublicoService.solicitar` llama a `VerificadorCaptcha.verificar(token, ip)`
   antes de guardar nada; si devuelve `false`, responde 400.

## Implementación

- `verificador-captcha.ts`: la interfaz `VerificadorCaptcha`, el verificador
  nulo y `crearVerificadorCaptcha`, que elige la clase según la configuración.
- `verificadores-proveedores.ts`: `VerificadorTurnstile`,
  `VerificadorRecaptcha` y `VerificadorHcaptcha`. Comparten la lógica:
  `POST` `application/x-www-form-urlencoded` con `secret`, `response` y
  `remoteip` (si se conoce la IP), con `fetch` nativo y un timeout de 5 s
  (`AbortSignal.timeout`).

Cuenta como CAPTCHA no superado (`false`, y la solicitud recibe 400):

- token ausente o vacío (no se llama al proveedor);
- error de red o timeout;
- respuesta HTTP distinta de 2xx, cuerpo que no es JSON o sin `success`;
- `success: false`;
- en reCAPTCHA, `score` presente y por debajo del mínimo.

Los problemas de red, las respuestas no válidas y un secreto rechazado por el
proveedor (`invalid-input-secret`) se registran como advertencia en el logger
`Captcha`; un token simplemente inválido solo se registra en nivel debug. Los
logs nunca incluyen el secreto ni el token.

## Añadir otro proveedor

1. Crea una clase que extienda `VerificadorSiteverify` (o que implemente
   `VerificadorCaptcha`) en `verificadores-proveedores.ts` con su `url`, y
   sobrescribe `aceptar` si la respuesta necesita más comprobaciones.
2. Añade el nombre a `PROVEEDORES_CAPTCHA` en
   `src/config/configuracion-campamento.ts` y un `case` en
   `crearVerificadorCaptcha` (TypeScript avisa si falta).
3. Añade el valor al `enum` del Swagger en `publico.controller.ts`, a
   `ENDPOINTS.md` y a los README, y avisa al frontend.
4. Tests con `fetch` simulado (ver `verificadores-proveedores.spec.ts`): nunca
   se llama al proveedor real.
