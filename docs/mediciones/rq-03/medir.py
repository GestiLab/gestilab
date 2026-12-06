#!/usr/bin/env python3
"""Medición RQ-03 Seguridad: los servicios rechazan las operaciones del auxiliar aunque la petición
venga con un token legítimo de usuario.

Uso (con el sistema levantado por `docker compose up` y los tokens de Keycloak ya exportados):
  eval "$(python3 keycloak/verificar_tokens.py --exportar)"
  python3 docs/mediciones/rq-03/medir.py [carpeta-de-salida]

Qué hace, y a qué criterio de aceptación corresponde:
  CA-5  ejecuta las 16 peticiones de la matriz (8 operaciones x 2 roles) y compara esperado con obtenido,
  CA-1  manda con token de usuario una petición a cada ruta reservada al auxiliar (esperado: 403 con el
        formato de error común y sin datos del recurso),
  CA-2  consulta el préstamo de otra persona y uno inexistente (esperado: el mismo 403 en los dos casos),
  CA-4  manda peticiones sin token y con un token inválido (esperado: 401),
  CA-3  lee el registro `gestilab.seguridad` de cada servicio y comprueba que cada rechazo tiene su línea,
  CA-6  comprueba que el procedimiento está escrito en el README de esta carpeta.

Usa solo la biblioteca estándar de Python. Termina con código 0 si todo cumple, 1 si alguna medición falla y
2 si no se puede medir (variable que falta, servicio apagado, Keycloak sin responder).
"""
import base64
import json
import os
import re
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]

INVENTARIO = os.environ.get("MEDIR_INVENTARIO_URL", "http://localhost:8080/api/v1/inventario-service").rstrip("/")
PRESTAMOS = os.environ.get("MEDIR_PRESTAMOS_URL", "http://localhost:8090/api/v1/prestamos-service").rstrip("/")
KEYCLOAK = os.environ.get("MEDIR_KEYCLOAK_URL", "http://localhost:8180").rstrip("/")
REALM = "gestilab"
CLIENTE = "gestilab-verificacion"      # el único cliente que permite pedir tokens por contraseña (D-12)
# Los valores por omisión son los del compose; el .env real no se sube al repositorio
ADMIN_USUARIO = os.environ.get("KEYCLOAK_ADMIN_USER", "admin")
ADMIN_CLAVE = os.environ.get("KEYCLOAK_ADMIN_PASSWORD", "admin")

# Foto mínima válida (PNG de 1x1) para entregar y recibir
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")
# Campos que puede traer un error común: no debe traer nada más (ningún dato del recurso)
CAMPOS_ERROR = {"status", "error", "mensaje", "timestamp"}


class NoSePuedeMedir(Exception):
    """Algo del entorno impide medir (código de salida 2)."""


class Respuesta:
    def __init__(self, estado, cuerpo):
        self.estado = estado
        self.texto = cuerpo.decode("utf-8", errors="replace")

    def json(self):
        try:
            return json.loads(self.texto)
        except ValueError:
            return None


def http(metodo, url, token=None, cuerpo=None, foto=False, formulario=None):
    """Una petición HTTP. Devuelve la respuesta aunque sea un error (4xx o 5xx)."""
    cabeceras, datos = {}, None
    if token:
        cabeceras["Authorization"] = "Bearer " + token
    if foto:
        limite = "----rq03" + uuid.uuid4().hex
        datos = (f"--{limite}\r\nContent-Disposition: form-data; name=\"foto\"; filename=\"foto.png\"\r\n"
                 f"Content-Type: image/png\r\n\r\n").encode() + PNG + f"\r\n--{limite}--\r\n".encode()
        cabeceras["Content-Type"] = "multipart/form-data; boundary=" + limite
    elif cuerpo is not None:
        datos = json.dumps(cuerpo).encode()
        cabeceras["Content-Type"] = "application/json"
    elif formulario is not None:
        datos = urllib.parse.urlencode(formulario).encode()
        cabeceras["Content-Type"] = "application/x-www-form-urlencoded"
    elif metodo in ("POST", "PUT", "PATCH"):
        datos = b""
    peticion = urllib.request.Request(url, data=datos, method=metodo, headers=cabeceras)
    try:
        with urllib.request.urlopen(peticion, timeout=20) as r:
            return Respuesta(r.status, r.read())
    except urllib.error.HTTPError as e:
        return Respuesta(e.code, e.read())
    except (urllib.error.URLError, OSError) as e:
        raise NoSePuedeMedir(f"no responde {metodo} {url}: {getattr(e, 'reason', e)}")


# ---------- Rechazos que vio el cliente: el registro de los servicios debe tener una línea por cada uno ----------
RECHAZOS = Counter()      # (servicio, método, ruta, estado) -> cuántas veces


