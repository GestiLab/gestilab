package com.tedesoft.inventarioservice.domain.entities;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Cómo ve el rol usuario el estado de una unidad en el catálogo (SCRUM-40). Los estados internos del
 * laboratorio (en revisión y fuera de servicio) se le muestran como uno solo: {@link #NO_DISPONIBLE}.
 *
 * <p>No es un estado de la unidad ni se guarda: se deriva de {@link EstadoUnidad} al responder.
 */
public enum EstadoVisible {

    DISPONIBLE,
    PRESTADA,
    NO_DISPONIBLE;

    /** Sin {@code default}: un estado nuevo en {@link EstadoUnidad} no compila hasta decidir cómo se ve. */
    public static EstadoVisible desde(EstadoUnidad estado) {
        return switch (estado) {
            case DISPONIBLE -> DISPONIBLE;
            case PRESTADA -> PRESTADA;
            case EN_REVISION, FUERA_DE_SERVICIO -> NO_DISPONIBLE;
        };
    }

    /** Los estados reales que se ven así. Se derivan de {@link #desde} para no repetir la regla. */
    public List<EstadoUnidad> estadosReales() {
        return Arrays.stream(EstadoUnidad.values()).filter(estado -> desde(estado) == this).toList();
    }

    /** Busca por nombre, sin distinguir mayúsculas ni espacios laterales; vacío si no existe. */
    public static Optional<EstadoVisible> buscar(String texto) {
        if (texto == null) {
            return Optional.empty();
        }
        String normalizado = texto.strip();
        return Arrays.stream(values()).filter(e -> e.name().equalsIgnoreCase(normalizado)).findFirst();
    }

    /** Lista legible de los estados que conoce el usuario, para mensajes de error. */
    public static String permitidosComoTexto() {
        return Arrays.stream(values()).map(Enum::name).collect(Collectors.joining(", "));
    }
}
