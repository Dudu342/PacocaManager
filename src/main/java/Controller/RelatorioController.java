
package Controller;

import Model.RelatorioResumo;
import Service.RelatorioService;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

@RestController
@RequestMapping("/api/relatorios")
public class RelatorioController {

    private final RelatorioService relatorioService;

    private static final ZoneId ZONA =
            ZoneId.of("America/Sao_Paulo");

    public RelatorioController(RelatorioService relatorioService) {
        this.relatorioService = relatorioService;
    }

    @GetMapping
    public ResponseEntity<RelatorioResumo> gerarRelatorio(
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate inicio,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate fim) {

        if (inicio.isAfter(fim)) {
            return ResponseEntity.badRequest().build();
        }

        Instant dataInicio = inicio
                .atStartOfDay(ZONA)
                .toInstant();

        Instant dataFim = fim
                .plusDays(1)
                .atStartOfDay(ZONA)
                .toInstant()
                .minusNanos(1);

        RelatorioResumo resumo =
                relatorioService.gerarRelatorio(dataInicio, dataFim);

        return ResponseEntity.ok(resumo);
    }
}
