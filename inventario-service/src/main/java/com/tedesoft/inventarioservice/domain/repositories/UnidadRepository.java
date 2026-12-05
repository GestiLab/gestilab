package com.tedesoft.inventarioservice.domain.repositories;

import com.tedesoft.inventarioservice.domain.entities.Unidad;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UnidadRepository extends JpaRepository<Unidad, Long>, JpaSpecificationExecutor<Unidad> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Unidad u where u.id = :id")
    Optional<Unidad> buscarParaActualizar(@Param("id") Long id);

    boolean existsByNumeroInventarioIgnoreCase(String numeroInventario);

    boolean existsByNumeroInventarioIgnoreCaseAndIdNot(String numeroInventario, Long id);

    /** Solo los números (sin cargar entidades): lo usa el inicializador para no duplicar la siembra. */
    @Query("select u.numeroInventario from Unidad u")
    List<String> findAllNumerosInventario();
}