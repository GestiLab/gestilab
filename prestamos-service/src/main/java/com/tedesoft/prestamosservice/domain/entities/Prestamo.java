package com.tedesoft.prestamosservice.domain.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.Objects;

import com.tedesoft.prestamosservice.domain.exception.ReglaNegocioException;

/**
 * Préstamo de una unidad a una persona (RF-04).
 *
 * <p>{@code unidadId} y {@code tipoId} son referencias lógicas: la base de inventario es de otro
 * servicio y no hay clave foránea entre bases. La duración aplicada se guarda en el préstamo para que
 * un cambio posterior de la regla del tipo no reescriba el historial (RF-01 + RF-04).
 *
 * <p>El dominio no consulta el reloj del sistema: la fecha de hoy llega por parámetro (RQ-02).
 */
@Entity
@Table(name = "prestamo")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Prestamo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "unidad_id", nullable = false)
    private Long unidadId;

    @Column(name = "tipo_id", nullable = false)
    private Long tipoId;

    /** Identificador de la persona: el {@code sub} del token de quien solicitó (SCRUM-24). */
    @Column(name = "solicitante_id", nullable = false, length = 100)
    private String solicitanteId;

    @Enumerated(EnumType.STRING)
    // 30 y no 20: PENDIENTE_AUTORIZACION (22 caracteres, P-01) no cabría en una columna creada con 20
    @Column(name = "estado", nullable = false, length = 30)
    private EstadoPrestamo estado;

    @Column(name = "duracion_aplicada_dias", nullable = false)
    private int duracionAplicadaDias;

    @Column(name = "fecha_solicitud", nullable = false)
    private LocalDate fechaSolicitud;

    @Column(name = "fecha_prevista", nullable = false)
    private LocalDate fechaPrevista;

    /** Cuándo se entregó de verdad el equipo (la prevista sale de la regla del tipo; esta, de lo que pasó). */
    @Column(name = "fecha_entrega")
    private LocalDate fechaEntrega;

    /** Cuándo volvió de verdad el equipo. Vacía mientras no se haya recibido. */
    @Column(name = "fecha_devolucion")
    private LocalDate fechaDevolucion;

    /**
     * Clave de la fotografía tomada al entregar la unidad.
     * La imagen se almacena en S3, no en PostgreSQL.
     */
    @Column(name = "foto_entrega_clave", length = 255)
    private String fotoEntregaClave;

    /** Clave de la fotografía tomada al recibir la unidad. */
    @Column(name = "foto_devolucion_clave", length = 255)
    private String fotoDevolucionClave;

    /** Máximo de caracteres de la observación escrita al recibir la unidad (RF-10). */
    public static final int MAXIMO_OBSERVACION_DEVOLUCION = 500;

    /** Lo que el auxiliar escribió al recibir la unidad, por ejemplo el daño que vio (RF-10); null si no escribió nada. */
    @Column(name = "observacion_devolucion", length = MAXIMO_OBSERVACION_DEVOLUCION)
    private String observacionDevolucion;

    // ==========================================
    // CONSTRUCTOR
    // ==========================================

    private Prestamo(
            Long unidadId,
            Long tipoId,
            String solicitanteId,
            int duracionDias,
            LocalDate hoy,
            boolean requiereAutorizacion) {

        this.unidadId = Objects.requireNonNull(
                unidadId, "La unidad es obligatoria");

        this.tipoId = Objects.requireNonNull(
                tipoId, "El tipo de equipo es obligatorio");

        if (solicitanteId == null || solicitanteId.isBlank()) {
            throw new IllegalArgumentException(
                    "El solicitante es obligatorio");
        }

        if (duracionDias <= 0) {
            throw new IllegalArgumentException(
                    "La duración aplicada debe ser mayor que cero");
        }

        Objects.requireNonNull(
                hoy, "La fecha de hoy es obligatoria");

        this.solicitanteId = solicitanteId.strip();

        // CA-1 y CA-2: decidir según la regla de inventario.
        this.estado = requiereAutorizacion
                ? EstadoPrestamo.PENDIENTE_AUTORIZACION
                : EstadoPrestamo.SOLICITADO;

        this.duracionAplicadaDias = duracionDias;

        // CA-10: el plazo comienza desde la solicitud.
        this.fechaSolicitud = hoy;
        this.fechaPrevista = hoy.plusDays(duracionDias);
    }

    // ==========================================
    // SOLICITAR PRESTAMO
    // ==========================================

    /**
     * Atajo para un préstamo que NO requiere autorización (nace en SOLICITADO).
     *
     * <p>Atención: asume {@code false} sin consultar a inventario. El código de producción debe usar la
     * sobrecarga completa con el valor que informa inventario (lo hace {@code PrestamoServiceImpl});
     * este atajo existe para no reescribir las pruebas anteriores a SCRUM-31.
     */
    public static Prestamo solicitar(
            Long unidadId,
            Long tipoId,
            String solicitanteId,
            int duracionDias,
            LocalDate hoy) {

        return solicitar(
                unidadId,
                tipoId,
                solicitanteId,
                duracionDias,
                hoy,
                false);
    }

    /**
     * Crea un préstamo recién solicitado aplicando la regla de autorización que informó inventario.
     *
     * @param duracionDias         duración máxima del tipo, tal como la informó inventario.
     * @param hoy                  fecha de la solicitud; la provee quien llama, no el reloj del sistema.
     * @param requiereAutorizacion {@code true} si el tipo exige autorización previa (nace en
     *                             PENDIENTE_AUTORIZACION); {@code false}, nace en SOLICITADO.
     */
    public static Prestamo solicitar(
            Long unidadId,
            Long tipoId,
            String solicitanteId,
            int duracionDias,
            LocalDate hoy,
            boolean requiereAutorizacion) {

        return new Prestamo(
                unidadId,
                tipoId,
                solicitanteId,
                duracionDias,
                hoy,
                requiereAutorizacion);
    }

    // ==========================================
    // AUTORIZAR PRESTAMO
    // ==========================================

    public void autorizar() {

        // CA-5: solamente se autorizan préstamos pendientes.
        if (estado != EstadoPrestamo.PENDIENTE_AUTORIZACION) {

            throw new ReglaNegocioException(
                    "No se puede autorizar el préstamo. Estado actual: "
                            + estado);
        }

        // CA-3: pendiente pasa a solicitado.
        // CA-10: no se modifican las fechas.
        this.estado = EstadoPrestamo.SOLICITADO;
    }

    // ==========================================
    // RECHAZAR PRESTAMO
    // ==========================================

    public void rechazar() {

        // Solo se decide sobre lo que está esperando decisión. Una vez autorizado ya no se rechaza.
        if (estado != EstadoPrestamo.PENDIENTE_AUTORIZACION) {

            throw new ReglaNegocioException(
                    "No se puede rechazar el préstamo. Estado actual: "
                            + estado);
        }

        this.estado = EstadoPrestamo.RECHAZADO;
    }

    // ==========================================
    // ENTREGAR PRESTAMO
    // ==========================================

    public void entregar() {

        // CA-4: no entregar sin autorización previa.
        if (estado == EstadoPrestamo.PENDIENTE_AUTORIZACION) {

            throw new ReglaNegocioException(
                    "No se puede entregar el préstamo. "
                            + "Falta la autorización previa.");
        }

        if (estado != EstadoPrestamo.SOLICITADO) {

            throw new ReglaNegocioException(
                    "No se puede entregar el préstamo. Estado actual: "
                            + estado);
        }

        this.estado = EstadoPrestamo.ENTREGADO;
    }

    /**
     * Entrega el préstamo y deja la fecha en que ocurrió. El dominio no consulta el reloj: quien llama pasa hoy (RQ-02).
     * Si el estado no lo permite, falla sin guardar ninguna fecha.
     */
    public void entregar(LocalDate hoy) {

        Objects.requireNonNull(hoy, "La fecha de hoy es obligatoria");   // antes de cambiar nada
        entregar();
        this.fechaEntrega = hoy;
    }

    // ==========================================
    // RECIBIR PRESTAMO
    // ==========================================

    public void recibir() {

        if (estado != EstadoPrestamo.ENTREGADO) {

            throw new ReglaNegocioException(
                    "No se puede recibir el préstamo. Estado actual: "
                            + estado);
        }

        this.estado = EstadoPrestamo.DEVUELTO;
    }

    /** Recibe el préstamo y deja la fecha en que volvió el equipo; igual que {@link #entregar(LocalDate)}. */
    public void recibir(LocalDate hoy) {

        Objects.requireNonNull(hoy, "La fecha de hoy es obligatoria");   // antes de cambiar nada
        recibir();
        this.fechaDevolucion = hoy;
    }

    // ==========================================
    // OBSERVACION DE LA DEVOLUCION (RF-10)
    // ==========================================

    /** Guarda la observación sin espacios de más; en blanco equivale a no haber escrito nada. */
    public void registrarObservacionDevolucion(String observacion) {

        if (this.estado != EstadoPrestamo.DEVUELTO) {

            throw new IllegalStateException(
                    "Solo se puede registrar la observación de un préstamo devuelto");
        }

        if (observacion == null || observacion.isBlank()) {

            this.observacionDevolucion = null;
            return;
        }

        String limpia = observacion.strip();

        if (limpia.length() > MAXIMO_OBSERVACION_DEVOLUCION) {

            throw new ReglaNegocioException(
                    "La observación no puede superar " + MAXIMO_OBSERVACION_DEVOLUCION + " caracteres");
        }

        this.observacionDevolucion = limpia;
    }

    // ==========================================
    // REGISTRAR FOTO DE ENTREGA
    // ==========================================

    public void registrarFotoEntrega(String clave) {

        if (clave == null || clave.isBlank()) {

            throw new IllegalArgumentException(
                    "La clave de la fotografía de entrega es obligatoria");
        }

        if (this.estado != EstadoPrestamo.ENTREGADO) {

            throw new IllegalStateException(
                    "Solo se puede registrar la fotografía de un préstamo entregado");
        }

        if (this.fotoEntregaClave != null) {

            throw new IllegalStateException(
                    "El préstamo ya tiene fotografía de entrega");
        }

        this.fotoEntregaClave = clave;
    }

    // ==========================================
    // REGISTRAR FOTO DE DEVOLUCION
    // ==========================================

    public void registrarFotoDevolucion(String clave) {

        if (clave == null || clave.isBlank()) {

            throw new IllegalArgumentException(
                    "La clave de la fotografía de devolución es obligatoria");
        }

        if (this.estado != EstadoPrestamo.DEVUELTO) {

            throw new IllegalStateException(
                    "Solo se puede registrar la fotografía de un préstamo devuelto");
        }

        if (this.fotoDevolucionClave != null) {

            throw new IllegalStateException(
                    "El préstamo ya tiene fotografía de devolución");
        }

        this.fotoDevolucionClave = clave;
    }
}
