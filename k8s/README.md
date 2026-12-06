# GestiLab en Kubernetes

Despliegue del backend en un clúster Kubernetes local con [kind](https://kind.sigs.k8s.io/) (SCRUM-41 y
SCRUM-42). Levanta la infraestructura y los dos servicios con la seguridad por token, el evento de cambio de
estado entre los servicios y el acceso desde el cliente publicado, y trae un guion que comprueba todo el sistema
en el clúster.

## Qué levanta

Todo queda en el espacio de nombres `gestilab`.

| Pieza | Imagen | Tipo | Puertos dentro del clúster |
|---|---|---|---|
| `postgres-inventario` | `postgres:16-alpine` | StatefulSet con volumen de 1 GiB | 5432 |
| `postgres-prestamos` | `postgres:16-alpine` | StatefulSet con volumen de 1 GiB | 5432 |
| `keycloak` | `quay.io/keycloak/keycloak:26.0.8` | Deployment, realm importado desde `keycloak/gestilab-realm.json` | 8080 |
| `rabbitmq` | `rabbitmq:3.13-management-alpine` | Deployment (los eventos pendientes viven en la base de préstamos) | 5672, 15672 |
| `seaweedfs` | `chrislusf/seaweedfs:4.05` | StatefulSet con volumen de 2 GiB, pasarela S3 | 8333 (S3) |
| `crear-bucket-fotos` | `chrislusf/seaweedfs:4.05` | Job que crea el bucket `gestilab-fotos` | |
| `inventario-service` | `gestilab/inventario-service:local` | Deployment, imagen de su `Dockerfile` | 8080 (API), 8081 (`/salud`) |
| `prestamos-service` | `gestilab/prestamos-service:local` | Deployment, imagen de su `Dockerfile` | 8090 (API), 8091 (`/salud`) |

Cada servicio espera a sus dependencias antes de arrancar y tiene sondas sobre `/salud`. La configuración va en
un ConfigMap por servicio (las mismas variables que leen sus `application.properties`) y las credenciales en el
Secret `gestilab-credenciales`.

## Requisitos

- Docker Desktop encendido, con al menos 6 GB de memoria asignada. El clúster completo usa unos 2,3 GB.
- `kind` (`brew install kind`) y `kubectl`.
- `curl` y `jq` para el guion de comprobación.
- En Windows, los guiones se ejecutan desde WSL o Git Bash.

## Desplegar

```bash
./k8s/desplegar.sh
```

Crea el clúster `gestilab` si no existe, construye las dos imágenes, las carga en el clúster, aplica los
manifiestos y espera a que todo quede listo. La primera vez tarda unos 2 minutos, más la construcción de las
imágenes. Se puede repetir: lo que ya existe no se duplica y los servicios se reinician con la imagen nueva.
Con `SIN_IMAGENES=1` no reconstruye las imágenes.

Los manifiestos se aplican con kustomize (`kubectl apply -k k8s/`). El ConfigMap del realm lo crea el guion,
porque kustomize no lee archivos fuera de `k8s/` y el realm tiene una sola fuente: `keycloak/gestilab-realm.json`.

## Comprobar

```bash
./k8s/comprobar.sh
```

Recorre doce pasos contra el clúster y termina con error en el primero que falle, diciendo cuál:

1. El clúster y el espacio de nombres existen.
2. Todas las piezas están listas y el bucket está creado.
3. Abre `port-forward` a inventario (18080), préstamos (18090) y Keycloak (18180).
4. Keycloak importó el realm `gestilab` y su emisor es `http://localhost:8180/realms/gestilab`, el que validan los
   servicios, aunque se llame por el puerto 18180.
5. Seguridad: sin token responde 401; un token de usuario en una ruta del auxiliar responde 403; el auxiliar la
   usa con 200 y recibe 403 al solicitar un préstamo.
6. CORS: el cliente publicado puede llamar a los dos servicios y un origen ajeno no.
7. El catálogo trae los datos sembrados (120 unidades).
8. Solicita una unidad disponible de un tipo sin autorización previa.
9. La entrega con foto, la foto recuperada idéntica byte a byte desde SeaweedFS y la unidad `PRESTADA` en el
   catálogo en menos de 5 segundos (por el evento).
10. La devolución con foto, su recuperación y la unidad otra vez `DISPONIBLE` en menos de 5 segundos.
11. El exchange `gestilab.unidades.eventos` existe en RabbitMQ.
12. La cola `inventario.unidad-estado` está enlazada al exchange y sin mensajes atascados.

Necesita `kubectl`, `curl`, `jq` y `python3` (para pedir los tokens de prueba con `keycloak/verificar_tokens.py`).

## Acceso desde fuera del clúster

```bash
./k8s/acceso.sh
```

