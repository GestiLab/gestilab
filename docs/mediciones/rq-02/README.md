# Medición RQ-02 · Testabilidad

Cómo medir, con números repetibles, que la capa de dominio de los dos servicios se prueba sin infraestructura
y sin depender de la fecha de la máquina. Un solo comando ejecuta las cinco mediciones y deja los resultados
como archivos.

## Cómo repetirla

Requisitos: Java 21, Maven 3.9 o más nuevo (`entorno.txt` guarda la versión usada), Docker encendido y acceso a internet la primera vez (descarga dependencias).

```bash
docs/mediciones/rq-02/medir.sh
```

Escribe en `docs/mediciones/rq-02/resultados/` (otra carpeta: `medir.sh /ruta/de/salida`). Termina con código 0 si
las cinco mediciones cumplen y con 1 si alguna falla, diciendo cuál. Tarda unos 4 minutos: corre cada servicio
una vez de calentamiento (sin medir) y otra midiendo.

Limpieza de lo que crea en Docker (opcional): `docker rmi gestilab-rq02-faketime` y `docker volume rm gestilab-rq02-m2`.

## Qué mide y cuándo cumple

| Medición | Cómo | Cumple si | Archivo |
|---|---|---|---|
| **Cobertura del dominio** (CA-1) | `mvn clean verify` de cada servicio; suma las instrucciones de los paquetes `domain` de `jacoco.csv` | ≥ 70 % en cada servicio | `cobertura.txt`, `jacoco-<servicio>.csv` |
| **Tiempo** (CA-2) | Reloj de pared del `mvn clean verify` completo, con la caché de Maven ya llena; incluye compilar | < 60 s en cada servicio | `tiempos.txt`, `maven-<servicio>.log` |
| **Sin reloj del sistema** (CA-3) | `grep -rnE` en la carpeta `domain` de cada servicio de `LocalDate.now()`, `Instant.now()`, `Clock.system…`, `System.currentTimeMillis` y similares (el patrón completo está en `medir.sh`). `now(clock)` con el reloj inyectado es válido y no cuenta; `now()` y `now(zona)` sí | 0 coincidencias | `reloj-sistema.txt` |
| **Fecha adelantada un año** (CA-4) | En un contenedor Linux con libfaketime (`FAKETIME=+365d`) corre las pruebas con la fecha normal y con la adelantada, y compara el resultado de cada clase de prueba | Mismo resultado, clase por clase, y ambas en verde | `faketime.txt`, `faketime-<servicio>-*.log` |
| **Regla invertida** (CA-5) | En una **copia** de `prestamos-service` cambia `.isBefore(hoy)` por `.isAfter(hoy)` en `PrestamoRetrasado` y corre las pruebas | Al menos una prueba falla y su nombre dice la regla (`reglaRetraso`, `Retrasos…`) | `regla-invertida.txt`, `regla-invertida.log` |

`resumen.md` junta todo en una tabla, con el commit medido y la fecha. `entorno.txt` guarda las versiones usadas.

## Cosas que conviene saber

