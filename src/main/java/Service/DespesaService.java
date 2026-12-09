package Service;

import Model.Despesa;
import Repository.DespesaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class DespesaService {
    public static final String CATEGORIA_COMPRA_ESTOQUE = "Compra de estoque";
    private final DespesaRepository despesaRepository;

    public DespesaService(DespesaRepository despesaRepository) { this.despesaRepository = despesaRepository; }
    public List<Despesa> listarTodas() { return despesaRepository.findAllByOrderByDataDespesaDesc(); }
    public Optional<Despesa> buscarPorId(UUID id) { return despesaRepository.findById(id); }
    public List<Despesa> buscarPorCategoria(String categoria) { return despesaRepository.findByCategoriaIgnoreCase(categoria); }

    public Despesa salvar(Despesa despesa) { validar(despesa); return despesaRepository.save(despesa); }

    @Transactional
    public Despesa atualizar(UUID id, Despesa dados) {
        Despesa atual = despesaRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Despesa não encontrada."));
        validar(dados);
        atual.setDescricao(dados.getDescricao().trim());
        atual.setCategoria(normalizarCategoria(dados.getCategoria()));
        atual.setValor(dados.getValor());
        atual.setObservacoes(dados.getObservacoes());
        return despesaRepository.save(atual);
    }

    @Transactional
    public void excluir(UUID id) {
        Despesa despesa = despesaRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Despesa não encontrada."));
        despesaRepository.delete(despesa);
    }

    private void validar(Despesa d) {
        if (d.getDescricao() == null || d.getDescricao().isBlank()) throw new IllegalArgumentException("A descrição da despesa é obrigatória.");
        if (d.getCategoria() == null || d.getCategoria().isBlank()) throw new IllegalArgumentException("A categoria da despesa é obrigatória.");
        if (d.getValor() == null || d.getValor().signum() <= 0) throw new IllegalArgumentException("O valor da despesa deve ser maior que zero.");
    }
    private String normalizarCategoria(String categoria) {
        return categoria.trim().equalsIgnoreCase(CATEGORIA_COMPRA_ESTOQUE) ? CATEGORIA_COMPRA_ESTOQUE : categoria.trim();
    }
}