def pedir(servicio, metodo, ruta, token=None, cuerpo=None, foto=False, contar=True):
    url = (INVENTARIO if servicio == "inventario" else PRESTAMOS) + ruta
    r = http(metodo, url, token, cuerpo, foto)
    if contar and r.estado in (401, 403):
        RECHAZOS[(servicio, metodo, urllib.parse.urlparse(url).path, r.estado)] += 1
    return r


# ---------- Usuarios temporales en Keycloak (para "préstamo ajeno") ----------
def token_de_administrador():
    r = http("POST", f"{KEYCLOAK}/realms/master/protocol/openid-connect/token", formulario={
        "client_id": "admin-cli", "grant_type": "password", "username": ADMIN_USUARIO, "password": ADMIN_CLAVE})
    if r.estado != 200 or not (r.json() or {}).get("access_token"):
        raise NoSePuedeMedir("Keycloak no dio el token de administrador (revisa KEYCLOAK_ADMIN_USER y "
                             "KEYCLOAK_ADMIN_PASSWORD): hace falta para crear a la segunda persona del caso 'ajeno'")
    return r.json()["access_token"]


def crear_usuario_temporal(admin):
    """Crea una persona con rol usuario, pide su token y devuelve (id, token). El usuario se borra al final."""
    nombre = "rq03.ajeno." + secrets.token_hex(3)
    clave = secrets.token_urlsafe(18)          # aleatoria: no queda ningún secreto en el repositorio
    base = f"{KEYCLOAK}/admin/realms/{REALM}"
    r = http("POST", base + "/users", admin, {
        "username": nombre, "enabled": True, "emailVerified": True, "firstName": "Persona", "lastName": "Ajena",
        "email": nombre + "@example.com",
        "credentials": [{"type": "password", "value": clave, "temporary": False}]})
    if r.estado != 201:
        raise NoSePuedeMedir(f"Keycloak no creó el usuario temporal ({r.estado})")
    # El id está al final de la dirección que devuelve: lo más seguro es buscarlo por nombre
    buscado = http("GET", base + "/users?exact=true&username=" + nombre, admin).json() or []
    if not buscado:
        raise NoSePuedeMedir("Keycloak no encontró al usuario temporal recién creado")
    uid = buscado[0]["id"]
    rol = http("GET", base + "/roles/usuario", admin).json()
    asignado = http("POST", f"{base}/users/{uid}/role-mappings/realm", admin, [rol])
    if asignado.estado not in (200, 204):
        raise NoSePuedeMedir(f"Keycloak no asignó el rol usuario ({asignado.estado})")
    t = http("POST", f"{KEYCLOAK}/realms/{REALM}/protocol/openid-connect/token", formulario={
        "client_id": CLIENTE, "grant_type": "password", "username": nombre, "password": clave})
    if t.estado != 200:
        raise NoSePuedeMedir(f"Keycloak no dio el token del usuario temporal ({t.estado})")
    return uid, t.json()["access_token"]


def borrar_usuario(admin, uid):
    http("DELETE", f"{KEYCLOAK}/admin/realms/{REALM}/users/{uid}", admin)


# ---------- Medición ----------
class Informe:
    def __init__(self):
        self.criterios = {}          # "CA-1" -> (cumple, detalle)
        self.secciones = []          # texto markdown

    def criterio(self, clave, cumple, detalle):
        self.criterios[clave] = (cumple, detalle)

    def seccion(self, texto):
        self.secciones.append(texto)


def tabla(encabezado, filas):
    lineas = ["| " + " | ".join(encabezado) + " |", "|" + "---|" * len(encabezado)]
    lineas += ["| " + " | ".join(str(c) for c in f) + " |" for f in filas]
    return "\n".join(lineas) + "\n"


def error_comun_sin_datos(respuesta, estado):
    """¿Es el error común (status, error, mensaje, timestamp) con ese estado y sin ningún otro campo?"""
    cuerpo = respuesta.json()
    return (respuesta.estado == estado and isinstance(cuerpo, dict) and cuerpo.get("status") == estado
            and {"status", "error", "mensaje"} <= set(cuerpo) and set(cuerpo) <= CAMPOS_ERROR)


