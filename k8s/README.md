# GestiLab en Kubernetes

Despliegue completo del backend en Kubernetes local con [kind](https://kind.sigs.k8s.io/) (SCRUM-41 + SCRUM-42): bases de datos, Keycloak con seguridad de roles, RabbitMQ con eventos, SeaweedFS 4.05 y CORS para el cliente publicado.

## Qué levanta (espacio de nombres `gestilab`)

| Pieza | Imagen | Puertos en clúster |
|---|---|---|
| `postgres-inventario` | `postgres:16-alpine` | `5432` |
| `postgres-prestamos` | `postgres:16-alpine` | `5432` |
| `keycloak` | `quay.io/keycloak/keycloak:26.0.8` | `8080`, `9000` (`/health/ready`) |
| `rabbitmq` | `rabbitmq:3.13-management-alpine` | `5672`, `15672` |
| `seaweedfs` + `crear-bucket-fotos` | `chrislusf/seaweedfs:4.05` | `8333` (S3, bucket `gestilab-fotos`) |
| `inventario-service` | `gestilab/inventario-service:local` | `8080` (API), `8081` (`/salud`) |
| `prestamos-service` | `gestilab/prestamos-service:local` | `8090` (API), `8091` (`/salud`) |

## Variables de seguridad, evento y CORS

- `KEYCLOAK_ISSUER_URI` (por defecto `http://localhost:8180/realms/gestilab`) y `KEYCLOAK_JWK_SET_URI` (`http://keycloak:8080/realms/gestilab/protocol/openid-connect/certs`): los servicios validan el emisor del navegador/guion descargando las claves por la red interna del clúster.
- `RABBITMQ_HOST`, `RABBITMQ_PORT`, `RABBITMQ_USER` y `RABBITMQ_PASSWORD` en ambos servicios.
- `GESTILAB_CORS_ORIGINS`: por defecto `http://localhost:4200,https://gestilab-tedesoft3.pages.dev`.

## Desplegar y comprobar

Requisitos: Docker Desktop (al menos 6 GB de RAM), `kind`, `kubectl`, `curl`, `jq` y Git Bash / WSL en Windows.

```bash
./k8s/desplegar.sh
./k8s/comprobar.sh
```

`./k8s/comprobar.sh` verifica salud, emisión de tokens, respuestas `401` y `403`, CORS, catálogo, solicitud, entrega y devolución con fotos byte a byte, y sincronización por evento (`PRESTADA` y `DISPONIBLE` en `< 5 s`).

## Acceso externo (`port-forward` y cliente publicado SCRUM-29)

### Acceso local (compatible con `localhost:4200`, `verificar_tokens.py` y medición `SCRUM-27`)
```bash
kubectl --context kind-gestilab -n gestilab port-forward service/inventario-service 8080:8080
kubectl --context kind-gestilab -n gestilab port-forward service/prestamos-service 8090:8090
kubectl --context kind-gestilab -n gestilab port-forward service/keycloak 8180:8080
```
Con estos tres `port-forward` activos puedes ejecutar `python3 keycloak/verificar_tokens.py` y la medición de seguridad (`SCRUM-27`) directamente contra el clúster.

### Conectar el cliente publicado en Cloudflare Pages (`https://gestilab-tedesoft3.pages.dev`)
1. Con los tres `port-forward` arriba activos, expón cada puerto por HTTPS (por ejemplo con Cloudflare Tunnel: `cloudflared tunnel --url http://localhost:8080`, otro para `8090` y otro para `8180`).
2. Redespliega los servicios en `kind` pasando la URL HTTPS pública de Keycloak para que el `iss` del token coincida:
   ```bash
   SIN_IMAGENES=1 KEYCLOAK_ISSUER_URI="https://<tu-keycloak-https>/realms/gestilab" ./k8s/desplegar.sh
   ```
3. En GitHub (*Settings -> Secrets and variables -> Actions -> Variables*), configura `GESTILAB_INVENTARIO_API_URL`, `GESTILAB_PRESTAMOS_API_URL` y `GESTILAB_KEYCLOAK_ISSUER` con esas tres URLs HTTPS y ejecuta el workflow `Despliegue Cliente Angular - Cloudflare Pages`.

## Borrar

```bash
kubectl --context kind-gestilab delete -k k8s/
kind delete cluster --name gestilab
```

## Credenciales

`k8s/valores-de-prueba.env` contiene únicamente credenciales de prueba para este clúster local.
