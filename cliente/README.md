# Cliente Angular · GestiLab

Interfaz web de GestiLab (préstamo de equipos de laboratorio). Usa componentes standalone y señales; no usa NgModule ni NgRx.

## Requisitos

- Node 20.19 o superior
- npm 11 (`npm install -g npm@11` si tu versión es anterior)

## Comandos

Todos se ejecutan dentro de `cliente/`.

| Comando | Qué hace |
|---|---|
| `npm install` | Instala las dependencias |
| `npm start` | Levanta la app en http://localhost:4200 (usa `environment.development.ts`) |
| `npm test -- --watch=false` | Ejecuta las pruebas una vez |
| `npm run build` | Compila para producción (usa `environment.ts`) |

## CI

El job `cliente` de `.github/workflows/ci.yml` corre en cada push y pull request, con Node 24 (npm 11): `npm ci`, `npm test -- --watch=false` y `npm run build`. Si una prueba o la compilación falla, el job termina en `failure`.

## Dirección de la API

La dirección vive solo en `src/environments/`:

- `environment.ts`: producción.
- `environment.development.ts`: desarrollo.

Para apuntar a otro servidor, cambia `apiUrl` en esos archivos; no hay que tocar código.

## Estructura

```
src/app/
  auth/         inicio de sesión con Keycloak: servicio de sesión, interceptor y guardas
  components/   una carpeta por pantalla (plantilla y estilos dentro del .ts)
  models/       forma de los datos del contrato
  services/     estado compartido con señales y llamadas a la API
```
Las pruebas (`*.spec.ts`) van junto al archivo que prueban.

Para probar el cliente con ambos servicios (en desarrollo o desde producción), iniciar cada servicio con
`GESTILAB_CORS_ORIGINS=http://localhost:4200,https://gestilab-tedesoft3.pages.dev`. La variable acepta orígenes
exactos separados por comas. Si queda vacía, las API no admiten solicitudes de
otros orígenes. Los endpoints conservan sus requisitos de autenticación y rol.

## Despliegue en la nube (Cloudflare Pages)

- **URL pública:** https://gestilab-tedesoft3.pages.dev
- **Alojamiento:** archivos estáticos en `dist/cliente/browser`, sin contenedor ni proxy.
  Las rutas internas de Angular (`/catalogo`, `/retrasos`) devuelven `index.html`.

### Publicación desde GitHub Actions

El workflow `.github/workflows/deploy-cliente.yml` publica los cambios de cliente integrados en `main`.
Para iniciarlo manualmente desde Actions, selecciona `main`. El job solo se ejecuta sobre esa rama.

Requiere en el repositorio de GitHub:

- **Secretos:** `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
- **Variables obligatorias:** `GESTILAB_INVENTARIO_API_URL`, `GESTILAB_PRESTAMOS_API_URL` y
  `GESTILAB_KEYCLOAK_ISSUER`. Usa las URL públicas de SCRUM-42 con HTTPS, un nombre de dominio
  y las rutas base `/api/v1/inventario-service`, `/api/v1/prestamos-service` y `/realms/gestilab`.

Para comprobar la validación sin publicar, ejecuta
`node --test scripts/configurar-entorno-produccion.test.mjs` desde `cliente/`.
`npm start` sigue usando el entorno de desarrollo. El archivo de producción versionado lleva
marcadores de ejemplo para que las comprobaciones ordinarias de Angular puedan compilar sin las variables.
