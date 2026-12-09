
package Repository;

import Model.CustoProducao;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CustoProducaoRepository extends JpaRepository<CustoProducao, UUID> {

    Optional<CustoProducao> findByAtivoTrue();

    List<CustoProducao> findAllByOrderByCriadoEmDesc();
}
