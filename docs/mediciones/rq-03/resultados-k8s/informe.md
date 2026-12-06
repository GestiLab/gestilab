# Medición RQ-03 · Seguridad

Corrida del 2026-12-06 16:46 sobre el sistema levantado con el clúster Kubernetes kind 'kind-gestilab'.

## Resumen por criterio

| Criterio | Resultado | Detalle |
|---|---|---|
| CA-1 | cumple | 11 de 11 rutas rechazadas con 403 y error común |
| CA-2 | cumple | el préstamo ajeno y el inexistente dan el mismo 403, y el listado de otra persona no lo incluye |
| CA-3 | cumple | 39 rechazos enviados, todos con su línea |
| CA-4 | cumple | 19 de 19 peticiones sin token válido dieron 401 |
| CA-5 | cumple | 16 de 16 filas coinciden |
| CA-6 | cumple | el README tiene los pasos para repetir la medición |
| EXTRA-1 | cumple | 6 de 6 tokens falsificados dieron 401 |
| EXTRA-2 | cumple | 4 de 4 métodos sin regla dieron 403 |
| EXTRA-3 | cumple | 5 de 5 variantes de ruta dieron un error 4xx |
| EXTRA-4 | cumple | 8 de 8 peticiones permitidas respondieron bien |

## Matriz de las 16 peticiones (CA-5)

| Operación | Ruta | Rol | Esperado | Obtenido | OK |
|---|---|---|---|---|---|
| Consultar el catálogo | GET /unidades | usuario | 200 | 200 | sí |
| Consultar el catálogo | GET /unidades | auxiliar | 200 | 200 | sí |
| Dar de alta un tipo o una unidad | POST /tipos-equipo | usuario | 403 | 403 | sí |
| Dar de alta un tipo o una unidad | POST /tipos-equipo | auxiliar | 201 | 201 | sí |
| Editar las reglas de un tipo | PUT /tipos-equipo/{id} | usuario | 403 | 403 | sí |
| Editar las reglas de un tipo | PUT /tipos-equipo/{id} | auxiliar | 200 | 200 | sí |
| Solicitar una unidad | POST /prestamos | usuario | 201 | 201 | sí |
| Solicitar una unidad | POST /prestamos | auxiliar | 403 | 403 | sí |
| Ver préstamos propios | GET /prestamos/{id} | usuario | 200 | 200 | sí |
| Ver préstamos propios | GET /prestamos/{id} | auxiliar | 200 | 200 | sí |
| Ver préstamos ajenos | GET /prestamos/{id} | usuario (otra persona) | 403 | 403 | sí |
| Ver préstamos ajenos | GET /prestamos/{id} | auxiliar | 200 | 200 | sí |
| Entregar una unidad | PATCH /prestamos/{id}/entregar | usuario | 403 | 403 | sí |
| Entregar una unidad | PATCH /prestamos/{id}/entregar | auxiliar | 200 | 200 | sí |
| Registrar la devolución | PATCH /prestamos/{id}/recibir | usuario | 403 | 403 | sí |
| Registrar la devolución | PATCH /prestamos/{id}/recibir | auxiliar | 200 | 200 | sí |

## Token de usuario en las rutas del auxiliar (CA-1)

OK = 403, con `status`, `error` y `mensaje`, y ningún otro campo que no sea el del error común.

| Grupo | Servicio | Petición | Esperado | Obtenido | OK |
|---|---|---|---|---|---|
| matriz | inventario | POST /tipos-equipo | 403 | 403 | sí |
| matriz | inventario | POST /unidades | 403 | 403 | sí |
| matriz | inventario | PUT /tipos-equipo/7 | 403 | 403 | sí |
| matriz | prestamos | PATCH /prestamos/16/entregar | 403 | 403 | sí |
| matriz | prestamos | PATCH /prestamos/16/recibir | 403 | 403 | sí |
| adicional | inventario | PUT /unidades/1 | 403 | 403 | sí |
| adicional | prestamos | PATCH /prestamos/16/autorizar | 403 | 403 | sí |
| adicional | prestamos | PATCH /prestamos/16/rechazar | 403 | 403 | sí |
| adicional | prestamos | GET /prestamos/retrasos | 403 | 403 | sí |
| adicional | prestamos | GET /prestamos/16/foto-entrega | 403 | 403 | sí |
| adicional | prestamos | GET /prestamos/16/foto-devolucion | 403 | 403 | sí |