def medir_matriz(informe, tu, ta, ajeno):
    """CA-5: las 16 peticiones de la matriz. Devuelve los ids que usan las demás mediciones."""
    filas, ids = [], {"prestamo": None, "unidad": None, "tipo": None}

    def fila(operacion, servicio, metodo, ruta, rol, esperado, respuesta):
        filas.append((operacion, f"{metodo} {ruta}", rol, esperado, respuesta.estado,
                      "sí" if respuesta.estado == esperado else "NO"))

    # 1) Consultar el catálogo (inventario)
    r = pedir("inventario", "GET", "/unidades?estado=DISPONIBLE&size=100", tu)
    fila("Consultar el catálogo", "inventario", "GET", "/unidades", "usuario", 200, r)
    unidades = ((r.json() or {}).get("content") or []) if r.estado == 200 else []
    fila("Consultar el catálogo", "inventario", "GET", "/unidades", "auxiliar", 200,
         pedir("inventario", "GET", "/unidades?estado=DISPONIBLE&size=100", ta))

    # 2) Dar de alta un tipo o una unidad (inventario). El nombre es único: no depende de lo que ya haya en la base.
    nombre = "Tipo RQ-03 " + uuid.uuid4().hex[:8]
    cuerpo = {"nombre": nombre, "descripcion": "Creado por la medición RQ-03", "duracionMaximaDias": 7,
              "requiereAutorizacion": False}
    fila("Dar de alta un tipo o una unidad", "inventario", "POST", "/tipos-equipo", "usuario", 403,
         pedir("inventario", "POST", "/tipos-equipo", tu, cuerpo))
    alta = pedir("inventario", "POST", "/tipos-equipo", ta, cuerpo)
    fila("Dar de alta un tipo o una unidad", "inventario", "POST", "/tipos-equipo", "auxiliar", 201, alta)
    if alta.estado == 201 and isinstance(alta.json(), dict):
        ids["tipo"] = alta.json().get("id")

    # 3) Editar las reglas de un tipo (inventario): el tipo que acaba de crear el auxiliar
    ruta_tipo = f"/tipos-equipo/{ids['tipo'] or 0}"
    editado = dict(cuerpo, nombre=nombre + " (editado)")
    fila("Editar las reglas de un tipo", "inventario", "PUT", "/tipos-equipo/{id}", "usuario", 403,
         pedir("inventario", "PUT", ruta_tipo, tu, editado))
    fila("Editar las reglas de un tipo", "inventario", "PUT", "/tipos-equipo/{id}", "auxiliar", 200,
         pedir("inventario", "PUT", ruta_tipo, ta, editado))

    # 4) Solicitar una unidad (préstamos). Un tipo sin autorización previa, para poder entregarla después.
    # Una unidad ya solicitada en otra corrida sigue "Disponible" en el catálogo: si responde 409 se prueba la siguiente.
    candidatas = [u for u in unidades if not (u.get("tipo") or {}).get("requiereAutorizacion", True)][:10]
    solicitud = None
    for u in candidatas:
        solicitud = pedir("prestamos", "POST", "/prestamos", tu, {"unidadId": u["id"]})
        if solicitud.estado == 201:
            ids["unidad"] = u["id"]
            break
    if solicitud is None:
        solicitud = Respuesta(0, b"")        # no había ninguna unidad libre: la fila lo dirá
    fila("Solicitar una unidad", "prestamos", "POST", "/prestamos", "usuario", 201, solicitud)
    fila("Solicitar una unidad", "prestamos", "POST", "/prestamos", "auxiliar", 403,
         pedir("prestamos", "POST", "/prestamos", ta, {"unidadId": ids["unidad"] or 1}))
    if solicitud.estado == 201 and isinstance(solicitud.json(), dict):
        ids["prestamo"] = solicitud.json().get("id")
    prestamo = f"/prestamos/{ids['prestamo'] or 0}"

    # 5) Ver préstamos propios y ajenos: la misma ruta, con quien es o no el solicitante
    fila("Ver préstamos propios", "prestamos", "GET", "/prestamos/{id}", "usuario", 200,
         pedir("prestamos", "GET", prestamo, tu))
    fila("Ver préstamos propios", "prestamos", "GET", "/prestamos/{id}", "auxiliar", 200,
         pedir("prestamos", "GET", prestamo, ta))
    fila("Ver préstamos ajenos", "prestamos", "GET", "/prestamos/{id}", "usuario (otra persona)", 403,
         pedir("prestamos", "GET", prestamo, ajeno))
    fila("Ver préstamos ajenos", "prestamos", "GET", "/prestamos/{id}", "auxiliar", 200,
         pedir("prestamos", "GET", prestamo, ta))

    # 6) Entregar y registrar la devolución (la foto es obligatoria). Primero el usuario, que debe recibir 403.
    for operacion, accion in (("Entregar una unidad", "entregar"), ("Registrar la devolución", "recibir")):
        fila(operacion, "prestamos", "PATCH", f"/prestamos/{{id}}/{accion}", "usuario", 403,
             pedir("prestamos", "PATCH", f"{prestamo}/{accion}", tu, foto=True))
        fila(operacion, "prestamos", "PATCH", f"/prestamos/{{id}}/{accion}", "auxiliar", 200,
             pedir("prestamos", "PATCH", f"{prestamo}/{accion}", ta, foto=True))

    ok = all(f[5] == "sí" for f in filas) and len(filas) == 16
    informe.criterio("CA-5", ok, f"{sum(f[5] == 'sí' for f in filas)} de {len(filas)} filas coinciden")
    informe.seccion("## Matriz de las 16 peticiones (CA-5)\n\n" + tabla(
        ["Operación", "Ruta", "Rol", "Esperado", "Obtenido", "OK"], filas))
    return ids


