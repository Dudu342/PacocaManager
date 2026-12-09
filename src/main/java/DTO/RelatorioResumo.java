
package Model;

import java.math.BigDecimal;

public class RelatorioResumo {

    private BigDecimal faturamento = BigDecimal.ZERO;
    private BigDecimal custoProducao = BigDecimal.ZERO;
    private BigDecimal lucroBruto = BigDecimal.ZERO;
    private BigDecimal despesas = BigDecimal.ZERO;
    private BigDecimal lucroLiquido = BigDecimal.ZERO;
    private BigDecimal totalRecebido = BigDecimal.ZERO;
    private BigDecimal totalAReceber = BigDecimal.ZERO;

    private Integer pacotesVendidos = 0;
    private Integer pacocasVendidas = 0;
    private Integer quantidadeVendas = 0;
    private Integer quantidadePagamentos = 0;

    public BigDecimal getFaturamento() {
        return faturamento;
    }

    public void setFaturamento(BigDecimal faturamento) {
        this.faturamento = faturamento;
    }

    public BigDecimal getCustoProducao() {
        return custoProducao;
    }

    public void setCustoProducao(BigDecimal custoProducao) {
        this.custoProducao = custoProducao;
    }

    public BigDecimal getLucroBruto() {
        return lucroBruto;
    }

    public void setLucroBruto(BigDecimal lucroBruto) {
        this.lucroBruto = lucroBruto;
    }

    public BigDecimal getDespesas() {
        return despesas;
    }

    public void setDespesas(BigDecimal despesas) {
        this.despesas = despesas;
    }

    public BigDecimal getLucroLiquido() {
        return lucroLiquido;
    }

    public void setLucroLiquido(BigDecimal lucroLiquido) {
        this.lucroLiquido = lucroLiquido;
    }

    public BigDecimal getTotalRecebido() {
        return totalRecebido;
    }

    public void setTotalRecebido(BigDecimal totalRecebido) {
        this.totalRecebido = totalRecebido;
    }

    public BigDecimal getTotalAReceber() {
        return totalAReceber;
    }

    public void setTotalAReceber(BigDecimal totalAReceber) {
        this.totalAReceber = totalAReceber;
    }

    public Integer getPacotesVendidos() {
        return pacotesVendidos;
    }

    public void setPacotesVendidos(Integer pacotesVendidos) {
        this.pacotesVendidos = pacotesVendidos;
    }

    public Integer getPacocasVendidas() {
        return pacocasVendidas;
    }

    public void setPacocasVendidas(Integer pacocasVendidas) {
        this.pacocasVendidas = pacocasVendidas;
    }

    public Integer getQuantidadeVendas() {
        return quantidadeVendas;
    }

    public void setQuantidadeVendas(Integer quantidadeVendas) {
        this.quantidadeVendas = quantidadeVendas;
    }

    public Integer getQuantidadePagamentos() {
        return quantidadePagamentos;
    }

    public void setQuantidadePagamentos(Integer quantidadePagamentos) {
        this.quantidadePagamentos = quantidadePagamentos;
    }
}
