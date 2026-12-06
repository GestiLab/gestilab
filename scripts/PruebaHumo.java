import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * SCRUM-33: prueba de humo del backend real de GestiLab.
 * Ejecutar desde la raíz del repositorio con Java 21:
 * java scripts/PruebaHumo.java --entorno-pruebas
 * No utiliza bibliotecas externas. Crea datos: no ejecutar en producción.
 */
public class PruebaHumo {

    private static final String INVENTARIO = base("HUMO_INVENTARIO_URL",
            "http://localhost:8080/api/v1/inventario-service");
    private static final String PRESTAMOS = base("HUMO_PRESTAMOS_URL",
            "http://localhost:8090/api/v1/prestamos-service");
    private static final String KEYCLOAK = base("HUMO_KEYCLOAK_URL", "http://localhost:8180");
    private static final String SALUD_INVENTARIO = variable("HUMO_SALUD_INVENTARIO",
            "http://localhost:8081/salud");
    private static final String SALUD_PRESTAMOS = variable("HUMO_SALUD_PRESTAMOS",
            "http://localhost:8091/salud");
    private static final Path FOTO = Path.of("k8s", "comprobacion", "foto-ejemplo.png");
    private static final Duration TIMEOUT = Duration.ofSeconds(15);
    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5)).build();
    private static String pasoActual = "Inicio";

    public static void main(String[] args) {
        if (args.length != 1 || !"--entorno-pruebas".equals(args[0])) {
            System.err.println("Uso: java scripts/PruebaHumo.java --entorno-pruebas");
            System.err.println("Ejecutar únicamente contra un entorno de pruebas.");
            System.exit(2);
        }
        try {
            ejecutar();
            System.out.println("\nRESULTADO: PRUEBA DE HUMO EXITOSA");
        } catch (Fallo e) {
            System.err.println("[ERROR] " + pasoActual + ": " + e.getMessage());
            System.exit(1);
        } catch (Exception e) {
            // No mostrar cuerpos HTTP, tokens, contraseñas ni trazas con datos sensibles.
            System.err.println("[ERROR] " + pasoActual + ": " + e.getClass().getSimpleName());
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            System.exit(1);
        }
    }

    private static void ejecutar() throws IOException, InterruptedException {
        paso("1. Salud de los microservicios y fotografía de ejemplo");
        for (String url : List.of(SALUD_INVENTARIO, SALUD_PRESTAMOS)) {
            Map<String, Object> salud = objeto(getJson(url, null, 200));
            comprobar("UP".equals(salud.get("status")), "Servicio no saludable");
        }
        comprobar(Files.isRegularFile(FOTO), "No existe k8s/comprobacion/foto-ejemplo.png");
        byte[] imagen = Files.readAllBytes(FOTO);
        byte[] firmaPng = {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};
        comprobar(imagen.length >= firmaPng.length && imagen.length <= 5 * 1024 * 1024
                && Arrays.equals(Arrays.copyOf(imagen, firmaPng.length), firmaPng),
                "Fotografía PNG inválida o demasiado grande");
        ok("Inventario y préstamos UP; foto disponible");

        paso("2. Obtener tokens reales de Keycloak");
        String usuario = token("usuario", variable("HUMO_USUARIO", "usuario.prueba"),
                variable("HUMO_CLAVE_USUARIO", "Usuario123!"));
        String auxiliar = token("auxiliar", variable("HUMO_AUXILIAR", "auxiliar.prueba"),
                variable("HUMO_CLAVE_AUXILIAR", "Auxiliar123!"));
        ok("Tokens y roles comprobados sin exponer credenciales");

        paso("3. Seguridad: misma ruta exclusiva del auxiliar");
        String rutaRetrasos = PRESTAMOS + "/prestamos/retrasos";
        validarError(getJson(rutaRetrasos, null, 401), 401);
        ok("Sin token: HTTP 401");
        validarError(getJson(rutaRetrasos, usuario, 403), 403);
        ok("Con rol usuario: HTTP 403");
        lista(getJson(rutaRetrasos, auxiliar, 200));
        ok("Con rol auxiliar: HTTP 200");

        paso("4. Crear una unidad de un tipo que exige autorización");
        Map<String, Object> tipo = lista(getJson(INVENTARIO + "/tipos-equipo", usuario, 200))
                .stream().map(PruebaHumo::objeto)
                .filter(t -> Boolean.TRUE.equals(t.get("requiereAutorizacion")))
                .findFirst().orElseThrow(() -> new Fallo("No hay tipos que exijan autorización"));
        long tipoId = numero(tipo, "id");
        long duracion = numero(tipo, "duracionMaximaDias");
        comprobar(duracion > 0, "Duración del tipo inválida");
        // ID dinámico: no depender de los números de la siembra ni modificar unidades ajenas.
        String numeroInventario = "HUMO-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String cuerpoUnidad = """
                {"tipoEquipoId":%d,"numeroInventario":"%s","estado":"DISPONIBLE",
                 "observaciones":"Unidad de prueba de humo"}
                """.formatted(tipoId, numeroInventario);
        Map<String, Object> unidad = objeto(json("POST", INVENTARIO + "/unidades", auxiliar,
                bytes(cuerpoUnidad), "application/json", 201));
        long unidadId = numero(unidad, "id");
        comprobar("DISPONIBLE".equals(unidad.get("estado")), "Unidad nueva no disponible");
        ok("Unidad " + unidadId + "; duración del tipo: " + duracion + " días");

        paso("5. Solicitar préstamo y verificar la regla del tipo");
        Map<String, Object> prestamo = objeto(json("POST", PRESTAMOS + "/prestamos", usuario,
                bytes("{\"unidadId\":" + unidadId + "}"), "application/json", 201));
        long prestamoId = numero(prestamo, "id");
        String ruta = PRESTAMOS + "/prestamos/" + prestamoId;
        estado(prestamo, "PENDIENTE_AUTORIZACION");
        comprobar(numero(prestamo, "unidadId") == unidadId, "El préstamo corresponde a otra unidad");
        LocalDate prevista = LocalDate.parse(cadena(prestamo, "fechaSolicitud")).plusDays(duracion);
        comprobar(prevista.toString().equals(prestamo.get("fechaDevolucionPrevista"))
                && numero(prestamo, "duracionAplicadaDias") == duracion, "Regla de duración incorrecta");
        ok("Préstamo " + prestamoId + "; devolución prevista: " + prevista);

        paso("6. Autorizar préstamo");
        Map<String, Object> autorizado = objeto(json("PATCH", ruta + "/autorizar", auxiliar, null, null, 200));
        estado(autorizado, "SOLICITADO");
        for (String campo : List.of("fechaSolicitud", "fechaDevolucionPrevista", "duracionAplicadaDias")) {
            comprobar(Objects.equals(prestamo.get(campo), autorizado.get(campo)), "La autorización modificó " + campo);
        }
        ok("Autorizado sin modificar fechas ni duración");

        paso("7. Entregar con fotografía y verificar el evento de RabbitMQ");
        estado(enviarFoto(ruta + "/entregar", auxiliar, imagen), "ENTREGADO");
        // Se mide desde la respuesta HTTP de entrega, hasta observar PRESTADA en inventario.
        double tiempoEntrega = esperarEstado(tipoId, unidadId, "PRESTADA", usuario, 5);
        ok(String.format(java.util.Locale.ROOT, "Inventario PRESTADA: %.3f s", tiempoEntrega));
        verificarFoto(ruta + "/foto-entrega", auxiliar, imagen);
        ok("Fotografía de entrega recuperada byte a byte");

        paso("8. Recibir unidad y verificar devolución");
        estado(enviarFoto(ruta + "/recibir", auxiliar, imagen), "DEVUELTO");
        double tiempoDevolucion = esperarEstado(tipoId, unidadId, "DISPONIBLE", usuario, 10);
        ok(String.format(java.util.Locale.ROOT, "Inventario DISPONIBLE: %.3f s", tiempoDevolucion));
        verificarFoto(ruta + "/foto-devolucion", auxiliar, imagen);
        ok("Fotografía de devolución recuperada byte a byte");

        paso("9. Consultar listado final de retrasos");
        for (Object item : lista(getJson(rutaRetrasos, auxiliar, 200))) {
            comprobar(numero(objeto(item), "prestamoId") != prestamoId,
                    "El préstamo devuelto aparece como retrasado");
        }
        ok("Listado de retrasos correcto");
    }

    // -------------------- Comunicación HTTP --------------------

    private static byte[] solicitar(String metodo, String url, String token, byte[] cuerpo,
                                    String tipo, int esperado, String accept, Duration timeout)
            throws IOException, InterruptedException {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url))
                .timeout(timeout).header("Accept", accept);
        if (token != null) builder.header("Authorization", "Bearer " + token);
        if (tipo != null) builder.header("Content-Type", tipo);
        HttpRequest request = builder.method(metodo, cuerpo == null
                ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofByteArray(cuerpo)).build();
        HttpResponse<byte[]> respuesta = HTTP.send(request, HttpResponse.BodyHandlers.ofByteArray());
        comprobar(respuesta.statusCode() == esperado,
                metodo + ": HTTP " + respuesta.statusCode() + "; esperado " + esperado);
        return respuesta.body();
    }

    private static Object json(String metodo, String url, String token, byte[] cuerpo, String tipo, int esperado)
            throws IOException, InterruptedException {
        return interpretar(solicitar(metodo, url, token, cuerpo, tipo, esperado, "application/json", TIMEOUT));
    }

    private static Object getJson(String url, String token, int esperado) throws IOException, InterruptedException {
        return json("GET", url, token, null, null, esperado);
    }

    // -------------------- Keycloak --------------------

    private static String token(String rol, String usuario, String clave) throws IOException, InterruptedException {
        String formulario = "grant_type=password&client_id=gestilab-verificacion&username="
                + codificar(usuario) + "&password=" + codificar(clave);
        Map<String, Object> respuesta = objeto(json("POST", KEYCLOAK + "/realms/gestilab/protocol/openid-connect/token",
                null, bytes(formulario), "application/x-www-form-urlencoded", 200));
        String jwt = cadena(respuesta, "access_token");
        String[] partes = jwt.split("\\.", -1);
        comprobar(partes.length == 3 && !partes[1].isEmpty(), "Keycloak entregó un token inválido");
        Map<String, Object> contenido = objeto(interpretar(Base64.getUrlDecoder().decode(partes[1])));
        List<?> roles = lista(objeto(contenido.get("realm_access")).get("roles"));
        String otro = rol.equals("usuario") ? "auxiliar" : "usuario";
        comprobar(roles.contains(rol) && !roles.contains(otro), "Roles inesperados para " + rol);
        // La lectura local de roles es diagnóstica: la firma JWT se valida en los microservicios.
        return jwt;
    }

    private static void validarError(Object resultado, int codigo) {
        Map<String, Object> error = objeto(resultado);
        comprobar(numero(error, "status") == codigo && error.containsKey("error")
                && error.containsKey("mensaje") && error.containsKey("timestamp"), "Formato común de error incorrecto");
    }

    // -------------------- Fotografías y eventos --------------------

    private static Map<String, Object> enviarFoto(String url, String token, byte[] imagen)
            throws IOException, InterruptedException {
        String limite = "GestiLab-" + UUID.randomUUID();
        byte[] cabecera = bytes("--" + limite + "\r\n"
                + "Content-Disposition: form-data; name=\"foto\"; filename=\"foto-ejemplo.png\"\r\n"
                + "Content-Type: image/png\r\n\r\n");
        byte[] cierre = bytes("\r\n--" + limite + "--\r\n");
        byte[] cuerpo = new byte[cabecera.length + imagen.length + cierre.length];
        System.arraycopy(cabecera, 0, cuerpo, 0, cabecera.length);
        System.arraycopy(imagen, 0, cuerpo, cabecera.length, imagen.length);
        System.arraycopy(cierre, 0, cuerpo, cabecera.length + imagen.length, cierre.length);
        return objeto(json("PATCH", url, token, cuerpo, "multipart/form-data; boundary=" + limite, 200));
    }

    private static void verificarFoto(String url, String token, byte[] original) throws IOException, InterruptedException {
        byte[] recuperada = solicitar("GET", url, token, null, null, 200, "image/png", TIMEOUT);
        comprobar(Arrays.equals(original, recuperada), "La fotografía recuperada no coincide con la original");
    }

    private static double esperarEstado(long tipoId, long id, String esperado, String token, int segundos)
            throws IOException, InterruptedException {
        long inicio = System.nanoTime();
        long limite = inicio + Duration.ofSeconds(segundos).toNanos();
        while (System.nanoTime() < limite) {
            long restante = limite - System.nanoTime();
            if (restante <= 0) break;
            String estado;
            try {
                estado = estadoEnCatalogo(tipoId, id, esperado, token, limite);
            } catch (java.net.http.HttpTimeoutException e) {
                break;
            }
            long transcurrido = System.nanoTime() - inicio;
            if (esperado.equals(estado) && transcurrido < Duration.ofSeconds(segundos).toNanos()) {
                return transcurrido / 1_000_000_000.0;
            }
            long pausa = Math.min(200, Math.max(0, (limite - System.nanoTime()) / 1_000_000));
            if (pausa > 0) Thread.sleep(pausa);
        }
        throw new Fallo("El catálogo de inventario no mostró " + esperado + " en menos de " + segundos + " s");
    }

    // El filtro por estado reduce las páginas a recorrer; el id y el estado de la unidad se siguen
    // comprobando en la respuesta, sin confiar solo en el filtro.
    private static String estadoEnCatalogo(long tipoId, long id, String filtro, String token, long limite)
            throws IOException, InterruptedException {
        int pagina = 0;
        while (true) {
            long restante = limite - System.nanoTime();
            if (restante <= 0) return null;

            String url = INVENTARIO + "/unidades?tipoId=" + tipoId + "&estado=" + filtro
                    + "&page=" + pagina + "&size=20";
            Map<String, Object> respuesta = objeto(interpretar(solicitar("GET", url, token, null, null,
                    200, "application/json", Duration.ofNanos(restante))));
            for (Object registro : lista(respuesta.get("content"))) {
                Map<String, Object> unidad = objeto(registro);
                if (numero(unidad, "id") == id) return cadena(unidad, "estado");
            }
            if (++pagina >= numero(respuesta, "totalPages")) return null;
        }
    }

    // -------------------- Utilidades de validación --------------------

    private static void paso(String nombre) {
        pasoActual = nombre;
        System.out.println("\n[PRUEBA] " + nombre);
    }
    private static void ok(String mensaje) { System.out.println("[OK] " + mensaje); }
    private static void comprobar(boolean condicion, String mensaje) {
        if (!condicion) throw new Fallo(mensaje);
    }
    private static void estado(Map<String, Object> prestamo, String esperado) {
        comprobar(esperado.equals(prestamo.get("estado")), "Estado esperado: " + esperado);
    }
    private static String variable(String nombre, String defecto) {
        return System.getenv().getOrDefault(nombre, defecto);
    }
    private static String base(String nombre, String defecto) {
        return variable(nombre, defecto).replaceAll("/+$", "");
    }
    private static byte[] bytes(String texto) { return texto.getBytes(StandardCharsets.UTF_8); }
    private static String codificar(String texto) { return URLEncoder.encode(texto, StandardCharsets.UTF_8); }
    private static String cadena(Map<String, Object> datos, String campo) {
        if (datos.get(campo) instanceof String s && !s.isEmpty()) return s;
        throw new Fallo("Campo de texto faltante o inválido: " + campo);
    }
    private static long numero(Map<String, Object> datos, String campo) {
        if (datos.get(campo) instanceof Long n) return n;
        throw new Fallo("Campo entero faltante o inválido: " + campo);
    }
    @SuppressWarnings("unchecked")
    private static Map<String, Object> objeto(Object valor) {
        if (valor instanceof Map<?, ?> m) return (Map<String, Object>) m;
        throw new Fallo("Se esperaba un objeto JSON");
    }
    private static List<?> lista(Object valor) {
        if (valor instanceof List<?> l) return l;
        throw new Fallo("Se esperaba una lista JSON");
    }
    private static final class Fallo extends RuntimeException {
        Fallo(String mensaje) { super(mensaje); }
    }

    // -------------------- Lectura JSON sin dependencias externas --------------------
    // Java SE 21 no incluye un lector JSON general. Este lector reconoce los tipos JSON
    // necesarios para las respuestas HTTP, con objetos, listas, escapes y números.
    private static Object interpretar(byte[] datos) {
        return new Json(new String(datos, StandardCharsets.UTF_8)).leer();
    }
    private static final class Json {
        private final String texto;
        private int pos;
        Json(String texto) { this.texto = texto; }
        Object leer() {
            Object resultado = valor();
            espacios();
            comprobar(pos == texto.length(), "JSON con contenido sobrante");
            return resultado;
        }
        private Object valor() {
            espacios();
            comprobar(pos < texto.length(), "JSON incompleto");
            return switch (texto.charAt(pos)) {
                case '{' -> mapa();
                case '[' -> arreglo();
                case '"' -> string();
                case 't' -> literal("true", true);
                case 'f' -> literal("false", false);
                case 'n' -> literal("null", null);
                default -> numerico();
            };
        }
        private Map<String, Object> mapa() {
            exigir('{');
            Map<String, Object> resultado = new LinkedHashMap<>();
            if (tomar('}')) return resultado;
            do {
                espacios();
                String clave = string();
                exigir(':');
                comprobar(!resultado.containsKey(clave), "JSON con clave duplicada");
                resultado.put(clave, valor());
            } while (tomar(','));
            exigir('}');
            return resultado;
        }
        private List<Object> arreglo() {
            exigir('[');
            List<Object> resultado = new ArrayList<>();
            if (tomar(']')) return resultado;
            do { resultado.add(valor()); } while (tomar(','));
            exigir(']');
            return resultado;
        }
        private String string() {
            exigir('"');
            StringBuilder resultado = new StringBuilder();
            while (pos < texto.length()) {
                char c = texto.charAt(pos++);
                if (c == '"') return resultado.toString();
                if (c == '\\') {
                    comprobar(pos < texto.length(), "Escape JSON incompleto");
                    char e = texto.charAt(pos++);
                    switch (e) {
                        case '"', '\\', '/' -> resultado.append(e);
                        case 'b' -> resultado.append('\b');
                        case 'f' -> resultado.append('\f');
                        case 'n' -> resultado.append('\n');
                        case 'r' -> resultado.append('\r');
                        case 't' -> resultado.append('\t');
                        case 'u' -> {
                            comprobar(pos + 4 <= texto.length(), "Escape Unicode incompleto");
                            String hex = texto.substring(pos, pos + 4);
                            comprobar(hex.matches("[0-9a-fA-F]{4}"), "Escape Unicode inválido");
                            resultado.append((char) Integer.parseInt(hex, 16));
                            pos += 4;
                        }
                        default -> throw new Fallo("Escape JSON inválido");
                    }
                } else {
                    comprobar(c >= 0x20, "Carácter de control en JSON");
                    resultado.append(c);
                }
            }
            throw new Fallo("Texto JSON incompleto");
        }
        private Object numerico() {
            int inicio = pos;
            while (pos < texto.length() && "0123456789-+.eE".indexOf(texto.charAt(pos)) >= 0) pos++;
            String n = texto.substring(inicio, pos);
            comprobar(n.matches("-?(0|[1-9][0-9]*)(\\.[0-9]+)?([eE][+-]?[0-9]+)?"), "Número JSON inválido");
            if (n.contains(".") || n.contains("e") || n.contains("E")) return new java.math.BigDecimal(n);
            return Long.valueOf(n);
        }
        private Object literal(String palabra, Object resultado) {
            comprobar(texto.startsWith(palabra, pos), "Literal JSON inválido");
            pos += palabra.length();
            return resultado;
        }
        private void espacios() {
            while (pos < texto.length() && " \t\r\n".indexOf(texto.charAt(pos)) >= 0) pos++;
        }
        private boolean tomar(char c) {
            espacios();
            if (pos < texto.length() && texto.charAt(pos) == c) { pos++; return true; }
            return false;
        }
        private void exigir(char c) { comprobar(tomar(c), "Estructura JSON inválida"); }
    }
}