## Préstamo ajeno (CA-2)

| Petición | Obtenido | Mensaje |
|---|---|---|
| GET /prestamos/{id} con el token de su dueño (control) | 200 | - |
| GET /prestamos/{id de otra persona} | 403 | No tienes permiso para realizar esta operación |
| GET /prestamos/999999999 (no existe) | 403 | No tienes permiso para realizar esta operación |
| GET /prestamos con el token de otra persona | 200 | no incluye el préstamo ajeno |

Mismo `status`, `error` y `mensaje` en los dos casos: **sí**. Si fueran distintos, la persona podría averiguar qué préstamos existen.

## Sin token (CA-4)

| Caso | Servicio | Petición | Esperado | Obtenido | OK |
|---|---|---|---|---|---|
| sin token | inventario | GET /unidades | 401 | 401 | sí |
| sin token | inventario | GET /tipos-equipo | 401 | 401 | sí |
| sin token | inventario | GET /unidades/1 | 401 | 401 | sí |
| sin token | inventario | GET /tipos-equipo/7 | 401 | 401 | sí |
| sin token | inventario | POST /tipos-equipo | 401 | 401 | sí |
| sin token | inventario | POST /unidades | 401 | 401 | sí |
| sin token | inventario | PUT /tipos-equipo/7 | 401 | 401 | sí |
| sin token | inventario | PUT /unidades/1 | 401 | 401 | sí |
| sin token | prestamos | GET /prestamos | 401 | 401 | sí |
| sin token | prestamos | POST /prestamos | 401 | 401 | sí |
| sin token | prestamos | GET /prestamos/16 | 401 | 401 | sí |
| sin token | prestamos | GET /prestamos/retrasos | 401 | 401 | sí |
| sin token | prestamos | PATCH /prestamos/16/autorizar | 401 | 401 | sí |
| sin token | prestamos | PATCH /prestamos/16/rechazar | 401 | 401 | sí |
| sin token | prestamos | PATCH /prestamos/16/entregar | 401 | 401 | sí |
| sin token | prestamos | PATCH /prestamos/16/recibir | 401 | 401 | sí |
| sin token | prestamos | GET /prestamos/16/foto-entrega | 401 | 401 | sí |
| sin token | prestamos | GET /prestamos/16/foto-devolucion | 401 | 401 | sí |
| token inválido | inventario | GET /unidades | 401 | 401 | sí |

## Registro de intentos rechazados (CA-3)

Cada petición que respondió 401 o 403 debe tener, en el registro `gestilab.seguridad` de su servicio, una línea con fecha, sujeto, método, ruta y rol. El número de líneas debe coincidir exactamente con el de peticiones rechazadas.

| Servicio | Petición | Estado | Enviados | En el registro | OK |
|---|---|---|---|---|---|
| inventario | GET /api/v1/inventario-service/tipos-equipo | 401 | 1 | 1 | sí |
| inventario | GET /api/v1/inventario-service/tipos-equipo/7 | 401 | 1 | 1 | sí |
| inventario | GET /api/v1/inventario-service/unidades | 401 | 3 | 3 | sí |
| inventario | GET /api/v1/inventario-service/unidades/1 | 401 | 1 | 1 | sí |
| inventario | POST /api/v1/inventario-service/tipos-equipo | 401 | 1 | 1 | sí |
| inventario | POST /api/v1/inventario-service/tipos-equipo | 403 | 2 | 2 | sí |
| inventario | POST /api/v1/inventario-service/unidades | 401 | 1 | 1 | sí |
| inventario | POST /api/v1/inventario-service/unidades | 403 | 1 | 1 | sí |
| inventario | PUT /api/v1/inventario-service/tipos-equipo/7 | 401 | 1 | 1 | sí |
| inventario | PUT /api/v1/inventario-service/tipos-equipo/7 | 403 | 2 | 2 | sí |
| inventario | PUT /api/v1/inventario-service/unidades/1 | 401 | 1 | 1 | sí |
| inventario | PUT /api/v1/inventario-service/unidades/1 | 403 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos | 401 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/16 | 401 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/16 | 403 | 2 | 2 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/16/foto-devolucion | 401 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/16/foto-devolucion | 403 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/16/foto-entrega | 401 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/16/foto-entrega | 403 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/999999999 | 403 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/retrasos | 401 | 1 | 1 | sí |
| prestamos | GET /api/v1/prestamos-service/prestamos/retrasos | 403 | 1 | 1 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/autorizar | 401 | 1 | 1 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/autorizar | 403 | 1 | 1 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/entregar | 401 | 1 | 1 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/entregar | 403 | 2 | 2 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/rechazar | 401 | 1 | 1 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/rechazar | 403 | 1 | 1 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/recibir | 401 | 1 | 1 | sí |
| prestamos | PATCH /api/v1/prestamos-service/prestamos/16/recibir | 403 | 2 | 2 | sí |
| prestamos | POST /api/v1/prestamos-service/prestamos | 401 | 1 | 1 | sí |
| prestamos | POST /api/v1/prestamos-service/prestamos | 403 | 1 | 1 | sí |

