
    package Controller;

    import Model.Despesa;
    import Service.DespesaService;
    import org.springframework.http.ResponseEntity;
    import org.springframework.web.bind.annotation.*;

    import java.util.List;
    import java.util.UUID;

    @RestController
    @RequestMapping("/api/despesas")
    public class DespesaController {

        private final DespesaService despesaService;

        public DespesaController(DespesaService despesaService) {
            this.despesaService = despesaService;
        }

        @GetMapping
        public ResponseEntity<List<Despesa>> listarTodas() {
            return ResponseEntity.ok(despesaService.listarTodas());
        }

        @GetMapping("/{id}")
        public ResponseEntity<Despesa> buscarPorId(@PathVariable UUID id) {
            return despesaService.buscarPorId(id)
                    .map(ResponseEntity::ok)
                    .orElse(ResponseEntity.notFound().build());
        }

        @GetMapping("/categoria/{categoria}")
        public ResponseEntity<List<Despesa>> buscarPorCategoria(
                @PathVariable String categoria) {

            return ResponseEntity.ok(
                    despesaService.buscarPorCategoria(categoria)
            );
        }

        @PostMapping
        public ResponseEntity<Despesa> cadastrar(@RequestBody Despesa despesa) {
            return ResponseEntity.ok(despesaService.salvar(despesa));
        }

        @PutMapping("/{id}")
        public ResponseEntity<Despesa> atualizar(@PathVariable UUID id, @RequestBody Despesa despesa) {
            return ResponseEntity.ok(despesaService.atualizar(id, despesa));
        }

        @DeleteMapping("/{id}")
        public ResponseEntity<Void> excluir(@PathVariable UUID id) {
            despesaService.excluir(id);
            return ResponseEntity.noContent().build();
        }
    }
