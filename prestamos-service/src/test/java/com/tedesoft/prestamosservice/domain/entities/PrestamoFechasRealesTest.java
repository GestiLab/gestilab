package com.tedesoft.prestamosservice.domain.entities;

import com.tedesoft.prestamosservice.domain.exception.ReglaNegocioException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Fechas reales de entrega y de devolución: la prevista sale de la regla del tipo; estas dos dicen cuándo
 * pasó de verdad. El dominio no consulta el reloj: la fecha de hoy llega por parámetro (RQ-02).
 */
class PrestamoFechasRealesTest {

    private static final LocalDate SOLICITUD = LocalDate.of(2026, 12, 6);
    private static final LocalDate ENTREGA = LocalDate.of(2026, 12, 7);
    private static final LocalDate DEVOLUCION = LocalDate.of(2026, 12, 9);

    private Prestamo solicitado() {
        return Prestamo.solicitar(14L, 2L, "usuario-prueba", 7, SOLICITUD);
    }

    @Test
    @DisplayName("un préstamo recién solicitado no tiene fecha de entrega ni de devolución")
    void sinFechasRealesAlSolicitar() {
        Prestamo prestamo = solicitado();

        assertNull(prestamo.getFechaEntrega());
        assertNull(prestamo.getFechaDevolucion());
    }

    @Test
    @DisplayName("entregar con la fecha de hoy guarda cuándo se entregó y no toca la devolución ni la prevista")
    void entregarGuardaLaFechaDeEntrega() {
        Prestamo prestamo = solicitado();

        prestamo.entregar(ENTREGA);

        assertEquals(EstadoPrestamo.ENTREGADO, prestamo.getEstado());
        assertEquals(ENTREGA, prestamo.getFechaEntrega());
        assertNull(prestamo.getFechaDevolucion());
        assertEquals(SOLICITUD.plusDays(7), prestamo.getFechaPrevista());
    }

    @Test
    @DisplayName("recibir con la fecha de hoy guarda cuándo volvió y conserva la de entrega")
    void recibirGuardaLaFechaDeDevolucion() {
        Prestamo prestamo = solicitado();
        prestamo.entregar(ENTREGA);

        prestamo.recibir(DEVOLUCION);

        assertEquals(EstadoPrestamo.DEVUELTO, prestamo.getEstado());
        assertEquals(DEVOLUCION, prestamo.getFechaDevolucion());
        assertEquals(ENTREGA, prestamo.getFechaEntrega());
    }

    @Test
    @DisplayName("si la entrega es imposible por el estado, no se guarda ninguna fecha")
    void entregarFallidoNoGuardaFecha() {
        Prestamo prestamo = solicitado();
        prestamo.entregar(ENTREGA);

        assertThrows(ReglaNegocioException.class, () -> prestamo.entregar(DEVOLUCION));

        assertEquals(ENTREGA, prestamo.getFechaEntrega());
    }

    @Test
    @DisplayName("si recibir es imposible por el estado, no se guarda ninguna fecha")
    void recibirFallidoNoGuardaFecha() {
        Prestamo prestamo = solicitado();

        assertThrows(ReglaNegocioException.class, () -> prestamo.recibir(DEVOLUCION));

        assertNull(prestamo.getFechaDevolucion());
        assertEquals(EstadoPrestamo.SOLICITADO, prestamo.getEstado());
    }

    @Test
    @DisplayName("la fecha de hoy es obligatoria")
    void exigeLaFechaDeHoy() {
        Prestamo prestamo = solicitado();

        assertThrows(NullPointerException.class, () -> prestamo.entregar(null));
        assertEquals(EstadoPrestamo.SOLICITADO, prestamo.getEstado());   // no quedó a medias

        prestamo.entregar(ENTREGA);
        assertThrows(NullPointerException.class, () -> prestamo.recibir(null));
        assertEquals(EstadoPrestamo.ENTREGADO, prestamo.getEstado());
    }
}
