#!/usr/bin/env bash
# Comprueba el despliegue de GestiLab en el clúster local (SCRUM-41 y SCRUM-42).
#
# Recorre el flujo completo contra el clúster: piezas listas, realm importado y emisor fijo, seguridad con token
# (401 sin token, 403 con el rol equivocado), solicitud, entrega con foto, foto recuperada byte a byte, unidad
# PRESTADA en menos de 5 segundos por el evento, devolución con foto, unidad otra vez DISPONIBLE, cola de
# inventario enlazada y orígenes de CORS del cliente publicado. Termina con error en el primer paso que falle.
#
# Uso: ./k8s/comprobar.sh        (después de ./k8s/desplegar.sh)
set -euo pipefail

CONTEXTO="${CONTEXTO:-kind-gestilab}"
NS="gestilab"
DIR="$(cd "$(dirname "$0")" && pwd)"
FOTO="$DIR/comprobacion/foto-ejemplo.png"
PUERTO_INV=18080
PUERTO_PRE=18090
PUERTO_KC=18180
RAIZ="$(cd "$DIR/.." && pwd)"
EMISOR_ESPERADO="http://localhost:8180/realms/gestilab"
CLIENTE_PUBLICADO="https://gestilab-tedesoft3.pages.dev"
TMP="$(mktemp -d)"
PIDS=()

kc() { kubectl --context "$CONTEXTO" -n "$NS" "$@"; }

limpiar() {
  for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done
  rm -rf "$TMP"
}
trap limpiar EXIT

paso=0
ok()    { echo "  OK    $1"; }
falla() { echo "  FALLA paso $paso: $1" >&2; exit 1; }
inicio() { paso=$((paso + 1)); echo "[$paso] $1"; }

for herramienta in kubectl curl jq python3; do
  command -v "$herramienta" >/dev/null || { echo "Falta '$herramienta' en el PATH" >&2; exit 1; }
done

inicio "El clúster '$CONTEXTO' responde y el espacio de nombres '$NS' existe"
kc get namespace "$NS" >/dev/null 2>&1 || falla "no hay clúster o no está desplegado (ejecuta ./k8s/desplegar.sh)"
ok "clúster y espacio de nombres"

inicio "Todas las piezas están listas"
for recurso in statefulset/postgres-inventario statefulset/postgres-prestamos statefulset/seaweedfs \
               deployment/keycloak deployment/rabbitmq deployment/inventario-service deployment/prestamos-service; do
  kc rollout status "$recurso" --timeout=180s >/dev/null 2>&1 || falla "$recurso no quedó listo"
done
kc wait --for=condition=complete job/crear-bucket-fotos --timeout=120s >/dev/null 2>&1 \
  || falla "el trabajo que crea el bucket de fotos no terminó"
ok "bases, Keycloak, RabbitMQ, SeaweedFS, bucket y los dos servicios"

reenviar() { # servicio puerto-local puerto-remoto
  kc port-forward "service/$1" "$2:$3" >"$TMP/pf-$1.log" 2>&1 &
  PIDS+=("$!")
  for _ in $(seq 1 30); do
    curl -s -o /dev/null "http://127.0.0.1:$2" && return 0
    sleep 1
  done
  return 1
}

inicio "Acceso con port-forward a inventario, préstamos y Keycloak"
reenviar inventario-service "$PUERTO_INV" 8080 || falla "no se pudo reenviar inventario-service"
reenviar prestamos-service "$PUERTO_PRE" 8090 || falla "no se pudo reenviar prestamos-service"
reenviar keycloak "$PUERTO_KC" 8080 || falla "no se pudo reenviar keycloak"
ok "localhost:$PUERTO_INV, localhost:$PUERTO_PRE y localhost:$PUERTO_KC"

INV="http://127.0.0.1:$PUERTO_INV/api/v1/inventario-service"
PRE="http://127.0.0.1:$PUERTO_PRE/api/v1/prestamos-service"

inicio "Keycloak importó el realm gestilab"
emisor="$(curl -sf "http://127.0.0.1:$PUERTO_KC/realms/gestilab/.well-known/openid-configuration" | jq -r .issuer)" \
  || falla "el realm gestilab no responde"
[ "$emisor" = "$EMISOR_ESPERADO" ] || falla "el emisor es $emisor y los servicios esperan $EMISOR_ESPERADO"
ok "emisor $emisor, el mismo que ven los servicios (aunque se llame por el puerto $PUERTO_KC)"

