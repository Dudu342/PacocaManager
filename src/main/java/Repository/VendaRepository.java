
package Repository;

import Model.Venda;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface VendaRepository extends JpaRepository<Venda, UUID> {

    List<Venda> findByClienteId(UUID clienteId);

    List<Venda> findAllByOrderByDataVendaDesc();

    List<Venda> findTop5ByOrderByDataVendaDesc();

    List<Venda> findByDataVendaBetweenOrderByDataVendaDesc(
            Instant inicio,
            Instant fim
    );
}