def medir_rutas_del_auxiliar(informe, tu, ids):
    """CA-1: el token de un usuario en cada ruta reservada al auxiliar."""
    tipo, unidad, prestamo = ids["tipo"] or 0, ids["unidad"] or 0, ids["prestamo"] or 0
    # (grupo, servicio, método, ruta, ¿lleva foto?). El 403 llega antes de validar el cuerpo (D-16).
    rutas = [
        ("matriz", "inventario", "POST", "/tipos-equipo", False),
        ("matriz", "inventario", "POST", "/unidades", False),
        ("matriz", "inventario", "PUT", f"/tipos-equipo/{tipo}", False),
        ("matriz", "prestamos", "PATCH", f"/prestamos/{prestamo}/entregar", True),
        ("matriz", "prestamos", "PATCH", f"/prestamos/{prestamo}/recibir", True),
        ("adicional", "inventario", "PUT", f"/unidades/{unidad}", False),
        ("adicional", "prestamos", "PATCH", f"/prestamos/{prestamo}/autorizar", False),
        ("adicional", "prestamos", "PATCH", f"/prestamos/{prestamo}/rechazar", False),
        ("adicional", "prestamos", "GET", "/prestamos/retrasos", False),
        ("adicional", "prestamos", "GET", f"/prestamos/{prestamo}/foto-entrega", False),
        ("adicional", "prestamos", "GET", f"/prestamos/{prestamo}/foto-devolucion", False),
    ]
    filas, fallos = [], 0
    for grupo, servicio, metodo, ruta, foto in rutas:
        r = pedir(servicio, metodo, ruta, tu, foto=foto)
        bien = error_comun_sin_datos(r, 403)
        fallos += not bien
        filas.append((grupo, servicio, f"{metodo} {ruta}", 403, r.estado, "sí" if bien else "NO"))
    informe.criterio("CA-1", fallos == 0, f"{len(rutas) - fallos} de {len(rutas)} rutas rechazadas con 403 y error común")
    informe.seccion("## Token de usuario en las rutas del auxiliar (CA-1)\n\n"
                    "OK = 403, con `status`, `error` y `mensaje`, y ningún otro campo que no sea el del error común.\n\n"
                    + tabla(["Grupo", "Servicio", "Petición", "Esperado", "Obtenido", "OK"], filas))


def ids_de(respuesta):
    """Ids de un listado, sea una lista o una página con `content`."""
    cuerpo = respuesta.json()
    elementos = cuerpo.get("content", []) if isinstance(cuerpo, dict) else cuerpo
    return {e.get("id") for e in (elementos or []) if isinstance(e, dict)}


def medir_prestamo_ajeno(informe, tu, ajeno, ids):
    """CA-2: un préstamo de otra persona y uno que no existe deben dar exactamente el mismo 403."""
    existe = ids["prestamo"] is not None
    propio = pedir("prestamos", "GET", f"/prestamos/{ids['prestamo'] or 0}", tu)
    ajeno_r = pedir("prestamos", "GET", f"/prestamos/{ids['prestamo'] or 0}", ajeno)
    inexistente = pedir("prestamos", "GET", "/prestamos/999999999", ajeno)
    listado = pedir("prestamos", "GET", "/prestamos?size=100", ajeno)
    a, b = ajeno_r.json() or {}, inexistente.json() or {}
    misma = ({k: a.get(k) for k in ("status", "error", "mensaje")} == {k: b.get(k) for k in ("status", "error", "mensaje")})
    sin_fuga = listado.estado == 200 and ids["prestamo"] not in ids_de(listado)
    ok = (existe and propio.estado == 200 and error_comun_sin_datos(ajeno_r, 403)
          and error_comun_sin_datos(inexistente, 403) and misma and sin_fuga)
    if ok:
        detalle = "el préstamo ajeno y el inexistente dan el mismo 403, y el listado de otra persona no lo incluye"
    elif not existe or propio.estado != 200:
        detalle = "no se pudo comprobar: el préstamo de prueba no existe o su dueño no lo ve (200)"
    else:
        detalle = (f"ajeno={ajeno_r.estado}, inexistente={inexistente.estado}, mismo cuerpo={misma}, "
                   f"listado de otra persona={listado.estado}, sin fuga en el listado={sin_fuga}")
    informe.criterio("CA-2", ok, detalle)
    informe.seccion("## Préstamo ajeno (CA-2)\n\n" + tabla(
        ["Petición", "Obtenido", "Mensaje"],
        [("GET /prestamos/{id} con el token de su dueño (control)", propio.estado, "-"),
         ("GET /prestamos/{id de otra persona}", ajeno_r.estado, a.get("mensaje")),
         ("GET /prestamos/999999999 (no existe)", inexistente.estado, b.get("mensaje")),
         ("GET /prestamos con el token de otra persona", listado.estado,
          "no incluye el préstamo ajeno" if sin_fuga else "INCLUYE el préstamo ajeno o no respondió 200")])
        + f"\nMismo `status`, `error` y `mensaje` en los dos casos: **{'sí' if misma else 'NO'}**. "
          "Si fueran distintos, la persona podría averiguar qué préstamos existen.\n")


