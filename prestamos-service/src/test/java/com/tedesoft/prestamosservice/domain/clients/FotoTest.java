package com.tedesoft.prestamosservice.domain.clients;

import com.tedesoft.prestamosservice.domain.clients.IAlmacenamientoFotos.Foto;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class FotoTest {

    @Test
    void mismosBytesYTipo_sonLaMismaFoto() {
        Foto foto = new Foto(new byte[]{1, 2, 3}, "image/png");
        Foto copia = new Foto(new byte[]{1, 2, 3}, "image/png");

        assertEquals(foto, copia);
        assertEquals(foto.hashCode(), copia.hashCode());
    }

    @Test
    void otroContenidoOtroTipoOtroObjeto_noSonLaMismaFoto() {
        Foto foto = new Foto(new byte[]{1, 2, 3}, "image/png");

        assertNotEquals(foto, new Foto(new byte[]{1, 2, 4}, "image/png"));
        assertNotEquals(foto, new Foto(new byte[]{1, 2, 3}, "image/jpeg"));
        assertNotEquals(foto, new Object());
    }

    @Test
    void elTexto_muestraElTamanoYNoLosBytes() {
        assertEquals("Foto[3 bytes, image/png]", new Foto(new byte[]{1, 2, 3}, "image/png").toString());
        assertEquals("Foto[0 bytes, null]", new Foto(null, null).toString());
    }
}
