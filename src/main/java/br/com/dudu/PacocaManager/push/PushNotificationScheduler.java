
package br.com.dudu.PacocaManager.push;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import nl.martijndwars.webpush.Subscription;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

@Component
public class PushNotificationScheduler {

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    @Value("${pacoca.supabase.url}")
    private String supabaseUrl;

    @Value("${pacoca.supabase.service-role-key:}")
    private String serviceRoleKey;

    @Value("${pacoca.push.vapid-public-key:}")
    private String vapidPublicKey;

    @Value("${pacoca.push.vapid-private-key:}")
    private String vapidPrivateKey;

    @Value("${pacoca.push.vapid-subject:mailto:admin@pacocamanager.local}")
    private String vapidSubject;

    @Scheduled(fixedDelayString = "${pacoca.push.check-interval-ms:300000}", initialDelay = 30000)
    public void verificarPendencias() {

        System.out.println("[Paçoca Manager] Verificando rotina de notificações...");

        if (serviceRoleKey == null || serviceRoleKey.isBlank()
                || vapidPublicKey.isBlank() || vapidPrivateKey.isBlank()) {
            System.out.println("[Paçoca Manager] Configurações de acesso ou VAPID ausentes.");
            return;
        }

        try {
            JsonNode resumo = get("/rest/v1/rpc/listar_resumo_pendencias_push");

            System.out.println("[Paçoca Manager] Resumo recebido: " + resumo);

            if (!resumo.isArray()) {
                System.out.println("[Paçoca Manager] O resumo recebido não é uma lista.");
                return;
            }

            for (JsonNode conta : resumo) {
                processarConta(conta);
            }

        } catch (Exception e) {
            System.err.println("[Paçoca Manager] Falha na rotina de notificações: " + e.getMessage());
        }
    }

