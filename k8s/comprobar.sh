#!/usr/bin/env bash
# Comprueba GestiLab en Kubernetes (SCRUM-42): piezas listas, Keycloak, 401/403, CORS, solicitud, entrega con foto, evento < 5s y devolución.
set -euo pipefail

CONTEXTO="${CONTEXTO:-kind-gestilab}"
NS="gestilab"
DIR="$(cd "$(dirname "$0")" && pwd)"
FOTO="$DIR/comprobacion/foto-ejemplo.png"
PUERTO_INV="${PUERTO_INV:-18080}"
PUERTO_PRE="${PUERTO_PRE:-18090}"
PUERTO_KC="${PUERTO_KC:-18180}"
TMP="$(mktemp -d)"
PIDS=()

kc() { kubectl --context "$CONTEXTO" -n "$NS" "$@"; }
jqr() { jq -r "$@" | tr -d '\r'; }
limpiar() { for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done; rm -rf "$TMP"; }
trap limpiar EXIT

paso=0
ok()    { echo "  OK    $1"; }
falla() { echo "  FALLA paso $paso: $1" >&2; exit 1; }
inicio() { paso=$((paso + 1)); echo "[$paso] $1"; }

for h in kubectl curl jq cmp; do command -v "$h" >/dev/null || { echo "Falta $h" >&2; exit 1; }; done

inicio "Clúster y espacio de nombres"
kc get namespace "$NS" >/dev/null 2>&1 || falla "ejecuta primero ./k8s/desplegar.sh"
ok "clúster '$CONTEXTO' listo"

inicio "Todas las piezas y bucket están listos"
for r in statefulset/postgres-inventario statefulset/postgres-prestamos statefulset/seaweedfs deployment/keycloak deployment/rabbitmq deployment/inventario-service deployment/prestamos-service; do
  kc rollout status "$r" --timeout=180s >/dev/null 2>&1 || falla "$r no está listo"
done
kc wait --for=condition=complete job/crear-bucket-fotos --timeout=120s >/dev/null 2>&1 || falla "job crear-bucket-fotos no terminó"
ok "todas las piezas saludables"

reenviar() {
  kc port-forward "service/$1" "$2:$3" >"$TMP/pf-$1.log" 2>&1 &
  PIDS+=("$!")
  for _ in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$2" && return 0; sleep 1; done
  return 1
}

inicio "Acceso por port-forward"
reenviar inventario-service "$PUERTO_INV" 8080 || falla "port-forward inventario"
reenviar prestamos-service "$PUERTO_PRE" 8090 || falla "port-forward prestamos"
reenviar keycloak "$PUERTO_KC" 8080 || falla "port-forward keycloak"
INV="http://127.0.0.1:$PUERTO_INV/api/v1/inventario-service"
PRE="http://127.0.0.1:$PUERTO_PRE/api/v1/prestamos-service"
ok "puertos locales $PUERTO_INV, $PUERTO_PRE, $PUERTO_KC"

inicio "Tokens reales de Keycloak con el emisor configurado"
EMISOR_CFG="$(kc exec deployment/inventario-service -- printenv KEYCLOAK_ISSUER_URI 2>/dev/null | tr -d '\r' || echo 'http://localhost:8180/realms/gestilab')"
HOST_KC="${EMISOR_CFG#*://}"; HOST_KC="${HOST_KC%%/*}"
PROTO_KC="http"; PORT_KC="80"
if [[ "$EMISOR_CFG" == https://* ]]; then PROTO_KC="https"; PORT_KC="443"; fi
HOSTNAME_KC="${HOST_KC%%:*}"
if [[ "$HOST_KC" == *:* ]]; then PORT_KC="${HOST_KC##*:}"; fi
kc_curl() {
  curl -sf -H "Host: $HOST_KC" -H "X-Forwarded-Host: $HOSTNAME_KC" -H "X-Forwarded-Port: $PORT_KC" -H "X-Forwarded-Proto: $PROTO_KC" "$@"
}
emisor_real="$(kc_curl "http://127.0.0.1:$PUERTO_KC/realms/gestilab/.well-known/openid-configuration" | jqr .issuer)" || falla "realm gestilab no responde"
[ "$emisor_real" = "$EMISOR_CFG" ] || falla "emisor '$emisor_real' != '$EMISOR_CFG'"
pedir_token() {
  kc_curl -d "grant_type=password" -d "client_id=gestilab-verificacion" -d "username=$1" -d "password=$2" "http://127.0.0.1:$PUERTO_KC/realms/gestilab/protocol/openid-connect/token" | jqr .access_token
}
TOKEN_USR="$(pedir_token usuario.prueba Usuario123!)" || falla "token usuario"
TOKEN_AUX="$(pedir_token auxiliar.prueba Auxiliar123!)" || falla "token auxiliar"
[ -n "$TOKEN_USR" ] && [ "$TOKEN_USR" != "null" ] && [ -n "$TOKEN_AUX" ] && [ "$TOKEN_AUX" != "null" ] || falla "tokens vacíos"
ok "tokens obtenidos (iss $EMISOR_CFG)"

inicio "Seguridad 401 sin token y 403 con rol equivocado"
c401="$(curl -s -o /dev/null -w '%{http_code}' "$INV/unidades")" ; [ "$c401" = "401" ] || falla "sin token dio $c401"
c403a="$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN_USR" "$PRE/prestamos/retrasos")" ; [ "$c403a" = "403" ] || falla "usuario en retrasos dio $c403a"
c403b="$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Authorization: Bearer $TOKEN_AUX" -H "Content-Type: application/json" -d '{"unidadId":1}' "$PRE/prestamos")" ; [ "$c403b" = "403" ] || falla "auxiliar al solicitar dio $c403b"
ok "401 y 403 verificados"