- **El contenedor** parte de `maven:3.9-eclipse-temurin-21-alpine` (la imagen de Maven de referencia del proyecto) y
  agrega `libfaketime`; su Dockerfile está en esta carpeta y no en los servicios. La mayoría de las pruebas usan H2 y corren
  dentro del contenedor; las que necesitan Docker de verdad (Testcontainers con PostgreSQL y RabbitMQ, más tres de
  integración: 17 en `prestamos-service`, dos de ellas opcionales, y 3 en `inventario-service`; el desglose está en la
  [tabla final](#tabla-final)) **se saltan** porque dentro del contenedor no hay Docker. Se saltan
  igual con la fecha normal y con la adelantada, así que el "idéntico" cubre las demás. `faketime.txt` y `resumen.md`
  dicen cuántas se saltan por servicio y cuáles son; el informe final debe citar esa cifra. Con la fecha adelantada corre sin red (`mvn -o`), porque con otra fecha fallaría la
  validación de los certificados de descarga.
- **Si la JVM se cuelga** con libfaketime, el script lo detecta a los 15 minutos y repite con
  `FAKETIME_DONT_FAKE_MONOTONIC=1`; el archivo `faketime.txt` dice qué variante se usó.
- **La regla invertida no toca el repositorio:** trabaja en una copia temporal que borra al terminar. Si la regla
  cambia de archivo o de texto, se actualizan las tres variables `REGLA_*` al inicio de `medir.sh`; mientras no
  se encuentre el texto original, la medición falla en lugar de dar un resultado falso.
- **Se mide al final**, con el código de todas las historias ya integrado en `main`. Una corrida antes de eso sirve
  de ensayo, pero sus números no son los del informe.
- **Sistemas:** probado en macOS y Linux; en Windows se ejecuta desde WSL.
- **Los números dependen de la máquina** (sobre todo el tiempo): el informe debe decir en cuál se midió (`entorno.txt`).
  En los ensayos del 17 de noviembre de 2026 (commit `d800d59`, 10 núcleos y 7,7 GiB para Docker, como los muestra su panel), `prestamos-service`
  tardó entre 42 s y 48 s de los 60 s permitidos según la corrida: el margen es de 12 a 18 s y cada prueba nueva
  con Docker se suma a él.
- **Un hallazgo no es un fallo de la medición:** si la cobertura queda bajo 70 %, se registra como hallazgo y no se
  escriben pruebas nuevas solo para subirla.

## Tabla final

Corrida en el commit `4072c2a` (la fusión del PR #58 con RF-10, las fechas reales de entrega y devolución y el código de la unidad en el cliente), el 6 de diciembre de 2026, con las historias del Sprint 3 ya integradas. El script reporta 3 archivos sin commitear: `resultados/resumen.md`, que él mismo reescribe al empezar, y dos archivos ajenos a los servicios (`AGENTS.md` y una imagen) sin seguimiento en esta copia.
Máquina: macOS con 10 núcleos y 7,7 GiB (8,3 GB) para Docker, la misma configuración de los ensayos de noviembre; Java 21.0.12 y Maven 3.10.0 (`resultados/entorno.txt`). Cumplen las cinco mediciones.

| Medición | Resultado | Umbral |
|---|---|---|
| Cobertura del dominio, `inventario-service` | 100,0 % | ≥ 70 % |
| Cobertura del dominio, `prestamos-service` | 95,2 % | ≥ 70 % |
| Tiempo del conjunto completo, `inventario-service` | 24 s (307 pruebas, 0 fallos) | < 60 s |
| Tiempo del conjunto completo, `prestamos-service` | 36 s (372 pruebas, 0 fallos, 2 omitidas) | < 60 s |
| Llamadas al reloj del sistema en el dominio | 0 | 0 |
| Pruebas con la fecha adelantada un año | idéntico con la fecha normal, clase por clase, en los dos servicios | idéntico |
| Pruebas que no se comparan en el contenedor (necesitan Docker), por servicio | `inventario-service`: 3 · `prestamos-service`: 17 | informativo |
| Regla del retraso invertida | detectada: 7 pruebas fallan y nombran la regla (`reglaRetraso…`) | al menos una prueba falla nombrando la regla |

- Los archivos de la corrida están en `resultados/` (`resumen.md`, `cobertura.txt`, `jacoco-*.csv`, `tiempos.txt`, `reloj-sistema.txt`, `faketime.txt`, `regla-invertida.txt`, `entorno.txt`). Los registros completos de Maven y de libfaketime no se guardan en el repositorio por su tamaño (más de 3 MB); `medir.sh` los vuelve a generar.
- La corrida anterior fue en `94ba133` (36 s y 46 s). Se repitió porque el código de `prestamos-service` y del cliente cambió (fechas reales de entrega y devolución, código de la unidad); si el código de los servicios vuelve a cambiar, hay que repetirla.
- El margen de tiempo de `prestamos-service` es de 24 s (36 s de 60 s). El tiempo varía entre corridas con la misma máquina (en la anterior fue 46 s) y depende de la máquina.
- Las 17 pruebas de `prestamos-service` que no se comparan son 11 de concurrencia con PostgreSQL real, 3 del evento hacia RabbitMQ real y 3 de integración (cliente HTTP de inventario, fotos en S3 simulado y reversa al guardar fotos). Las 3 de `inventario-service` son el consumo del evento desde RabbitMQ real. Quince de las 17 corren en el `mvn verify` normal, con Docker; las otras dos (`AlmacenamientoFotosS3MockTest` e `InventarioHttpClientIntegracionTest`) son opcionales, solo se activan con `-Dgestilab.s3mock.test=true` y `INVENTARIO_IT=true`, y son las 2 omitidas de las 372 de `prestamos-service`. Las de `inventario-service` también corren con Docker.
