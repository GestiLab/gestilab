package com.tedesoft.inventarioservice.domain.entities;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class EstadoVisibleTest {

    @ParameterizedTest(name = "{0} se ve como {1}")
    @CsvSource({
            "DISPONIBLE, DISPONIBLE",
            "PRESTADA, PRESTADA",
            "EN_REVISION, NO_DISPONIBLE",
            "FUERA_DE_SERVICIO, NO_DISPONIBLE"})
    @DisplayName("SCRUM-40 CA-2: los estados internos se ven como no disponible")
    void seVeComo(EstadoUnidad real, EstadoVisible visible) {
        assertThat(EstadoVisible.desde(real)).isEqualTo(visible);
        assertThat(visible.estadosReales()).contains(real);
    }

    @Test
    @DisplayName("NO_DISPONIBLE agrupa exactamente los dos estados internos")
    void noDisponibleAgrupa() {
        assertThat(EstadoVisible.NO_DISPONIBLE.estadosReales())
                .containsExactly(EstadoUnidad.EN_REVISION, EstadoUnidad.FUERA_DE_SERVICIO);
    }

    @Test
    @DisplayName("se busca sin distinguir mayúsculas ni espacios laterales")
    void buscaNormalizado() {
        assertThat(EstadoVisible.buscar(" no_disponible ")).contains(EstadoVisible.NO_DISPONIBLE);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "EN_REVISION", "FUERA_DE_SERVICIO", "perdida"})
    @DisplayName("los estados internos no se encuentran")
    void noEncuentra(String texto) {
        assertThat(EstadoVisible.buscar(texto)).isEmpty();
    }
}