pedir_tokens() { # deja TOKEN_USUARIO y TOKEN_AUXILIAR; duran 5 minutos
  eval "$(KEYCLOAK_URL="http://127.0.0.1:$PUERTO_KC" python3 "$RAIZ/keycloak/verificar_tokens.py" --exportar)" \
    || falla "no se pudieron pedir los tokens de prueba a Keycloak"
}
codigo() { # token metodo url [curl...] -> imprime solo el código HTTP
  local token="$1" metodo="$2" url="$3"; shift 3
  if [ -n "$token" ]; then
    curl -s -o /dev/null -w '%{http_code}' -X "$metodo" -H "Authorization: Bearer $token" "$@" "$url"
  else
    curl -s -o /dev/null -w '%{http_code}' -X "$metodo" "$@" "$url"
  fi
}

inicio "Seguridad: sin token 401 y con el rol equivocado 403"
pedir_tokens
[ -n "${TOKEN_USUARIO:-}" ] && [ -n "${TOKEN_AUXILIAR:-}" ] || falla "faltan los tokens de prueba"
c="$(codigo "" GET "$INV/unidades")";                       [ "$c" = 401 ] || falla "GET /unidades sin token respondió $c y se esperaba 401"
c="$(codigo "" POST "$PRE/prestamos")";                      [ "$c" = 401 ] || falla "POST /prestamos sin token respondió $c y se esperaba 401"
c="$(codigo "$TOKEN_USUARIO" GET "$PRE/prestamos/retrasos")"; [ "$c" = 403 ] || falla "GET /prestamos/retrasos con token de usuario respondió $c y se esperaba 403"
c="$(codigo "$TOKEN_AUXILIAR" GET "$PRE/prestamos/retrasos")"; [ "$c" = 200 ] || falla "GET /prestamos/retrasos con token de auxiliar respondió $c y se esperaba 200"
c="$(codigo "$TOKEN_AUXILIAR" POST "$PRE/prestamos" -H 'Content-Type: application/json' -d '{"unidadId": 1}')"
[ "$c" = 403 ] || falla "POST /prestamos con token de auxiliar respondió $c y se esperaba 403"
ok "401 sin token; 403 al usuario en una ruta del auxiliar; 200 al auxiliar; 403 al auxiliar al solicitar"

inicio "Orígenes de CORS: el cliente publicado puede llamar a los servicios"
for destino in "$INV/unidades" "$PRE/prestamos"; do
  permitido="$(curl -s -o /dev/null -D - -X OPTIONS -H "Origin: $CLIENTE_PUBLICADO" \
    -H 'Access-Control-Request-Method: GET' -H 'Access-Control-Request-Headers: authorization' "$destino" \
    | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2}')"
  [ "$permitido" = "$CLIENTE_PUBLICADO" ] || falla "$destino no permite el origen $CLIENTE_PUBLICADO (respondió '${permitido:-nada}')"
  ajeno="$(curl -s -o /dev/null -D - -X OPTIONS -H 'Origin: https://sitio-ajeno.example' \
    -H 'Access-Control-Request-Method: GET' "$destino" | tr -d '\r' | grep -ci '^access-control-allow-origin' || true)"
  [ "$ajeno" = 0 ] || falla "$destino permite un origen que no es del cliente"
done
ok "$CLIENTE_PUBLICADO permitido y un origen ajeno no"

inicio "El catálogo de inventario trae los datos sembrados"
total="$(curl -sf -H "Authorization: Bearer $TOKEN_USUARIO" "$INV/unidades?size=1" | jq -r .totalElements)" || falla "GET /unidades no respondió"
[ "$total" -ge 120 ] || falla "se esperaban al menos 120 unidades y hay $total"
ok "$total unidades"

inicio "Solicitar una unidad disponible de un tipo sin autorización previa"
tipo="$(curl -sf -H "Authorization: Bearer $TOKEN_USUARIO" "$INV/tipos-equipo" | jq -r '[.[] | select(.requiereAutorizacion == false)][0].id')"
[ -n "$tipo" ] && [ "$tipo" != "null" ] || falla "no hay tipos sin autorización previa"
candidatas="$(curl -sf -H "Authorization: Bearer $TOKEN_USUARIO" "$INV/unidades?tipoId=$tipo&estado=DISPONIBLE&size=30" | jq -r '.content[].id')"
[ -n "$candidatas" ] || falla "no hay unidades disponibles del tipo $tipo"
# Una unidad solicitada y no entregada en una corrida anterior sigue DISPONIBLE en el catálogo (solo la entrega
# la pasa a PRESTADA) y préstamos la rechaza con 409. Se prueba con la siguiente.
prestamo=""
for unidad in $candidatas; do
  respuesta="$(curl -s -w '\n%{http_code}' -H "Authorization: Bearer $TOKEN_USUARIO" -H 'Content-Type: application/json' \
    -d "{\"unidadId\": $unidad}" "$PRE/prestamos")"
  codigo="$(tail -n1 <<<"$respuesta")"
  if [ "$codigo" = "201" ]; then prestamo="$(head -n1 <<<"$respuesta" | jq -r .id)"; break; fi
  [ "$codigo" = "409" ] || falla "POST /prestamos respondió $codigo: $(head -n1 <<<"$respuesta")"
