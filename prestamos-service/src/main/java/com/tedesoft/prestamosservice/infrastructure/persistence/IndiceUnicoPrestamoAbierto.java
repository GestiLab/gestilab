package com.tedesoft.prestamosservice.infrastructure.persistence;

import com.tedesoft.prestamosservice.domain.entities.EstadoPrestamo;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.DependsOn;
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
        String estados = EstadoPrestamo.activos().stream()
                .map(e -> "'" + e.name() + "'")
                .collect(Collectors.joining(", "));
        return "CREATE UNIQUE INDEX " + NOMBRE
                + " ON prestamo (unidad_id) WHERE estado IN (" + estados + ")";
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

        transaccion.executeWithoutResult(estado -> {
            jdbc.execute(sqlActualizarCheck());
            jdbc.execute(sqlEliminar());
            jdbc.execute(sql());
        });
        log.info("Restricción de estados e índice único de préstamos abiertos listos: {}", NOMBRE);
    }
}
