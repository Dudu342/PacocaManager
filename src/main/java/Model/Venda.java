
package Model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "vendas")
public class Venda {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cliente_id", nullable = false)
    private Cliente cliente;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "custo_producao_id", nullable = false)
    private CustoProducao custoProducao;

    @Column(name = "quantidade_pacotes", nullable = false)
    private Integer quantidadePacotes;

    @Column(name = "unidades_por_pacote", nullable = false)
    private Integer unidadesPorPacote;

    @Column(name = "custo_unitario", nullable = false, precision = 12, scale = 4)
    private BigDecimal custoUnitario;

    @Column(name = "custo_total", precision = 12, scale = 4,
            insertable = false, updatable = false)
    private BigDecimal custoTotal;

    @Column(name = "quantidade_pacocas",
            insertable = false, updatable = false)
    private Integer quantidadePacocas;

    @Column(name = "valor_total", nullable = false, precision = 12, scale = 2)
    private BigDecimal valorTotal;

    @Column(name = "valor_desconto", nullable = false, precision = 12, scale = 2)
    private BigDecimal valorDesconto = BigDecimal.ZERO;

    @Column(name = "data_venda", insertable = false, updatable = false)
    private Instant dataVenda;

    public Venda() {
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public Cliente getCliente() {
        return cliente;
    }

    public void setCliente(Cliente cliente) {
        this.cliente = cliente;
    }

    public CustoProducao getCustoProducao() {
        return custoProducao;
    }

    public void setCustoProducao(CustoProducao custoProducao) {
        this.custoProducao = custoProducao;
    }

    public Integer getQuantidadePacotes() {
        return quantidadePacotes;
    }

    public void setQuantidadePacotes(Integer quantidadePacotes) {
        this.quantidadePacotes = quantidadePacotes;
    }

    public Integer getUnidadesPorPacote() {
        return unidadesPorPacote;
    }

    public void setUnidadesPorPacote(Integer unidadesPorPacote) {
        this.unidadesPorPacote = unidadesPorPacote;
    }

    public BigDecimal getCustoUnitario() {
        return custoUnitario;
    }

    public void setCustoUnitario(BigDecimal custoUnitario) {
        this.custoUnitario = custoUnitario;
    }

    public BigDecimal getCustoTotal() {
        return custoTotal;
    }

    public Integer getQuantidadePacocas() {
        return quantidadePacocas;
    }

    public BigDecimal getValorTotal() {
        return valorTotal;
    }

    public void setValorTotal(BigDecimal valorTotal) {
        this.valorTotal = valorTotal;
    }

    public BigDecimal getValorDesconto() {
        return valorDesconto;
    }

    public void setValorDesconto(BigDecimal valorDesconto) {
        this.valorDesconto = valorDesconto;
    }

    public Instant getDataVenda() {
        return dataVenda;
    }
}
