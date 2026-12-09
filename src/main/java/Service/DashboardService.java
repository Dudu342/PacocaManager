
package Service;

import Model.Venda;
import Model.Pagamento;
import Model.Despesa;

import Repository.VendaRepository;
import Repository.PagamentoRepository;
import Repository.DespesaRepository;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.DayOfWeek;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class DashboardService {

    private final VendaRepository vendaRepository;
    private final PagamentoRepository pagamentoRepository;
    private final DespesaRepository despesaRepository;

    public DashboardService(
            VendaRepository vendaRepository,
            PagamentoRepository pagamentoRepository,
            DespesaRepository despesaRepository) {

        this.vendaRepository = vendaRepository;
        this.pagamentoRepository = pagamentoRepository;
        this.despesaRepository = despesaRepository;
    }

    public BigDecimal calcularFaturamento() {
        return vendaRepository.findAll().stream()
                .map(Venda::getValorTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal calcularCustoProducao() {
        return vendaRepository.findAll().stream()
                .map(venda -> venda.getCustoUnitario()
                        .multiply(BigDecimal.valueOf(
                                venda.getQuantidadePacotes()
                        )))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal calcularLucroBruto() {
        return calcularFaturamento().subtract(calcularCustoProducao());
    }

    public BigDecimal calcularTotalDespesas() {
        return despesaRepository.findAll().stream()
                .filter(despesa ->
                        !DespesaService.CATEGORIA_COMPRA_ESTOQUE
                                .equalsIgnoreCase(
                                        despesa.getCategoria() == null
                                                ? ""
                                                : despesa.getCategoria().trim()
                                )
                )
                .map(Despesa::getValor)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal calcularTotalInvestidoEstoque() {
        return despesaRepository.findAll().stream()
                .filter(despesa ->
                        DespesaService.CATEGORIA_COMPRA_ESTOQUE
                                .equalsIgnoreCase(
                                        despesa.getCategoria() == null
                                                ? ""
                                                : despesa.getCategoria().trim()
                                )
                )
                .map(Despesa::getValor)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal calcularLucroLiquido() {
        return calcularLucroBruto().subtract(calcularTotalDespesas());
    }

    public BigDecimal calcularTotalRecebido() {
        return pagamentoRepository.findAll().stream()
                .map(Pagamento::getValorPago)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal calcularTotalAReceber() {
        return calcularFaturamento().subtract(calcularTotalRecebido());
    }

    public Integer calcularPacotesVendidos() {
        return vendaRepository.findAll().stream()
                .mapToInt(Venda::getQuantidadePacotes)
                .sum();
    }

    public Integer calcularPacocasVendidas() {
        return vendaRepository.findAll().stream()
                .mapToInt(venda ->
                        venda.getQuantidadePacotes()
                                * venda.getUnidadesPorPacote()
                )
                .sum();
    }

    public List<Venda> buscarUltimasVendas() {
        return vendaRepository.findTop5ByOrderByDataVendaDesc();
    }

    // DADOS DO GRÁFICO DOS ÚLTIMOS 7 DIAS

    public List<DadosGrafico> buscarDadosGraficoUltimos7Dias() {

        ZoneId zona = ZoneId.systemDefault();

        LocalDate hoje = LocalDate.now(zona);
        LocalDate primeiroDia = hoje.minusDays(6);

        Map<LocalDate, AcumuladorDia> dias = new LinkedHashMap<>();

        for (int i = 0; i < 7; i++) {
            LocalDate data = primeiroDia.plusDays(i);
            dias.put(data, new AcumuladorDia());
        }

        for (Venda venda : vendaRepository.findAll()) {

            if (venda.getDataVenda() == null) {
                continue;
            }

            LocalDate dataVenda = venda.getDataVenda()
                    .atZone(zona)
                    .toLocalDate();

            AcumuladorDia acumulador = dias.get(dataVenda);

            if (acumulador == null) {
                continue;
            }

            int pacotes = venda.getQuantidadePacotes();
            int pacocas = pacotes * venda.getUnidadesPorPacote();

            acumulador.pacotes += pacotes;
            acumulador.pacocas += pacocas;
            acumulador.faturamento =
                    acumulador.faturamento.add(venda.getValorTotal());
        }

        List<DadosGrafico> resultado = new ArrayList<>();

        for (Map.Entry<LocalDate, AcumuladorDia> entrada : dias.entrySet()) {

            LocalDate data = entrada.getKey();
            AcumuladorDia acumulador = entrada.getValue();

            resultado.add(new DadosGrafico(
                    nomeDia(data.getDayOfWeek()),
                    acumulador.pacotes,
                    acumulador.pacocas,
                    acumulador.faturamento
            ));
        }

        return resultado;
    }

    private String nomeDia(DayOfWeek dia) {

        return switch (dia) {
            case MONDAY -> "Seg";
            case TUESDAY -> "Ter";
            case WEDNESDAY -> "Qua";
            case THURSDAY -> "Qui";
            case FRIDAY -> "Sex";
            case SATURDAY -> "Sáb";
            case SUNDAY -> "Dom";
        };
    }

    private static class AcumuladorDia {
        int pacotes = 0;
        int pacocas = 0;
        BigDecimal faturamento = BigDecimal.ZERO;
    }

    public record DadosGrafico(
            String dia,
            Integer pacotes,
            Integer pacocas,
            BigDecimal faturamento
    ) {
    }
}
