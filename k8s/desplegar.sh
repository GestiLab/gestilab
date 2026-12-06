#!/usr/bin/env bash
# Despliega GestiLab en un clúster Kubernetes local con kind (SCRUM-41 + SCRUM-42).
# Uso: ./k8s/desplegar.sh
#      SIN_IMAGENES=1 ./k8s/desplegar.sh
#      URL_PUBLICA=https://<host-publico> ./k8s/desplegar.sh   (emisor = <URL_PUBLICA>/realms/gestilab)
#      KEYCLOAK_ISSUER_URI=https://.../realms/gestilab ./k8s/desplegar.sh
#      GESTILAB_CORS_ORIGINS=https://cliente.example ./k8s/desplegar.sh
set -euo pipefail

CLUSTER="${CLUSTER:-gestilab}"
CONTEXTO="kind-$CLUSTER"
NS="gestilab"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
SERVICIOS=(inventario-service prestamos-service)

for herramienta in docker kind kubectl; do
  command -v "$herramienta" >/dev/null || { echo "Falta $herramienta en el PATH" >&2; exit 1; }
done
docker info >/dev/null 2>&1 || { echo "Docker no está encendido" >&2; exit 1; }

kc() { kubectl --context "$CONTEXTO" "$@"; }

echo "==> Clúster kind '$CLUSTER'"
if kind get clusters 2>/dev/null | grep -qx "$CLUSTER"; then
  echo "    ya existe"
else
  kind create cluster --name "$CLUSTER" --wait 120s
fi

if [ "${SIN_IMAGENES:-0}" != "1" ]; then
  echo "==> Imágenes de los servicios"
  for servicio in "${SERVICIOS[@]}"; do
    docker build -q -t "gestilab/$servicio:local" "$RAIZ/$servicio" >/dev/null
    kind load docker-image "gestilab/$servicio:local" --name "$CLUSTER" >/dev/null
    echo "    gestilab/$servicio:local construida y cargada"
  done
fi

echo "==> Manifiestos"
kc apply -f "$RAIZ/k8s/namespace.yaml" >/dev/null
kc -n "$NS" create configmap keycloak-realm --from-file=gestilab-realm.json="$RAIZ/keycloak/gestilab-realm.json" --dry-run=client -o yaml | kc apply -f - >/dev/null
# El tema de inicio de sesión también vive en keycloak/ (el mismo que usa keycloak/compose.yml)
TEMA="$RAIZ/keycloak/temas/gestilab/login"
kc -n "$NS" create configmap keycloak-tema \
  --from-file=theme.properties="$TEMA/theme.properties" \
  --from-file=messages_es.properties="$TEMA/messages/messages_es.properties" \
  --from-file=messages_en.properties="$TEMA/messages/messages_en.properties" \
  --from-file=gestilab.css="$TEMA/resources/css/gestilab.css" \
  --from-file=logo.svg="$TEMA/resources/img/logo.svg" \
  --dry-run=client -o yaml | kc apply -f - >/dev/null
kc -n "$NS" delete job crear-bucket-fotos --ignore-not-found >/dev/null
kc apply -k "$RAIZ/k8s/" >/dev/null

# Con la URL pública del proxy, el emisor del token es <URL_PUBLICA>/realms/gestilab (un solo dato que dar)
if [ -n "${URL_PUBLICA:-}" ]; then
  URL_PUBLICA="${URL_PUBLICA%/}"
  KEYCLOAK_ISSUER_URI="${KEYCLOAK_ISSUER_URI:-$URL_PUBLICA/realms/gestilab}"
fi

for servicio in "${SERVICIOS[@]}"; do
  if [ -n "${KEYCLOAK_ISSUER_URI:-}" ]; then
    kc -n "$NS" set env "deployment/$servicio" "KEYCLOAK_ISSUER_URI=$KEYCLOAK_ISSUER_URI" >/dev/null
  else
    kc -n "$NS" set env "deployment/$servicio" "KEYCLOAK_ISSUER_URI-" >/dev/null 2>&1 || true
  fi
  if [ -n "${GESTILAB_CORS_ORIGINS:-}" ]; then
    kc -n "$NS" set env "deployment/$servicio" "GESTILAB_CORS_ORIGINS=$GESTILAB_CORS_ORIGINS" >/dev/null
  else
    kc -n "$NS" set env "deployment/$servicio" "GESTILAB_CORS_ORIGINS-" >/dev/null 2>&1 || true
  fi
  if [ "${SIN_IMAGENES:-0}" != "1" ]; then
    kc -n "$NS" rollout restart "deployment/$servicio" >/dev/null
  fi
done

echo "==> Esperando a que todo quede listo"
for recurso in statefulset/postgres-inventario statefulset/postgres-prestamos statefulset/seaweedfs deployment/rabbitmq deployment/keycloak deployment/inventario-service deployment/prestamos-service deployment/proxy-publico; do
  kc -n "$NS" rollout status "$recurso" --timeout=300s >/dev/null
  echo "    $recurso listo"
done
kc -n "$NS" wait --for=condition=complete job/crear-bucket-fotos --timeout=180s >/dev/null
echo "    bucket gestilab-fotos creado"

cat <<EOF

GestiLab desplegado en '$CONTEXTO' ($NS).
  Comprobar todo:   ./k8s/comprobar.sh
  Exponer local:    kubectl --context $CONTEXTO -n $NS port-forward service/inventario-service 8080:8080
                    kubectl --context $CONTEXTO -n $NS port-forward service/prestamos-service 8090:8090
                    kubectl --context $CONTEXTO -n $NS port-forward service/keycloak 8180:8080
                    kubectl --context $CONTEXTO -n $NS port-forward service/proxy-publico 8000:8000   (un solo host para el cliente publicado)
  Prueba de humo y medición: ./k8s/humo-y-medicion.sh
  Borrar la app:    kubectl --context $CONTEXTO delete -k k8s/
  Borrar el clúster: kind delete cluster --name $CLUSTER
EOF