inicio "CORS para https://gestilab-tedesoft3.pages.dev y rechazo de otros orígenes"
curl -sI -X OPTIONS -H "Origin: https://gestilab-tedesoft3.pages.dev" -H "Access-Control-Request-Method: GET" "$INV/unidades" | grep -qi "^access-control-allow-origin: https://gestilab-tedesoft3.pages.dev" || falla "falta cabecera CORS en inventario"
if curl -sI -X OPTIONS -H "Origin: https://intruso.ejemplo.com" -H "Access-Control-Request-Method: GET" "$INV/unidades" | grep -qi "^access-control-allow-origin:"; then falla "CORS aceptó origen no permitido"; fi
ok "CORS correcto"

inicio "Catálogo sembrado (>= 120 unidades)"
total="$(curl -sf -H "Authorization: Bearer $TOKEN_USR" "$INV/unidades?size=1" | jqr .totalElements)" || falla "GET /unidades"
[ "$total" -ge 120 ] || falla "se esperaban >= 120 unidades y hay $total"
ok "$total unidades"

inicio "Solicitar unidad disponible (sin autorización previa)"
tipo="$(curl -sf -H "Authorization: Bearer $TOKEN_USR" "$INV/tipos-equipo" | jqr '[.[] | select(.requiereAutorizacion == false)][0].id')"
candidatas="$(curl -sf -H "Authorization: Bearer $TOKEN_USR" "$INV/unidades?tipoId=$tipo&estado=DISPONIBLE&size=30" | jqr '.content[].id')"
prestamo="" ; unidad=""
for u_id in $candidatas; do
  resp="$(curl -s -w '\n%{http_code}' -H "Authorization: Bearer $TOKEN_USR" -H 'Content-Type: application/json' -d "{\"unidadId\": $u_id}" "$PRE/prestamos")"
  cod="$(tail -n1 <<<"$resp" | tr -d '\r')"
  if [ "$cod" = "201" ]; then prestamo="$(head -n1 <<<"$resp" | jqr .id)"; unidad="$u_id"; break; fi
  [ "$cod" = "409" ] || falla "POST /prestamos dio $cod: $(head -n1 <<<"$resp")"
done
[ -n "$prestamo" ] || falla "ninguna unidad aceptó la solicitud"
ok "préstamo $prestamo (unidad $unidad)"

esperar_estado() {
  local esp="$1" est=""
  for _ in $(seq 1 10); do
    est="$(curl -sf -H "Authorization: Bearer $TOKEN_AUX" "$INV/unidades/$unidad" | jqr .estado)"
    [ "$est" = "$esp" ] && return 0
    sleep 0.5
  done
  falla "inventario mostró '$est' en lugar de $esp tras 5 s"
}

inicio "Entregar con foto, recuperar foto idéntica y confirmar evento PRESTADA (< 5 s)"
r_ent="$(curl -s -w '\n%{http_code}' -X PATCH -H "Authorization: Bearer $TOKEN_AUX" -F "foto=@$FOTO;type=image/png" "$PRE/prestamos/$prestamo/entregar")"
[ "$(tail -n1 <<<"$r_ent" | tr -d '\r')" = "200" ] || falla "entregar dio $(tail -n1 <<<"$r_ent")"
c_fe="$(curl -s -H "Authorization: Bearer $TOKEN_AUX" -o "$TMP/e.png" -w '%{http_code} %{content_type}' "$PRE/prestamos/$prestamo/foto-entrega" | tr -d '\r')"
[ "$c_fe" = "200 image/png" ] && cmp -s "$FOTO" "$TMP/e.png" || falla "foto-entrega inválida ($c_fe)"
esperar_estado PRESTADA
ok "ENTREGADO, foto idéntica y unidad PRESTADA por evento"

inicio "Recibir con foto, recuperar foto idéntica y confirmar evento DISPONIBLE (< 5 s)"
r_rec="$(curl -s -w '\n%{http_code}' -X PATCH -H "Authorization: Bearer $TOKEN_AUX" -F "foto=@$FOTO;type=image/png" "$PRE/prestamos/$prestamo/recibir")"
[ "$(tail -n1 <<<"$r_rec" | tr -d '\r')" = "200" ] || falla "recibir dio $(tail -n1 <<<"$r_rec")"
c_fd="$(curl -s -H "Authorization: Bearer $TOKEN_AUX" -o "$TMP/d.png" -w '%{http_code} %{content_type}' "$PRE/prestamos/$prestamo/foto-devolucion" | tr -d '\r')"
[ "$c_fd" = "200 image/png" ] && cmp -s "$FOTO" "$TMP/d.png" || falla "foto-devolucion inválida ($c_fd)"
esperar_estado DISPONIBLE
ok "DEVUELTO, foto idéntica y unidad DISPONIBLE por evento"

echo
echo "Todo en orden: $paso pasos comprobados contra '$CONTEXTO'."
