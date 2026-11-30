package com.tedesoft.inventarioservice.delivery.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tedesoft.inventarioservice.delivery.rest.dto.UnidadRequestDto;
import com.tedesoft.inventarioservice.delivery.security.ConSeguridadDePrueba;
import com.tedesoft.inventarioservice.delivery.security.TokensDePrueba;
import com.tedesoft.inventarioservice.domain.entities.EstadoUnidad;
import com.tedesoft.inventarioservice.domain.entities.TipoEquipo;
import com.tedesoft.inventarioservice.domain.entities.Unidad;
import com.tedesoft.inventarioservice.domain.repositories.TipoEquipoRepository;
import com.tedesoft.inventarioservice.domain.repositories.UnidadRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * SCRUM-40 contra H2 y con tokens firmados de cada rol: qué recibe el usuario y qué recibe el auxiliar en el
 * catálogo, que la consulta por id no cambia y que PRESTADA no se puede fijar por el API.
 */
@ConSeguridadDePrueba
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties =
        "spring.datasource.url=jdbc:h2:mem:inventario-unidades-it;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
class CatalogoPorRolIntegracionTest {

    private static final String RUTA = "/api/v1/inventario-service/unidades";
    private static final String OBSERVACION = "Nota interna";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UnidadRepository unidadRepository;

    @Autowired
    private TipoEquipoRepository tipoEquipoRepository;

    private TipoEquipo tipo;
    private final Map<EstadoUnidad, Unidad> porEstado = new LinkedHashMap<>();

    /** Una unidad en cada estado, todas con observaciones. */
    @BeforeEach
    void sembrar() {
        limpiar();
        tipo = tipoEquipoRepository.save(TipoEquipo.crear("Multímetro", "Mide voltaje", 7, true));
        for (EstadoUnidad estado : EstadoUnidad.values()) {
            porEstado.put(estado, unidadRepository.save(
                    Unidad.crear(tipo, "MUL-" + estado.ordinal(), estado, OBSERVACION)));
        }
    }

    @AfterEach
    void limpiar() {
        porEstado.clear();
        unidadRepository.deleteAll();
        tipoEquipoRepository.deleteAll();
    }