    private void processarConta(JsonNode conta) throws Exception {

        String userId = conta.path("user_id").asText();
        long quantidade = conta.path("quantidade_clientes").asLong();
        double total = conta.path("valor_total").asDouble();

        System.out.println("[Paçoca Manager] Processando conta: " + userId
                + " | Clientes: " + quantidade + " | Total: " + total);

        if (userId.isBlank() || quantidade <= 0 || total <= 0) return;

        JsonNode configs = get("/rest/v1/notificacoes_push_config?user_id=eq."
                + userId + "&select=habilitado,horario_diario,fuso_horario");

        if (!configs.isArray() || configs.isEmpty()) {
            System.out.println("[Paçoca Manager] Nenhuma configuração encontrada.");
            return;
        }

        JsonNode config = configs.get(0);

        if (!config.path("habilitado").asBoolean(false)) {
            System.out.println("[Paçoca Manager] Notificações desabilitadas.");
            return;
        }

        ZoneId zone = ZoneId.of(config.path("fuso_horario").asText("America/Sao_Paulo"));
        LocalTime horario = LocalTime.parse(config.path("horario_diario").asText("09:00"));
        LocalTime agora = LocalTime.now(zone);

        System.out.println("[Paçoca Manager] Horário configurado: " + horario
                + " | Horário atual: " + agora);

        if (agora.isBefore(horario) || agora.isAfter(horario.plusMinutes(10))) {
            System.out.println("[Paçoca Manager] Fora da janela de envio.");
            return;
        }

        LocalDate hoje = LocalDate.now(zone);

        String logUrl = "/rest/v1/notificacoes_push_enviadas?user_id=eq."
                + userId + "&tipo=eq.resumo_pendencias&data_referencia=eq."
                + hoje + "&select=id";

        JsonNode logs = get(logUrl);

        if (logs.isArray() && !logs.isEmpty()) {
            System.out.println("[Paçoca Manager] Notificação já registrada hoje.");
            return;
        }

        String body = "Você tem " + quantidade
                + (quantidade == 1 ? " cliente com" : " clientes com")
                + " valores pendentes, totalizando "
                + String.format(java.util.Locale.forLanguageTag("pt-BR"), "R$ %.2f", total) + ".";

        String payload = mapper.writeValueAsString(java.util.Map.of(
                "title", "Paçoca Manager — Pendências",
                "body", body,
                "tag", "pacoca-pendencias-" + hoje,
                "url", "./clientes.html"
        ));

        JsonNode subscriptions = get("/rest/v1/notificacoes_push_assinaturas?user_id=eq."
                + userId + "&habilitada=eq.true&select=endpoint,chave_publica,segredo_auth");

        if (!subscriptions.isArray() || subscriptions.isEmpty()) {
            System.out.println("[Paçoca Manager] Nenhuma assinatura habilitada encontrada.");
            return;
        }

        System.out.println("[Paçoca Manager] Assinaturas encontradas: " + subscriptions.size());

        String logJson = mapper.writeValueAsString(java.util.Map.of(
                "user_id", userId,
                "tipo", "resumo_pendencias",
                "data_referencia", hoje.toString(),
                "quantidade_pendencias", quantidade,
                "valor_total", total
        ));

        HttpResponse<String> inserted = request(
                "POST",
                "/rest/v1/notificacoes_push_enviadas",
                logJson,
                "return=representation"
        );

        if (inserted.statusCode() == 409) return;

        if (inserted.statusCode() < 200 || inserted.statusCode() >= 300) {
            System.out.println("[Paçoca Manager] Falha ao registrar envio: "
                    + inserted.statusCode() + " | " + inserted.body());
            return;
        }

        PushService pushService = new PushService(
                vapidPublicKey,
                vapidPrivateKey,
                vapidSubject
        );

        int enviados = 0;
        List<String> endpointsInvalidos = new ArrayList<>();

        for (JsonNode item : subscriptions) {

            String endpoint = item.path("endpoint").asText();

            try {
                Subscription.Keys keys = new Subscription.Keys(
                        item.path("chave_publica").asText(),
                        item.path("segredo_auth").asText()
                );

                Subscription subscription = new Subscription(endpoint, keys);

                pushService.send(new Notification(subscription, payload));

                enviados++;

                System.out.println("[Paçoca Manager] Push enviado com sucesso.");

            } catch (Exception ex) {

                if (ex.getMessage() != null
                        && (ex.getMessage().contains("404")
                        || ex.getMessage().contains("410"))) {
                    endpointsInvalidos.add(endpoint);
                }

                System.err.println("[Paçoca Manager] Falha ao enviar push: "
                        + ex.getMessage());
            }
        }

        for (String endpoint : endpointsInvalidos) {

            String encoded = java.net.URLEncoder.encode(
                    endpoint,
                    StandardCharsets.UTF_8
            );

            request(
                    "PATCH",
                    "/rest/v1/notificacoes_push_assinaturas?endpoint=eq." + encoded,
                    "{\"habilitada\":false}",
                    ""
            );
        }

        if (enviados == 0) {

            JsonNode log = mapper.readTree(inserted.body());

            if (log.isArray() && !log.isEmpty()) {

                String id = log.get(0).path("id").asText();

                request(
                        "DELETE",
                        "/rest/v1/notificacoes_push_enviadas?id=eq." + id,
                        null,
                        ""
                );
            }

        } else {
            System.out.println("[Paçoca Manager] Total de notificações enviadas: " + enviados);
        }
    }

    private JsonNode get(String path) throws Exception {

        HttpResponse<String> response = request("GET", path, null, "");

        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException(
                    "Supabase HTTP " + response.statusCode() + ": " + response.body()
            );
        }

        return mapper.readTree(response.body());
    }

    private HttpResponse<String> request(
            String method,
            String path,
            String body,
            String prefer
    ) throws Exception {

        HttpRequest.Builder builder = HttpRequest.newBuilder(
                        URI.create(supabaseUrl + path)
                )
                .header("apikey", serviceRoleKey)
                .header("Authorization", "Bearer " + serviceRoleKey)
                .header("Content-Type", "application/json")
                .header("Accept", "application/json");

        if (prefer != null && !prefer.isBlank()) {
            builder.header("Prefer", prefer);
        }

        if ("GET".equals(method)) {
            builder.GET();
        } else if ("DELETE".equals(method)) {
            builder.DELETE();
        } else if ("PATCH".equals(method)) {
            builder.method(
                    "PATCH",
                    HttpRequest.BodyPublishers.ofString(body == null ? "" : body)
            );
        } else {
            builder.POST(
                    HttpRequest.BodyPublishers.ofString(body == null ? "" : body)
            );
        }

        return http.send(
                builder.build(),
                HttpResponse.BodyHandlers.ofString()
        );
    }
}
