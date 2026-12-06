package com.tedesoft.inventarioservice.domain.services;

import com.tedesoft.inventarioservice.domain.entities.EstadoUnidad;
import com.tedesoft.inventarioservice.domain.entities.EstadoVisible;
import com.tedesoft.inventarioservice.domain.entities.TipoEquipo;
import com.tedesoft.inventarioservice.domain.entities.Unidad;
import com.tedesoft.inventarioservice.domain.exception.EstadoNoAsignableException;
import com.tedesoft.inventarioservice.domain.exception.ParametroInvalidoException;
import com.tedesoft.inventarioservice.domain.exception.RecursoNoEncontradoException;
import com.tedesoft.inventarioservice.domain.exception.ReglaNegocioException;
import com.tedesoft.inventarioservice.domain.repositories.TipoEquipoRepository;
import com.tedesoft.inventarioservice.domain.repositories.UnidadSpecification;
import com.tedesoft.inventarioservice.domain.repositories.UnidadRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Orquesta los casos de uso de las unidades. No contiene reglas de préstamo: esas viven en el
 * {@link TipoEquipo} al que pertenece cada unidad. Recibe y devuelve entidades del dominio: no conoce
 * los DTO de la capa {@code delivery}.
 */
@Service
@Transactional
public class UnidadService {

    /** Tope del tamaño de página del catálogo: evita traer el inventario completo en una sola petición. */
    public static final int TAMANO_MAXIMO_PAGINA = 100;

    private final UnidadRepository unidadRepository;
    private final TipoEquipoRepository tipoEquipoRepository;

    public UnidadService(UnidadRepository unidadRepository, TipoEquipoRepository tipoEquipoRepository) {
        this.unidadRepository = unidadRepository;
        this.tipoEquipoRepository = tipoEquipoRepository;
    }

    /** Catálogo del auxiliar: filtra por el estado exacto. */
    @Transactional(readOnly = true)
    public Page<Unidad> listar(Long tipoId, String estado, String nombre, int page, int size) {
        validarPaginacion(page, size);
        List<EstadoUnidad> estados = null;
        if (estado != null && !estado.isBlank()) {
            if (!EstadoUnidad.esValido(estado)) {
                throw estadoNoPermitido(EstadoUnidad.permitidosComoTexto());
            }
            estados = List.of(EstadoUnidad.desdeTexto(estado));
        }
        return buscarPagina(tipoId, estados, nombre, page, size);
    }

    /**
     * Catálogo del usuario (SCRUM-40): filtra por el estado que él ve. Un estado interno (EN_REVISION,
     * FUERA_DE_SERVICIO) se rechaza como desconocido: si se aceptara, el filtro revelaría lo que la respuesta oculta.
     */
    @Transactional(readOnly = true)
    public Page<Unidad> listarParaUsuario(Long tipoId, String estado, String nombre, int page, int size) {
        validarPaginacion(page, size);
        List<EstadoUnidad> estados = null;
        if (estado != null && !estado.isBlank()) {
            estados = EstadoVisible.buscar(estado)
                    .orElseThrow(() -> estadoNoPermitido(EstadoVisible.permitidosComoTexto()))
                    .estadosReales();
        }
        return buscarPagina(tipoId, estados, nombre, page, size);
    }

    private static ParametroInvalidoException estadoNoPermitido(String permitidos) {
        return new ParametroInvalidoException("estado", "Estado no permitido. Valores válidos: " + permitidos);
    }

    private static void validarPaginacion(int page, int size) {
        if (page < 0) {
            throw new ParametroInvalidoException("page", "La página no puede ser negativa");
        }
        if (size <= 0) {
            throw new ParametroInvalidoException("size", "El tamaño de página debe ser mayor que cero");
        }
        if (size > TAMANO_MAXIMO_PAGINA) {
            throw new ParametroInvalidoException("size",
                    "El tamaño de página no puede superar " + TAMANO_MAXIMO_PAGINA);
        }
    }

