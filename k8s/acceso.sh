#!/usr/bin/env bash
# Deja el sistema del clúster accesible desde esta máquina con las mismas direcciones que usa docker compose
# (SCRUM-42): el cliente Angular, local o publicado, funciona sin cambiar nada.
#
#   Keycloak     http://localhost:8180
#   Inventario   http://localhost:8080/api/v1/inventario-service
#   Préstamos    http://localhost:8090/api/v1/prestamos-service
#
# El emisor de los tokens es siempre http://localhost:8180/realms/gestilab (KC_HOSTNAME en keycloak.yaml): es el
# mismo que validan los dos servicios. Se detiene con Ctrl+C. Los puertos deben estar libres: si tienes docker
# compose o los servicios en local, detenlos antes.
set -euo pipefail

CONTEXTO="${CONTEXTO:-kind-gestilab}"
NS="gestilab"
PIDS=()
trap 'for p in "${PIDS[@]:-}"; do kill "$p" 2>/dev/null || true; done' EXIT

command -v kubectl >/dev/null || { echo "Falta 'kubectl' en el PATH" >&2; exit 1; }
kubectl --context "$CONTEXTO" get namespace "$NS" >/dev/null 2>&1 \
  || { echo "No hay clúster o no está desplegado (ejecuta ./k8s/desplegar.sh)" >&2; exit 1; }

for destino in "keycloak 8180 8080" "inventario-service 8080 8080" "prestamos-service 8090 8090"; do
  set -- $destino
  kubectl --context "$CONTEXTO" -n "$NS" port-forward "service/$1" "$2:$3" >/dev/null &
  PIDS+=("$!")
done

cat <<TEXTO
Acceso listo (Ctrl+C para cerrarlo):
  Keycloak    http://localhost:8180
  Inventario  http://localhost:8080/api/v1/inventario-service
  Préstamos   http://localhost:8090/api/v1/prestamos-service
TEXTO
wait
