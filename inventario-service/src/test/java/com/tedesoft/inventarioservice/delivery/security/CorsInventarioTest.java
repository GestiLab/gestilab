package com.tedesoft.inventarioservice.delivery.security;

import com.tedesoft.inventarioservice.delivery.rest.UnidadController;
import com.tedesoft.inventarioservice.domain.services.UnidadService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(UnidadController.class)
@Import({SeguridadConfig.class, DecodificadorDePruebaConfig.class})
@TestPropertySource(properties =
        "GESTILAB_CORS_ORIGINS=http://localhost:4200,https://gestilab-tedesoft3.pages.dev")
@DisplayName("SCRUM-29: configuración de CORS en inventario-service")
class CorsInventarioTest {

    private static final String RUTA = "/api/v1/inventario-service/unidades";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private UnidadService unidadService;

    @ParameterizedTest(name = "preflight OPTIONS sin token para origen permitido {0}")
    @ValueSource(strings = {"http://localhost:4200", "https://gestilab-tedesoft3.pages.dev"})
    void preflightOrigenPermitido_responde200SinTokenConCabecerasCors(String origen) throws Exception {
        mockMvc.perform(options(RUTA)
                        .header(HttpHeaders.ORIGIN, origen)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "Authorization, Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origen))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("GET")))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("POST")))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("PUT")))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("PATCH")))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, containsString("Authorization")))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, containsString("Content-Type")));
    }

    @Test
    @DisplayName("preflight OPTIONS desde origen no permitido no devuelve cabeceras CORS")
    void preflightOrigenNoPermitido_seRechazaSinCabecerasCors() throws Exception {
        mockMvc.perform(options(RUTA)
                        .header(HttpHeaders.ORIGIN, "https://otro-origen.ejemplo.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    @Test
    @DisplayName("petición GET con token desde origen permitido incluye Access-Control-Allow-Origin")
    void getConTokenYOrigenPermitido_incluyeCabeceraCors() throws Exception {
        when(unidadService.listarParaUsuario(isNull(), isNull(), isNull(), anyInt(), anyInt()))
                .thenReturn(new PageImpl<>(List.of()));

        mockMvc.perform(get(RUTA)
                        .header(HttpHeaders.ORIGIN, "https://gestilab-tedesoft3.pages.dev")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + TokensDePrueba.usuario()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN,
                        "https://gestilab-tedesoft3.pages.dev"));
    }
}