    private Page<Unidad> buscarPagina(Long tipoId, List<EstadoUnidad> estados, String nombre, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "id"));
        Specification<Unidad> filtro =
                UnidadSpecification.filtrar(tipoId, estados, tiposCuyoNombreContiene(nombre));
        // Spring Data pasa el desplazamiento (page * size) a la consulta como int: si no cabe, fallaba con 500.
        // Una página tan lejana está fuera de rango igual que la 50 (CA-6): vacía y con el total real.
        if (pageable.getOffset() > Integer.MAX_VALUE) {
            return new PageImpl<>(List.of(), pageable, unidadRepository.count(filtro));
        }
        return unidadRepository.findAll(filtro, pageable);
    }

    /**
     * Ids de los tipos cuyo nombre coincide con la búsqueda, o {@code null} si no se buscó por nombre. Los
     * tipos son pocos (decenas), así que se comparan en memoria sin tildes; las unidades sí se filtran
     * y paginan en la base de datos.
     */
    private List<Long> tiposCuyoNombreContiene(String nombre) {
        if (nombre == null || nombre.isBlank()) {
            return null;
        }
        return tipoEquipoRepository.findAll().stream()
                .filter(tipo -> tipo.nombreContiene(nombre))
                .map(TipoEquipo::getId)
                .toList();
    }

    public Unidad crear(Long tipoEquipoId, String numeroInventario, EstadoUnidad estado, String observaciones) {
        exigirEstadoAsignable(estado, null);
        // Primero el tipo (404 si no existe): así se aborta antes de tocar nada más.
        TipoEquipo tipo = buscarTipo(tipoEquipoId);
        // El dominio valida y normaliza (strip) el número antes de buscar duplicados.
        Unidad nueva = Unidad.crear(tipo, numeroInventario, estado, observaciones);
        if (unidadRepository.existsByNumeroInventarioIgnoreCase(nueva.getNumeroInventario())) {
            throw numeroDuplicado(nueva.getNumeroInventario());
        }
        return unidadRepository.save(nueva);
    }

    @Transactional(readOnly = true)
    public Unidad obtenerPorId(Long id) {
        return buscar(id);
    }

    public Unidad actualizar(Long id, Long tipoEquipoId, String numeroInventario, EstadoUnidad estado,
                             String observaciones) {
        Unidad unidad = unidadRepository.buscarParaActualizar(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Unidad " + id + " no encontrada"));
        if (unidad.getEstado() == EstadoUnidad.PRESTADA && estado != EstadoUnidad.PRESTADA) {
            throw new ReglaNegocioException(
                    "La unidad está prestada. Actualice el catálogo y vuelva a abrir el formulario.");
        }
        exigirEstadoAsignable(estado, unidad.getEstado());
        TipoEquipo tipo = buscarTipo(tipoEquipoId);
        // Se consulta antes de modificar la entidad gestionada para no forzar un flush con datos a medias.
        if (numeroInventario != null && !numeroInventario.isBlank()
                && unidadRepository.existsByNumeroInventarioIgnoreCaseAndIdNot(numeroInventario.strip(), id)) {
            throw numeroDuplicado(numeroInventario.strip());
        }
        unidad.actualizar(tipo, numeroInventario, estado, observaciones);
        return unidad;
    }

    /**
     * PRESTADA solo la fija el evento de entrega (D-02, SCRUM-40): crear o editar hacia PRESTADA es un 400. Mandarla
     * en una unidad que YA está prestada no cambia el estado, y se permite: el PUT lleva el cuerpo completo, y sin
     * esto no se podría corregir una observación sin sacar la unidad de PRESTADA mientras el préstamo sigue abierto.
     *
     * @param actual estado actual de la unidad, o {@code null} si se está creando
     */
    private static void exigirEstadoAsignable(EstadoUnidad pedido, EstadoUnidad actual) {
        if (!pedido.seAsignaManualmente() && pedido != actual) {
            throw new EstadoNoAsignableException(
                    "Estado no permitido. Valores válidos: " + EstadoUnidad.asignablesComoTexto());
        }
    }

    private ReglaNegocioException numeroDuplicado(String numeroInventario) {
        return new ReglaNegocioException(
                "Ya existe una unidad con el número de inventario \"" + numeroInventario + "\"");
    }

    private Unidad buscar(Long id) {
        return unidadRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Unidad " + id + " no encontrada"));
    }

    private TipoEquipo buscarTipo(Long tipoEquipoId) {
        return tipoEquipoRepository.findById(tipoEquipoId)
                .orElseThrow(() -> new RecursoNoEncontradoException(
                        "Tipo de equipo " + tipoEquipoId + " no encontrado"));
    }
}
