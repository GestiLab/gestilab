package com.tedesoft.inventarioservice.delivery.exception;

import com.fasterxml.jackson.databind.exc.MismatchedInputException;
import com.tedesoft.inventarioservice.delivery.security.RegistroAccesoRechazado;
import com.tedesoft.inventarioservice.delivery.security.RespuestaErrorSeguridad;
import com.tedesoft.inventarioservice.domain.exception.RecursoNoEncontradoException;
import com.tedesoft.inventarioservice.domain.exception.EstadoNoAsignableException;
import com.tedesoft.inventarioservice.domain.exception.ParametroInvalidoException;
import com.tedesoft.inventarioservice.domain.exception.ReglaNegocioException;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(RecursoNoEncontradoException.class)
    public ResponseEntity<ApiErrorResponse> noEncontrado(RecursoNoEncontradoException ex) {
        log.warn("No encontrado: {}", ex.getMessage());
        return construir(HttpStatus.NOT_FOUND, ex.getMessage(), null);
    }

    @ExceptionHandler(ReglaNegocioException.class)
    public ResponseEntity<ApiErrorResponse> reglaNegocio(ReglaNegocioException ex) {
        log.warn("Regla de negocio: {}", ex.getMessage());
        return construir(HttpStatus.CONFLICT, ex.getMessage(), null);
    }

    @ExceptionHandler(ParametroInvalidoException.class)
    public ResponseEntity<ApiErrorResponse> parametroInvalido(ParametroInvalidoException ex) {
        Map<String, String> errores = Map.of(ex.getCampo(), ex.getMessage());
        return construir(HttpStatus.BAD_REQUEST, "Parámetros de consulta inválidos", errores);
    }

    @ExceptionHandler(EstadoNoAsignableException.class)
    public ResponseEntity<ApiErrorResponse> estadoNoAsignable(EstadoNoAsignableException ex) {
        // Mismo cuerpo que la validación del cuerpo de la petición: el cliente no distingue de dónde sale el 400
        return construir(HttpStatus.BAD_REQUEST, "Datos de entrada inválidos", Map.of("estado", ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> validacion(MethodArgumentNotValidException ex) {
        Map<String, String> errores = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(fe -> errores.putIfAbsent(fe.getField(), fe.getDefaultMessage()));
        return construir(HttpStatus.BAD_REQUEST, "Datos de entrada inválidos", errores);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> jsonIlegible(HttpMessageNotReadableException ex) {
        // Un JSON bien escrito con un valor de otro tipo (1.5 donde va un entero) señala su campo
        if (ex.getCause() instanceof MismatchedInputException error && !error.getPath().isEmpty()
                && error.getPath().get(0).getFieldName() != null) {
            return construir(HttpStatus.BAD_REQUEST, "Datos de entrada inválidos",
                    Map.of(error.getPath().get(0).getFieldName(), "El valor no tiene el formato esperado"));
        }
        return construir(HttpStatus.BAD_REQUEST, "El cuerpo de la petición no es un JSON válido", null);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiErrorResponse> parametroInvalido(MethodArgumentTypeMismatchException ex) {
        Map<String, String> errores = Map.of(ex.getName(), "El valor no tiene el formato esperado");
        // ?page=abc es un parámetro de consulta: mismo mensaje que las demás validaciones del catálogo (CA-8)
        String mensaje = ex.getParameter().hasParameterAnnotation(RequestParam.class)
                ? "Parámetros de consulta inválidos"
                : "Parámetro de ruta inválido";
        return construir(HttpStatus.BAD_REQUEST, mensaje, errores);
    }

    /**
     * 403 decidido dentro de un controlador (por ejemplo, un recurso que pertenece a otra persona). Sin este
     * handler el {@code Exception} genérico de abajo lo convertiría en un 500. Responde igual que el 403 por rol
     * de la cadena de filtros: el mismo cuerpo, sin datos del recurso, y con su línea en el registro de rechazos.
     */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorResponse> accesoDenegado(AccessDeniedException ex, HttpServletRequest peticion) {
        RegistroAccesoRechazado.registrar(peticion, HttpStatus.FORBIDDEN.value(), ex.getMessage(),
                SecurityContextHolder.getContext().getAuthentication());
        return construir(HttpStatus.FORBIDDEN, RespuestaErrorSeguridad.MENSAJE_403, null);
    }

    // Red de seguridad ante la restricción única de la BD (dos peticiones simultáneas con el mismo nombre)
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiErrorResponse> integridad(DataIntegrityViolationException ex) {
        log.warn("Violación de integridad: {}", ex.getMostSpecificCause().getMessage());
        return construir(HttpStatus.CONFLICT, "El dato ya existe o viola una restricción de integridad", null);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> generica(Exception ex) {
        // Spring ya trae el código correcto (404 ruta inexistente, 405...): se respeta
        if (ex instanceof ErrorResponse er) {
            HttpStatus status = HttpStatus.valueOf(er.getStatusCode().value());
            return construir(status, status.getReasonPhrase(), null);
        }
        log.error("Excepción no manejada", ex);
        return construir(HttpStatus.INTERNAL_SERVER_ERROR,
                "Error inesperado. Por favor contacta al administrador.", null);
    }

    private ResponseEntity<ApiErrorResponse> construir(HttpStatus status, String mensaje,
                                                       Map<String, String> errores) {
        return ResponseEntity.status(status)
                .body(new ApiErrorResponse(status.value(), status.getReasonPhrase(), mensaje, errores));
    }
}