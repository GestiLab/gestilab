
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

**Resultados de las pruebas locales:**

- Inventario: 5 pruebas aprobadas.
- Préstamos: 7 pruebas aprobadas.
- Total: 12 pruebas aprobadas, sin fallos ni errores.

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

1. *(Opcional)* Si deseas cambiar puertos o credenciales de ejemplo, copia la plantilla:
   ```bash
   cp .env.example .env
   ```
   > El archivo `.env` está ignorado en `.gitignore` y **nunca** debe subirse al repositorio.

2. Levanta el backend y su infraestructura. En el primer arranque, Keycloak y RabbitMQ pueden
   tardar mientras preparan el realm y los datos. Los puertos se publican en la interfaz local del host.
   ```bash
   docker compose up -d --build --wait
   ```

3. Comprueba la salud e inicia sesión desde el cliente local (`npm start` en `cliente/`):
   - Inventario: `http://localhost:8081/salud`.
   - Préstamos: `http://localhost:8091/salud`.
   - Tokens de prueba de Keycloak:
   ```bash
   python3 keycloak/verificar_tokens.py
   ```

4. Para detener conservando los datos de las bases y el realm:
   ```bash
   docker compose down
   ```
   > Si actualizas `keycloak/gestilab-realm.json` y necesitas reimportarlo desde cero, usa `docker compose down -v`.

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

## Instalación desde cero

### Requisitos

- Git.
- Docker con Docker Compose.
- Java 21 para ejecutar la prueba de humo.

### Descargar el repositorio

```bash
git clone https://github.com/GestiLab/gestilab.git
cd gestilab
```

### Arranque del backend

El arranque integrado mediante Docker Compose está
pendiente de SCRUM-28 y SCRUM-32.

El procedimiento de despliegue local en Kubernetes
se encuentra en [k8s/README.md](k8s/README.md).

### Puertos y servicios

| Servicio | Dirección |
|---|---|
| Inventario | http://localhost:8080 |
| Salud de inventario | http://localhost:8081/salud |
| Préstamos | http://localhost:8090 |
| Salud de préstamos | http://localhost:8091/salud |
| Keycloak | http://localhost:8180 |
| Cliente Angular local | http://localhost:4200 |

### Usuarios de prueba

Las contraseñas siguientes son valores de ejemplo,
exclusivamente para entornos de desarrollo.

| Usuario | Contraseña de ejemplo | Rol |
|---|---|---|
| usuario.prueba | Usuario123! | usuario |
| auxiliar.prueba | Auxiliar123! | auxiliar |

Keycloak administra la identidad, los tokens JWT
y los roles de los usuarios.

RabbitMQ transporta los eventos de cambio de estado
entre los microservicios de préstamos e inventario.

## Prueba de humo (SCRUM-33)

La prueba de humo está implementada en Java 21,
utilizando HttpClient y la biblioteca estándar de Java.

Archivo: [PruebaHumo.java](scripts/PruebaHumo.java).

Con el backend integrado y saludable, ejecutar:

```bash
java scripts/PruebaHumo.java --entorno-pruebas
```

La prueba verifica:

- Salud de los microservicios.
- Obtención de tokens reales de Keycloak.
- Seguridad HTTP 401, 403 y 200.
- Solicitud de una unidad que requiere autorización.
- Autorización y conservación de fechas.
- Entrega con fotografía.
- Cambio de estado de la unidad mediante eventos.
- Devolución con fotografía.
- Consulta del listado de retrasos.

El programa devuelve código 0 si todas las
validaciones son exitosas y código 1 si alguna falla,
identificando el paso correspondiente.

No ejecutar contra producción, ya que crea datos
de prueba.

### Evidencias

- Compilación con Java 21: exitosa.
- Detección de servicios apagados: exitosa.
- Código de salida ante el fallo: 1.
- [Evidencia de fallo controlado](docs/evidencias/prueba-humo/servicios-apagados.txt).
- Ejecución integral contra el backend: pendiente.

## Informe de cobertura

Los informes se obtuvieron de GitHub Actions
mediante JaCoCo y LCOV.

| Componente | Líneas | Ramas |
|---|---:|---:|
| inventario-service | 95,45% | 88,14% |
| prestamos-service | 93,63% | 81,50% |
| Cliente Angular | 100% | 100% |

### Informes originales

- [Resumen de cobertura](docs/cobertura/resumen.md).
- [JaCoCo Inventario XML](docs/cobertura/inventario-service/jacoco.xml).
- [JaCoCo Inventario CSV](docs/cobertura/inventario-service/jacoco.csv).
- [JaCoCo Préstamos XML](docs/cobertura/prestamos-service/jacoco.xml).
- [JaCoCo Préstamos CSV](docs/cobertura/prestamos-service/jacoco.csv).
- [LCOV Angular](docs/cobertura/cliente/lcov.info).

### Integración continua y calidad

- [CI exitoso en main](https://github.com/GestiLab/gestilab/actions/runs/46119241710).
- [SonarCloud](https://sonarcloud.io/dashboard?id=GestiLab_gestilab).

## Mediciones de calidad

| Requisito | Indicador | Resultado provisional | Umbral |
|---|---|---|---|
| RQ-01 | Archivos modificados en préstamos | 0 | 0 |
| RQ-01 | Archivos de código modificados en inventario | 0 | 0 |
| RQ-01 | Registros nuevos en archivos de datos | 0 | <= 1 |
| RQ-01 | Tiempo para incorporar un tipo | 1 segundo | < 30 minutos |
| RQ-01 | Pruebas de ambos servicios | 2/2 conjuntos en verde | 2/2 |
| RQ-02 | Cobertura del dominio de inventario | 100% | >= 70% |
| RQ-02 | Cobertura del dominio de préstamos | 93,85% | >= 70% |
| RQ-02 | Tiempo de pruebas por servicio | Pendiente | < 60 segundos |
| RQ-02 | Llamadas directas al reloj del sistema | Pendiente | 0 |
| RQ-02 | Pruebas con fecha adelantada un año | Pendiente | Mismo resultado |
| RQ-02 | Inversión de la regla de retrasos | Pendiente | Al menos una prueba falla |
| RQ-03 | Matriz de autorización | Pendiente | 16/16 |
| RQ-03 | Acceso con rol incorrecto | Pendiente | HTTP 403 |
| RQ-03 | Acceso sin token | Pendiente | HTTP 401 |

Los resultados provisionales deberán actualizarse
después de integrar y medir el sistema completo.

### Procedimientos de medición

- [RQ-01: Modificabilidad](docs/mediciones/rq-01/README.md).
- [Resultados provisionales RQ-01](docs/mediciones/rq-01/resultados/resumen.md).
- [RQ-02: Testabilidad](docs/mediciones/rq-02/README.md).
- RQ-03: pendiente de SCRUM-27.

## Despliegue del sistema

- Backend: Kubernetes local mediante kind.
- [Documentación de Kubernetes](k8s/README.md).
- URL pública del cliente Angular: pendiente de SCRUM-29.
- Análisis de calidad: SonarCloud y GitHub Actions.

La validación definitiva del despliegue y la
instalación integrada permanece pendiente.



## Equipo

**TEDE-SOFT**

Proyecto académico de la asignatura Desarrollo de Software III.
