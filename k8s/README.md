# GestiLab en Kubernetes

Despliegue completo del backend en un clúster Kubernetes local con [kind](https://kind.sigs.k8s.io/) (SCRUM-41 +
SCRUM-42): bases de datos, Keycloak con seguridad de roles, RabbitMQ con el evento entre servicios, SeaweedFS 4.05,
CORS para el cliente publicado y un proxy que publica solo las API y el realm.

## Qué levanta

Todo queda en el espacio de nombres `gestilab`.

| Pieza | Imagen | Tipo | Puertos dentro del clúster |
|---|---|---|---|
| `postgres-inventario` | `postgres:16-alpine` | StatefulSet con volumen de 1 GiB | 5432 |
| `postgres-prestamos` | `postgres:16-alpine` | StatefulSet con volumen de 1 GiB | 5432 |
| `keycloak` | `quay.io/keycloak/keycloak:26.0.8` | Deployment, realm importado desde `keycloak/gestilab-realm.json` | 8080, 9000 (`/health/ready`) |
| `rabbitmq` | `rabbitmq:3.13-management-alpine` | Deployment (los eventos pendientes viven en la base de préstamos) | 5672, 15672 |
| `seaweedfs` | `chrislusf/seaweedfs:4.05` | StatefulSet con volumen de 2 GiB, pasarela S3 | 8333 (S3) |
| `crear-bucket-fotos` | `chrislusf/seaweedfs:4.05` | Job que crea el bucket `gestilab-fotos` | |
| `inventario-service` | `gestilab/inventario-service:local` | Deployment, imagen de su `Dockerfile` | 8080 (API), 8081 (`/salud`) |
| `prestamos-service` | `gestilab/prestamos-service:local` | Deployment, imagen de su `Dockerfile` | 8090 (API), 8091 (`/salud`) |
| `proxy-publico` | `nginx:1.27-alpine` | Deployment, configuración en `k8s/proxy.yaml` | 8000 |

Cada servicio espera a sus dependencias antes de arrancar y tiene sondas sobre `/salud`. La configuración va en un
ConfigMap por servicio (las mismas variables que leen sus `application.properties`) y las credenciales en el Secret
`gestilab-credenciales`.

## Variables de seguridad, evento y CORS

Están en `k8s/kustomization.yaml` (ConfigMaps `inventario-config` y `prestamos-config`) y valen para los dos
servicios.

| Variable | Valor por defecto en el clúster | Para qué |
|---|---|---|
| `KEYCLOAK_ISSUER_URI` | `http://localhost:8180/realms/gestilab` | El `iss` que debe traer el token. Es la dirección con la que el navegador o el guion pide el token. |
| `KEYCLOAK_JWK_SET_URI` | `http://keycloak:8080/realms/gestilab/protocol/openid-connect/certs` | De dónde descargan las claves públicas, por la red interna del clúster. |
| `RABBITMQ_HOST`, `RABBITMQ_PORT` | `rabbitmq`, `5672` | Corredor del evento. Inventario declara la cola `inventario.unidad-estado` y préstamos publica en el exchange `gestilab.unidades.eventos`. |
| `RABBITMQ_USER`, `RABBITMQ_PASSWORD` | del Secret (`valores-de-prueba.env`) | Credenciales del corredor. |
| `GESTILAB_CORS_ORIGINS` | `http://localhost:4200,https://gestilab-tedesoft3.pages.dev` | Orígenes permitidos; incluye la URL pública del cliente. Las mismas URL están en `redirectUris`, `webOrigins` y `post.logout.redirect.uris` del cliente `gestilab-web` en `keycloak/gestilab-realm.json`. |

`desplegar.sh` cambia el emisor y los orígenes sin tocar los archivos:

```bash
URL_PUBLICA=https://<host-publico> ./k8s/desplegar.sh          # emisor = <URL_PUBLICA>/realms/gestilab
GESTILAB_CORS_ORIGINS=https://otro-cliente.example ./k8s/desplegar.sh
```

Sin esas variables, el despliegue vuelve a los valores de la tabla.

## Requisitos

- Docker Desktop encendido, con al menos 6 GB de memoria asignada. El clúster completo usa unos 2,3 GB.
- `kind` (`brew install kind`) y `kubectl`.
- `curl` y `jq` para el guion de comprobación; Java 21 y `python3` para la prueba de humo y la medición.
- En Windows, los guiones se ejecutan desde WSL o Git Bash.