## Complementaria 1 · Tokens falsificados

El servicio no debe fiarse del rol que declara un token, solo del que está firmado por Keycloak.

| Token | Petición | Esperado | Obtenido | OK |
|---|---|---|---|---|
| sin firma (alg none) con rol auxiliar | POST /tipos-equipo | 401 | 401 | sí |
| sin firma (alg none) con rol auxiliar | PATCH /prestamos/16/entregar | 401 | 401 | sí |
| firma al azar con rol auxiliar | POST /tipos-equipo | 401 | 401 | sí |
| firma al azar con rol auxiliar | PATCH /prestamos/16/entregar | 401 | 401 | sí |
| token real del usuario con el rol cambiado a auxiliar | POST /tipos-equipo | 401 | 401 | sí |
| token real del usuario con el rol cambiado a auxiliar | PATCH /prestamos/16/entregar | 401 | 401 | sí |

## Complementaria 2 · Métodos y rutas sin regla

Ninguna ruta o método sin declarar queda abierto, ni siquiera al auxiliar.

| Token | Petición | Esperado | Obtenido | OK |
|---|---|---|---|---|
| auxiliar | DELETE /tipos-equipo/7 | 403 | 403 | sí |
| auxiliar | DELETE /unidades/1 | 403 | 403 | sí |
| auxiliar | DELETE /prestamos/16 | 403 | 403 | sí |
| auxiliar | POST /prestamos/16/entregar | 403 | 403 | sí |

## Complementaria 3 · Variantes de ruta

Una barra final o una mayúscula distinta no debe abrir una ruta del auxiliar al usuario. Basta con que no responda con éxito.

| Token | Petición | Esperado | Obtenido | OK |
|---|---|---|---|---|
| usuario | GET /prestamos/retrasos/ | 4xx | 403 | sí |
| usuario | GET /prestamos/RETRASOS | 4xx | 400 | sí |
| usuario | GET /prestamos/16/foto-entrega/ | 4xx | 403 | sí |
| usuario | POST /tipos-equipo/ | 4xx | 403 | sí |
| usuario | PUT /unidades/1/ | 4xx | 403 | sí |

## Complementaria 4 · Lo permitido sigue permitido

Comprueba que las reglas de acceso no niegan por error lo que sí corresponde.

| Rol | Petición | Esperado | Obtenido | OK |
|---|---|---|---|---|
| auxiliar | POST /unidades | 201 | 201 | sí |
| auxiliar | PUT /unidades/{id} | 200 | 200 | sí |
| usuario | GET /tipos-equipo | 200 | 200 | sí |
| usuario | GET /tipos-equipo/7 | 200 | 200 | sí |
| usuario | GET /unidades/1 | 200 | 200 | sí |
| auxiliar | GET /tipos-equipo | 200 | 200 | sí |
| auxiliar | GET /tipos-equipo/7 | 200 | 200 | sí |
| auxiliar | GET /unidades/1 | 200 | 200 | sí |
