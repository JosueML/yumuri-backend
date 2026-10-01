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
