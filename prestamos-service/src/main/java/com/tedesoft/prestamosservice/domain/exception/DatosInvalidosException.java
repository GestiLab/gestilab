package com.tedesoft.prestamosservice.domain.exception;

/** Un dato de la petición no cumple lo que se pide (se responde 400), distinto de una regla de negocio (409). */
public class DatosInvalidosException extends RuntimeException {

    public DatosInvalidosException(String mensaje) {
        super(mensaje);
    }
}
