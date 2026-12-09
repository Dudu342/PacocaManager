
package Service;

import Model.CustoProducao;
import Repository.CustoProducaoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class CustoProducaoService {

    private final CustoProducaoRepository custoProducaoRepository;

    public CustoProducaoService(CustoProducaoRepository custoProducaoRepository) {
        this.custoProducaoRepository = custoProducaoRepository;
    }

    public Optional<CustoProducao> buscarCustoAtivo() {
        return custoProducaoRepository.findByAtivoTrue();
    }

    public Optional<CustoProducao> buscarPorId(UUID id) {
        return custoProducaoRepository.findById(id);
    }

    public List<CustoProducao> listarTodos() {
        return custoProducaoRepository.findAllByOrderByCriadoEmDesc();
    }

    @Transactional
    public CustoProducao salvar(CustoProducao custoProducao) {

        if (custoProducao.getCustoPacoca() == null || custoProducao.getCustoPacoca().signum() <= 0) {
            throw new IllegalArgumentException("O custo unitário da paçoca deve ser maior que zero.");
        }
        if (custoProducao.getCustoSaquinho() == null || custoProducao.getCustoSaquinho().signum() <= 0) {
            throw new IllegalArgumentException("O custo do saquinho não pode ser negativo.");
        }
        if (custoProducao.getUnidadesPorPacote() == null || custoProducao.getUnidadesPorPacote() <= 0) {
            throw new IllegalArgumentException("A quantidade de paçocas por pacote deve ser maior que zero.");
        }

        custoProducaoRepository.findByAtivoTrue().ifPresent(custoAtual -> {
            custoAtual.setAtivo(false);
            custoProducaoRepository.save(custoAtual);
        });

        custoProducao.setAtivo(true);

        return custoProducaoRepository.save(custoProducao);
    }
}
