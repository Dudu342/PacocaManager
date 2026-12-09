package Service;

import Model.Pagamento;
import Model.Venda;
import Repository.PagamentoRepository;
import Repository.VendaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
public class PagamentoService {
    private final PagamentoRepository pagamentoRepository;
    private final VendaRepository vendaRepository;

    public PagamentoService(PagamentoRepository pagamentoRepository, VendaRepository vendaRepository) {
        this.pagamentoRepository = pagamentoRepository;
        this.vendaRepository = vendaRepository;
    }

    public List<Pagamento> listarTodos() { return pagamentoRepository.findAllByOrderByDataPagamentoDesc(); }
    public List<Pagamento> buscarPorVenda(UUID vendaId) { return pagamentoRepository.findByVendaId(vendaId); }

    @Transactional
    public Pagamento registrarPagamento(Pagamento pagamento) {
        if (pagamento.getVenda() == null || pagamento.getVenda().getId() == null)
            throw new IllegalArgumentException("Selecione uma venda.");
        Venda venda = vendaRepository.findById(pagamento.getVenda().getId())
                .orElseThrow(() -> new IllegalArgumentException("Venda não encontrada."));
        validarValorForma(pagamento);
        BigDecimal restante = venda.getValorTotal().subtract(totalPago(venda.getId(), null));
        if (pagamento.getValorPago().compareTo(restante) > 0)
            throw new IllegalArgumentException("O pagamento ultrapassa o valor restante da venda (" + restante + ").");
        pagamento.setVenda(venda);
        return pagamentoRepository.save(pagamento);
    }

    @Transactional
    public Pagamento atualizarPagamento(UUID id, Pagamento dados) {
        Pagamento atual = pagamentoRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Pagamento não encontrado."));
        validarValorForma(dados);
        Venda venda = atual.getVenda();
        BigDecimal restanteSemAtual = venda.getValorTotal().subtract(totalPago(venda.getId(), id));
        if (dados.getValorPago().compareTo(restanteSemAtual) > 0)
            throw new IllegalArgumentException("O pagamento ultrapassa o saldo disponível da venda (" + restanteSemAtual + ").");
        atual.setValorPago(dados.getValorPago());
        atual.setFormaPagamento(dados.getFormaPagamento());
        atual.setObservacoes(dados.getObservacoes());
        return pagamentoRepository.save(atual);
    }

    @Transactional
    public void excluirPagamento(UUID id) {
        Pagamento pagamento = pagamentoRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Pagamento não encontrado."));
        pagamentoRepository.delete(pagamento);
    }

    private BigDecimal totalPago(UUID vendaId, UUID ignorarPagamento) {
        return pagamentoRepository.findByVendaId(vendaId).stream()
                .filter(p -> ignorarPagamento == null || !p.getId().equals(ignorarPagamento))
                .map(Pagamento::getValorPago).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private void validarValorForma(Pagamento pagamento) {
        if (pagamento.getValorPago() == null || pagamento.getValorPago().signum() <= 0)
            throw new IllegalArgumentException("O valor do pagamento deve ser maior que zero.");
        String forma = pagamento.getFormaPagamento();
        if (forma == null || (!forma.equals("DINHEIRO") && !forma.equals("PIX")))
            throw new IllegalArgumentException("Forma de pagamento inválida.");
    }
}
