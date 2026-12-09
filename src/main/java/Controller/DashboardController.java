
package Controller;

import Service.DashboardService;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

import java.math.BigDecimal;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Controller
public class DashboardController {

    private final DashboardService dashboardService;

    private static final DateTimeFormatter FORMATADOR_DATA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")
                    .withZone(ZoneId.systemDefault());

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping("/")
    public String dashboard(Model model) {

        BigDecimal faturamento =
                dashboardService.calcularFaturamento();

        BigDecimal custoProducao =
                dashboardService.calcularCustoProducao();

        BigDecimal lucroBruto =
                dashboardService.calcularLucroBruto();

        BigDecimal despesas =
                dashboardService.calcularTotalDespesas();

        BigDecimal lucroLiquido =
                dashboardService.calcularLucroLiquido();

        BigDecimal recebido =
                dashboardService.calcularTotalRecebido();

        BigDecimal aReceber =
                dashboardService.calcularTotalAReceber();

        model.addAttribute("faturamento", faturamento);
        model.addAttribute("custoProducao", custoProducao);
        model.addAttribute("lucroBruto", lucroBruto);
        model.addAttribute("despesas", despesas);
        model.addAttribute("lucroLiquido", lucroLiquido);
        model.addAttribute("recebido", recebido);
        model.addAttribute("aReceber", aReceber);

        model.addAttribute(
                "pacotesVendidos",
                dashboardService.calcularPacotesVendidos()
        );

        model.addAttribute(
                "pacocasVendidas",
                dashboardService.calcularPacocasVendidas()
        );

        // ÚLTIMAS VENDAS

        List<AtividadeVenda> ultimasVendas =
                dashboardService.buscarUltimasVendas()
                        .stream()
                        .map(venda -> new AtividadeVenda(
                                venda.getCliente().getNome(),
                                venda.getQuantidadePacotes(),
                                venda.getValorTotal(),
                                venda.getDataVenda() == null
                                        ? ""
                                        : FORMATADOR_DATA.format(venda.getDataVenda())
                        ))
                        .toList();

        model.addAttribute("ultimasVendas", ultimasVendas);

        // DADOS DO GRÁFICO

        List<DashboardService.DadosGrafico> dados =
                dashboardService.buscarDadosGraficoUltimos7Dias();

        int maiorQuantidade = dados.stream()
                .mapToInt(DashboardService.DadosGrafico::pacocas)
                .max()
                .orElse(0);

        List<DiaGrafico> grafico = dados.stream()
                .map(dia -> {

                    int altura = maiorQuantidade == 0
                            ? 0
                            : (int) Math.round(
                            dia.pacocas() * 100.0 / maiorQuantidade
                    );

                    return new DiaGrafico(
                            dia.dia(),
                            dia.pacotes(),
                            dia.pacocas(),
                            dia.faturamento(),
                            altura
                    );
                })
                .toList();

        model.addAttribute("dadosGrafico", grafico);

        return "dashboard";
    }

    public record AtividadeVenda(
            String cliente,
            Integer quantidadePacotes,
            BigDecimal valorTotal,
            String dataVenda
    ) {
    }

    public record DiaGrafico(
            String dia,
            Integer pacotes,
            Integer pacocas,
            BigDecimal faturamento,
            Integer altura
    ) {
    }
}