def medir_sin_token(informe, ids):
    """CA-4: sin token, o con uno inválido, 401."""
    tipo, unidad, prestamo = ids["tipo"] or 0, ids["unidad"] or 0, ids["prestamo"] or 0
    rutas = [
        ("inventario", "GET", "/unidades"), ("inventario", "GET", "/tipos-equipo"),
        ("inventario", "GET", f"/unidades/{unidad}"), ("inventario", "GET", f"/tipos-equipo/{tipo}"),
        ("inventario", "POST", "/tipos-equipo"), ("inventario", "POST", "/unidades"),
        ("inventario", "PUT", f"/tipos-equipo/{tipo}"), ("inventario", "PUT", f"/unidades/{unidad}"),
        ("prestamos", "GET", "/prestamos"), ("prestamos", "POST", "/prestamos"),
        ("prestamos", "GET", f"/prestamos/{prestamo}"), ("prestamos", "GET", "/prestamos/retrasos"),
        ("prestamos", "PATCH", f"/prestamos/{prestamo}/autorizar"), ("prestamos", "PATCH", f"/prestamos/{prestamo}/rechazar"),
        ("prestamos", "PATCH", f"/prestamos/{prestamo}/entregar"), ("prestamos", "PATCH", f"/prestamos/{prestamo}/recibir"),
        ("prestamos", "GET", f"/prestamos/{prestamo}/foto-entrega"), ("prestamos", "GET", f"/prestamos/{prestamo}/foto-devolucion"),
    ]
    filas, fallos = [], 0
    for servicio, metodo, ruta in rutas:
        r = pedir(servicio, metodo, ruta)
        bien = error_comun_sin_datos(r, 401)
        fallos += not bien
        filas.append(("sin token", servicio, f"{metodo} {ruta}", 401, r.estado, "sí" if bien else "NO"))
    r = pedir("inventario", "GET", "/unidades", "esto.no.es-un-token")
    bien = error_comun_sin_datos(r, 401)
    fallos += not bien
    filas.append(("token inválido", "inventario", "GET /unidades", 401, r.estado, "sí" if bien else "NO"))
    total = len(filas)
    informe.criterio("CA-4", fallos == 0, f"{total - fallos} de {total} peticiones sin token válido dieron 401")
    informe.seccion("## Sin token (CA-4)\n\n" + tabla(["Caso", "Servicio", "Petición", "Esperado", "Obtenido", "OK"], filas))


def b64url(datos):
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode()


def tokens_falsificados(token_usuario):
    """Tokens que dicen ser del auxiliar sin serlo: (descripción, token)."""
    def carga(rol):
        return b64url(json.dumps({"iss": f"{KEYCLOAK}/realms/{REALM}", "sub": "falso", "preferred_username": "falso",
                                  "realm_access": {"roles": [rol]}, "exp": int(time.time()) + 300}).encode())

    def cabecera(algoritmo):
        return b64url(json.dumps({"alg": algoritmo, "typ": "JWT"}).encode())

    casos = [("sin firma (alg none) con rol auxiliar", f"{cabecera('none')}.{carga('auxiliar')}."),
             ("firma al azar con rol auxiliar", f"{cabecera('RS256')}.{carga('auxiliar')}.{b64url(secrets.token_bytes(64))}")]
    partes = token_usuario.split(".")
    if len(partes) == 3:
        # El token real del usuario con la carga cambiada a auxiliar y la firma original: la firma ya no coincide
        casos.append(("token real del usuario con el rol cambiado a auxiliar", f"{partes[0]}.{carga('auxiliar')}.{partes[2]}"))
    return casos


