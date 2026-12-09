
    package Model;

    import jakarta.persistence.*;
    import java.math.BigDecimal;
    import java.time.Instant;
    import java.util.UUID;

    @Entity
    @Table(name = "custos_producao")
    public class CustoProducao {

        @Id
        @GeneratedValue(strategy = GenerationType.UUID)
        private UUID id;

        @Column(name = "custo_pacoca", nullable = false, precision = 12, scale = 4)
        private BigDecimal custoPacoca;

        @Column(name = "custo_saquinho", nullable = false, precision = 12, scale = 4)
        private BigDecimal custoSaquinho;

        @Column(name = "unidades_por_pacote", nullable = false)
        private Integer unidadesPorPacote = 4;

        @Column(name = "custo_pacote", precision = 12, scale = 4,
                insertable = false, updatable = false)
        private BigDecimal custoPacote;

        @Column(nullable = false)
        private Boolean ativo = true;

        @Column(name = "criado_em", insertable = false, updatable = false)
        private Instant criadoEm;

        public CustoProducao() {
        }

        public UUID getId() {
            return id;
        }

        public void setId(UUID id) {
            this.id = id;
        }

        public BigDecimal getCustoPacoca() {
            return custoPacoca;
        }

        public void setCustoPacoca(BigDecimal custoPacoca) {
            this.custoPacoca = custoPacoca;
        }

        public BigDecimal getCustoSaquinho() {
            return custoSaquinho;
        }

        public void setCustoSaquinho(BigDecimal custoSaquinho) {
            this.custoSaquinho = custoSaquinho;
        }

        public Integer getUnidadesPorPacote() {
            return unidadesPorPacote;
        }

        public void setUnidadesPorPacote(Integer unidadesPorPacote) {
            this.unidadesPorPacote = unidadesPorPacote;
        }

        public BigDecimal getCustoPacote() {
            return custoPacote;
        }

        public Boolean getAtivo() {
            return ativo;
        }

        public void setAtivo(Boolean ativo) {
            this.ativo = ativo;
        }

        public Instant getCriadoEm() {
            return criadoEm;
        }
    }
