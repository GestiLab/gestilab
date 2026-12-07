# Medición RQ-01 · Modificabilidad

Cuánto cuesta agregar un tipo de equipo con una regla nueva. La hipótesis del diseño (decisión D-01) es que las
reglas viajan con el tipo, así que un tipo nuevo se crea como dato, sin tocar `prestamos-service` ni escribir código
en `inventario-service`. Esta medición lo demuestra con números: **cuántos archivos cambian y cuántos minutos tarda**.

## Qué se hace y cuándo cumple

Se parte de una **etiqueta de git** sobre el sistema terminado. Con el sistema levantado, se crea por la API
administrativa de inventario, con un token de `auxiliar`, un tipo con **duración distinta** de los sembrados
(7, 1 y 3 días; por omisión 5) y **autorización obligatoria**, más una unidad de ese tipo. Después se solicita esa
unidad, el auxiliar la autoriza y se comprueba la fecha de devolución.

| Medición | Cumple si | Archivo |
|---|---|---|
| **Punto de partida** (CA-1) | La etiqueta existe, y el repositorio está parado en ella | `etiqueta.txt` |
| **Tipo operativo** (CA-2) | El tipo nuevo y su unidad quedan operativos en < 30 min | `tiempos.txt`, `procedimiento.txt` |
| **Cero cambios en préstamos** (CA-3) | `git diff` frente a la etiqueta no toca ningún archivo de `prestamos-service` | `git-diff-stat.txt`, `archivos-modificados.txt` |
| **Inventario sin código** (CA-4) | Ningún archivo de código cambia en `inventario-service`; a lo sumo 1 registro de datos | `archivos-modificados.txt` |
| **El tipo funciona** (CA-5) | La solicitud queda `PENDIENTE_AUTORIZACION`, al autorizarla pasa a `SOLICITADO` y la devolución es a la duración del tipo | `procedimiento.txt` |
| **Pruebas en verde** (CA-6) | El conjunto completo de los dos servicios pasa, con el cambio hecho | `pruebas.txt`, `maven-<servicio>.log` |

Un **registro de datos** es una línea nueva `new SemillaTipo(...)` en la siembra de inventario, o una línea
agregada en `inventario-service/src/main/resources/data/`. Cualquier otro cambio en un servicio cuenta como código
(también editar o borrar un registro existente). Crear el tipo por la API no cambia ningún archivo: es el mejor caso.

## Cómo repetirla

Requisitos: el sistema terminado levantado con `docker compose up`, `bash`, `git`, `curl`, `python3`, Java 21 y Maven.

1. **Etiqueta** (CA-1): sobre el `main` terminado, y con el árbol sin cambios:
   ```bash
   git tag -a rq01-base -m "Punto de partida de la medición RQ-01"
   git push origin rq01-base
   ```
2. **Tokens** de un `auxiliar` y de un `usuario` desde Keycloak, con el procedimiento que documente la historia del realm
   (SCRUM-13). Sin seguridad activa se pueden omitir.
3. **Cronómetro:** al empezar, `export INICIO_EPOCH=$(date +%s)`. El tiempo medido corre desde ahí hasta que el tipo
   queda operativo.
4. **Medir:**
   ```bash
   export TOKEN_AUXILIAR=... TOKEN_USUARIO=...
   docs/mediciones/rq-01/medir.sh rq01-base
   ```
   Termina con código 0 si todo cumple y 1 si algo falla, diciendo qué.

Variables opcionales: `MEDIR_INVENTARIO_URL` y `MEDIR_PRESTAMOS_URL` (por omisión `localhost:8080` y `localhost:8090`),
`NOMBRE_TIPO` (`Osciloscopio`), `DURACION_DIAS` (`5`), `NUMERO_UNIDAD` (`OSC-001`) y `RUTA_AUTORIZAR`
(`/prestamos/{id}/autorizar`, con `PATCH`, la ruta que dejó SCRUM-31). El solicitante del préstamo sale del token del
`usuario` (SCRUM-24): ya no se manda en el cuerpo.