def medir_complementarias(informe, tu, ta, ids):
    """Pruebas de robustez que NO son criterios de la historia: no cambian el código de salida."""
    tipo, unidad, prestamo = ids["tipo"] or 0, ids["unidad"] or 0, ids["prestamo"] or 0

    # EXTRA-1: un token que no está firmado por Keycloak no vale, diga lo que diga su rol
    objetivos = [("inventario", "POST", "/tipos-equipo"), ("prestamos", "PATCH", f"/prestamos/{prestamo}/entregar")]
    filas, fallos = [], 0
    for descripcion, falso in tokens_falsificados(tu):
        for servicio, metodo, ruta in objetivos:
            r = pedir(servicio, metodo, ruta, falso, contar=False)
            bien = r.estado == 401
            fallos += not bien
            filas.append((descripcion, f"{metodo} {ruta}", 401, r.estado, "sí" if bien else "NO"))
    informe.criterio("EXTRA-1", fallos == 0, f"{len(filas) - fallos} de {len(filas)} tokens falsificados dieron 401")
    informe.seccion("## Complementaria 1 · Tokens falsificados\n\nEl servicio no debe fiarse del rol que declara un token, "
                    "solo del que está firmado por Keycloak.\n\n" + tabla(["Token", "Petición", "Esperado", "Obtenido", "OK"], filas))

    # EXTRA-2: lo que no tiene regla se deniega (D-16), también para el auxiliar
    sin_regla = [("inventario", "DELETE", f"/tipos-equipo/{tipo}"), ("inventario", "DELETE", f"/unidades/{unidad}"),
                 ("prestamos", "DELETE", f"/prestamos/{prestamo}"), ("prestamos", "POST", f"/prestamos/{prestamo}/entregar")]
    filas, fallos = [], 0
    for servicio, metodo, ruta in sin_regla:
        r = pedir(servicio, metodo, ruta, ta, contar=False)
        bien = r.estado == 403
        fallos += not bien
        filas.append(("auxiliar", f"{metodo} {ruta}", 403, r.estado, "sí" if bien else "NO"))
    informe.criterio("EXTRA-2", fallos == 0, f"{len(filas) - fallos} de {len(filas)} métodos sin regla dieron 403")
    informe.seccion("## Complementaria 2 · Métodos y rutas sin regla\n\nNinguna ruta o método sin declarar queda abierto, "
                    "ni siquiera al auxiliar.\n\n" + tabla(["Token", "Petición", "Esperado", "Obtenido", "OK"], filas))

    # EXTRA-3: variantes de una ruta del auxiliar con token de usuario: nunca una respuesta exitosa
    variantes = [("prestamos", "GET", "/prestamos/retrasos/"), ("prestamos", "GET", "/prestamos/RETRASOS"),
                 ("prestamos", "GET", f"/prestamos/{prestamo}/foto-entrega/"), ("inventario", "POST", "/tipos-equipo/"),
                 ("inventario", "PUT", f"/unidades/{unidad}/")]
    filas, fallos = [], 0
    for servicio, metodo, ruta in variantes:
        r = pedir(servicio, metodo, ruta, tu, contar=False)
        bien = 400 <= r.estado < 500
        fallos += not bien
        filas.append(("usuario", f"{metodo} {ruta}", "4xx", r.estado, "sí" if bien else "NO"))
    informe.criterio("EXTRA-3", fallos == 0, f"{len(filas) - fallos} de {len(filas)} variantes de ruta dieron un error 4xx")
    informe.seccion("## Complementaria 3 · Variantes de ruta\n\nUna barra final o una mayúscula distinta no debe abrir una ruta "
                    "del auxiliar al usuario. Basta con que no responda con éxito.\n\n"
                    + tabla(["Token", "Petición", "Esperado", "Obtenido", "OK"], filas))

    # EXTRA-4: lo que sí se permite sigue funcionando (una regla de más que negara al auxiliar no se vería en las demás)
    tipo, unidad = ids["tipo"] or 0, ids["unidad"] or 0
    cuerpo_unidad = {"numeroInventario": "RQ03-" + uuid.uuid4().hex[:8], "estado": "DISPONIBLE",
                     "observaciones": "Creada por la medición RQ-03", "tipoEquipoId": tipo}
    alta = pedir("inventario", "POST", "/unidades", ta, cuerpo_unidad, contar=False)
    nueva = alta.json().get("id") if alta.estado == 201 and isinstance(alta.json(), dict) else 0
    filas = [("auxiliar", "POST /unidades", 201, alta.estado),
             ("auxiliar", "PUT /unidades/{id}", 200,
              pedir("inventario", "PUT", f"/unidades/{nueva}", ta, dict(cuerpo_unidad, observaciones="Editada"), contar=False).estado)]
    for rol, token in (("usuario", tu), ("auxiliar", ta)):
        for ruta in ("/tipos-equipo", f"/tipos-equipo/{tipo}", f"/unidades/{unidad}"):
            filas.append((rol, f"GET {ruta}", 200, pedir("inventario", "GET", ruta, token, contar=False).estado))
    fallos = sum(esperado != obtenido for _, _, esperado, obtenido in filas)
    informe.criterio("EXTRA-4", fallos == 0, f"{len(filas) - fallos} de {len(filas)} peticiones permitidas respondieron bien")
    informe.seccion("## Complementaria 4 · Lo permitido sigue permitido\n\n"
                    "Comprueba que las reglas de acceso no niegan por error lo que sí corresponde.\n\n"
                    + tabla(["Rol", "Petición", "Esperado", "Obtenido", "OK"],
                            [(r, p, e, o, "sí" if e == o else "NO") for r, p, e, o in filas]))


