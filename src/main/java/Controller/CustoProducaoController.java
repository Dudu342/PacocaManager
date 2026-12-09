
package Controller;

import Model.CustoProducao;
import Service.CustoProducaoService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

import java.util.UUID;

@RestController
@RequestMapping("/api/custos-producao")
public class CustoProducaoController {

    private final CustoProducaoService custoProducaoService;

    public CustoProducaoController(CustoProducaoService custoProducaoService) {
        this.custoProducaoService = custoProducaoService;
    }

    @GetMapping("/ativo")
    public ResponseEntity<CustoProducao> buscarCustoAtivo() {
        return custoProducaoService.buscarCustoAtivo()
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}")
    public ResponseEntity<CustoProducao> buscarPorId(@PathVariable UUID id) {
        return custoProducaoService.buscarPorId(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<CustoProducao> cadastrar(
            @RequestBody CustoProducao custoProducao) {

        return ResponseEntity.ok(custoProducaoService.salvar(custoProducao));
    }
    @GetMapping
    public ResponseEntity<List<CustoProducao>> listarTodos() {
        return ResponseEntity.ok(custoProducaoService.listarTodos());
    }
}
