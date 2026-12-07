
package com.tedesoft.prestamosservice.domain.services;

import com.tedesoft.prestamosservice.domain.clients.IInventarioClient;
import com.tedesoft.prestamosservice.domain.entities.EstadoPrestamo;
import com.tedesoft.prestamosservice.domain.entities.Prestamo;
import com.tedesoft.prestamosservice.domain.exception.DatosInvalidosException;
import com.tedesoft.prestamosservice.domain.exception.DependenciaNoDisponibleException;
import com.tedesoft.prestamosservice.domain.exception.RecursoNoEncontradoException;
import com.tedesoft.prestamosservice.domain.exception.ReglaNegocioException;
import com.tedesoft.prestamosservice.domain.models.EstadoUnidad;
import com.tedesoft.prestamosservice.domain.models.PrestamoRetrasado;
import com.tedesoft.prestamosservice.domain.models.UnidadInventario;
import org.springframework.dao.DataIntegrityViolationException;
import com.tedesoft.prestamosservice.domain.repositories.IPrestamoDao;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.tedesoft.prestamosservice.domain.clients.IAlmacenamientoFotos;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import lombok.extern.slf4j.Slf4j;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

import com.tedesoft.prestamosservice.domain.clients.IEventoUnidadPendiente;

/**
 * Casos de uso de préstamos.
 *
 * La duración se obtiene del servicio de inventario.
 * SCRUM-19 agrega entrega y devolución de unidades.
 * La necesidad de autorización también se obtiene de inventario.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PrestamoServiceImpl implements IPrestamoService {

    /** Límite de unidades prestadas simultáneamente. */
    static final int TOPE_UNIDADES_SIMULTANEAS = 3;

    /** Ordena primero los préstamos con mayor retraso. */
    private static final Comparator<PrestamoRetrasado>
            MAS_ATRASADO_PRIMERO =
            Comparator.comparingLong(
                            PrestamoRetrasado::diasRetraso
                    ).reversed()
                    .thenComparing(PrestamoRetrasado::prestamoId);

    private final IPrestamoDao prestamoDao;
    private final IInventarioClient inventarioClient;
    private final IFechaService fechaService;
    private final IEventoUnidadPendiente eventosPendientes;
    private final IControlConcurrencia controlConcurrencia;
    private final IAlmacenamientoFotos almacenamientoFotos;

    // ==========================================
    // SOLICITAR UN PRESTAMO (CODIGO EXISTENTE)
    // ==========================================

    @Override
    public Prestamo solicitar(Long unidadId, String solicitanteId) {

        String solicitante = solicitanteId.strip();

        validarTope(solicitante);

        UnidadInventario unidad = validarRespuesta(
                inventarioClient.obtenerUnidad(unidadId)
        );

        if (unidad.estado() != EstadoUnidad.DISPONIBLE) {
            throw new ReglaNegocioException(
                    "La unidad " + unidadId
                            + " no está disponible (estado: "
                            + unidad.estado().etiqueta() + ")"
            );
        }

        if (prestamoDao.existsByUnidadIdAndEstadoIn(
                unidadId, EstadoPrestamo.activos())) {
            throw unidadYaPrestada(unidadId);
        }

        int duracion = unidad.duracionMaximaDias();
        Long tipoId = unidad.tipoId();

        // Comprobar y luego guardar deja pasar a dos solicitudes simultáneas: se repite dentro del bloqueo
        // de la persona (tope de 3) y la base garantiza una sola por unidad (índice único parcial).
        return controlConcurrencia.conExclusividad(solicitante, () -> {
            validarTope(solicitante);

            if (prestamoDao.existsByUnidadIdAndEstadoIn(
                    unidadId, EstadoPrestamo.activos())) {
                throw unidadYaPrestada(unidadId);
            }

            try {
                // El estado inicial depende de la regla requiereAutorizacion informada por inventario.
                return prestamoDao.saveAndFlush(Prestamo.solicitar(
                        unidadId, tipoId, solicitante, duracion, fechaService.hoy(),
                        unidad.requiereAutorizacion()));
            } catch (DataIntegrityViolationException e) {
                throw unidadYaPrestada(unidadId);
            }
        });
    }

    // ==========================================
    // AUTORIZAR LAS SOLICITUDES QUE LO EXIGEN
    // ==========================================

    /**
     * Autoriza un préstamo pendiente reutilizando el bloqueo de fila de SCRUM-19.
     * Conserva las fechas y la duración aplicada.
     * No avisa a inventario porque aún no se entrega la unidad.
     */
    @Override
    @Transactional
    public Prestamo autorizar(Long prestamoId) {

        Prestamo prestamo = buscarParaCambiarDeEstado(prestamoId);

        // PENDIENTE_AUTORIZACION -> SOLICITADO
        prestamo.autorizar();

        return prestamoDao.save(prestamo);
    }

    /**
     * Rechaza una solicitud pendiente con el mismo bloqueo de fila: si otra persona la está autorizando
     * a la vez, gana una sola decisión. No avisa a inventario porque la unidad nunca salió.
     */
    @Override
    @Transactional
    public Prestamo rechazar(Long prestamoId) {

        Prestamo prestamo = buscarParaCambiarDeEstado(prestamoId);

        // PENDIENTE_AUTORIZACION -> RECHAZADO
        prestamo.rechazar();

        return prestamoDao.save(prestamo);
    }

    // ==========================================
    // SCRUM-19: ENTREGAR Y RECIBIR UNA UNIDAD
    // ==========================================

    // Sin foto: operación del dominio. La ruta HTTP no la usa, porque exige foto (SCRUM-22, CA-5): llama a
    // entregarConFoto y recibirConFoto, que comparten estos mismos pasos.
    @Override
    @Transactional
    public Prestamo entregar(Long prestamoId) {

        Prestamo prestamo = buscarParaCambiarDeEstado(prestamoId);

        // SOLICITADO -> ENTREGADO
        prestamo.entregar(fechaService.hoy());

        return guardarYAvisarAInventario(prestamo, EstadoUnidad.PRESTADA);
    }

    @Override
    @Transactional
    public Prestamo recibir(Long prestamoId) {

        Prestamo prestamo = buscarParaCambiarDeEstado(prestamoId);

        // ENTREGADO -> DEVUELTO
        prestamo.recibir(fechaService.hoy());

        return guardarYAvisarAInventario(prestamo, EstadoUnidad.DISPONIBLE);
    }

    // ==========================================
    // SCRUM-22: ENTREGAR Y RECIBIR CON FOTOGRAFIA
    // ==========================================

    @Override
    @Transactional
    public Prestamo entregarConFoto(
            Long prestamoId,
            byte[] contenido,
            String tipoMime) {

        // Primero la foto (400) y el estado (404/409): nada se sube a S3 si la operación no puede hacerse.
        String mimeValidado = ValidadorFotos.validar(contenido, tipoMime);

        Prestamo prestamo = buscarParaCambiarDeEstado(prestamoId);
        prestamo.entregar(fechaService.hoy());

        // Solo la clave va a PostgreSQL; la imagen, a S3.
        prestamo.registrarFotoEntrega(subirFoto(contenido, mimeValidado));

        return guardarYAvisarAInventario(prestamo, EstadoUnidad.PRESTADA);
    }

    @Override
    @Transactional
    public Prestamo recibirConFoto(
            Long prestamoId,
            byte[] contenido,
            String tipoMime) {

        return recibirConFoto(prestamoId, contenido, tipoMime, false, null);
    }

    @Override
    @Transactional
    public Prestamo recibirConFoto(
            Long prestamoId,
            byte[] contenido,
            String tipoMime,
            boolean conDanio,
            String observacion) {

        String mimeValidado = ValidadorFotos.validar(contenido, tipoMime);

        // La observación del daño se exige antes de tocar el préstamo y antes de subir nada a S3 (400).
        if (conDanio && (observacion == null || observacion.isBlank())) {
            throw new DatosInvalidosException(
                    "Si la unidad llegó con daño hay que escribir la observación");
        }
        if (observacion != null && observacion.strip().length() > Prestamo.MAXIMO_OBSERVACION_DEVOLUCION) {
            throw new DatosInvalidosException(
                    "La observación no puede superar " + Prestamo.MAXIMO_OBSERVACION_DEVOLUCION + " caracteres");
        }

        Prestamo prestamo = buscarParaCambiarDeEstado(prestamoId);
        prestamo.recibir(fechaService.hoy());

        prestamo.registrarFotoDevolucion(subirFoto(contenido, mimeValidado));
        prestamo.registrarObservacionDevolucion(observacion);

        // RF-10: con daño la unidad no vuelve al catálogo hasta que una persona la revise.
        return guardarYAvisarAInventario(prestamo,
                conDanio ? EstadoUnidad.EN_REVISION : EstadoUnidad.DISPONIBLE);
    }

    /** Busca el préstamo bloqueando su fila: dos cambios de estado simultáneos no se pisan. */
    private Prestamo buscarParaCambiarDeEstado(Long prestamoId) {
        return prestamoDao.buscarParaActualizar(prestamoId)
                .orElseThrow(() -> new RecursoNoEncontradoException(
                        "Préstamo " + prestamoId + " no encontrado"));
    }

    /** Guarda el préstamo y deja el evento pendiente para inventario en la misma transacción (D-13). */
    private Prestamo guardarYAvisarAInventario(Prestamo prestamo, EstadoUnidad nuevoEstadoDeLaUnidad) {
        Prestamo guardado = prestamoDao.save(prestamo);

        eventosPendientes.guardar(
                guardado.getUnidadId(),
                nuevoEstadoDeLaUnidad.name(),
                fechaService.ahora()
        );

        return guardado;
    }

    /** Sube la foto y, si la transacción no termina bien, la borra de S3 para no dejarla huérfana. */
    private String subirFoto(byte[] contenido, String tipoMime) {
        String clave = almacenamientoFotos.guardar(contenido, tipoMime);
        registrarLimpiezaSiRollback(clave);
        return clave;
    }

    // ==========================================
    // CONSULTAR PRESTAMO
    // ==========================================

    @Override
    @Transactional(readOnly = true)
    public Prestamo obtenerPorId(Long id) {
        return prestamoDao.findById(id)
                .orElseThrow(() ->
                        new RecursoNoEncontradoException(
                                "Préstamo " + id + " no encontrado"
                        )
                );
    }

    // ==========================================
    // SCRUM-22: RECUPERAR LAS FOTOGRAFIAS
    // ==========================================

    // Sin @Transactional a propósito: la consulta del préstamo es corta y la descarga de S3 no debe
    // retener una conexión de la base de datos.
    @Override
    public IAlmacenamientoFotos.Foto obtenerFotoEntrega(Long prestamoId) {
        Prestamo prestamo = obtenerPorId(prestamoId);
        return recuperarFoto(prestamo.getFotoEntregaClave(), "entrega", prestamoId);
    }

    @Override
    public IAlmacenamientoFotos.Foto obtenerFotoDevolucion(Long prestamoId) {
        Prestamo prestamo = obtenerPorId(prestamoId);
        return recuperarFoto(prestamo.getFotoDevolucionClave(), "devolución", prestamoId);
    }

    private IAlmacenamientoFotos.Foto recuperarFoto(String clave, String momento, Long prestamoId) {
        if (clave == null) {
            throw new RecursoNoEncontradoException(
                    "El préstamo " + prestamoId + " aún no tiene fotografía de " + momento);
        }
        return almacenamientoFotos.recuperar(clave);
    }

    // ==========================================
    // LISTAR PRESTAMOS RETRASADOS
    // ==========================================

    @Override
    @Transactional(readOnly = true)
    public List<PrestamoRetrasado> listarRetrasados() {

        LocalDate hoy = fechaService.hoy();

        return prestamoDao.findByEstado(
                        EstadoPrestamo.ENTREGADO
                ).stream()
                .filter(prestamo ->
                        PrestamoRetrasado.aplicaA(prestamo, hoy))
                .map(prestamo ->
                        PrestamoRetrasado.desde(prestamo, hoy))
                .sorted(MAS_ATRASADO_PRIMERO)
                .toList();
    }

    // ==========================================
    // LISTAR PRESTAMOS
    // ==========================================

    @Override
    @Transactional(readOnly = true)
    public List<Prestamo> listar(
            String persona, EstadoPrestamo estado) {

        String solicitante =
                persona == null ? null : persona.strip();

        if (solicitante == null && estado == null) {
            return prestamoDao.findAllByOrderByIdDesc();
        }

        if (estado == null) {
            return prestamoDao
                    .findBySolicitanteIdOrderByIdDesc(solicitante);
        }

        if (solicitante == null) {
            return prestamoDao
                    .findByEstadoOrderByIdDesc(estado);
        }

        return prestamoDao
                .findBySolicitanteIdAndEstadoOrderByIdDesc(
                        solicitante, estado
                );
    }

    private static ReglaNegocioException unidadYaPrestada(Long unidadId) {
        return new ReglaNegocioException("La unidad " + unidadId + " ya tiene un préstamo activo");
    }

    // ==========================================
    // VALIDAR TOPE DE PRESTAMOS
    // ==========================================

    private void validarTope(String solicitante) {

        long activos =
                prestamoDao.countBySolicitanteIdAndEstadoIn(
                        solicitante, EstadoPrestamo.activos()
                );

        if (activos >= TOPE_UNIDADES_SIMULTANEAS) {
            throw new ReglaNegocioException(
                    "Se alcanzó el tope de "
                            + TOPE_UNIDADES_SIMULTANEAS
                            + " unidades prestadas a la vez. "
                            + "Devuelve una para solicitar otra."
            );
        }
    }

    // ==========================================
    // VALIDAR RESPUESTA DE INVENTARIO
    // ==========================================

    private UnidadInventario validarRespuesta(
            UnidadInventario unidad) {

        if (unidad == null
                || unidad.estado() == null
                || unidad.tipoId() == null
                || unidad.duracionMaximaDias() <= 0) {

            throw new DependenciaNoDisponibleException(
                    "inventario respondió con datos inválidos"
            );
        }

        return unidad;
    }


    private void registrarLimpiezaSiRollback(String clave) {

        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {

                    @Override
                    public void afterCompletion(int status) {

                        if (status != STATUS_COMMITTED) {
                            try {
                                almacenamientoFotos.eliminar(clave);
                            } catch (RuntimeException ex) {
                                log.error(
                                        "No se pudo limpiar la fotografía de S3",
                                        ex
                                );
                            }
                        }
                    }
                }
        );
    }

}