LINEA = re.compile(r"Acceso rechazado: fecha=(?P<fecha>\S+), estado=(?P<estado>\d+), sujeto=(?P<sujeto>.*?), "
                   r"metodo=(?P<metodo>\S+), ruta=(?P<ruta>\S+), rol=(?P<rol>.*?), motivo=(?P<motivo>.*)$")


def es_de_esta_corrida(fecha, desde):
    """¿La línea es de esta medición? Un archivo de registro puede traer líneas anteriores (por ejemplo, el
    `kubectl logs` completo de un pod que ya llevaba rato en marcha). Si la fecha no se entiende, la línea se conserva."""
    try:
        fecha = re.sub(r"(\.\d{6})\d+", r"\1", fecha)      # Java puede escribir nanosegundos; Python admite 6 decimales
        instante = datetime.fromisoformat(fecha)
    except ValueError:
        return True
    return instante.tzinfo is None or instante >= desde


def leer_registro(servicio, variable, desde):
    """Texto del registro de un servicio: de un archivo (variable de entorno) o de `docker compose logs`."""
    archivo = os.environ.get(variable)
    if archivo:
        return Path(archivo).read_text(encoding="utf-8", errors="replace")
    try:
        r = subprocess.run(["docker", "compose", "logs", "--no-color", "--no-log-prefix", "--since",
                            desde.strftime("%Y-%m-%dT%H:%M:%SZ"), servicio + "-service"],
                           cwd=RAIZ, capture_output=True, text=True, timeout=90)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return r.stdout if r.returncode == 0 else None


def medir_registro(informe, desde):
    """CA-3: cada rechazo que vio el cliente tiene su línea con fecha, sujeto, método, ruta y rol."""
    time.sleep(2)       # el registro del contenedor puede tardar un instante en estar disponible
    filas, fallos, detalle_fallos = [], 0, []
    for servicio, variable in (("inventario", "MEDIR_LOG_INVENTARIO"), ("prestamos", "MEDIR_LOG_PRESTAMOS")):
        texto = leer_registro(servicio, variable, desde)
        if texto is None:
            informe.criterio("CA-3", False, f"no se pudo leer el registro de {servicio}-service "
                             f"(`docker compose logs` falló; usa {variable}=<archivo>)")
            informe.seccion("## Registro de intentos rechazados (CA-3)\n\nNo se pudo leer el registro de "
                            f"{servicio}-service: sin él esta medición no cumple.\n")
            return
        lineas = [l for l in (m.groupdict() for m in map(LINEA.search, texto.splitlines()) if m) if es_de_esta_corrida(l["fecha"], desde)]
        vistas = Counter((l["metodo"], l["ruta"], int(l["estado"])) for l in lineas)
        for (svc, metodo, ruta, estado), veces in sorted(RECHAZOS.items()):
            if svc != servicio:
                continue
            hay = vistas[(metodo, ruta, estado)]
            bien = hay == veces
            fallos += not bien
            if not bien:
                detalle_fallos.append(f"{metodo} {ruta} ({estado}): {hay} de {veces}")
            filas.append((servicio, f"{metodo} {ruta}", estado, veces, hay, "sí" if bien else "NO"))
        enviadas = sum(v for (svc, *_), v in RECHAZOS.items() if svc == servicio)
        rechazadas = [l for l in lineas if l["estado"] in ("401", "403")]
        if len(rechazadas) != enviadas:
            fallos += 1
            detalle_fallos.append(f"{servicio}: {len(rechazadas)} líneas de rechazo en el registro y {enviadas} peticiones rechazadas")
        # Cada línea del 403 trae quién y con qué rol; la del 401 no tiene sujeto porque no hubo token válido
        incompletas = [l for l in lineas if l["estado"] == "403" and (l["sujeto"] in ("", "-") or l["rol"] in ("", "-"))]
        if incompletas:
            fallos += 1
            detalle_fallos.append(f"{servicio}: {len(incompletas)} líneas de 403 sin sujeto o sin rol")
    total = sum(RECHAZOS.values())
    informe.criterio("CA-3", fallos == 0 and total > 0,
                     f"{total} rechazos enviados, todos con su línea" if fallos == 0 else "; ".join(detalle_fallos[:4]))
    informe.seccion("## Registro de intentos rechazados (CA-3)\n\n"
                    "Cada petición que respondió 401 o 403 debe tener, en el registro `gestilab.seguridad` de su servicio, "
                    "una línea con fecha, sujeto, método, ruta y rol. El número de líneas debe coincidir exactamente con el de peticiones rechazadas.\n\n"
                    + tabla(["Servicio", "Petición", "Estado", "Enviados", "En el registro", "OK"], filas))


