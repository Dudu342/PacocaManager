
package Controller;

import Model.Pagamento;
import Service.PagamentoService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/pagamentos")
public class PagamentoController {

    private final PagamentoService pagamentoService;

    public PagamentoController(PagamentoService pagamentoService) {
        this.pagamentoService = pagamentoService;
    }

    @GetMapping
    public ResponseEntity<List<Pagamento>> listarTodos() {
        return ResponseEntity.ok(pagamentoService.listarTodos());
    }

    @GetMapping("/venda/{vendaId}")
    public ResponseEntity<List<Pagamento>> buscarPorVenda(
            @PathVariable UUID vendaId) {

        return ResponseEntity.ok(
                pagamentoService.buscarPorVenda(vendaId)
        );
    }

    @PostMapping
    public ResponseEntity<Pagamento> registrarPagamento(@RequestBody Pagamento pagamento) {
        return ResponseEntity.ok(pagamentoService.registrarPagamento(pagamento));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Pagamento> atualizar(@PathVariable UUID id, @RequestBody Pagamento pagamento) {
        return ResponseEntity.ok(pagamentoService.atualizarPagamento(id, pagamento));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> excluir(@PathVariable UUID id) {
        pagamentoService.excluirPagamento(id);
        return ResponseEntity.noContent().build();
    }
}
