package com.tedesoft.inventarioservice.delivery.rest;

import com.tedesoft.inventarioservice.delivery.rest.dto.UnidadRequestDto;
import com.tedesoft.inventarioservice.delivery.rest.dto.PaginaResponseDto;
import com.tedesoft.inventarioservice.delivery.rest.dto.UnidadCatalogoUsuarioDto;
import com.tedesoft.inventarioservice.delivery.rest.dto.UnidadResponseDto;
import com.tedesoft.inventarioservice.delivery.security.Roles;
import com.tedesoft.inventarioservice.domain.entities.EstadoUnidad;
import com.tedesoft.inventarioservice.domain.entities.Unidad;
import com.tedesoft.inventarioservice.domain.services.UnidadService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;

@RestController
// produces: sin él, un Accept que no sea JSON se descubre DESPUÉS de guardar y el cliente recibe 406
@RequestMapping(path = "/api/v1/inventario-service/unidades", produces = MediaType.APPLICATION_JSON_VALUE)
public class UnidadController {

    private final UnidadService service;

    public UnidadController(UnidadService service) {
        this.service = service;
    }

    /**
     * Catálogo según el rol del token (SCRUM-40): el auxiliar recibe el detalle completo; cualquier otro, la
     * proyección sin observaciones ni estados internos.
     */
    @GetMapping
    public PaginaResponseDto<?> listar(
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size,
            @RequestParam(name = "tipoId", required = false) Long tipoId,
            @RequestParam(name = "estado", required = false) String estado,
            @RequestParam(name = "nombre", required = false) String nombre,
            Authentication autenticacion) {
        if (Roles.esAuxiliar(autenticacion)) {
            return PaginaResponseDto.desde(
                    service.listar(tipoId, estado, nombre, page, size), UnidadResponseDto::desde);
        }
        return PaginaResponseDto.desde(
                service.listarParaUsuario(tipoId, estado, nombre, page, size), UnidadCatalogoUsuarioDto::desde);
    }

    @PostMapping
    public ResponseEntity<UnidadResponseDto> crear(@Valid @RequestBody UnidadRequestDto request) {
        Unidad creada = service.crear(request.tipoEquipoId(), request.numeroInventario(),
                EstadoUnidad.desdeTexto(request.estado()), request.observaciones());
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(creada.getId())
                .toUri();
        return ResponseEntity.created(location).body(UnidadResponseDto.desde(creada));
    }

    @GetMapping("/{id}")
    public UnidadResponseDto obtener(@PathVariable Long id) {
        return UnidadResponseDto.desde(service.obtenerPorId(id));
    }

    @PutMapping("/{id}")
    public UnidadResponseDto actualizar(@PathVariable Long id, @Valid @RequestBody UnidadRequestDto request) {
        return UnidadResponseDto.desde(service.actualizar(id, request.tipoEquipoId(),
                request.numeroInventario(), EstadoUnidad.desdeTexto(request.estado()), request.observaciones()));
    }
}