## Desplegar

```bash
./k8s/desplegar.sh
```

Crea el clúster `gestilab` si no existe, construye las dos imágenes, las carga en el clúster, aplica los manifiestos
y espera a que todo quede listo. La primera vez tarda unos 2 minutos, más la construcción de las imágenes. Se puede
repetir: lo que ya existe no se duplica y los servicios se reinician con la imagen nueva. Con `SIN_IMAGENES=1` no
reconstruye las imágenes.

Los manifiestos se aplican con kustomize (`kubectl apply -k k8s/`). El ConfigMap del realm lo crea el guion, porque
kustomize no lee archivos fuera de `k8s/` y el realm tiene una sola fuente: `keycloak/gestilab-realm.json`.

## Comprobar

```bash
./k8s/comprobar.sh
```

Recorre los pasos contra el clúster y termina con error en el primero que falle, diciendo cuál:

1. El clúster y el espacio de nombres existen.
2. Todas las piezas están listas y el bucket está creado.
3. Abre `port-forward` a inventario (18080), préstamos (18090) y Keycloak (18180).
4. Pide tokens reales de `usuario.prueba` y `auxiliar.prueba`, y comprueba que el `iss` del token es igual al
   `KEYCLOAK_ISSUER_URI` que ven los dos servicios.
5. Sin token responde 401 (inventario y préstamos) y con el rol equivocado responde 403 (en los dos servicios).
6. CORS acepta `https://gestilab-tedesoft3.pages.dev` y rechaza otros orígenes, en los dos servicios.
7. El proxy público llega a las dos API y al realm `gestilab`, y responde 404 en `/admin/` y en el realm `master`.
8. El catálogo trae los datos sembrados (120 unidades).
9. Solicita una unidad disponible de un tipo sin autorización previa.
10. La entrega con foto, la foto recuperada idéntica byte a byte desde SeaweedFS y la unidad `PRESTADA` en
    inventario en menos de 5 s (por el evento).
11. La devolución con foto y la unidad `DISPONIBLE` en menos de 5 s.

## Prueba de humo y medición de seguridad

```bash
./k8s/humo-y-medicion.sh                 # las dos
SOLO=humo ./k8s/humo-y-medicion.sh       # solo la prueba de humo (SCRUM-33)
SOLO=medicion ./k8s/humo-y-medicion.sh   # solo la medición RQ-03 (SCRUM-27)
```

El guion abre `port-forward` a los puertos de siempre (8080, 8081, 8090, 8091 y 8180) y ejecuta
`scripts/PruebaHumo.java` y `docs/mediciones/rq-03/medir.py`. Los puertos deben estar libres: el `iss` del token
depende del host y puerto por el que se pide, y debe coincidir con `KEYCLOAK_ISSUER_URI`. Como `medir.py` lee los
registros de los servicios para el CA-3, el guion los sigue con `kubectl logs -f` y se los entrega como archivos
(`MEDIR_LOG_INVENTARIO` y `MEDIR_LOG_PRESTAMOS`). El informe queda en
`docs/mediciones/rq-03/resultados-k8s/` para no pisar el de `docker compose`.

La medición espera una base limpia (`usuario.prueba` sin tres préstamos activos). Si hace falta, se recrea todo:

```bash
kind delete cluster --name gestilab && ./k8s/desplegar.sh
```

## Acceso externo

### Local, con `port-forward`

```bash
kubectl --context kind-gestilab -n gestilab port-forward service/inventario-service 8080:8080
kubectl --context kind-gestilab -n gestilab port-forward service/prestamos-service 8090:8090
kubectl --context kind-gestilab -n gestilab port-forward service/keycloak 8180:8080
```

Con eso, las rutas de los README de cada servicio, `keycloak/verificar_tokens.py` y la medición funcionan igual que
en local, y el cliente en `http://localhost:4200` se conecta sin cambios.

### Cliente publicado en Cloudflare Pages (`https://gestilab-tedesoft3.pages.dev`)

El cliente necesita **una URL base HTTPS** de la que cuelguen las dos API y Keycloak. `proxy-publico` la ofrece:

