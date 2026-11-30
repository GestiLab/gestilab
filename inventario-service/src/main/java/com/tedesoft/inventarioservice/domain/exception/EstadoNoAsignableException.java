package com.tedesoft.inventarioservice.domain.exception;

/**
 * Se pidió fijar por el API un estado que solo fija el evento de entrega (PRESTADA, D-02, SCRUM-40). El manejador
 * global la traduce a 400 con el campo {@code estado} en {@code errores}, igual que la validación del cuerpo.
 */
public class EstadoNoAsignableException extends RuntimeException {

    public EstadoNoAsignableException(String mensaje) {
        super(mensaje);
    }
}
