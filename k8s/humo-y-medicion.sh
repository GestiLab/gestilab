#!/usr/bin/env bash
# Ejecuta contra el clúster kind la prueba de humo (SCRUM-33) y la medición de seguridad RQ-03 (SCRUM-27).
# Requiere el clúster desplegado (./k8s/desplegar.sh), Java 21, python3, kubectl y curl.
#
# Los emisores de token dependen del host por el que se pide el token, así que los puertos locales deben ser los
# de siempre (8080, 8081, 8090, 8091 y 8180): con otros, el `iss` del token no coincidiría con el que ven los
# servicios y todo respondería 401. El guion falla si alguno está ocupado.
#
# Uso: ./k8s/humo-y-medicion.sh
#      SOLO=humo ./k8s/humo-y-medicion.sh        (solo la prueba de humo)
#      SOLO=medicion ./k8s/humo-y-medicion.sh    (solo la medición RQ-03)
#
# La medición escribe su informe en docs/mediciones/rq-03/resultados-k8s/ para no pisar el de docker compose.
set -euo pipefail

CONTEXTO="${CONTEXTO:-kind-gestilab}"
NS="gestilab"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
SOLO="${SOLO:-todo}"
TMP="$(mktemp -d)"
PIDS=()

kc() { kubectl --context "$CONTEXTO" -n "$NS" "$@"; }
limpiar() {
  for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done
  rm -rf "$TMP"
}
trap limpiar EXIT
falla() { echo "FALLA: $1" >&2; exit 1; }

for h in kubectl curl python3 java; do
  command -v "$h" >/dev/null || falla "falta '$h' en el PATH"
done
kc get namespace "$NS" >/dev/null 2>&1 || falla "no hay clúster desplegado (ejecuta ./k8s/desplegar.sh)"

[ -f "$RAIZ/scripts/PruebaHumo.java" ] || [ "$SOLO" = medicion ] \
  || falla "falta scripts/PruebaHumo.java (SCRUM-33): trae la rama docs/SCRUM-33-prueba-humo o main actualizado"
[ -f "$RAIZ/docs/mediciones/rq-03/medir.py" ] || [ "$SOLO" = humo ] \
  || falla "falta docs/mediciones/rq-03/medir.py (SCRUM-27): trae main actualizado"

puerto_ocupado() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
reenviar() { # servicio puerto
  puerto_ocupado "$2" && falla "el puerto local $2 está ocupado (ciérralo: debe ser ese puerto exacto)"
  kc port-forward "service/$1" "$2:${3:-$2}" >"$TMP/pf-$1-$2.log" 2>&1 &
  PIDS+=("$!")
  for _ in $(seq 1 30); do puerto_ocupado "$2" && return 0; sleep 1; done
  falla "no se pudo reenviar $1 al puerto $2 (ver $TMP/pf-$1-$2.log)"
}

echo "==> Port-forward a los servicios y Keycloak"
reenviar inventario-service 8080
reenviar inventario-service 8081
reenviar prestamos-service 8090
reenviar prestamos-service 8091
reenviar keycloak 8180 8080
for _ in $(seq 1 30); do
  curl -sf -o /dev/null http://localhost:8180/realms/gestilab/.well-known/openid-configuration && break
  sleep 1
done
curl -sf -o /dev/null http://localhost:8180/realms/gestilab/.well-known/openid-configuration \
  || falla "Keycloak no responde el realm gestilab en localhost:8180"

cd "$RAIZ"

if [ "$SOLO" = todo ] || [ "$SOLO" = humo ]; then
  echo "==> Prueba de humo (SCRUM-33)"
  java scripts/PruebaHumo.java --entorno-pruebas
fi

if [ "$SOLO" = todo ] || [ "$SOLO" = medicion ]; then
  echo "==> Medición de seguridad RQ-03 (SCRUM-27)"
  # medir.py lee los registros de los servicios al terminar (CA-3): fuera de docker compose se le dan como
  # archivos. Se siguen en vivo desde ahora para que contengan los rechazos de esta corrida.
  kc logs -f --tail=0 deployment/inventario-service >"$TMP/inventario.log" 2>/dev/null &
  PIDS+=("$!")
  kc logs -f --tail=0 deployment/prestamos-service >"$TMP/prestamos.log" 2>/dev/null &
  PIDS+=("$!")
  sleep 2
  eval "$(python3 keycloak/verificar_tokens.py --exportar)"
  export MEDIR_LOG_INVENTARIO="$TMP/inventario.log" MEDIR_LOG_PRESTAMOS="$TMP/prestamos.log"
  export MEDIR_ENTORNO="el clúster Kubernetes kind '$CONTEXTO'"
  python3 docs/mediciones/rq-03/medir.py docs/mediciones/rq-03/resultados-k8s
  echo "    informe: docs/mediciones/rq-03/resultados-k8s/informe.md"
fi

echo
echo "Prueba de humo y medición terminadas sin fallos contra '$CONTEXTO'."