| Ruta | Va a |
|---|---|
| `/api/v1/inventario-service/...` | `inventario-service` |
| `/api/v1/prestamos-service/...` | `prestamos-service` |
| `/realms/gestilab/...` y `/resources/...` | `keycloak` (inicio de sesión y descubrimiento) |
| cualquier otra | 404 (consola de administración de Keycloak, realm `master`, bases, RabbitMQ y SeaweedFS no se publican) |

1. Reenvía el proxy y publícalo con un túnel HTTPS (una de las dos formas):

   ```bash
   kubectl --context kind-gestilab -n gestilab port-forward service/proxy-publico 8000:8000
   tailscale funnel 8000                       # o:  cloudflared tunnel --url http://localhost:8000
   ```

   Anota la URL HTTPS que te da, por ejemplo `https://equipo.tail1234.ts.net` (sin barra final).

2. Redespliega para que los servicios esperen el emisor público:

   ```bash
   URL_PUBLICA=https://equipo.tail1234.ts.net SIN_IMAGENES=1 ./k8s/desplegar.sh
   ```

3. Comprueba desde fuera (el emisor debe ser exactamente `$URL/realms/gestilab`):

   ```bash
   URL=https://equipo.tail1234.ts.net
   curl -s $URL/realms/gestilab/.well-known/openid-configuration | jq -r .issuer
   curl -s -o /dev/null -w '%{http_code}\n' $URL/api/v1/inventario-service/unidades   # 401 sin token
   curl -s -o /dev/null -w '%{http_code}\n' $URL/admin/                               # 404
   curl -s -o /dev/null -w '%{http_code}\n' $URL/realms/master/.well-known/openid-configuration  # 404
   ```

4. En GitHub (*Settings → Secrets and variables → Actions → Variables*) define estas tres variables y ejecuta el
   workflow `Despliegue Cliente Angular - Cloudflare Pages`:

   | Variable | Valor |
   |---|---|
   | `GESTILAB_INVENTARIO_API_URL` | `$URL/api/v1/inventario-service` |
   | `GESTILAB_PRESTAMOS_API_URL` | `$URL/api/v1/prestamos-service` |
   | `GESTILAB_KEYCLOAK_ISSUER` | `$URL/realms/gestilab` |

Mientras el `port-forward` y el túnel estén activos el cliente responde; si se apagan, hay que volver a levantarlos.
Si cambia la URL del túnel, repite los pasos 2 y 4.

## Borrar

```bash
kubectl --context kind-gestilab delete -k k8s/   # la aplicación y sus datos
kind delete cluster --name gestilab               # el clúster completo
```

## Credenciales

`k8s/valores-de-prueba.env` tiene credenciales de prueba para este clúster local y nada más. Para cualquier otro
entorno se reemplaza por un archivo propio que no se versiona. Las cuentas de `usuario.prueba` y `auxiliar.prueba`
del realm son de prueba: en un despliegue público conviene cambiarlas o quitar el cliente `gestilab-verificacion`
(permite pedir tokens con contraseña).

## Problemas conocidos y por qué

- **Fotos sin envoltura `aws-chunked`.** Por defecto el SDK de AWS sube con esa codificación (trozos firmados y un
  checksum al final) y SeaweedFS 3.97 la guardaba tal cual: la foto recuperada no era la imagen. Hay dos defensas:
  `prestamos-service` ya sube la foto sin esa envoltura y se usa SeaweedFS 4.05, que además la entiende (decisión
  D-15 de la bitácora).
- **RabbitMQ con sonda de puerto.** `rabbitmq-diagnostics` corre como root; si se adelanta al servidor, crea la
  cookie de Erlang con dueño root y RabbitMQ no arranca.
- **El exchange aparece unos segundos después.** `prestamos-service` lo declara al abrir la conexión, en el primer
  ciclo del buzón de eventos (cada 5 s), no al arrancar.
- **El emisor depende de por dónde se pida el token.** Por `port-forward` es `http://localhost:8180/realms/gestilab`;
  por el proxy público es `<URL_PUBLICA>/realms/gestilab`. Los servicios solo aceptan el configurado en
  `KEYCLOAK_ISSUER_URI`: un token pedido por otra dirección responde 401.

## Fuera de alcance

Autoescalado, observabilidad, despliegue continuo y clúster en la nube.
