
package Service;

import Model.Venda;
import Model.Pagamento;
import Model.Despesa;
import Model.RelatorioResumo;

import Repository.VendaRepository;
import Repository.PagamentoRepository;
import Repository.DespesaRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.UUID;

@Service
public class RelatorioService {

    private final VendaRepository vendaRepository;
    private final PagamentoRepository pagamentoRepository;
    private final DespesaRepository despesaRepository;

    public RelatorioService(
            VendaRepository vendaRepository,
            PagamentoRepository pagamentoRepository,
            DespesaRepository despesaRepository) {

        this.vendaRepository = vendaRepository;
        this.pagamentoRepository = pagamentoRepository;
        this.despesaRepository = despesaRepository;
    }

    @Transactional(readOnly = true)
    public RelatorioResumo gerarRelatorio(Instant inicio, Instant fim) {

        if (inicio == null || fim == null || inicio.isAfter(fim)) {
            throw new IllegalArgumentException("Período inválido.");
        }

        List<Venda> vendas =
                vendaRepository.findByDataVendaBetweenOrderByDataVendaDesc(
                        inicio, fim
                );

        List<Pagamento> pagamentos =
                pagamentoRepository.findByDataPagamentoBetweenOrderByDataPagamentoDesc(
                        inicio, fim
                );

        List<Despesa> despesas =
                despesaRepository.findByDataDespesaBetweenOrderByDataDespesaDesc(
                        inicio, fim
                );

        BigDecimal faturamento = BigDecimal.ZERO;
        BigDecimal custoProducao = BigDecimal.ZERO;
        BigDecimal totalRecebido = BigDecimal.ZERO;
        BigDecimal totalDespesas = BigDecimal.ZERO;
        BigDecimal totalAReceber = BigDecimal.ZERO;

        int pacotesVendidos = 0;
        int pacocasVendidas = 0;

        // Um único carregamento permite calcular o recebido no período e o saldo
        // atual das vendas sem consultar pagamentos repetidamente para cada venda.
        List<Pagamento> todosPagamentos = pagamentoRepository.findAll();
        Map<UUID, BigDecimal> recebidoPorVenda = new HashMap<>();
        for (Pagamento pagamento : todosPagamentos) {
            if (pagamento.getVenda() != null && pagamento.getVenda().getId() != null) {
                UUID vendaId = pagamento.getVenda().getId();
                recebidoPorVenda.merge(vendaId, pagamento.getValorPago(), BigDecimal::add);
            }
        }

        for (Venda venda : vendas) {
            faturamento = faturamento.add(venda.getValorTotal());
            custoProducao = custoProducao.add(venda.getCustoUnitario()
                    .multiply(BigDecimal.valueOf(venda.getQuantidadePacotes())));
            pacotesVendidos += venda.getQuantidadePacotes();
            pacocasVendidas += venda.getQuantidadePacotes() * venda.getUnidadesPorPacote();
            BigDecimal saldoVenda = venda.getValorTotal().subtract(
                    recebidoPorVenda.getOrDefault(venda.getId(), BigDecimal.ZERO));
            if (saldoVenda.signum() > 0) totalAReceber = totalAReceber.add(saldoVenda);
        }

        for (Pagamento pagamento : pagamentos) {
            totalRecebido = totalRecebido.add(pagamento.getValorPago());
        }

        // Compras de estoque não entram nas despesas operacionais.
        for (Despesa despesa : despesas) {
            String categoria = despesa.getCategoria() == null ? "" : despesa.getCategoria().trim();
            if (!DespesaService.CATEGORIA_COMPRA_ESTOQUE.equalsIgnoreCase(categoria)) {
                totalDespesas = totalDespesas.add(despesa.getValor());
            }
        }

        BigDecimal lucroBruto =
                faturamento.subtract(custoProducao);

        BigDecimal lucroLiquido =
                lucroBruto.subtract(totalDespesas);

        RelatorioResumo resumo = new RelatorioResumo();

        resumo.setFaturamento(faturamento);
        resumo.setCustoProducao(custoProducao);
        resumo.setLucroBruto(lucroBruto);
        resumo.setDespesas(totalDespesas);
        resumo.setLucroLiquido(lucroLiquido);
        resumo.setTotalRecebido(totalRecebido);
        resumo.setTotalAReceber(totalAReceber);
        resumo.setPacotesVendidos(pacotesVendidos);
        resumo.setPacocasVendidas(pacocasVendidas);
        resumo.setQuantidadeVendas(vendas.size());
        resumo.setQuantidadePagamentos(pagamentos.size());

        return resumo;
    }
}