Es un `port-forward` documentado (sin Ingress, para no depender de un controlador extra en kind) que usa las
mismas direcciones que docker compose. El cliente Angular, local o publicado, no cambia nada:

| Qué | Dirección |
|---|---|
| Keycloak | `http://localhost:8180` |
| Inventario | `http://localhost:8080/api/v1/inventario-service` |
| Préstamos | `http://localhost:8090/api/v1/prestamos-service` |

Los puertos deben estar libres: detén docker compose o los servicios locales antes. RabbitMQ y su consola se
alcanzan con `kubectl --context kind-gestilab -n gestilab port-forward service/rabbitmq 15672:15672`.

El navegador del cliente publicado llama a `localhost` de la máquina de quien lo abre, así que esta forma de
acceso sirve para demostrar el sistema desde la máquina que ejecuta el clúster.

## Variables de configuración

Están en `kustomization.yaml` (ConfigMap de cada servicio) y en `valores-de-prueba.env` (credenciales).

| Variable | Dónde | Valor | Para qué |
|---|---|---|---|
| `KEYCLOAK_ISSUER_URI` | los dos servicios | `http://localhost:8180/realms/gestilab` | El `iss` que debe traer el token |
| `KEYCLOAK_JWK_SET_URI` | los dos servicios | `http://keycloak:8080/realms/gestilab/protocol/openid-connect/certs` | De dónde descargan las claves públicas, por la red del clúster |
| `KC_HOSTNAME` | Keycloak | `http://localhost:8180` | Fija el `iss` de todo token, entre por el puerto que entre |
| `RABBITMQ_HOST`, `RABBITMQ_PORT` | los dos servicios | `rabbitmq`, `5672` | Conexión al broker |
| `RABBITMQ_USER`, `RABBITMQ_PASSWORD` | los dos servicios (Secret) | de `valores-de-prueba.env` | Credenciales del broker |
| `GESTILAB_CORS_ORIGINS` | los dos servicios | `http://localhost:4200,https://gestilab-tedesoft3.pages.dev` | Orígenes permitidos del cliente |

El emisor y las claves van por separado porque no coinciden en un clúster: el token lo pide el navegador a
`localhost:8180`, pero los servicios descargan las claves por `keycloak:8080`. La cola `inventario.unidad-estado`
la declara inventario al arrancar y la enlaza al exchange `gestilab.unidades.eventos`. Las URL del cliente
(`localhost:4200` y el cliente publicado) ya están en el realm `keycloak/gestilab-realm.json`, la única fuente.

## Medir la seguridad (RQ-03) contra el clúster

```bash
./k8s/acceso.sh &                      # o en otra terminal
kubectl --context kind-gestilab -n gestilab logs -f --tail=0 deployment/inventario-service > /tmp/inv.log &
kubectl --context kind-gestilab -n gestilab logs -f --tail=0 deployment/prestamos-service > /tmp/pre.log &
eval "$(python3 keycloak/verificar_tokens.py --exportar)"
MEDIR_LOG_INVENTARIO=/tmp/inv.log MEDIR_LOG_PRESTAMOS=/tmp/pre.log python3 docs/mediciones/rq-03/medir.py
```

Las direcciones por defecto de `medir.py` ya son las de `acceso.sh`. Lo único distinto de compose es de dónde lee el
registro de rechazos, por eso los dos `logs -f` en archivo. `--tail=0` evita copiar lo que el pod ya había registrado
antes de la medición (por ejemplo, las peticiones de `comprobar.sh`), que haría fallar el conteo exacto de CA-3. Ver `docs/mediciones/rq-03/README.md`.

## Borrar

```bash
kubectl --context kind-gestilab delete -k k8s/   # la aplicación y sus datos
kind delete cluster --name gestilab               # el clúster completo
```

Fuera de alcance: autoescalado, observabilidad, despliegue continuo y clúster en la nube.

## Credenciales

`k8s/valores-de-prueba.env` tiene credenciales de prueba para este clúster local y nada más. Para cualquier otro
entorno se reemplaza por un archivo propio que no se versiona.

## Problemas conocidos y por qué

- **Fotos sin envoltura `aws-chunked`.** Por defecto el SDK de AWS sube con esa codificación (trozos firmados y un
  checksum al final) y SeaweedFS 3.97 la guardaba tal cual: la foto recuperada no era la imagen. Hay dos
  defensas: `prestamos-service` ya sube la foto sin esa envoltura y se usa SeaweedFS 4.05, que además la
  entiende (decisión D-15 de la bitácora).
- **RabbitMQ con sonda de puerto.** `rabbitmq-diagnostics` corre como root; si se adelanta al servidor, crea la
  cookie de Erlang con dueño root y RabbitMQ no arranca.
- **El exchange aparece unos segundos después.** `prestamos-service` lo declara al abrir la conexión, en el
  primer ciclo del buzón de eventos (cada 5 s), no al arrancar.
