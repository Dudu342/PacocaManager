
package Repository;

import Model.Pagamento;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface PagamentoRepository extends JpaRepository<Pagamento, UUID> {

    List<Pagamento> findByVendaId(UUID vendaId);

    List<Pagamento> findAllByOrderByDataPagamentoDesc();

    List<Pagamento> findByDataPagamentoBetweenOrderByDataPagamentoDesc(
            Instant inicio,
            Instant fim
    );
}
