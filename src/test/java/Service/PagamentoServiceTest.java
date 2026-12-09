package Service;

import Model.Pagamento;
import Model.Venda;
import Repository.PagamentoRepository;
import Repository.VendaRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PagamentoServiceTest {
    @Mock PagamentoRepository pagamentoRepository;
    @Mock VendaRepository vendaRepository;
    @InjectMocks PagamentoService service;

    @Test
    void aceitaPagamentoParcialDeCincoEmVendaLiquidaDeDoze() {
        UUID id = UUID.randomUUID();
        Venda venda = new Venda(); venda.setId(id); venda.setValorTotal(new BigDecimal("12.00"));
        when(vendaRepository.findById(id)).thenReturn(Optional.of(venda));
        when(pagamentoRepository.findByVendaId(id)).thenReturn(List.of());
        when(pagamentoRepository.save(any(Pagamento.class))).thenAnswer(inv -> inv.getArgument(0));
        Pagamento pagamento = new Pagamento(); pagamento.setVenda(venda);
        pagamento.setValorPago(new BigDecimal("5.00")); pagamento.setFormaPagamento("PIX");

        service.registrarPagamento(pagamento);
        assertEquals(0, venda.getValorTotal().subtract(pagamento.getValorPago()).compareTo(new BigDecimal("7.00")));
    }

    @Test
    void impedePagamentoAcimaDoSaldo() {
        UUID id = UUID.randomUUID();
        Venda venda = new Venda(); venda.setId(id); venda.setValorTotal(new BigDecimal("12.00"));
        when(vendaRepository.findById(id)).thenReturn(Optional.of(venda));
        when(pagamentoRepository.findByVendaId(id)).thenReturn(List.of());
        Pagamento pagamento = new Pagamento(); pagamento.setVenda(venda);
        pagamento.setValorPago(new BigDecimal("13.00")); pagamento.setFormaPagamento("PIX");
        assertThrows(IllegalArgumentException.class, () -> service.registrarPagamento(pagamento));
        verify(pagamentoRepository, never()).save(any());
    }
}
