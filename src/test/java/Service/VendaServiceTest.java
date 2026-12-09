package Service;

import Model.Cliente;
import Model.CustoProducao;
import Model.Venda;
import Repository.ClienteRepository;
import Repository.CustoProducaoRepository;
import Repository.PagamentoRepository;
import Repository.VendaRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VendaServiceTest {
    @Mock VendaRepository vendaRepository;
    @Mock CustoProducaoRepository custoRepository;
    @Mock ClienteRepository clienteRepository;
    @Mock PagamentoRepository pagamentoRepository;
    @InjectMocks VendaService service;

    @Test
    void registraValorLiquidoSemDescontarDuasVezesEPreservaCustoHistorico() {
        UUID clienteId = UUID.randomUUID();
        Cliente cliente = new Cliente(); cliente.setId(clienteId); cliente.setAtivo(true);
        CustoProducao custo = mock(CustoProducao.class);
        when(custo.getCustoPacote()).thenReturn(new BigDecimal("0.9917"));
        when(custo.getUnidadesPorPacote()).thenReturn(4);
        when(clienteRepository.findById(clienteId)).thenReturn(Optional.of(cliente));
        when(custoRepository.findByAtivoTrue()).thenReturn(Optional.of(custo));
        when(vendaRepository.save(any(Venda.class))).thenAnswer(inv -> inv.getArgument(0));

        Venda venda = new Venda();
        venda.setCliente(cliente);
        venda.setQuantidadePacotes(4);
        venda.setValorTotal(new BigDecimal("12.00")); // líquido: 16 - 4
        venda.setValorDesconto(new BigDecimal("4.00"));

        Venda salva = service.registrarVenda(venda);

        assertEquals(0, new BigDecimal("12.00").compareTo(salva.getValorTotal()));
        assertEquals(0, new BigDecimal("4.00").compareTo(salva.getValorDesconto()));
        assertEquals(0, new BigDecimal("0.9917").compareTo(salva.getCustoUnitario()));
        assertEquals(4, salva.getUnidadesPorPacote());
        verify(vendaRepository).save(venda);
    }

    @Test
    void rejeitaDescontoNegativo() {
        Venda venda = new Venda();
        Cliente cliente = new Cliente(); cliente.setId(UUID.randomUUID());
        venda.setCliente(cliente);
        venda.setQuantidadePacotes(1);
        venda.setValorTotal(new BigDecimal("4.00"));
        venda.setValorDesconto(new BigDecimal("-1.00"));
        assertThrows(IllegalArgumentException.class, () -> service.registrarVenda(venda));
        verifyNoInteractions(vendaRepository, custoRepository, clienteRepository);
    }
}