    private static MockHttpServletRequestBuilder con(String token, MockHttpServletRequestBuilder peticion) {
        return peticion.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private JsonNode leer(MockHttpServletRequestBuilder peticion) throws Exception {
        return objectMapper.readTree(mockMvc.perform(peticion)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode catalogo(String token, String estado) throws Exception {
        MockHttpServletRequestBuilder peticion = con(token, get(RUTA));
        return leer(estado == null ? peticion : peticion.param("estado", estado)).get("content");
    }

    private static List<String> campo(JsonNode unidades, String campo) {
        List<String> valores = new ArrayList<>();
        unidades.forEach(unidad -> valores.add(unidad.path(campo).asText()));
        return valores;
    }

    private static List<Long> ids(JsonNode unidades) {
        List<Long> ids = new ArrayList<>();
        unidades.forEach(unidad -> ids.add(unidad.get("id").asLong()));
        return ids;
    }

    @Test
    @DisplayName("CA-1 (usuario): las unidades no traen observaciones, ni siquiera el campo")
    void usuarioSinObservaciones() throws Exception {
        JsonNode unidades = catalogo(TokensDePrueba.usuario(), null);

        assertThat(unidades.size()).isEqualTo(4);
        unidades.forEach(unidad -> assertThat(unidad.has("observaciones")).isFalse());
        assertThat(unidades.toString()).doesNotContain(OBSERVACION);
    }

    @Test
    @DisplayName("CA-2 (usuario): en revisión y fuera de servicio aparecen como NO_DISPONIBLE; las demás, tal cual")
    void usuarioSinEstadosInternos() throws Exception {
        assertThat(campo(catalogo(TokensDePrueba.usuario(), null), "estado"))
                .containsExactly("DISPONIBLE", "PRESTADA", "NO_DISPONIBLE", "NO_DISPONIBLE");
    }

    @Test
    @DisplayName("CA-3 (auxiliar): recibe observaciones y el estado exacto de cada unidad")
    void auxiliarConDetalle() throws Exception {
        JsonNode unidades = catalogo(TokensDePrueba.auxiliar(), null);

        assertThat(campo(unidades, "estado"))
                .containsExactly("DISPONIBLE", "PRESTADA", "EN_REVISION", "FUERA_DE_SERVICIO");
        assertThat(campo(unidades, "observaciones")).hasSize(4).containsOnly(OBSERVACION);
    }

    @Test
    @DisplayName("un token con los dos roles recibe el detalle del auxiliar")
    void ambosRoles() throws Exception {
        assertThat(campo(catalogo(TokensDePrueba.valido("carlos", "usuario", "auxiliar"), null), "estado"))
                .contains("EN_REVISION");
    }

    @Test
    @DisplayName("CA-4 (ambos): el filtro de disponibles devuelve las mismas unidades")
    void mismoFiltroDeDisponibles() throws Exception {
        List<Long> usuario = ids(catalogo(TokensDePrueba.usuario(), "DISPONIBLE"));
        List<Long> auxiliar = ids(catalogo(TokensDePrueba.auxiliar(), "DISPONIBLE"));

        assertThat(usuario).containsExactly(porEstado.get(EstadoUnidad.DISPONIBLE).getId()).isEqualTo(auxiliar);
    }

    @Test
    @DisplayName("el usuario filtra NO_DISPONIBLE y recibe los dos estados internos sin distinguirlos")
    void usuarioFiltraNoDisponible() throws Exception {
        JsonNode unidades = catalogo(TokensDePrueba.usuario(), "no_disponible");

        assertThat(ids(unidades)).containsExactly(
                porEstado.get(EstadoUnidad.EN_REVISION).getId(),
                porEstado.get(EstadoUnidad.FUERA_DE_SERVICIO).getId());
        assertThat(campo(unidades, "estado")).containsOnly("NO_DISPONIBLE");
    }

    @Test
    @DisplayName("el usuario filtra PRESTADA y recibe solo la prestada")
    void usuarioFiltraPrestada() throws Exception {
        assertThat(ids(catalogo(TokensDePrueba.usuario(), "PRESTADA")))
                .containsExactly(porEstado.get(EstadoUnidad.PRESTADA).getId());
    }

    @ParameterizedTest
    @ValueSource(strings = {"EN_REVISION", "FUERA_DE_SERVICIO", "perdida"})
    @DisplayName("CA-2 (usuario): el filtro no revela estados internos: 400 sin nombrarlos en la lista")
    void usuarioNoFiltraEstadosInternos(String estado) throws Exception {
        mockMvc.perform(con(TokensDePrueba.usuario(), get(RUTA)).param("estado", estado))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errores.estado").value(
                        "Estado no permitido. Valores válidos: DISPONIBLE, PRESTADA, NO_DISPONIBLE"));
    }

    @Test
    @DisplayName("la paginación inválida del usuario responde 400 igual que la del auxiliar")
    void usuarioPaginacionInvalida() throws Exception {
        mockMvc.perform(con(TokensDePrueba.usuario(), get(RUTA)).param("page", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errores.page").exists());
    }

    @Test
    @DisplayName("CA-5 (usuario): la consulta por id que hace prestamos-service da el estado exacto y las reglas")
    void consultaPorIdIntacta() throws Exception {
        for (Map.Entry<EstadoUnidad, Unidad> caso : porEstado.entrySet()) {
            String ruta = RUTA + "/" + caso.getValue().getId();
            JsonNode usuario = leer(con(TokensDePrueba.usuario(), get(ruta)));

            assertThat(usuario.get("estado").asText()).isEqualTo(caso.getKey().name());
            assertThat(usuario.at("/tipo/duracionMaximaDias").asInt()).isEqualTo(7);
            assertThat(usuario.at("/tipo/requiereAutorizacion").asBoolean()).isTrue();
            assertThat(usuario.toString()).isEqualTo(leer(con(TokensDePrueba.auxiliar(), get(ruta))).toString());
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"PRESTADA", " prestada "})
    @DisplayName("CA-7 (auxiliar): crear con PRESTADA responde 400 con los estados permitidos y no guarda nada")
    void crearPrestada(String estado) throws Exception {
        mockMvc.perform(con(TokensDePrueba.auxiliar(), post(RUTA))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json("MUL-900", estado)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.mensaje").exists())
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.errores.estado").value(
                        "Estado no permitido. Valores válidos: DISPONIBLE, EN_REVISION, FUERA_DE_SERVICIO"));

        assertThat(unidadRepository.count()).isEqualTo(4);
    }

    @Test
    @DisplayName("CA-7 (auxiliar): editar a PRESTADA responde 400 y la unidad no cambia")
    void editarAPrestada() throws Exception {
        Long id = porEstado.get(EstadoUnidad.DISPONIBLE).getId();

        mockMvc.perform(con(TokensDePrueba.auxiliar(), put(RUTA + "/" + id))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json("MUL-900", "PRESTADA")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errores.estado", containsString("EN_REVISION")))
                .andExpect(jsonPath("$.errores.estado", not(containsString("PRESTADA"))));

        Unidad guardada = unidadRepository.findById(id).orElseThrow();
        assertThat(guardada.getEstado()).isEqualTo(EstadoUnidad.DISPONIBLE);
        assertThat(guardada.getNumeroInventario()).isEqualTo("MUL-0");
        assertThat(guardada.getObservaciones()).isEqualTo(OBSERVACION);
    }

    @Test
    @DisplayName("editar una unidad que YA está PRESTADA mandando PRESTADA cambia los datos y conserva el estado")
    void editarDatosDeUnaUnidadPrestada() throws Exception {
        Long id = porEstado.get(EstadoUnidad.PRESTADA).getId();

        mockMvc.perform(con(TokensDePrueba.auxiliar(), put(RUTA + "/" + id))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json("MUL-1", "PRESTADA")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PRESTADA"))
                .andExpect(jsonPath("$.observaciones").value("otra"));

        Unidad guardada = unidadRepository.findById(id).orElseThrow();
        assertThat(guardada.getEstado()).isEqualTo(EstadoUnidad.PRESTADA);
        assertThat(guardada.getObservaciones()).isEqualTo("otra");
    }

    private String json(String numero, String estado) throws Exception {
        return objectMapper.writeValueAsString(new UnidadRequestDto(numero, estado, "otra", tipo.getId()));
    }
}
