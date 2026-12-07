
# GestiLab

**Sistema de préstamo de equipos de laboratorio.**

GestiLab es un sistema desarrollado por el equipo TEDE-SOFT para gestionar el inventario y los préstamos de equipos de laboratorio, controlar quién tiene cada unidad y durante cuánto tiempo, y conservar evidencias fotográficas de las entregas y devoluciones. Su atributo de calidad es la **modificabilidad (RQ-01)**, que busca facilitar la incorporación de nuevos tipos de equipo y sus reglas de préstamo sin modificar innecesariamente el código existente.

> Desarrollo de Software III · Equipo TEDE-SOFT · Atributo de calidad: **Modificabilidad (RQ-01)**.


[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=GestiLab_gestilab&metric=alert_status)](https://sonarcloud.io/dashboard?id=GestiLab_gestilab)

## Calidad del código

El proyecto utiliza SonarCloud para el análisis estático
de inventario-service, prestamos-service y el cliente Angular.

El análisis se ejecuta automáticamente mediante GitHub Actions
e integra los informes de cobertura JaCoCo y LCOV.

[Consultar resultados en SonarCloud](https://sonarcloud.io/dashboard?id=GestiLab_gestilab)


## Arquitectura

GestiLab utiliza una arquitectura de dos microservicios independientes, cada uno con su propia base de datos. Se comunican mediante HTTP cuando necesitan una respuesta inmediata y mediante eventos cuando la información puede actualizarse de forma asíncrona.


```mermaid
flowchart LR
    UI["Cliente Angular"] -->|HTTP| P["prestamos-service"]
    P -->|"GET /unidades/{id}"| I["inventario-service"]
    UI -->|"HTTP (catálogo y administración)"| I
    P -.->|"Evento UnidadCambioDeEstado"| B[("Corredor de mensajes")]
    B -.-> I
    P --- PDB[("BD de préstamos")]
    I --- IDB[("BD de inventario")]
    P --- S3[("Almacenamiento de objetos")]
    K["Keycloak"] -.->|"Emite el token"| UI
```

| Servicio | Responsabilidad |
|---|---|
| `inventario-service` | Gestiona los tipos de equipo, las unidades, sus estados, el historial y las reglas de préstamo de cada tipo. |
| `prestamos-service` | Gestiona las solicitudes, las entregas, las devoluciones, los retrasos y el límite de unidades prestadas por persona. |

**Principio de diseño:** la duración máxima del préstamo y la necesidad de autorización previa son reglas asociadas al tipo de equipo y se administran en `inventario-service`. El servicio de préstamos consulta estas reglas y las aplica sin depender de una lista fija de tipos de equipo. Esta decisión favorece la modificabilidad y está registrada en `docs/bitacora.md` (D-01).


## Estructura del repositorio

```text
gestilab/
├── inventario-service/        # Tipos, unidades, estados y reglas
├── prestamos-service/         # Solicitudes, entregas, devoluciones y retrasos
├── k8s/                       # Despliegue en Kubernetes local con kind (ver k8s/README.md)
├── docs/
│   ├── contrato/
│   │   └── openapi.yaml       # Contrato de GET /unidades/{id}
│   ├── guia-errores.md        # Formato común de errores
│   └── bitacora.md            # Decisiones de diseño
└── README.md
```

Cada servicio tiene su propia carpeta, su propio `pom.xml` y su propia base de datos. **Ningún servicio consulta directamente las tablas del otro**: cuando necesita información externa a su responsabilidad, la solicita mediante HTTP o la recibe a través de un evento.

## Versiones y herramientas

El equipo utilizará las siguientes versiones de referencia:

| Herramienta | Versión |
|---|---|
| Java (Eclipse Temurin JDK) | 21 LTS |
| Maven | 3.9.x |
| Spring Boot | 3.5.16 |
| PostgreSQL | 16 (`postgres:16-alpine`) |
| Docker | Versión compatible con Docker Compose |
| Git | 2.x |

**Spring Boot:** la versión de referencia es la **3.5.16**, la misma en `inventario-service` y en `prestamos-service`. Los servicios nuevos deben usarla también.

Imágenes de referencia para Docker y CI:

- Compilación: `maven:3.9-eclipse-temurin-21-alpine`
- Ejecución: `eclipse-temurin:21-jre-alpine`
- Base de datos: `postgres:16-alpine`

Acciones previstas para GitHub Actions: `actions/checkout@v4`, `actions/setup-java@v4`, `actions/setup-node@v4` (job `cliente`), `actions/upload-artifact@v4` (informe de la matriz de autorización, SCRUM-20) y `docker/build-push-action@v6`. La publicación de imágenes se realizará en GitHub Container Registry (GHCR).

## Puertos

| Servicio | API REST | Actuator |
|---|---:|---:|
| `inventario-service` | 8080 | 8081 |
| `prestamos-service` | 8090 | 8091 |

La API REST atiende a los clientes. Actuator expone datos de salud y operación del servicio; va en otro puerto para que esos datos no queden expuestos en el mismo puerto de la API.

## Convenciones de código

- **Organización por capas:** `domain/` contiene la lógica del dominio y sus excepciones; `delivery/` contiene los controladores REST y el manejo de errores.
- **Separación de responsabilidades:** el dominio no debe depender de la capa `delivery/`.
- **Rutas REST:** utilizar el prefijo `/api/v1/` seguido del nombre del servicio y del recurso.
- **Manejo de errores:** seguir el formato definido en `docs/guia-errores.md`.
- **Variables de entorno:** almacenar las credenciales y las URL de conexión en variables de entorno.
- **Protección de secretos:** no subir archivos `.env` al repositorio. Mantener un `.env.example` con los nombres de las variables y valores de ejemplo sin credenciales reales.

## Flujo de trabajo en equipo

1. `main` debe mantenerse compilable y con las pruebas aprobadas. No se permite hacer `push` directo a esta rama.
2. Cada tarea se desarrolla en una rama corta y específica, por ejemplo, `docs/acuerdos-previos` o `feat/contrato-unidad`.
3. Todos los cambios se integran mediante *pull requests*, revisados y aprobados por al menos una persona distinta de quien realizó el cambio.
4. Los commits deben tener mensajes claros y utilizar los siguientes prefijos:
   - `feat:` nuevas funcionalidades.
   - `fix:` correcciones de errores.
   - `docs:` cambios en la documentación.
   - `test:` incorporación o modificación de pruebas.
   - `ci:` cambios en integración continua.

## Documentación

| Documento | Propósito |
|---|---|
| [`docs/contrato/openapi.yaml`](docs/contrato/openapi.yaml) | Define el contrato del endpoint `GET /unidades/{id}`. |
| [`docs/guia-errores.md`](docs/guia-errores.md) | Define el formato común de errores y su catálogo. |
| [`docs/bitacora.md`](docs/bitacora.md) | Registra las decisiones de diseño, sus justificaciones y las alternativas descartadas. |



## Docker multi-stage e integración continua (CI)

Utiliza Docker y GitHub Actions para automatizar la compilación, las pruebas y la construcción de imágenes de sus dos microservicios: `inventario-service` y `prestamos-service`.

### Construcción de imágenes Docker

Cada microservicio cuenta con un Dockerfile multi-stage que utiliza dos etapas:

1. **Compilación:** utiliza Maven 3.9 y Java 21 para generar el archivo JAR.
2. **Ejecución:** utiliza Eclipse Temurin 21 JRE, incluyendo únicamente lo necesario para ejecutar la aplicación.

Para construir las imágenes desde la raíz del proyecto:

```bash
docker build -t gestilab/inventario-service:local ./inventario-service
docker build -t gestilab/prestamos-service:local ./prestamos-service
```

### Verificación de salud

Se comprobó el funcionamiento de ambos microservicios mediante Spring Boot Actuator, utilizando sus respectivos puertos de administración.

| Microservicio | Endpoint                      | Resultado     |
|---------------|-------------------------------|---------------|
| Inventario    | `http://localhost:8081/salud` | HTTP 200 - UP |
| Préstamos     | `http://localhost:8091/salud` | HTTP 200 - UP |

**Requisito:** `/salud` incluye la conexión a PostgreSQL, por lo que el contenedor necesita una base de datos accesible. Por defecto la aplicación apunta a `localhost:15433` (inventario) o `localhost:15434` (préstamos); en un contenedor hay que indicar la conexión con variables de entorno:

```bash
docker run --rm -e DB_URL=jdbc:postgresql://<host>:5432/inventario_db \
  -e DB_USERNAME=<usuario> -e DB_PASSWORD=<clave> \
  -p 8080:8080 -p 8081:8081 gestilab/inventario-service:local
```

### Pruebas automatizadas

GitHub Actions ejecuta automáticamente el workflow `CI - GestiLab` en cada push y pull request.

El job `test` compila ambos servicios y ejecuta sus pruebas mediante Maven.

**Resultados históricos de la primera configuración del CI (Sprint 1):**

- Inventario: 5 pruebas aprobadas.
- Préstamos: 7 pruebas aprobadas.
- Total: 12 pruebas aprobadas, sin fallos ni errores.

Las cifras actuales están en el [resumen de cobertura](docs/cobertura/resumen.md).

El job `docker-build` construye las imágenes de ambos servicios cuando las pruebas finalizan correctamente, levanta cada contenedor contra un PostgreSQL de servicio y verifica que `/salud` responda. Las imágenes no se publican en ningún registro.

### Protección de la rama principal

La rama `main` está protegida mediante un *ruleset* de GitHub (`protección-main`, *Settings → Rules*). Exige integrar por Pull Request, que el job `test` termine satisfactoriamente con la rama al día respecto a `main`, y prohíbe borrar la rama y reescribir su historia (*force push*). El número de aprobaciones requeridas está configurado en 1; la revisión por pares sigue siendo parte del flujo de trabajo del equipo. Los pushes a otras ramas no se bloquean: ahí el CI solo informa el resultado.

### Evidencias de GitHub Actions

**Ejecución exitosa en la rama de desarrollo:**

https://github.com/GestiLab/gestilab/actions/runs/41661131559

**Detección de fallo intencional (CA-5):**

https://github.com/GestiLab/gestilab/actions/runs/41664259606

Se implementó una prueba JUnit con un fallo controlado en la rama `test/ci-fallo-controlado`. GitHub Actions detectó el error y finalizó el job `test` con estado `failure`, demostrando el funcionamiento del mecanismo de detección de errores.

Esta rama de ensayo no debe integrarse en `main`.

**Ejecución exitosa en main (CA-6):**

https://github.com/GestiLab/gestilab/actions/runs/41768866853

Ejecución del workflow `CI - GestiLab` sobre `main` con todo integrado (commit `cfd842b`): los jobs `test` y `docker-build` de ambos servicios terminaron en verde.

### Tecnologías utilizadas

- Java 21
- Spring Boot 3.5.16
- Maven 3.9
- Docker multi-stage
- GitHub Actions
- JUnit 5
- PostgreSQL 16


## Infraestructura local con Docker Compose

El archivo `compose.yaml` en la raíz levanta toda la infraestructura del sistema con un solo comando: las dos bases PostgreSQL 16, Keycloak (con el realm `gestilab` importado), RabbitMQ y SeaweedFS 4.05 (con el bucket `gestilab-fotos` creado automáticamente).

### Puesta en marcha

1. Instala Git, Docker con Docker Compose, Python 3 (para comprobar los tokens), Node.js 24 con npm
   y Java 21 si vas a ejecutar la prueba de humo. Clona el repositorio y entra en su raíz:

   ```bash
   git clone https://github.com/GestiLab/gestilab.git
   cd gestilab
   ```

   Si deseas cambiar puertos o credenciales de ejemplo, copia la plantilla:
   ```bash
   cp .env.example .env
   ```
   > El archivo `.env` está ignorado en `.gitignore` y **nunca** debe subirse al repositorio.

2. Levanta el backend y su infraestructura. En el primer arranque, Keycloak y RabbitMQ pueden
   tardar mientras preparan el realm y los datos. Los puertos se publican en la interfaz local del host.
   ```bash
   docker compose up -d --build --wait
   ```
   Si el comando termina con error, revisa primero el estado y el registro del servicio que falló:
   ```bash
   docker compose ps -a
   docker compose logs <servicio>
   ```
   Si el registro avanza sin errores (por ejemplo, Keycloak importando el realm en un equipo muy
   cargado), el servicio solo superó el tiempo de su healthcheck: repite el mismo comando, que
   conserva lo ya iniciado. Si el registro muestra un error, corrígelo antes de repetir.

3. Ejecuta `docker compose ps -a`. Los dos microservicios deben estar saludables y `seaweedfs-init` debe terminar con código 0. Comprueba también `http://localhost:8081/salud` y `http://localhost:8091/salud`, y los tokens de prueba de Keycloak:

   ```bash
   python3 keycloak/verificar_tokens.py
   ```

   En Windows (PowerShell) usa `python keycloak\verificar_tokens.py`, o `py keycloak\verificar_tokens.py`
   si instalaste Python desde python.org. Este script y el cliente Angular usan los puertos por omisión
   (Keycloak en 8180 y las API en 8080 y 8090); si los cambias en `.env`, la prueba de humo se
   configura con sus variables `HUMO_*`.

   Desde la raíz, inicia Angular:

   ```bash
   cd cliente
   npm ci
   npm start
   ```

   Abre [el cliente local](http://localhost:4200/) e inicia sesión con una de las cuentas de ejemplo del [realm de desarrollo](keycloak/README.md):

   | Cuenta de ejemplo | Contraseña de ejemplo | Rol |
   |---|---|---|
   | `usuario.prueba` | `Usuario123!` | Consulta el catálogo, solicita unidades y ve sus préstamos. |
   | `auxiliar.prueba` | `Auxiliar123!` | Administra unidades y atiende solicitudes, entregas y devoluciones. |

   Son valores de ejemplo del [realm de desarrollo](keycloak/README.md) y solo sirven en el entorno local.
   El despliegue público usa otras cuentas, que no se publican en el repositorio.

4. Con todo en marcha, ejecuta la [prueba de humo](#prueba-de-humo-local) antes de detener el sistema.

5. Para detener conservando los datos de las bases y el realm:
   ```bash
   docker compose down
   ```
   > Si actualizas `keycloak/gestilab-realm.json` y necesitas reimportarlo desde cero, usa `docker compose down -v`.
   > **Cuidado:** `-v` elimina los volúmenes, es decir, todos los datos de las bases, el realm, RabbitMQ y las fotografías.

### Puertos de la infraestructura

| Servicio | Puerto en host | Uso |
|---|---:|---|
| `postgres-inventario` | `25433` | Base `inventario_db` |
| `postgres-prestamos` | `25434` | Base `prestamos_db` |
| `keycloak` | `8180` | Emisor de tokens (`http://localhost:8180/realms/gestilab`) |
| `rabbitmq` | `5672` / `15672` | Broker AMQP / Consola web (`gestilab` / `gestilab-prueba`) |
| `seaweedfs` | `8333` | Pasarela S3 (bucket `gestilab-fotos`) |

Los microservicios publican su API y su salud en `8080`/`8081` (inventario) y `8090`/`8091` (préstamos).
Préstamos consulta a inventario por la red de Compose y espera la creación del bucket. Los servicios validan
el emisor que ve el navegador (`localhost` y el puerto publicado por defecto). Consultan las llaves por el
nombre interno `keycloak`. Si cambias el emisor, configura la misma dirección pública en Angular y en
`KEYCLOAK_ISSUER_URI`. Los orígenes CORS de ambos servicios salen de `GESTILAB_CORS_ORIGINS`.

El Compose raíz es para desarrollo. Para levantar solo la infraestructura, selecciona los servicios
`postgres-inventario postgres-prestamos keycloak rabbitmq seaweedfs-init` al ejecutar `docker compose up`.
Si también vas a ejecutar un microservicio fuera de Compose, reserva sus puertos para esa instancia.

### Convivencia con los `compose.yml` de cada servicio

- Cada microservicio conserva su propio `compose.yml` (`inventario-service/compose.yml` en el puerto **`15433`** y `prestamos-service/compose.yml` en el **`15434`**) para desarrollar un servicio aislado solo con su base de datos.
- **¿Pueden convivir al mismo tiempo?** **Sí.** El `compose.yaml` de la raíz usa nombres de servicio y puertos distintos (`25433` y `25434`), por lo que las bases locales y la infraestructura raíz pueden estar levantadas simultáneamente sin chocar.
- **Cuándo usar cada uno:**
  - Usa `inventario-service/compose.yml` o `prestamos-service/compose.yml` cuando solo necesites ese servicio con su base de datos.
  - Usa el `compose.yaml` de la raíz cuando necesites Keycloak, RabbitMQ y SeaweedFS además de ambas bases. Si corres los servicios en local contra esta infraestructura raíz, configura:
    - **Inventario:** `DB_URL=jdbc:postgresql://localhost:25433/inventario_db`, `RABBITMQ_USER=gestilab`, `RABBITMQ_PASSWORD=gestilab-prueba`
    - **Préstamos:** `DB_URL=jdbc:postgresql://localhost:25434/prestamos_db`, `RABBITMQ_USER=gestilab`, `RABBITMQ_PASSWORD=gestilab-prueba`, `FOTOS_S3_HABILITADO=true`, `FOTOS_S3_BUCKET=gestilab-fotos`, `FOTOS_S3_ENDPOINT=http://localhost:8333`, `AWS_ACCESS_KEY_ID=gestilab`, `AWS_SECRET_ACCESS_KEY=gestilab-prueba`
    - **`keycloak/compose.yml` (Keycloak suelto):** publica Keycloak en el mismo puerto **`8180`** que el `compose.yaml` de la raíz, por lo que **no pueden estar levantados a la vez**. Si necesitas la infraestructura completa, usa solo el `compose.yaml` de la raíz, que ya incluye Keycloak con el realm `gestilab`. Usa `keycloak/compose.yml` únicamente si quieres Keycloak solo, y bájalo antes de levantar el de la raíz:
      ```bash
      docker compose -f keycloak/compose.yml down
      docker compose up -d --build --wait
      ```



## Validación para la entrega

### Prueba de humo local

Desde la raíz, con Docker Compose saludable y Java 21:

```bash
java scripts/PruebaHumo.java --entorno-pruebas
```

Usa datos sintéticos en un entorno aislado. El guion crea una unidad y un préstamo,
consulta los dos roles de Keycloak, verifica 401, 403 y 200 en la misma ruta,
autoriza la solicitud, entrega y devuelve con una fotografía, y comprueba el
cambio de estado en inventario por RabbitMQ. Si algo falla, indica el paso y
termina con un código distinto de cero. La ejecución no imprime tokens ni contraseñas.

Los puertos predeterminados corresponden al Compose de la raíz. Si cambian, configura
`HUMO_KEYCLOAK_URL`, `HUMO_INVENTARIO_URL`, `HUMO_PRESTAMOS_URL`,
`HUMO_SALUD_INVENTARIO` y `HUMO_SALUD_PRESTAMOS`. Las dos API deben incluir
su base `/api/v1/...` y las URL de salud deben terminar en `/salud`.
Si las cuentas del realm de pruebas son distintas, configúralas mediante
`HUMO_USUARIO`, `HUMO_CLAVE_USUARIO`, `HUMO_AUXILIAR` y `HUMO_CLAVE_AUXILIAR`.

Si falla la obtención de tokens, confirma que Keycloak terminó de importar el
realm `gestilab`, que se puede consultar su documento de descubrimiento en el
puerto configurado y que el cliente local `gestilab-verificacion` permite usar
las cuentas de prueba. El frontend usa `gestilab-web` con código de autorización y PKCE.

La misma prueba se puede ejecutar contra el clúster de [Kubernetes](k8s/README.md) con
`kubectl port-forward`. En Windows, usa `127.0.0.1` en las URL y puertos libres en IPv4:
si otro contenedor publica el mismo puerto, `localhost` puede llegar a ese contenedor.

### CI, cobertura y mediciones

- [Ejecución verde de CI en main](https://github.com/GestiLab/gestilab/actions/runs/47738813057) (commit `dc4104a`, el sistema final).
- [Análisis de calidad en SonarCloud](https://sonarcloud.io/dashboard?id=GestiLab_gestilab).
- Informes completos de cobertura (JaCoCo y LCOV): [artefacto `informes-cobertura`](https://github.com/GestiLab/gestilab/actions/runs/47738813057/artifacts/16024929508) de esa ejecución. GitHub lo conserva hasta el 6 de enero de 2027.

[Resumen de cobertura](docs/cobertura/resumen.md): líneas 96,74 % en `inventario-service`,
94,83 % en `prestamos-service` y 99,20 % en `cliente`; dominio 100 % y 95,23 %.

| Requisito | Procedimiento | Resultado disponible |
|---|---|---|
| RQ-01 Modificabilidad | [Medir RQ-01](docs/mediciones/rq-01/README.md) | [Cumple](docs/mediciones/rq-01/README.md#tabla-final) (corrida oficial del 6 de diciembre de 2026 sobre la etiqueta `rq01-base`, commit `0a3e361`, con el sistema levantado con `docker compose`): 0 archivos modificados en `prestamos-service`, 0 archivos de código y 0 registros de datos nuevos en `inventario-service`, tipo operativo en 2 s y préstamo de 5 días con autorización correcto, con las pruebas de los dos servicios en verde. [Resultados](docs/mediciones/rq-01/resultados/resumen.md). |
| RQ-02 Testabilidad | [Medir RQ-02](docs/mediciones/rq-02/README.md) | [Cumple las cinco mediciones](docs/mediciones/rq-02/README.md#tabla-final) (corrida del 6 de diciembre de 2026, commit `4072c2a`, con RF-10, las fechas reales y el código de la unidad): cobertura del dominio de 100,0 % en `inventario-service` y 95,2 % en `prestamos-service`, conjunto completo en 24 s y 36 s, 0 llamadas al reloj del sistema, resultado idéntico con la fecha adelantada un año y regla del retraso invertida detectada por 7 pruebas. Más detalle en el [resumen de cobertura](docs/cobertura/resumen.md). |
| RQ-03 Seguridad | [Medir RQ-03](docs/mediciones/rq-03/README.md) | [Cumple los seis criterios y las cuatro pruebas complementarias](docs/mediciones/rq-03/resultados/informe.md) (corrida con `docker compose`): 11 de 11 rutas del auxiliar con 403, 16 de 16 filas de la matriz y 19 de 19 peticiones sin token válido con 401. La misma medición contra el clúster de Kubernetes también cumple los diez puntos: [informe](docs/mediciones/rq-03/resultados-k8s/informe.md). |

### Despliegue

| Componente | URL |
|---|---|
| Cliente Angular | [gestilab-tedesoft3.pages.dev](https://gestilab-tedesoft3.pages.dev) |
| API de inventario | `https://desktop-sllfeu5.tail95e132.ts.net/api/v1/inventario-service` |
| API de préstamos | `https://desktop-sllfeu5.tail95e132.ts.net/api/v1/prestamos-service` |
| Keycloak (emisor) | `https://desktop-sllfeu5.tail95e132.ts.net/realms/gestilab` |

El workflow de Cloudflare Pages compila el cliente con estas tres URL, guardadas como variables
del repositorio, y comprueba que el compilado no apunte a `localhost`.

El backend (los dos servicios, sus bases PostgreSQL, Keycloak, RabbitMQ y SeaweedFS) corre en el
clúster kind de un equipo del grupo, según el [procedimiento de Kubernetes](k8s/README.md). Un
proxy Nginx dentro del clúster publica solo las dos API y el realm `gestilab`: la administración
de Keycloak, las bases, RabbitMQ y SeaweedFS responden 404 desde fuera. Tailscale Funnel lleva el
HTTPS público hasta ese proxy mediante `kubectl port-forward`. Las API solo aceptan el origen de
Pages (CORS) y el cliente inicia sesión con código de autorización y PKCE. El despliegue público
tiene sus propias cuentas de demostración; sus contraseñas no se publican en el repositorio.

Limitaciones actuales del alojamiento:

- Responde solo mientras ese equipo está encendido y con el `port-forward` activo; tras un
  reinicio hay que volver a levantar el clúster, el `port-forward` y el túnel.
- El proxy (`k8s/proxy.yaml`), el realm (`keycloak/gestilab-realm.json`) y los pasos del túnel ya están en el
  repositorio ([Acceso externo](k8s/README.md#acceso-externo), SCRUM-42). Lo que no se versiona es el túnel en
  sí, que el equipo levanta a mano con su propia URL pública. Si se vuelve a desplegar sin `URL_PUBLICA`, los
  servicios vuelven a esperar el emisor local (`http://localhost:8180`) y el inicio de sesión público deja de
  funcionar hasta repetir el paso 2 de esa guía.
- Un clúster en la nube queda fuera del alcance del proyecto.

## Equipo

**TEDE-SOFT**

Proyecto académico de la asignatura Desarrollo de Software III.
