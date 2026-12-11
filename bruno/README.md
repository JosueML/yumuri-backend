# Bruno - pruebas de la API

Esta carpeta contiene una colección de Bruno para probar la API del backend del campamento.

## Requisitos

- Tener Bruno instalado.
- Iniciar la API localmente con:
  - `pnpm run start:dev`
  - o `PORT=4100 pnpm run start:dev` si quieres usar el puerto 4100.

## Configuración

La colección usa la variable de entorno `baseUrl` definida en:
- `bruno/environments/local.bru`

Por defecto apunta a:
- `http://localhost:4100`

Si tu API corre en otro puerto, modifica esa variable antes de ejecutar las peticiones.

## Autenticación

Todas las rutas (salvo `/`, `/auth/login` y la carpeta `publico`) requieren un token JWT. La colección lo envía
automáticamente como `Bearer {{token}}`.

1. En el entorno `local`, pon en `adminPassword` el valor de `ADMIN_PASSWORD` de tu `.env`
   (es una variable secreta: Bruno la guarda solo en tu equipo, no en estos archivos).
2. Ejecuta `auth/Login`: guarda el token en la variable `token`.
3. El resto de peticiones ya lo usan. El token caduca a las 8 horas; vuelve a hacer login.

## Endpoints públicos

La carpeta `publico` prueba el formulario de reservas sin sesión (`auth: none`): configuración,
disponibilidad, calendario, catálogo, enviar una solicitud y el campo trampa. Ten en cuenta el
límite por IP de las solicitudes (5 por hora por defecto, `PUBLICO_SOLICITUDES_LIMITE`).

## Importar en Bruno

1. Abre Bruno.
2. Importa la carpeta `bruno` como una colección.
3. Selecciona el entorno `local`.
4. Ejecuta las peticiones desde el panel izquierdo.

## Recomendación

Antes de crear reservas, crea al menos:
- 1 o 2 comidas
- 1 habitación

Luego usa esos IDs en las pruebas de reservas.