done
[ -n "$prestamo" ] || falla "ninguna de las unidades disponibles aceptó la solicitud"
ok "préstamo $prestamo de la unidad $unidad"

cambiar() { # operacion estado-esperado
  local r c
  r="$(curl -s -w '\n%{http_code}' -X PATCH -H "Authorization: Bearer $TOKEN_AUXILIAR" -F "foto=@$FOTO;type=image/png" "$PRE/prestamos/$prestamo/$1")"
  c="$(tail -n1 <<<"$r")"
  [ "$c" = "200" ] || falla "PATCH /$1 respondió $c: $(head -n1 <<<"$r")"
  [ "$(head -n1 <<<"$r" | jq -r .estado)" = "$2" ] || falla "tras $1 el estado no es $2"
}

recuperar() { # foto-entrega | foto-devolucion
  local c
  c="$(curl -s -o "$TMP/$1.png" -w '%{http_code} %{content_type}' -H "Authorization: Bearer $TOKEN_AUXILIAR" "$PRE/prestamos/$prestamo/$1")"
  [ "$c" = "200 image/png" ] || falla "GET /$1 respondió $c"
  cmp -s "$FOTO" "$TMP/$1.png" || falla "la $1 recuperada no es la misma imagen que se subió"
}

esperar_estado() { # estado-esperado -> segundos que tardó el catálogo en mostrarlo (límite: 5 s)
  local inicio_ms ahora estado
  inicio_ms="$(date +%s%3N)"
  while :; do
    estado="$(curl -sf -H "Authorization: Bearer $TOKEN_USUARIO" "$INV/unidades/$unidad" | jq -r .estado)" || estado=""
    ahora="$(date +%s%3N)"
    [ "$estado" = "$1" ] && { echo "$(( ahora - inicio_ms ))"; return 0; }
    [ $(( ahora - inicio_ms )) -ge 5000 ] && falla "5 segundos después el catálogo muestra la unidad $unidad como '${estado:-sin respuesta}' y se esperaba $1 (¿llegó el evento a inventario?)"
    sleep 0.25
  done
}

inicio "Entregar con foto, recuperarla de S3 y ver la unidad PRESTADA en menos de 5 s"
pedir_tokens     # los tokens duran 5 minutos: se renuevan antes de las operaciones del auxiliar
cambiar entregar ENTREGADO
ms="$(esperar_estado PRESTADA)"
recuperar foto-entrega
ok "ENTREGADO; inventario mostró la unidad $unidad como PRESTADA en ${ms} ms; la foto vuelve idéntica desde SeaweedFS"

inicio "Recibir con foto, recuperarla y ver la unidad otra vez DISPONIBLE en menos de 5 s"
cambiar recibir DEVUELTO
ms="$(esperar_estado DISPONIBLE)"
recuperar foto-devolucion
ok "DEVUELTO; inventario mostró la unidad $unidad como DISPONIBLE en ${ms} ms; la foto vuelve idéntica"

inicio "RabbitMQ tiene el exchange de eventos que declara prestamos-service"
# Se declara al abrir la conexión, en el primer ciclo del buzón de eventos (cada 5 s): recién desplegado puede
# tardar unos segundos en aparecer
existe=no
for _ in $(seq 1 15); do
  if kc exec deployment/rabbitmq -- rabbitmqctl -q list_exchanges name 2>/dev/null | grep -qx 'gestilab.unidades.eventos'; then
    existe=si; break
  fi
  sleep 2
done
[ "$existe" = si ] || falla "no existe el exchange gestilab.unidades.eventos tras 30 segundos"
ok "exchange gestilab.unidades.eventos"

inicio "La cola de inventario está enlazada al exchange y sin mensajes atascados"
kc exec deployment/rabbitmq -- rabbitmqctl -q list_bindings source_name destination_name 2>/dev/null \
  | grep -q 'gestilab.unidades.eventos[[:space:]]*inventario.unidad-estado' \
  || falla "la cola inventario.unidad-estado no está enlazada al exchange gestilab.unidades.eventos"
pendientes="$(kc exec deployment/rabbitmq -- rabbitmqctl -q list_queues name messages 2>/dev/null | awk '$1=="inventario.unidad-estado"{print $2}')"
[ "${pendientes:-0}" = 0 ] || falla "la cola de inventario tiene $pendientes mensajes sin consumir"
ok "cola inventario.unidad-estado enlazada y vacía"

echo
echo "Todo en orden: $paso pasos comprobados contra el clúster '$CONTEXTO'."