def comprobar_procedimiento(informe):
    """CA-6: el procedimiento queda escrito en el repositorio, con los comandos para repetirlo."""
    readme = Path(__file__).with_name("README.md")
    texto = readme.read_text(encoding="utf-8") if readme.is_file() else ""
    seccion = texto.split("## Cómo repetirla", 1)[1].split("\n## ", 1)[0] if "## Cómo repetirla" in texto else ""
    faltan = [c for c in ("docker compose up", "verificar_tokens.py", "medir.py") if c not in seccion]
    ok = bool(seccion) and not faltan
    informe.criterio("CA-6", ok, "el README tiene los pasos para repetir la medición" if ok
                     else "falta docs/mediciones/rq-03/README.md con «Cómo repetirla» y sus comandos"
                          + (f" (no aparecen: {', '.join(faltan)})" if seccion else ""))


def escribir_informe(informe, carpeta, inicio):
    carpeta.mkdir(parents=True, exist_ok=True)
    resumen = [(ca, "cumple" if ok else "NO CUMPLE", detalle) for ca, (ok, detalle) in sorted(informe.criterios.items())]
    texto = ("# Medición RQ-03 · Seguridad\n\n"
             f"Corrida del {inicio.astimezone().strftime('%Y-%m-%d %H:%M')} sobre el sistema levantado con "
             f"{os.environ.get('MEDIR_ENTORNO', '`docker compose up`')}.\n\n## Resumen por criterio\n\n"
             + tabla(["Criterio", "Resultado", "Detalle"], resumen)
             + "\n" + "\n".join(informe.secciones))
    (carpeta / "informe.md").write_text(texto, encoding="utf-8")
    return resumen


def main():
    carpeta = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("resultados")
    tu, ta = os.environ.get("TOKEN_USUARIO", ""), os.environ.get("TOKEN_AUXILIAR", "")
    if not tu or not ta:
        raise NoSePuedeMedir('faltan TOKEN_USUARIO y TOKEN_AUXILIAR: '
                             'ejecuta primero  eval "$(python3 keycloak/verificar_tokens.py --exportar)"')
    inicio = datetime.now(timezone.utc)
    # Sin token el catálogo debe responder 401: si no responde nada, el sistema no está levantado
    pedir("inventario", "GET", "/unidades")     # también es un 401 real: se cuenta y debe tener su línea

    informe, admin, creado = Informe(), token_de_administrador(), None
    try:
        creado, ajeno = crear_usuario_temporal(admin)
        ids = medir_matriz(informe, tu, ta, ajeno)
        medir_rutas_del_auxiliar(informe, tu, ids)
        medir_prestamo_ajeno(informe, tu, ajeno, ids)
        medir_sin_token(informe, ids)
    finally:
        if creado:
            borrar_usuario(token_de_administrador(), creado)
    medir_registro(informe, inicio)
    comprobar_procedimiento(informe)
    # Después de leer el registro: sus rechazos no deben sumarse al conteo exacto de CA-3
    medir_complementarias(informe, tu, ta, ids)

    resumen = escribir_informe(informe, carpeta, inicio)
    for ca, resultado, detalle in resumen:
        print(f"{ca:<8} {resultado:<10} {detalle}" + ("  (complementaria)" if ca.startswith("EXTRA") else ""))
    print(f"\nInforme: {carpeta / 'informe.md'}")
    # Solo los criterios de la historia deciden el código de salida; las complementarias se informan aparte
    return 0 if all(r == "cumple" for ca, r, _ in resumen if ca.startswith("CA-")) else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except NoSePuedeMedir as e:
        print(f"No se puede medir: {e}", file=sys.stderr)
        sys.exit(2)
