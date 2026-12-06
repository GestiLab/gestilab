# Medición RQ-03 · Seguridad

Los servicios rechazan las operaciones del auxiliar aunque la petición venga con un token **legítimo** de un usuario.
La hipótesis del diseño (decisiones D-03 y D-16) es que cada servicio decide por rol en su propio filtro de seguridad,
sin depender de que Angular oculte los botones. Esta medición lo demuestra sobre el sistema completo, con tokens reales
de Keycloak.

La automatización de los criterios de seguridad ya vive en las pruebas de cada servicio
(`AutorizacionInventarioTest` y `AutorizacionPrestamosTest`, historia SCRUM-20). Esta es la medición formal sobre el
sistema levantado: mismas peticiones, pero contra los servicios reales.

## Qué se mide y cuándo cumple

| Criterio | Cumple si | Dónde queda |
|---|---|---|
| **CA-1** Rutas del auxiliar | Con token de `usuario`, cada ruta reservada al auxiliar responde 403 con el formato de error común y ningún dato del recurso | `resultados/informe.md` |
| **CA-2** Préstamo ajeno | Pedir el préstamo de otra persona y uno que no existe da exactamente el mismo 403, el dueño sí lo ve (200) y el listado de otra persona no lo incluye | `resultados/informe.md` |
| **CA-3** Intentos registrados | Cada petición rechazada tiene su línea en el registro `gestilab.seguridad` con fecha, sujeto, método, ruta y rol | `resultados/informe.md` |
| **CA-4** Sin token | Sin token, o con uno inválido, todo endpoint protegido (19 peticiones) responde 401 | `resultados/informe.md` |
| **CA-5** Matriz de 16 | Las 16 peticiones (8 operaciones por 2 roles) dan el código esperado | `resultados/informe.md` |
| **CA-6** Procedimiento | Este README tiene la tabla y los pasos para repetir la medición | este archivo |

### La matriz de 16 peticiones

Son las mismas de las pruebas de SCRUM-20: 3 operaciones en `inventario-service` y 5 en `prestamos-service`.

| Operación | Usuario | Auxiliar |
|---|---|---|
| Consultar el catálogo | 200 | 200 |
| Dar de alta un tipo o una unidad | 403 | 201 |
| Editar las reglas de un tipo | 403 | 200 |
| Solicitar una unidad | 201 | 403 |
| Ver préstamos propios | 200 | 200 |
| Ver préstamos ajenos | 403 | 200 |
| Entregar una unidad | 403 | 200 |
| Registrar la devolución | 403 | 200 |

### Las rutas reservadas al auxiliar (CA-1)

Salen de las reglas de `SeguridadConfig` de cada servicio. Son 11 rutas. Cinco son de la matriz y seis se agregaron después
(las dos fotos, rechazar, autorizar, editar una unidad y listar retrasos).

- **Inventario:** `POST /tipos-equipo`, `POST /unidades`, `PUT /tipos-equipo/{id}`, `PUT /unidades/{id}`.
- **Préstamos:** `PATCH /prestamos/{id}/entregar`, `PATCH /prestamos/{id}/recibir`, `PATCH /prestamos/{id}/autorizar`,
  `PATCH /prestamos/{id}/rechazar`, `GET /prestamos/retrasos`, `GET /prestamos/{id}/foto-entrega`,
  `GET /prestamos/{id}/foto-devolucion`.

### Pruebas complementarias (EXTRA-1 a EXTRA-4)

Además de los 6 criterios de la historia, el script hace tres comprobaciones de robustez. Se muestran en el informe, pero **no cambian el resultado** de la medición.

| Id | Qué comprueba | Esperado |
|---|---|---|
| EXTRA-1 | Tokens falsificados: sin firma, con firma al azar y un token real de usuario con el rol cambiado a auxiliar | 401 |
| EXTRA-2 | Métodos sin regla (DELETE, o POST a una ruta que solo admite PATCH), incluso con token de auxiliar | 403 |
| EXTRA-3 | Variantes de una ruta del auxiliar con token de usuario (barra final, mayúsculas) | error 4xx (no 2xx ni 5xx) |
| EXTRA-4 | Lo permitido sigue permitido: el auxiliar crea y edita unidades, y ambos roles consultan tipos y unidades | 201 / 200 |

## Cómo repetirla

Contra el clúster de Kubernetes (en vez de `docker compose`) hay un guion que hace todo y deja el informe en
`resultados-k8s/`: `SOLO=medicion ./k8s/humo-y-medicion.sh` (ver el [README de Kubernetes](../../../k8s/README.md)).
Los pasos siguientes son los de `docker compose`.

Requisitos: el sistema levantado con `docker compose up` (Keycloak, los dos servicios, RabbitMQ y SeaweedFS), `python3` y
`docker compose` en el PATH. El guion usa solo la biblioteca estándar de Python.

