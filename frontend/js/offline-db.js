(() => {
    "use strict";

    const DB_NAME = "pacoca-manager-offline";
    const DB_VERSION = 3;

    let conexao = null;

    function gerarUUID() {
        if (globalThis.crypto?.randomUUID) {
            return globalThis.crypto.randomUUID();
        }

        if (globalThis.crypto?.getRandomValues) {
            const bytes = new Uint8Array(16);
            globalThis.crypto.getRandomValues(bytes);

            bytes[6] = (bytes[6] & 0x0f) | 0x40;
            bytes[8] = (bytes[8] & 0x3f) | 0x80;

            const hex = Array.from(bytes, b =>
                b.toString(16).padStart(2, "0")
            );

            return [
                hex.slice(0, 4).join(""),
                hex.slice(4, 6).join(""),
                hex.slice(6, 8).join(""),
                hex.slice(8, 10).join(""),
                hex.slice(10, 16).join("")
            ].join("-");
        }

        throw new Error("Este navegador não oferece geração segura de UUID.");
    }

    function validarUsuario(userId) {
        if (typeof userId !== "string" || !userId.trim()) {
            throw new Error("ID do usuário inválido.");
        }

        return userId.trim();
    }

    function validarTabela(tabela) {
        if (typeof tabela !== "string" ||
            !/^[a-z_][a-z0-9_]*$/i.test(tabela)) {
            throw new Error("Nome de tabela inválido.");
        }

        return tabela;
    }

    function abrirBanco() {
        if (conexao) return Promise.resolve(conexao);

        if (!("indexedDB" in globalThis)) {
            return Promise.reject(
                new Error("IndexedDB não está disponível neste navegador.")
            );
        }

        return new Promise((resolve, reject) => {
            const requisicao = indexedDB.open(DB_NAME, DB_VERSION);

            requisicao.onupgradeneeded = event => {
                const banco = event.target.result;

                if (!banco.objectStoreNames.contains("metadados")) {
                    banco.createObjectStore("metadados", {
                        keyPath: "key"
                    });
                }

                if (!banco.objectStoreNames.contains("sequencias")) {
                    banco.createObjectStore("sequencias", {
                        autoIncrement: true
                    });
                }

                if (!banco.objectStoreNames.contains("registros")) {
                    const registros = banco.createObjectStore("registros", {
                        keyPath: "key"
                    });

                    registros.createIndex("usuario", "userId", {
                        unique: false
                    });

                    registros.createIndex("usuario_tabela", [
                        "userId",
                        "table"
                    ], {
                        unique: false
                    });
                }

                if (!banco.objectStoreNames.contains("fila")) {
                    const fila = banco.createObjectStore("fila", {
                        keyPath: "id"
                    });

                    fila.createIndex("usuario", "userId", {
                        unique: false
                    });

                    fila.createIndex("status", "status", {
                        unique: false
                    });

                    fila.createIndex("usuario_status", [
                        "userId",
                        "status"
                    ], {
                        unique: false
                    });
                }
            };

            requisicao.onsuccess = () => {
                conexao = requisicao.result;

                conexao.onversionchange = () => {
                    conexao.close();
                    conexao = null;
                };

                resolve(conexao);
            };

            requisicao.onerror = () => {
                reject(requisicao.error || new Error(
                    "Não foi possível abrir o banco local."
                ));
            };

            requisicao.onblocked = () => {
                console.warn(
                    "A atualização do banco local está aguardando outra aba."
                );
            };
        });
    }

    function executarTransacao(nomeStore, modo, executar) {
        return abrirBanco().then(banco => new Promise((resolve, reject) => {
            const transacao = banco.transaction(nomeStore, modo);
            const store = transacao.objectStore(nomeStore);

            let resultado;

            try {
                const retorno = executar(store);
                resultado = retorno?.resultado;
            } catch (erro) {
                reject(erro);
                return;
            }

            transacao.oncomplete = () => resolve(resultado);
            transacao.onerror = () => reject(
                transacao.error || new Error("Erro na transação local.")
            );
            transacao.onabort = () => reject(
                transacao.error || new Error("Transação local cancelada.")
            );
        }));
    }

    function solicitar(requisicao) {
        return new Promise((resolve, reject) => {
            requisicao.onsuccess = () => resolve(requisicao.result);
            requisicao.onerror = () => reject(
                requisicao.error || new Error("Erro ao consultar o banco local.")
            );
        });
    }

    async function salvarRegistro(userId, tabela, registro) {
        userId = validarUsuario(userId);
        tabela = validarTabela(tabela);

        if (!registro || typeof registro !== "object") {
            throw new Error("Registro inválido.");
        }

        const dados = { ...registro };
        dados.id = dados.id || gerarUUID();

        const item = {
            key: `${userId}:${tabela}:${dados.id}`,
            userId,
            table: tabela,
            recordId: dados.id,
            data: dados,
            updatedAt: new Date().toISOString()
        };

        await executarTransacao("registros", "readwrite", store => {
            store.put(item);
        });

        return dados;
    }

    async function buscarRegistro(userId, tabela, registroId) {
        userId = validarUsuario(userId);
        tabela = validarTabela(tabela);

        const chave = `${userId}:${tabela}:${registroId}`;

        const item = await executarTransacao(
            "registros",
            "readonly",
            store => ({
                get resultado() {
                    return solicitar(store.get(chave));
                }
            })
        );

        return item ? item.data : null;
    }

    async function listarRegistros(userId, tabela) {
        userId = validarUsuario(userId);
        tabela = validarTabela(tabela);

        const itens = await executarTransacao(
            "registros",
            "readonly",
            store => ({
                get resultado() {
                    return solicitar(
                        store.index("usuario_tabela").getAll([userId, tabela])
                    );
                }
            })
        );

        return itens.map(item => item.data);
    }

    async function excluirRegistro(userId, tabela, registroId) {
        userId = validarUsuario(userId);
        tabela = validarTabela(tabela);

        const chave = `${userId}:${tabela}:${registroId}`;

        return executarTransacao("registros", "readwrite", store => {
            store.delete(chave);
        });
    }

    async function adicionarNaFila({
        userId,
        tabela,
        operacao,
        registroId,
        dados = null,
        dependencias = []
    }) {
        userId = validarUsuario(userId);
        tabela = validarTabela(tabela);

        if (!["INSERT", "UPDATE", "DELETE"].includes(operacao)) {
            throw new Error("Operação da fila inválida.");
        }

        if (typeof registroId !== "string" || !registroId.trim()) {
            throw new Error("ID do registro da fila inválido.");
        }

        const item = {
            id: gerarUUID(),
            userId,
            table: tabela,
            operation: operacao,
            recordId: registroId,
            data: dados,
            dependencies: dependencias,
            status: "pending",
            attempts: 0,
            createdAt: new Date().toISOString(),
            lastError: null
        };

        await executarTransacao("fila", "readwrite", store => {
            store.add(item);
        });

        return item;
    }

    async function listarFila(userId) {
        userId = validarUsuario(userId);

        const itens = await executarTransacao(
            "fila",
            "readonly",
            store => ({
                get resultado() {
                    return solicitar(store.index("usuario").getAll(userId));
                }
            })
        );

        return itens.sort((a, b) => {
            const seqA = Number(a.sequence || 0);
            const seqB = Number(b.sequence || 0);

            if (seqA !== seqB) {
                return seqA - seqB;
            }

            return a.createdAt.localeCompare(b.createdAt)
                || a.id.localeCompare(b.id);
        });
    }

    async function atualizarItemFila(id, alteracoes) {
        if (!id || !alteracoes || typeof alteracoes !== "object") {
            throw new Error("Dados para atualização da fila inválidos.");
        }

        const item = await executarTransacao(
            "fila",
            "readonly",
            store => ({
                get resultado() {
                    return solicitar(store.get(id));
                }
            })
        );

        if (!item) {
            throw new Error("Operação não encontrada na fila.");
        }

        const atualizado = {
            ...item,
            ...alteracoes,
            id: item.id,
            userId: item.userId
        };

        await executarTransacao("fila", "readwrite", store => {
            store.put(atualizado);
        });

        return atualizado;
    }

    async function removerItemFila(id, userId) {
        userId = validarUsuario(userId);

        const item = await executarTransacao(
            "fila",
            "readonly",
            store => ({
                get resultado() {
                    return solicitar(store.get(id));
                }
            })
        );

        if (!item || item.userId !== userId) {
            throw new Error("Operação não encontrada para este usuário.");
        }

        return executarTransacao("fila", "readwrite", store => {
            store.delete(id);
        });
    }

    async function gravarOperacaoLocal({
        userId,
        tabela,
        operacao,
        registroId,
        dados = null,
        dependencias = []
    }) {
        userId = validarUsuario(userId);
        tabela = validarTabela(tabela);

        if (!["INSERT", "UPDATE", "DELETE"].includes(operacao)) {
            throw new Error("Operacao invalida.");
        }

        registroId = registroId || (
            operacao === "INSERT" ? gerarUUID() : null
        );

        if (!registroId) {
            throw new Error("ID do registro obrigatorio.");
        }

        if (operacao !== "DELETE" &&
            (!dados || typeof dados !== "object")) {
            throw new Error("Dados invalidos.");
        }

        if (dados?.user_id && dados.user_id !== userId) {
            throw new Error("Usuario do registro invalido.");
        }

        const banco = await abrirBanco();
        const agora = new Date().toISOString();
        const chave = `${userId}:${tabela}:${registroId}`;

        return new Promise((resolve, reject) => {
            const tx = banco.transaction(
                ["registros", "fila", "sequencias"],
                "readwrite"
            );

            const registros = tx.objectStore("registros");
            const fila = tx.objectStore("fila");

            let resultado;
            let falha;

            tx.oncomplete = () => resolve(resultado);

            tx.onabort = () => reject(
                falha || tx.error ||
                new Error("Operacao local cancelada.")
            );

            const consulta = registros.get(chave);

            const executarGravacao = () => {
                try {
                    const anterior = consulta.result?.data;

                    if (operacao === "INSERT" && anterior) {
                        throw new Error("Registro ja existente.");
                    }

                    if (operacao !== "INSERT" && !anterior) {
                        throw new Error("Registro nao encontrado.");
                    }

                    const registro = operacao === "DELETE"
                        ? null
                        : {
                            ...anterior,
                            ...dados,
                            id: registroId,
                            user_id: userId
                        };

                    const item = {
                        id: gerarUUID(),
                        userId,
                        table: tabela,
                        operation: operacao,
                        recordId: registroId,
                        data: operacao === "DELETE"
                            ? dados
                            : {
                                ...dados,
                                id: registroId,
                                user_id: userId
                            },
                        previousData: anterior || null,
                        dependencies: dependencias,
                        status: "pending",
                        attempts: 0,
                        createdAt: agora,
                        lastError: null
                    };

                    if (operacao === "DELETE") {
                        registros.delete(chave);
                    } else {
                        registros.put({
                            key: chave,
                            userId,
                            table: tabela,
                            recordId: registroId,
                            data: registro,
                            updatedAt: agora
                        });
                    }

                    const sequencia = tx
                        .objectStore("sequencias")
                        .add({
                            userId,
                            operationId: item.id
                        });

                    sequencia.onsuccess = () => {
                        item.sequence = sequencia.result;
                        fila.add(item);
                    };

                    resultado = {
                        registro,
                        operacao: item
                    };
                } catch (erro) {
                    falha = erro;
                    tx.abort();
                }
            };
            consulta.onsuccess = () => {
                const validarVenda = tabela === "vendas";

                const validarCliente =
                    tabela === "clientes" &&
                    operacao === "DELETE";

                const validarComplemento = ["pagamentos", "pagamentos_saldos_iniciais", "despesas", "custos_producao"].includes(tabela);
                if (!validarVenda && !validarCliente && !validarComplemento) {
                    executarGravacao();
                    return;
                }

                const vinculados = registros
                    .index("usuario")
                    .getAll(userId);

                vinculados.onsuccess = () => {
                    try {
                        const todos = vinculados.result;

                        if (validarComplemento) {
                            const anterior = consulta.result?.data;
                            const registro = { ...anterior, ...dados };
                            if (tabela === "custos_producao") {
                                if (operacao === "UPDATE") throw new Error("Cadastre um novo custo para preservar o histórico.");
                                if (operacao === "DELETE") {
                                    if (anterior?.ativo || todos.some(item => item.table === "vendas" && item.data.custo_producao_id === registroId)) {
                                        throw new Error("O custo está ativo ou vinculado a vendas.");
                                    }
                                } else {
                                    const pacoca = Math.round(Number(registro.custo_pacoca) * 10000);
                                    const saquinho = Math.round(Number(registro.custo_saquinho) * 10000);
                                    const unidades = Number(registro.unidades_por_pacote);
                                    const pacote = pacoca * unidades + saquinho;
                                    if (![pacoca, saquinho, unidades, pacote].every(n => Number.isSafeInteger(n) && n > 0) || unidades > 2147483647) {
                                        throw new Error("Informe custos e quantidade válidos.");
                                    }
                                    dados = { custo_pacoca: pacoca / 10000, custo_saquinho: saquinho / 10000,
                                        unidades_por_pacote: unidades, custo_pacote: pacote / 10000, ativo: true, criado_em: agora };
                                    for (const item of todos) {
                                        if (item.table === tabela && item.data.ativo) {
                                            registros.put({ ...item, data: { ...item.data, ativo: false }, updatedAt: agora });
                                        }
                                    }
                                }
                            } else if (operacao !== "DELETE") {
                                const inserir = operacao === "INSERT";
                                if (tabela === "despesas") {
                                    const centavos = Math.round(Number(registro.valor) * 100);
                                    if (!String(registro.descricao ?? "").trim() || !String(registro.categoria ?? "").trim() ||
                                        !Number.isSafeInteger(centavos) || centavos <= 0) throw new Error("Despesa inválida.");
                                    dados = { ...dados, valor: centavos / 100 };
                                    if (inserir) dados.data_despesa = agora;
                                } else {
                                    const saldo = tabela === "pagamentos_saldos_iniciais";
                                    const vinculo = saldo ? "saldo_inicial_id" : "venda_id";
                                    const origem = todos.find(item =>
                                        item.table === (saldo ? "saldos_iniciais" : "vendas") && item.recordId === registro[vinculo]
                                    )?.data;
                                    if (!origem || (anterior && anterior[vinculo] !== registro[vinculo])) throw new Error("Vínculo do pagamento inválido.");
                                    if (inserir && !todos.some(item => item.table === "clientes" && item.recordId === origem.cliente_id && item.data.ativo)) {
                                        throw new Error("Cliente inativo ou indisponível.");
                                    }
                                    const centavos = Math.round(Number(registro.valor_pago) * 100);
                                    const limite = Math.round(Number(saldo ? origem.valor_inicial : origem.valor_total) * 100);
                                    const recebido = todos.filter(item =>
                                        item.table === tabela && item.recordId !== registroId && item.data[vinculo] === origem.id
                                    ).reduce((total, item) => total + Math.round(Number(item.data.valor_pago) * 100), 0);
                                    if (![centavos, limite, recebido, recebido + centavos].every(Number.isSafeInteger) ||
                                        centavos <= 0 || recebido + centavos > limite) throw new Error("Pagamento inválido ou acima do saldo disponível.");
                                    if (!["DINHEIRO", "PIX"].includes(registro.forma_pagamento)) throw new Error("Forma de pagamento inválida.");
                                    dados = { ...dados, valor_pago: centavos / 100 };
                                    if (inserir) {
                                        const data = new Date(agora);
                                        dados.data_pagamento = saldo ? [
                                            data.getFullYear(), String(data.getMonth() + 1).padStart(2, "0"),
                                            String(data.getDate()).padStart(2, "0")
                                        ].join("-") : agora;
                                        if (saldo) dados.criado_em = agora;
                                    }
                                }
                            }
                            executarGravacao();
                            return;
                        }

                        if (validarCliente) {
                            const vendas = todos.filter(item => item.table === "vendas" &&
                                item.data.cliente_id === registroId);
                            const saldos = todos.filter(item => item.table === "saldos_iniciais" &&
                                item.data.cliente_id === registroId);
                            const idsVendas = new Set(vendas.map(item => item.recordId));
                            const idsSaldos = new Set(saldos.map(item => item.recordId));
                            const pagamentos = todos.filter(item => item.table === "pagamentos" &&
                                idsVendas.has(item.data.venda_id));
                            const pagamentosSaldos = todos.filter(item =>
                                item.table === "pagamentos_saldos_iniciais" &&
                                idsSaldos.has(item.data.saldo_inicial_id)
                            );
                            const vinculados = [...vendas, ...saldos, ...pagamentos, ...pagamentosSaldos];

                            if (!vinculados.length) {
                                dados = null;
                                executarGravacao();
                                return;
                            }
                            if (dados?.confirmar_cascata !== true) {
                                throw new Error("Cliente possui registros financeiros vinculados.");
                            }

                            const consultaFila = fila.index("usuario").getAll(userId);
                            consultaFila.onsuccess = () => {
                                try {
                                    if (consultaFila.result.some(item => item.status !== "confirmed")) {
                                        throw new Error("Sincronize as alterações pendentes antes de excluir um cliente com vínculos.");
                                    }

                                    dados = {
                                        vinculos_cascata: {
                                            vendas: vendas.map(item => item.data),
                                            saldos_iniciais: saldos.map(item => item.data),
                                            pagamentos: pagamentos.map(item => item.data),
                                            pagamentos_saldos_iniciais: pagamentosSaldos.map(item => item.data)
                                        }
                                    };

                                    for (const item of vinculados) registros.delete(item.key);
                                    executarGravacao();
                                } catch (erro) {
                                    falha = erro;
                                    tx.abort();
                                }
                            };
                            return;
                        }

                        const anterior = consulta.result?.data;

                        if (operacao === "INSERT" && anterior) {
                            throw new Error("Venda ja existente.");
                        }

                        if (operacao !== "INSERT" && !anterior) {
                            throw new Error("Venda nao encontrada.");
                        }

                        const pagamentos = todos
                            .filter(item =>
                                item.table === "pagamentos" &&
                                item.data?.venda_id === registroId
                            )
                            .map(item => item.data);

                        if (operacao === "DELETE") {
                            if (pagamentos.length > 0) {
                                throw new Error(
                                    "Venda possui pagamentos vinculados."
                                );
                            }

                            executarGravacao();
                            return;
                        }

                        const venda = {
                            ...anterior,
                            ...dados
                        };

                        const quantidade =
                            Number(venda.quantidade_pacotes);

                        const valor =
                            Number(venda.valor_total);

                        const desconto =
                            Number(venda.valor_desconto ?? 0);

                        if (
                            !Number.isSafeInteger(quantidade) ||
                            quantidade <= 0 ||
                            quantidade > 2147483647
                        ) {
                            throw new Error(
                                "Quantidade de pacotes invalida."
                            );
                        }

                        if (!Number.isFinite(valor) || valor <= 0) {
                            throw new Error(
                                "Valor liquido invalido."
                            );
                        }

                        if (
                            !Number.isFinite(desconto) ||
                            desconto < 0
                        ) {
                            throw new Error("Desconto invalido.");
                        }

                        const cliente = todos.find(item =>
                            item.table === "clientes" &&
                            item.recordId === venda.cliente_id
                        )?.data;

                        if (!cliente) {
                            throw new Error("Cliente nao encontrado.");
                        }

                        let custoId;
                        let unidades;
                        let custoUnitario;

                        if (operacao === "INSERT") {
                            if (!cliente.ativo) {
                                throw new Error("Cliente inativo.");
                            }

                            const ativos = todos
                                .filter(item =>
                                    item.table === "custos_producao" &&
                                    item.data?.ativo === true
                                )
                                .map(item => item.data);

                            if (ativos.length !== 1) {
                                throw new Error(
                                    "Necessario exatamente um custo ativo."
                                );
                            }

                            const custo = ativos[0];

                            if (
                                venda.custo_producao_id &&
                                venda.custo_producao_id !== custo.id
                            ) {
                                throw new Error(
                                    "Custo ativo alterado. Atualize a tela."
                                );
                            }

                            custoId = custo.id;
                            unidades = Number(
                                custo.unidades_por_pacote
                            );

                            custoUnitario = Number(
                                custo.custo_pacote
                            );

                        } else {
                            if (venda.cliente_id !== anterior.cliente_id) {
                                if (pagamentos.length > 0) {
                                    throw new Error(
                                        "Venda possui pagamentos vinculados."
                                    );
                                }

                                if (!cliente.ativo) {
                                    throw new Error("Cliente inativo.");
                                }
                            }

                            custoId = anterior.custo_producao_id;

                            unidades = Number(
                                anterior.unidades_por_pacote
                            );

                            custoUnitario = Number(
                                anterior.custo_unitario
                            );
                        }

                        if (
                            !custoId ||
                            !Number.isSafeInteger(unidades) ||
                            unidades <= 0 ||
                            !Number.isFinite(custoUnitario) ||
                            custoUnitario < 0
                        ) {
                            throw new Error(
                                "Configuracao de custo invalida."
                            );
                        }

                        const quantidadePacocas =
                            quantidade * unidades;

                        if (
                            !Number.isSafeInteger(quantidadePacocas) ||
                            quantidadePacocas > 2147483647
                        ) {
                            throw new Error(
                                "Quantidade de pacocas excede o limite."
                            );
                        }

                        const totalRecebidoCentavos =
                            pagamentos.reduce(
                                (total, pagamento) =>
                                    total + Math.round(
                                        Number(pagamento.valor_pago) * 100
                                    ),
                                0
                            );

                        const valorCentavos =
                            Math.round(valor * 100);

                        const descontoCentavos =
                            Math.round(desconto * 100);

                        if (
                            !Number.isSafeInteger(valorCentavos) ||
                            !Number.isSafeInteger(descontoCentavos) ||
                            valorCentavos <= 0
                        ) {
                            throw new Error(
                                "Valor monetario invalido."
                            );
                        }

                        if (
                            valorCentavos < totalRecebidoCentavos
                        ) {
                            throw new Error(
                                "Valor inferior ao total recebido."
                            );
                        }

                        const custoTotal = Number(
                            (custoUnitario * quantidade).toFixed(4)
                        );

                        const dataVenda = operacao === "INSERT"
                            ? venda.data_venda || agora
                            : anterior.data_venda;

                        if (!Number.isFinite(Date.parse(dataVenda))) {
                            throw new Error("Data da venda invalida.");
                        }

                        dados = {
                            cliente_id: venda.cliente_id,
                            custo_producao_id: custoId,
                            quantidade_pacotes: quantidade,
                            unidades_por_pacote: unidades,
                            quantidade_pacocas: quantidadePacocas,
                            custo_unitario: custoUnitario,
                            custo_total: custoTotal,
                            valor_total: valorCentavos / 100,
                            valor_desconto: descontoCentavos / 100,
                            data_venda: dataVenda
                        };

                        executarGravacao();

                    } catch (erro) {
                        falha = erro;
                        tx.abort();
                    }
                };
            };

        });
    }

    async function reconciliarConfirmacao(userId, operacaoId, confirmacao) {
        userId = validarUsuario(userId);

        if (!confirmacao?.sucesso ||
            confirmacao.operacao_id !== operacaoId) {
            throw new Error("Confirmacao invalida.");
        }

        const banco = await abrirBanco();

        return new Promise((resolve, reject) => {
            const tx = banco.transaction(
                ["registros", "fila"],
                "readwrite"
            );

            const registros = tx.objectStore("registros");
            const fila = tx.objectStore("fila");

            let resultado;
            let falha;

            tx.oncomplete = () => resolve(resultado);

            tx.onabort = () => reject(
                falha || tx.error ||
                new Error("Reconciliacao cancelada.")
            );

            const consulta = fila.index("usuario").getAll(userId);

            consulta.onsuccess = () => {
                try {
                    const itens = consulta.result;

                    const item = itens.find(
                        i => i.id === operacaoId
                    );

                    if (!item) {
                        throw new Error("Operacao nao encontrada.");
                    }

                    if (
                        confirmacao.tabela !== item.table ||
                        confirmacao.operacao !== item.operation ||
                        confirmacao.registro?.id !== item.recordId
                    ) {
                        throw new Error("Confirmacao divergente.");
                    }

                    if (
                        item.operation !== "DELETE" &&
                        confirmacao.registro.user_id !== userId
                    ) {
                        throw new Error("Usuario divergente.");
                    }

                    if (item.status === "confirmed") {
                        resultado = {
                            sucesso: true,
                            jaConfirmado: true
                        };
                        return;
                    }

                    if (item.status !== "pending") {
                        throw new Error("Estado da operacao invalido.");
                    }

                    if (!Number.isSafeInteger(item.sequence)) {
                        throw new Error("Sequencia invalida.");
                    }

                    const relacionadas = itens
                        .filter(i =>
                            i.table === item.table &&
                            i.recordId === item.recordId &&
                            i.id !== item.id &&
                            i.status !== "confirmed"
                        );

                    if (relacionadas.some(i =>
                        !Number.isSafeInteger(i.sequence) ||
                        i.sequence <= item.sequence
                    )) {
                        throw new Error("Ordem de reconciliacao invalida.");
                    }

                    const posteriores = relacionadas.sort(
                        (a, b) => a.sequence - b.sequence
                    );

                    let estado = item.operation === "DELETE"
                        ? null
                        : { ...confirmacao.registro };

                    for (const posterior of posteriores) {
                        if (
                            posterior.status !== "pending" ||
                            posterior.attempts > 0 ||
                            posterior.requestStartedAt
                        ) {
                            throw new Error(
                                "Operacao posterior exige revisao."
                            );
                        }

                        posterior.previousData = estado
                            ? { ...estado }
                            : null;

                        if (posterior.operation === "DELETE") {
                            if (!estado) {
                                throw new Error("Exclusao sem registro.");
                            }

                            estado = null;

                        } else if (posterior.operation === "UPDATE") {
                            if (!estado) {
                                throw new Error("Edicao sem registro.");
                            }

                            estado = {
                                ...estado,
                                ...posterior.data,
                                id: item.recordId,
                                user_id: userId
                            };

                        } else if (posterior.operation === "INSERT") {
                            if (estado) {
                                throw new Error("Cadastro duplicado.");
                            }

                            estado = {
                                ...posterior.data,
                                id: item.recordId,
                                user_id: userId
                            };

                        } else {
                            throw new Error("Operacao invalida.");
                        }

                        fila.put(posterior);
                    }

                    if (item.table === "custos_producao" && estado?.ativo &&
                        itens.some(outra => outra.table === item.table &&
                            outra.operation === "INSERT" && outra.status !== "confirmed" &&
                            outra.sequence > item.sequence && outra.data?.ativo === true)) {
                        estado.ativo = false;
                    }

                    const chave =
                        `${userId}:${item.table}:${item.recordId}`;

                    if (estado) {
                        registros.put({
                            key: chave,
                            userId,
                            table: item.table,
                            recordId: item.recordId,
                            data: estado,
                            updatedAt: new Date().toISOString()
                        });
                    } else {
                        registros.delete(chave);
                    }

                    fila.put({
                        ...item,
                        status: "confirmed",
                        confirmation: confirmacao,
                        confirmedAt: new Date().toISOString(),
                        lastError: null
                    });

                    resultado = {
                        sucesso: true,
                        registro: estado,
                        operacoesPreservadas: posteriores.length
                    };

                } catch (erro) {
                    falha = erro;
                    tx.abort();
                }
            };
        });
    }

    async function prepararEnvio(userId, operacaoId) {
        userId = validarUsuario(userId);

        const banco = await abrirBanco();

        return new Promise((resolve, reject) => {
            const tx = banco.transaction("fila", "readwrite");
            const fila = tx.objectStore("fila");

            let resultado;
            let falha;

            tx.oncomplete = () => resolve(resultado);

            tx.onabort = () => reject(
                falha || tx.error ||
                new Error("Preparacao de envio cancelada.")
            );

            const consulta = fila.get(operacaoId);

            consulta.onsuccess = () => {
                try {
                    const item = consulta.result;

                    if (!item || item.userId !== userId) {
                        throw new Error("Operacao nao encontrada.");
                    }

                    if (item.status !== "pending") {
                        throw new Error("Operacao nao esta pendente.");
                    }

                    if (!Number.isSafeInteger(item.sequence)) {
                        throw new Error("Sequencia invalida.");
                    }

                    if (!item.requestStartedAt) {
                        item.requestStartedAt =
                            new Date().toISOString();

                        item.requestPayload = {
                            p_operacao_id: item.id,
                            p_tabela: item.table,
                            p_operacao: item.operation,
                            p_registro_id: item.recordId,
                            p_dados: item.data || null,
                            p_dados_anteriores:
                                item.previousData || null
                        };
                    }

                    if (!item.requestPayload) {
                        throw new Error("Requisicao original ausente.");
                    }

                    fila.put(item);

                    resultado = item;

                } catch (erro) {
                    falha = erro;
                    tx.abort();
                }
            };
        });
    }

    async function aplicarSnapshotRemoto(userId, tabela, dados) {
        userId = validarUsuario(userId);
        tabela = validarTabela(tabela);

        if (!Array.isArray(dados)) {
            throw new Error("Snapshot remoto invalido.");
        }

        const idsRemotos = new Set();

        for (const registro of dados) {
            if (
                !registro ||
                typeof registro.id !== "string" ||
                !registro.id ||
                registro.user_id !== userId
            ) {
                throw new Error("Registro remoto invalido.");
            }

            if (idsRemotos.has(registro.id)) {
                throw new Error("Registro remoto duplicado.");
            }

            idsRemotos.add(registro.id);
        }

        const banco = await abrirBanco();

        return new Promise((resolve, reject) => {
            const tx = banco.transaction(
                ["registros", "fila"],
                "readwrite"
            );

            const registros = tx.objectStore("registros");
            const fila = tx.objectStore("fila");

            let resultado;
            let falha;

            tx.oncomplete = () => resolve(resultado);

            tx.onabort = () => reject(
                falha || tx.error ||
                new Error("Snapshot remoto cancelado.")
            );

            const consultaFila =
                fila.index("usuario").getAll(userId);

            consultaFila.onsuccess = () => {
                try {
                    const protegidos = new Set(
                        consultaFila.result
                            .filter(item =>
                                item.table === tabela &&
                                item.status !== "confirmed"
                            )
                            .map(item => item.recordId)
                    );

                    const consultaLocal = registros
                        .index("usuario_tabela")
                        .getAll([userId, tabela]);

                    consultaLocal.onsuccess = () => {
                        try {
                            let atualizados = 0;
                            let removidos = 0;
                            let preservados = 0;

                            const agora =
                                new Date().toISOString();

                            for (const remoto of dados) {
                                if (protegidos.has(remoto.id)) {
                                    preservados++;
                                    continue;
                                }

                                registros.put({
                                    key:
                                        `${userId}:${tabela}:${remoto.id}`,
                                    userId,
                                    table: tabela,
                                    recordId: remoto.id,
                                    data: remoto,
                                    updatedAt: agora
                                });

                                atualizados++;
                            }

                            for (const local of consultaLocal.result) {
                                if (
                                    !idsRemotos.has(local.recordId) &&
                                    !protegidos.has(local.recordId)
                                ) {
                                    registros.delete(local.key);
                                    removidos++;
                                }
                            }

                            resultado = {
                                sucesso: true,
                                tabela,
                                atualizados,
                                removidos,
                                preservados
                            };

                        } catch (erro) {
                            falha = erro;
                            tx.abort();
                        }
                    };

                } catch (erro) {
                    falha = erro;
                    tx.abort();
                }
            };
        });
    }

    async function aplicarSnapshotCompleto(userId, snapshot, conflitoId = null) {
        userId = validarUsuario(userId);

        const tabelas = [
            "clientes",
            "custos_producao",
            "saldos_iniciais",
            "vendas",
            "despesas",
            "pagamentos",
            "pagamentos_saldos_iniciais",
            "historico_alteracoes"
        ];

        if (
            !snapshot ||
            snapshot.versao !== 1 ||
            snapshot.completo !== true ||
            snapshot.user_id !== userId ||
            !snapshot.tabelas ||
            !Number.isFinite(Date.parse(snapshot.gerado_em))
        ) {
            throw new Error("Snapshot completo invalido.");
        }

        const mapas = new Map();

        for (const tabela of tabelas) {
            const dados = snapshot.tabelas[tabela];

            if (!Array.isArray(dados)) {
                throw new Error("Tabela ausente: " + tabela);
            }

            const mapa = new Map();

            for (const registro of dados) {
                if (
                    !registro ||
                    typeof registro.id !== "string" ||
                    !registro.id ||
                    registro.user_id !== userId ||
                    mapa.has(registro.id)
                ) {
                    throw new Error(
                        "Registro invalido em " + tabela
                    );
                }

                mapa.set(registro.id, registro);
            }

            mapas.set(tabela, mapa);
        }

        const banco = await abrirBanco();

        return new Promise((resolve, reject) => {
            const tx = banco.transaction(
                ["registros", "fila", "metadados"],
                "readwrite"
            );

            const metadados = tx.objectStore("metadados");
            const chaveSnapshot = `${userId}:ultimo_snapshot`;

            const registros = tx.objectStore("registros");
            const fila = tx.objectStore("fila");

            let resultado;
            let falha;

            tx.oncomplete = () => resolve(resultado);

            tx.onabort = () => reject(
                falha || tx.error ||
                new Error("Snapshot completo cancelado.")
            );

            const consultaMeta = metadados.get(chaveSnapshot);

            consultaMeta.onsuccess = () => {
                try {
                    const anterior = consultaMeta.result;

                    if (
                        anterior &&
                        Date.parse(snapshot.gerado_em) <=
                            Date.parse(anterior.geradoEm)
                    ) {
                        resultado = {
                            sucesso: true,
                            ignorado: true,
                            motivo: "Snapshot antigo ou repetido."
                        };
                        return;
                    }

                    const consultaFila =
                        fila.index("usuario").getAll(userId);

            consultaFila.onsuccess = () => {
                try {
                    const operacoesNaoConfirmadas =
                        consultaFila.result.filter(
                            item => item.status !== "confirmed"
                        );

                    if (conflitoId !== null) {
                        const [conflito] = operacoesNaoConfirmadas;
                        if (operacoesNaoConfirmadas.length !== 1 ||
                            conflito?.id !== conflitoId || conflito.status !== "conflict") {
                            throw new Error("A fila mudou ou existem outras operações. Os dados locais foram preservados.");
                        }
                        fila.delete(conflitoId);
                    } else if (operacoesNaoConfirmadas.length > 0) {
                        resultado = {
                            sucesso: true,
                            ignorado: true,
                            motivo: "Operacoes locais aguardando confirmacao.",
                            pendentes: operacoesNaoConfirmadas.length
                        };
                        return;
                    }

                    const consultaLocal =
                        registros.index("usuario").getAll(userId);

                    consultaLocal.onsuccess = () => {
                        try {
                            let atualizados = 0;
                            let removidos = 0;

                            const agora =
                                new Date().toISOString();

                            for (const tabela of tabelas) {
                                const mapa = mapas.get(tabela);

                                for (const remoto of mapa.values()) {
                                    const chave =
                                        `${userId}:${tabela}:${remoto.id}`;

                                    registros.put({
                                        key: chave,
                                        userId,
                                        table: tabela,
                                        recordId: remoto.id,
                                        data: remoto,
                                        updatedAt: agora
                                    });

                                    atualizados++;
                                }
                            }

                            for (const local of consultaLocal.result) {
                                if (!mapas.has(local.table)) {
                                    continue;
                                }

                                if (
                                    !mapas.get(local.table).has(local.recordId)
                                ) {
                                    registros.delete(local.key);
                                    removidos++;
                                }
                            }

                            metadados.put({
                                key: chaveSnapshot,
                                userId,
                                geradoEm: snapshot.gerado_em,
                                aplicadoEm: agora
                            });

                            resultado = {
                                sucesso: true,
                                tabelas: tabelas.length,
                                atualizados,
                                removidos,
                                preservados: 0,
                                geradoEm: snapshot.gerado_em
                            };

                        } catch (erro) {
                            falha = erro;
                            tx.abort();
                        }
                    };

                } catch (erro) {
                    falha = erro;
                    tx.abort();
                }
            };

                } catch (erro) {
                    falha = erro;
                    tx.abort();
                }
            };
        });
    }

    async function lerDadosLocais(userId, tabelas) {
    validarUsuario(userId);

    if (!Array.isArray(tabelas) || !tabelas.length) {
        throw new Error("Informe as tabelas para leitura.");
    }

    tabelas.forEach(tabela => validarTabela(tabela));

    const db = await abrirBanco();

    return new Promise((resolve, reject) => {

        const tx = db.transaction(
            ["registros", "metadados"],
            "readonly"
        );

        const registros = tx.objectStore("registros");
        const metadados = tx.objectStore("metadados");

        const resultado = {
            inicializado: false,
            ultimoSnapshot: null,
            tabelas: {}
        };

        const meta = metadados.get(
            `${userId}:ultimo_snapshot`
        );

        meta.onsuccess = () => {
            if (meta.result) {
                resultado.inicializado = true;
                resultado.ultimoSnapshot =
                    meta.result.geradoEm;
            }
        };

        for (const tabela of tabelas) {
            resultado.tabelas[tabela] = [];
        }

        const consulta = registros
            .index("usuario")
            .getAll(userId);

        consulta.onsuccess = () => {
            for (const registro of consulta.result || []) {
                if (
                    registro.userId === userId &&
                    tabelas.includes(registro.table)
                ) {
                    resultado.tabelas[registro.table]
                        .push(registro.data);
                }
            }
        };

        tx.oncomplete = () => resolve(resultado);

        tx.onerror = () => reject(
            tx.error || new Error("Falha na leitura local.")
        );

        tx.onabort = () => reject(
            tx.error || new Error("Leitura local interrompida.")
        );
    });
}

globalThis.PacocaOfflineDB = Object.freeze({
    lerDadosLocais,
        aplicarSnapshotCompleto,
        aplicarSnapshotRemoto,
        prepararEnvio,
        reconciliarConfirmacao,
        gravarOperacaoLocal,
        abrirBanco,
        gerarUUID,
        salvarRegistro,
        buscarRegistro,
        listarRegistros,
        excluirRegistro,
        adicionarNaFila,
        listarFila,
        atualizarItemFila,
        removerItemFila
    });
})();










