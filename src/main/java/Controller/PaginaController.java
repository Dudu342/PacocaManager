
package Controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class PaginaController {

    @GetMapping("/clientes")
    public String clientes() {
        return "clientes";
    }

    @GetMapping("/vendas")
    public String vendas() {
        return "vendas";
    }

    @GetMapping("/pagamentos")
    public String pagamentos() {
        return "pagamentos";
    }

    @GetMapping("/despesas")
    public String despesas() {
        return "despesas";
    }
    @GetMapping("/custos")
    public String custos() {
        return "custos";
    }
    @GetMapping("/relatorios")
    public String relatorios() {
        return "relatorios";
    }
}
