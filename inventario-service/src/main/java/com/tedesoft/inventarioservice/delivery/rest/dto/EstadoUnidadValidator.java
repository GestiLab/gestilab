package com.tedesoft.inventarioservice.delivery.rest.dto;

import com.tedesoft.inventarioservice.domain.entities.EstadoUnidad;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

/**
 * La lista de estados sale del enum: si se agrega uno, la validación lo recoge solo. Solo comprueba que el texto sea
 * un estado; que PRESTADA no se pueda fijar la decide {@code UnidadService}, que conoce el estado actual (SCRUM-40).
 * El mensaje lista únicamente los estados que sí se pueden fijar.
 */
public class EstadoUnidadValidator implements ConstraintValidator<EstadoUnidadValido, String> {

    @Override
    public boolean isValid(String valor, ConstraintValidatorContext contexto) {
        if (valor == null || EstadoUnidad.esValido(valor)) {
            return true;
        }
        contexto.disableDefaultConstraintViolation();
        contexto.buildConstraintViolationWithTemplate(
                        "Estado no permitido. Valores válidos: " + EstadoUnidad.asignablesComoTexto())
                .addConstraintViolation();
        return false;
    }
}
