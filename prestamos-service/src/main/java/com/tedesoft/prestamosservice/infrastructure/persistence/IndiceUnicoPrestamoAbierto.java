package com.tedesoft.prestamosservice.infrastructure.persistence;

import com.tedesoft.prestamosservice.domain.entities.EstadoPrestamo;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.DependsOn;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Arrays;
import java.util.stream.Collectors;

/**
 * PostgreSQL limita a un préstamo activo por unidad con un índice único parcial.
 * Hibernate crea la tabla primero. El índice y el CHECK se actualizan juntos antes
 * de aceptar peticiones, y PostgreSQL revierte ambos cambios si la migración falla.
 */
@Slf4j
@Component
@DependsOn("entityManagerFactory")
public class IndiceUnicoPrestamoAbierto {

    static final String NOMBRE = "ux_prestamo_unidad_abierto";
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaccion;

    public IndiceUnicoPrestamoAbierto(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.transaccion = new TransactionTemplate(manager);
    }

    static String sqlEliminar() {
        return "DROP INDEX IF EXISTS " + NOMBRE;
    }

    static String sql() {
        return "CREATE UNIQUE INDEX " + NOMBRE
                + " ON prestamo (unidad_id) WHERE estado IN (" + estadosActivos() + ")";
    }

    /** Consulta para encontrar las unidades que impiden crear el índice. */
    static String sqlDuplicados() {
        return "SELECT unidad_id, COUNT(*) FROM prestamo WHERE estado IN (" + estadosActivos() + ")"
                + " GROUP BY unidad_id HAVING COUNT(*) > 1";
    }

    private static String estadosActivos() {
        return EstadoPrestamo.activos().stream()
                .map(e -> "'" + e.name() + "'")
                .collect(Collectors.joining(", "));
    }

    /**
     * Actualiza el CHECK de estado con todos los valores del enum,
     * incluidos los préstamos cerrados.
     *
     * El DROP y el ADD se ejecutan en una sola sentencia ALTER TABLE,
     * sin eliminar registros existentes.
     */
    static String sqlActualizarCheck() {
        String estados = Arrays.stream(EstadoPrestamo.values())
                .map(e -> "'" + e.name() + "'")
                .collect(Collectors.joining(", "));

        return "ALTER TABLE prestamo "
                + "DROP CONSTRAINT IF EXISTS prestamo_estado_check, "
                + "ADD CONSTRAINT prestamo_estado_check "
                + "CHECK (estado IN (" + estados + "))";
    }

    @PostConstruct
    public void migrar() {
        if (!ControlConcurrenciaTransaccional.BaseDeDatos.esPostgres(jdbc)) {
            return;
        }

        try {
            transaccion.executeWithoutResult(estado -> {
                jdbc.execute(sqlActualizarCheck());
                jdbc.execute(sqlEliminar());
                jdbc.execute(sql());
            });
        } catch (DataIntegrityViolationException e) {
            throw new IllegalStateException("No se pudo crear el índice " + NOMBRE
                    + ": los datos actuales no lo cumplen y el servicio no arranca. Busque las unidades con más de"
                    + " un préstamo abierto, corríjalas y reinicie: " + sqlDuplicados(), e);
        }
        log.info("Restricción de estados e índice único de préstamos abiertos listos: {}", NOMBRE);
    }
}
