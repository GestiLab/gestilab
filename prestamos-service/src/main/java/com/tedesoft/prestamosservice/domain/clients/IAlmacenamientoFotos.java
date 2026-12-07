
package com.tedesoft.prestamosservice.domain.clients;

import java.util.Arrays;
import java.util.Objects;

public interface IAlmacenamientoFotos {

    // Guarda la fotografía y devuelve una clave única.
    String guardar(byte[] contenido, String tipoMime);

    // Recupera una fotografía mediante su clave.
    Foto recuperar(String clave);

    void eliminar(String clave);

    // Representa la imagen recuperada. Un record compara los arreglos por referencia; por eso
    // equals, hashCode y toString se escriben sobre el contenido de la imagen.
    record Foto(byte[] contenido, String tipoMime) {

        @Override
        public boolean equals(Object otro) {
            return otro instanceof Foto foto
                    && Arrays.equals(contenido, foto.contenido)
                    && Objects.equals(tipoMime, foto.tipoMime);
        }

        @Override
        public int hashCode() {
            return 31 * Arrays.hashCode(contenido) + Objects.hashCode(tipoMime);
        }

        // Solo el tamaño: una foto puede pesar megabytes y no debe volcarse en un registro.
        @Override
        public String toString() {
            int bytes = contenido == null ? 0 : contenido.length;
            return "Foto[" + bytes + " bytes, " + tipoMime + "]";
        }
    }
}
