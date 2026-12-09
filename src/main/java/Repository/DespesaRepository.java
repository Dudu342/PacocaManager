
package Repository;

import Model.Despesa;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface DespesaRepository extends JpaRepository<Despesa, UUID> {

    List<Despesa> findAllByOrderByDataDespesaDesc();

    List<Despesa> findByCategoriaIgnoreCase(String categoria);

    List<Despesa> findByDataDespesaBetweenOrderByDataDespesaDesc(
            Instant inicio,
            Instant fim
    );
}
