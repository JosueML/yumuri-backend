# CAPTCHA en la solicitud pública

Hoy no hay ningún proveedor integrado: `CAPTCHA_PROVEEDOR` vacío usa
`VerificadorCaptchaNulo`, que acepta todas las peticiones. El flujo ya está
preparado:

1. El frontend pide `GET /publico/configuracion` y mira `captcha.activo` y
   `captcha.proveedor` para decidir si muestra el widget.
2. Envía el token del widget en `captchaToken` dentro de
   `POST /publico/solicitudes`.
3. `PublicoService.solicitar` llama a `VerificadorCaptcha.verificar(token, ip)`
   antes de guardar nada; si devuelve `false`, responde 400.

## Añadir un proveedor (p. ej. Cloudflare Turnstile o Google reCAPTCHA)

1. Crea una clase que implemente `VerificadorCaptcha` en esta carpeta, por
   ejemplo `verificador-turnstile.ts`. Su `verificar` hace un `POST` al
   servicio del proveedor con el secreto y el token:
   - Turnstile: `https://challenges.cloudflare.com/turnstile/v0/siteverify`
     con `secret`, `response` y `remoteip`.
   - reCAPTCHA: `https://www.google.com/recaptcha/api/siteverify` con
     `secret`, `response` y `remoteip`.

   y devuelve `success` de la respuesta (`false` si falta el token o hay un
   error de red).

2. Añade el nombre (`'turnstile'`, `'recaptcha'`) a `PROVEEDORES_CAPTCHA` en
   `src/config/configuracion-campamento.ts` y un `case` en
   `crearVerificadorCaptcha`.
3. Lee el secreto de `CAPTCHA_SECRETO` y haz que la app no arranque si falta
   cuando el proveedor está activo. Documenta la variable en `.env.example`,
   `README.md` y `docker-compose.prod.yml` (como secreto, nunca en el repo).
4. Si el frontend necesita la clave pública del widget (site key), expónla en
   `GET /publico/configuracion` desde una variable como `CAPTCHA_CLAVE_PUBLICA`.
5. Añade tests con el verificador simulado (sin llamar al proveedor real).
