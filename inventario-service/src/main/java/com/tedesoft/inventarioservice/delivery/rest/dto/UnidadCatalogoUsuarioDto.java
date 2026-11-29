package com.tedesoft.inventarioservice.delivery.rest.dto;

import com.tedesoft.inventarioservice.domain.entities.EstadoVisible;
import com.tedesoft.inventarioservice.domain.entities.Unidad;

/**
 * Unidad del catálogo tal como la recibe el rol usuario (SCRUM-40): sin observaciones y sin los estados internos.
 * El auxiliar, y la consulta por id que hace prestamos-service, usan {@link UnidadResponseDto}.
 */
public record UnidadCatalogoUsuarioDto(
        Long id,
        String numeroInventario,
        EstadoVisible estado,
        TipoEquipoResponseDto tipo
) {

    public static UnidadCatalogoUsuarioDto desde(Unidad unidad) {
        return new UnidadCatalogoUsuarioDto(
                unidad.getId(),
                unidad.getNumeroInventario(),
                EstadoVisible.desde(unidad.getEstado()),
                TipoEquipoResponseDto.desde(unidad.getTipo()));
    }
}