**Para repetirla hay que partir de una base limpia** (`docker compose down -v`): si el tipo ya existe de otra corrida,
crearlo responde 409 y la medición lo dice. Un ensayo anterior puede haber dejado el tipo `Osciloscopio` (le pasó a la
corrida del 28 de noviembre): sin borrar los volúmenes, se usa otro `NOMBRE_TIPO` y otro `NUMERO_UNIDAD`.

## Cosas que conviene saber

- **Se mide al final**, con todo el sistema terminado e integrado. Antes de eso es un ensayo. La autorización previa
  (SCRUM-31) ya está en `main`, así que el paso "El tipo funciona" cumple; si falta, el script lo dice sin disimularlo.
- **El número de minutos incluye la parte humana** solo si se arranca el cronómetro con `INICIO_EPOCH`; el script solo
  puede medir sus propios pasos. `tiempos.txt` guarda las dos cifras.
- **Las pruebas corren con el cambio hecho**, con Maven aislado de variables como `INVENTARIO_URL` o `DB_URL`, que
  la configuración de los servicios lee y que harían fallar las pruebas de configuración.
- **Antes de medir, el árbol de los servicios debe estar sin cambios** y parado en la etiqueta; si no, el script se detiene
  (código 2) en lugar de dar una medición falsa. El mismo código 2 indica una variable inválida o un servicio que no responde.
- **Los tokens** se pasan a `curl` por un archivo temporal, no en la línea de comandos, para que no se vean con `ps`.
- **`OMITIR_PRUEBAS=1`** sirve para ensayar el resto más rápido, pero cuenta como fallo: la medición final no puede omitirlas.
- **El diseño se defiende solo si el tipo es de verdad nuevo:** por eso la duración por omisión es 5 y no 3, que ya la
  tiene el tipo Cámara de la siembra.

## Tabla final

Corrida **oficial** del 6 de diciembre de 2026, con el sistema completo levantado con un solo `docker compose up -d --build --wait`
(los dos servicios, sus bases, Keycloak, RabbitMQ y SeaweedFS) y el repositorio parado en la etiqueta `rq01-base`, que apunta al
commit `0a3e361`: el sistema con RF-01 a RF-08 y RF-10. Los archivos de la corrida están en `resultados/`.

| Medición | Resultado | Umbral |
|---|---|---|
| Etiqueta y fecha | `rq01-base`, commit `0a3e361`, 2026-12-06 18:16 (-05:00) | registrada |
| Archivos modificados en `prestamos-service` | 0 | 0 |
| Archivos de código modificados en `inventario-service` | 0 | 0 |
| Registros de datos nuevos en `inventario-service` | 0 (el tipo se creó por la API) | ≤ 1 |
| Tiempo hasta que el tipo quedó operativo | 2 s: el cronómetro arrancó antes de pedir los tokens de Keycloak (0,0 min) | < 30 min |
| Préstamo con autorización y devolución a la duración del tipo | cumple: `PENDIENTE_AUTORIZACION` → `SOLICITADO`, devolución a 5 días | cumple |
| Pruebas de los dos servicios | 2 de 2 en verde: inventario 307, préstamos 363 (2 omitidas) | 2 de 2 en verde |

Tipo agregado: `Analizador de espectro`, 5 días, autorización obligatoria, con la unidad `ANA-001`.

- **La etiqueta es local.** Para que cualquiera pueda repetir el `git diff --stat` frente a ella hay que subirla: `git push origin rq01-base`. Si el código de los servicios cambia antes de la entrega, hay que crear otra etiqueta sobre el commit final y repetir la corrida (el procedimiento está arriba).
- **El cronómetro mide la parte automática del cambio.** El cambio es una petición de la API de inventario: no hay archivos que editar ni servicio que recompilar o reiniciar, así que el tiempo es de segundos. La parte humana (decidir el tipo) no se cronometra.
- **Un ensayo anterior** (28 de noviembre, sobre la etiqueta provisional `rq01-base-provisional`) dio los mismos resultados con el sistema de ese día; la corrida oficial lo reemplaza.
