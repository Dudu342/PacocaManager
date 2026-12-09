package Service;

import Model.Cliente;
import Model.CustoProducao;
import Model.Pagamento;
import Model.Venda;
import Repository.ClienteRepository;
import Repository.CustoProducaoRepository;
import Repository.PagamentoRepository;
import Repository.VendaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class VendaService {
    private final VendaRepository vendaRepository;
    private final CustoProducaoRepository custoProducaoRepository;
    private final ClienteRepository clienteRepository;
    private final PagamentoRepository pagamentoRepository;

    public VendaService(VendaRepository vendaRepository,
                        CustoProducaoRepository custoProducaoRepository,
                        ClienteRepository clienteRepository,
                        PagamentoRepository pagamentoRepository) {
        this.vendaRepository = vendaRepository;
        this.custoProducaoRepository = custoProducaoRepository;
        this.clienteRepository = clienteRepository;
        this.pagamentoRepository = pagamentoRepository;
    }

    public List<Venda> listarTodas() { return vendaRepository.findAllByOrderByDataVendaDesc(); }
    public Optional<Venda> buscarPorId(UUID id) { return vendaRepository.findById(id); }
    public List<Venda> buscarPorCliente(UUID clienteId) { return vendaRepository.findByClienteId(clienteId); }

    @Transactional
    public Venda registrarVenda(Venda venda) {
        validarDados(venda);
        Cliente cliente = clienteRepository.findById(venda.getCliente().getId())
                .orElseThrow(() -> new IllegalArgumentException("Cliente não encontrado."));
        if (!Boolean.TRUE.equals(cliente.getAtivo())) {
            throw new IllegalArgumentException("Não é possível registrar venda para cliente inativo.");
        }
        CustoProducao custo = custoProducaoRepository.findByAtivoTrue()
                .orElseThrow(() -> new IllegalStateException("Nenhum custo de produção ativo foi encontrado."));
        venda.setCliente(cliente);
        venda.setCustoProducao(custo);
        venda.setCustoUnitario(custo.getCustoPacote());
        venda.setUnidadesPorPacote(custo.getUnidadesPorPacote());
        if (venda.getValorDesconto() == null) venda.setValorDesconto(BigDecimal.ZERO);
        return vendaRepository.save(venda);
    }

    @Transactional
    public Venda atualizarVenda(UUID id, Venda dados) {
        Venda atual = vendaRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Venda não encontrada."));
        validarDados(dados);
        BigDecimal totalPago = totalPago(id);
        if (dados.getValorTotal().compareTo(totalPago) < 0) {
            throw new IllegalArgumentException("O valor líquido da venda não pode ficar abaixo do total já pago.");
        }
        Cliente cliente = clienteRepository.findById(dados.getCliente().getId())
                .orElseThrow(() -> new IllegalArgumentException("Cliente não encontrado."));
        atual.setCliente(cliente);
        atual.setQuantidadePacotes(dados.getQuantidadePacotes());
        atual.setValorTotal(dados.getValorTotal());
        atual.setValorDesconto(dados.getValorDesconto() == null ? BigDecimal.ZERO : dados.getValorDesconto());
        // custoUnitario, unidadesPorPacote e custoProducao são históricos e não são recalculados.
        return vendaRepository.save(atual);
    }

    @Transactional
    public void excluirVenda(UUID id) {
        Venda venda = vendaRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Venda não encontrada."));
        if (!pagamentoRepository.findByVendaId(id).isEmpty()) {
            throw new IllegalArgumentException("Esta venda possui pagamentos. Exclua os pagamentos vinculados antes de excluir a venda.");
        }
        vendaRepository.delete(venda);
    }

    private void validarDados(Venda venda) {
        if (venda.getCliente() == null || venda.getCliente().getId() == null)
            throw new IllegalArgumentException("Selecione um cliente.");
        if (venda.getQuantidadePacotes() == null || venda.getQuantidadePacotes() <= 0)
            throw new IllegalArgumentException("A quantidade de pacotes deve ser maior que zero.");
        if (venda.getValorTotal() == null || venda.getValorTotal().signum() <= 0)
            throw new IllegalArgumentException("O valor líquido da venda deve ser maior que zero.");
        BigDecimal desconto = venda.getValorDesconto() == null ? BigDecimal.ZERO : venda.getValorDesconto();
        if (desconto.signum() < 0)
            throw new IllegalArgumentException("O desconto não pode ser negativo.");
    }

    private BigDecimal totalPago(UUID vendaId) {
        return pagamentoRepository.findByVendaId(vendaId).stream()
                .map(Pagamento::getValorPago).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