1. **Base limpia** (recomendado): `docker compose down -v` y luego `docker compose up -d`. Espera a que Keycloak y los dos
   servicios respondan. Es limpia porque `usuario.prueba` no debe tener tres préstamos activos: el tope de 3 haría
   fallar la fila de solicitar.
2. **Tokens** de los dos usuarios de prueba, justo antes de medir (vencen a los 5 minutos):
   ```bash
   eval "$(python3 keycloak/verificar_tokens.py --exportar)"
   ```
3. **Medir:**
   ```bash
   python3 docs/mediciones/rq-03/medir.py
   ```
   Imprime una línea por criterio y escribe `docs/mediciones/rq-03/resultados/informe.md` con las tablas completas.
   Termina con código 0 si todo cumple, 1 si alguna medición falla y 2 si no se puede medir.

Variables opcionales: `MEDIR_INVENTARIO_URL` y `MEDIR_PRESTAMOS_URL` (por omisión `localhost:8080` y `localhost:8090`),
`MEDIR_KEYCLOAK_URL` (`http://localhost:8180`), `KEYCLOAK_ADMIN_USER` y `KEYCLOAK_ADMIN_PASSWORD` (los del compose), y
`MEDIR_LOG_INVENTARIO` y `MEDIR_LOG_PRESTAMOS`, con la ruta de un archivo de registro, para cuando los servicios no corren
con `docker compose`.

## Cosas que conviene saber

- **La segunda persona del caso "ajeno" se crea sola.** El realm solo trae `usuario.prueba` y `auxiliar.prueba`; para
  probar el préstamo de otra persona hace falta un segundo usuario con rol `usuario`. El guion lo crea por la API de
  administración de Keycloak, con una contraseña aleatoria que no se guarda, y lo borra al terminar. Por eso necesita las
  credenciales de administrador (las del compose por omisión).
- **El préstamo de la medición se completa.** Se solicita, se entrega y se recibe, así que la unidad vuelve a quedar
  disponible y `usuario.prueba` queda sin préstamos activos. Si la corrida se interrumpe a la mitad, puede quedar un
  préstamo abierto: se limpia con una base limpia.
- **Queda un tipo de equipo nuevo por corrida** (`Tipo RQ-03 <código>`): la API no tiene forma de borrarlo. No molesta, y
  una base limpia lo elimina.
- **El 403 llega antes de validar el cuerpo** (D-16), por eso las peticiones directas con token de usuario no necesitan un
  cuerpo válido.
- **Los tokens no quedan en el informe.** Solo se escriben rutas, códigos y mensajes.
- **El registro se lee con `docker compose logs`.** Cada rechazo se cuenta por método, ruta y código: si el guion mandó dos
  peticiones iguales rechazadas, el registro debe tener exactamente dos líneas: el número de líneas tiene que coincidir
  con el de peticiones rechazadas.
- **Nadie más debe usar el sistema durante la medición.** El total de líneas de rechazo (401 y 403) de cada servicio debe
  ser igual al de peticiones rechazadas que mandó el guion. Una persona o una pantalla que pida algo rechazado a la vez
  haría fallar CA-3.
- **La medición deja datos de prueba.** Un tipo, dos unidades y un préstamo con nombres «RQ-03» o «RQ03-». Se limpian con
  `docker compose down -v`.

## Tabla final

Corrida del 2026-12-05 sobre el sistema completo levantado con `docker compose down -v` y `docker compose up -d --build`
(el sistema no se recreó entre corridas). La evidencia completa está en `resultados/informe.md`.

| Criterio | Resultado | Detalle |
|---|---|---|
| CA-1 | cumple | 11 de 11 rutas rechazadas con 403 y error común |
| CA-2 | cumple | el préstamo ajeno y el inexistente dan el mismo 403, y el listado de otra persona no lo incluye |
| CA-3 | cumple | 39 rechazos enviados, todos con su línea |
| CA-4 | cumple | 19 de 19 peticiones sin token válido dieron 401 |
| CA-5 | cumple | 16 de 16 filas coinciden |
| CA-6 | cumple | el README tiene los pasos para repetir la medición |

### Complementarias

| Prueba | Resultado | Detalle |
|---|---|---|
| EXTRA-1 | cumple | 6 de 6 tokens falsificados dieron 401 |
| EXTRA-2 | cumple | 4 de 4 métodos sin regla dieron 403 |
| EXTRA-3 | cumple | 5 de 5 variantes de ruta dieron un error 4xx |
| EXTRA-4 | cumple | 8 de 8 peticiones permitidas respondieron bien |

### Misma medición contra Kubernetes

Corrida del 2026-12-06 contra el clúster kind `kind-gestilab` con `k8s/humo-y-medicion.sh`. Cumple los mismos diez
puntos con las mismas cifras (CA-3: 39 rechazos con su línea; CA-4: 19 de 19). La evidencia completa está en
[`resultados-k8s/informe.md`](resultados-k8s/informe.md).
