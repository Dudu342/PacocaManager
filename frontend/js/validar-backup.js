(() => {
    "use strict";

    const ordem = ["clientes", "custos_producao", "despesas", "saldos_iniciais", "vendas",
        "pagamentos_saldos_iniciais", "pagamentos", "historico_alteracoes"];
    const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

    function validar(backup, usuario) {
        if (backup?.aplicativo !== "Paçoca Manager" ||
            backup.tipo !== "backup_completo" || ![1, 2].includes(Number(backup.versao)) ||
            backup.usuario_id !== usuario || !backup.tabelas) {
            throw new Error("O arquivo não é um backup compatível da sua conta.");
        }
        const indices = new Map(ordem.map(tabela => {
            const dados = tabela === "historico_alteracoes" && Number(backup.versao) === 1
                ? backup.tabelas[tabela] ?? [] : backup.tabelas[tabela];
            if (!Array.isArray(dados)) throw new Error("Tabela ausente ou inválida: " + tabela);
            const indice = new Map();
            for (const item of dados) {
                if (!item || item.user_id !== usuario || typeof item.id !== "string" || !uuid.test(item.id)) {
                    throw new Error("Conta ou identificador inválido em " + tabela);
                }
                const id = item.id.toLowerCase();
                if (indice.has(id)) throw new Error("Identificador duplicado em " + tabela);
                indice.set(id, item);
            }
            return [tabela, indice];
        }));

        const obter = (tabela, id) => typeof id === "string" && indices.get(tabela).get(id.toLowerCase());
        const centavos = (valor) => Math.round(Number(valor) * 100);
        const vinculos = [
            ["saldos_iniciais", "clientes", "cliente_id"],
            ["vendas", "clientes", "cliente_id"],
            ["vendas", "custos_producao", "custo_producao_id"],
            ["pagamentos", "vendas", "venda_id", "valor_total"],
            ["pagamentos_saldos_iniciais", "saldos_iniciais", "saldo_inicial_id", "valor_inicial"]
        ];
        for (const [origem, destino, campo, limite] of vinculos) {
            const recebidos = new Map();
            for (const item of indices.get(origem).values()) {
                const vinculado = obter(destino, item[campo]);
                if (!vinculado) throw new Error("Vínculo ausente em " + origem);
                if (!limite) continue;
                const valor = centavos(item.valor_pago);
                const total = (recebidos.get(vinculado.id) || 0) + valor;
                const teto = centavos(vinculado[limite]);
                if (!Number.isSafeInteger(valor) || valor <= 0 ||
                    !Number.isSafeInteger(total) || !Number.isSafeInteger(teto) || total > teto) {
                    throw new Error("Pagamento inválido ou acima do saldo em " + origem);
                }
                recebidos.set(vinculado.id, total);
            }
        }
        return Array.from(indices.values(), indice => indice.size).reduce((total, n) => total + n, 0);
    }

    globalThis.PacocaValidarBackup = Object.freeze({ validar });
})();
