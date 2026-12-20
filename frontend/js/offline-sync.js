(() => {
    "use strict";

    const TABELAS = [
        "clientes",
        "custos_producao",
        "saldos_iniciais",
        "vendas",
        "despesas",
        "pagamentos",
        "pagamentos_saldos_iniciais"
    ];

    let clienteSupabase = null;
    let usuarioAtual = null;
    let sincronizando = false;
    let iniciado = false;
    let temporizador = null;
    let ultimaSincronizacao = null;
    let erroAtual = null;

    function banco() {
        if (!globalThis.PacocaOfflineDB) {
            throw new Error("Banco offline nao carregado.");
        }

        return globalThis.PacocaOfflineDB;
    }

    function emitirStatus(status, detalhes = {}) {
        globalThis.dispatchEvent(
            new CustomEvent("pacoca-sync-status", {
                detail: {
                    status,
                    usuario: usuarioAtual,
                    ultimaSincronizacao,
                    ...detalhes
                }
            })
        );
    }

    async function verificarUsuario() {
        if (
            !globalThis.PacocaOfflineAuth ||
            !PacocaOfflineAuth.verificarOffline(usuarioAtual)
        ) {
            throw new Error(
                "Autorizacao local encerrada ou invalida."
            );
        }

        if (!clienteSupabase || !usuarioAtual) {
            throw new Error("Sincronizacao nao inicializada.");
        }

        const { data, error } =
            await clienteSupabase.auth.getUser();

        if (error || !data?.user) {
            throw new Error(
                error?.message || "Sessao nao autenticada."
            );
        }

        if (data.user.id !== usuarioAtual) {
            throw new Error(
                "Usuario autenticado diferente do usuario local."
            );
        }

        return data.user.id;
    }

    function classificarErro(erro) {
        const mensagem = String(
            erro?.message || erro || "Erro desconhecido."
        );

        const codigo = String(erro?.code || "");

        if (mensagem.includes("CONFLITO:")) {
            return "conflict";
        }

        if (
            codigo.startsWith("23") ||
            codigo.startsWith("22") ||
            codigo === "P0001" ||
            codigo === "42501"
        ) {
            return "blocked";
        }

        return "pending";
    }

    async function processarOperacao(item, usuario) {
        if (item.userId !== usuario) {
            throw new Error("Operacao de outro usuario.");
        }

        if (!TABELAS.includes(item.table)) {
            throw new Error("Tabela nao permitida.");
        }

        const preparado = await banco().prepararEnvio(
            usuario,
            item.id
        );

        const { data, error } =
            await clienteSupabase.rpc(
                "sincronizar_operacao",
                preparado.requestPayload
            );

        if (error) throw error;

        if (
            !data?.sucesso ||
            data.operacao_id !== item.id
        ) {
            throw new Error(
                "Confirmacao de sincronizacao invalida."
            );
        }

        return data;
    }

    async function executarFila(usuario) {
        const db = banco();
        const fila = await db.listarFila(usuario);

        let enviados = 0;

        for (const item of fila) {
            if (!navigator.onLine) break;

            if (
                item.status === "conflict" ||
                item.status === "blocked"
            ) {
                emitirStatus("blocked", {
                    operacao: item.id,
                    mensagem: item.lastError
                });

                break;
            }

            if (item.status === "confirmed") {
                continue;
            }

            if (item.status !== "pending") {
                break;
            }

            const dependencias = item.dependencies || [];

            const dependenciasPendentes =
                fila.some(outra =>
                    dependencias.includes(outra.id) &&
                    outra.id !== item.id &&
                    outra.status !== "confirmed"
                );

            if (dependenciasPendentes) break;

            try {
                await verificarUsuario();

                const confirmacao =
                    await processarOperacao(item, usuario);

                await db.reconciliarConfirmacao(
                    usuario,
                    item.id,
                    confirmacao
                );

                enviados++;

                // Recarrega a fila apos reconciliar.
                return enviados;

            } catch (erro) {
                const status = classificarErro(erro);

                await db.atualizarItemFila(item.id, {
                    status,
                    attempts: (item.attempts || 0) + 1,
                    lastError: String(
                        erro?.message || erro
                    ),
                    lastAttemptAt: new Date().toISOString()
                });

                emitirStatus(status, {
                    operacao: item.id,
                    mensagem: String(
                        erro?.message || erro
                    )
                });

                break;
            }
        }

        return enviados;
    }

    async function baixarSnapshot(usuario, conflitoId = null) {
        await verificarUsuario();

        const { data, error } = await clienteSupabase.rpc(
            "baixar_snapshot_offline"
        );

        if (error) throw error;

        if (!data || data.user_id !== usuario) {
            throw new Error("Snapshot de usuario divergente.");
        }

        await verificarUsuario();

        return banco().aplicarSnapshotCompleto(usuario, data, conflitoId);
    }

    async function aceitarVersaoServidor(conflitoId) {
        if (!iniciado || !navigator.onLine || !navigator.locks?.request) {
            throw new Error("Conecte-se para carregar a versão do servidor.");
        }

        const usuario = usuarioAtual;
        return navigator.locks.request("pacoca-sync-" + usuario, { ifAvailable: true }, async lock => {
            if (!lock) throw new Error("Aguarde a sincronização atual terminar.");
            const fila = (await banco().listarFila(usuario)).filter(item => item.status !== "confirmed");
            if (fila.length !== 1 || fila[0].id !== conflitoId || fila[0].status !== "conflict") {
                throw new Error("A fila mudou ou existem outras operações. Nenhuma alteração foi descartada.");
            }
            const resultado = await baixarSnapshot(usuario, conflitoId);
            if (!resultado?.sucesso || resultado.ignorado) {
                throw new Error("A versão do servidor não pôde ser aplicada. Tente novamente.");
            }
            return resultado;
        });
    }

    async function transacaoRestauracao(usuario, modo, executar) {
        const db = await banco().abrirBanco();
        const chave = `${usuario}:restauracao-backup`;
        return new Promise((resolve, reject) => {
            const tx = db.transaction("metadados", modo);
            const store = tx.objectStore("metadados");
            const leitura = store.get(chave);
            let resultado;
            let falha;
            tx.oncomplete = () => resolve(resultado);
            tx.onabort = () => reject(falha || tx.error || new Error("Não foi possível gravar a restauração local."));
            leitura.onsuccess = () => {
                try {
                    resultado = executar(leitura.result, store, chave);
                } catch (erro) {
                    falha = erro;
                    tx.abort();
                }
            };
        });
    }

    function consultarRestauracao(usuario) {
        return transacaoRestauracao(usuario, "readonly", atual => atual || null);
    }

    async function agendarRestauracao(backup) {
        const usuario = usuarioAtual;
        if (!iniciado || !PacocaOfflineAuth.verificarOffline(usuario) || backup?.usuario_id !== usuario) {
            throw new Error("A autorização local ou a conta do arquivo é inválida.");
        }
        await transacaoRestauracao(usuario, "readwrite", (atual, store, key) => {
            if (atual?.status === "pending") throw new Error("Já existe um backup aguardando envio.");
            store.put({ key, userId: usuario, status: "pending", backup });
        });
        emitirStatus("restore-pending");
        void sincronizar();
    }

    async function enviarRestauracao(usuario) {
        const pedido = await consultarRestauracao(usuario);
        if (pedido?.status !== "pending") return;
        await verificarUsuario();
        const { data, error } = await clienteSupabase.rpc("restaurar_backup_aditivo", {
            p_backup: pedido.backup
        });
        if (error && classificarErro(error) === "pending") throw error;
        if (!error && (!Number.isInteger(data?.inseridos) || !Number.isInteger(data?.existentes_preservados))) {
            throw new Error("O servidor não confirmou a restauração.");
        }
        await transacaoRestauracao(usuario, "readwrite", (atual, store) => {
            if (atual?.status !== "pending") throw new Error("O pedido de restauração mudou.");
            const { backup, ...recibo } = atual;
            store.put(error
                ? { ...recibo, status: "blocked", mensagem: error.message }
                : { ...recibo, status: "confirmed", resultado: data });
        });
        emitirStatus(error ? "restore-blocked" : "restore-confirmed");
    }

    async function sincronizar() {
        if (!iniciado || sincronizando) return false;

        if (
            !globalThis.PacocaOfflineAuth ||
            !PacocaOfflineAuth.verificarOffline(usuarioAtual)
        ) {
            emitirStatus("auth-required");
            return false;
        }


        if (!navigator.onLine) {
            emitirStatus("offline");
            return false;
        }

        sincronizando = true;
        erroAtual = null;

        try {
            if (!navigator.locks?.request) {
                throw new Error(
                    "Navegador sem Web Locks: sincronizacao pausada por seguranca."
                );
            }

            const usuario = usuarioAtual;

            return await navigator.locks.request(
                "pacoca-sync-" + usuario,
                { ifAvailable: true },
                async lock => {
                    if (!lock) return false;

                    emitirStatus("syncing");
                    await verificarUsuario();

                    let enviados = 0;

                    while (navigator.onLine) {
                        const quantidade =
                            await executarFila(usuario);

                        enviados += quantidade;

                        if (quantidade === 0) break;
                    }

                    if (!navigator.onLine) {
                        emitirStatus("offline", { enviados });
                        return false;
                    }

                    let fila = await banco().listarFila(usuario);

                    let pendentes = fila.filter(
                        i => i.status !== "confirmed"
                    );

                    let snapshot = null;

                    if (!pendentes.length) {
                        await enviarRestauracao(usuario);
                        snapshot = await baixarSnapshot(usuario);
                    }

                    fila = await banco().listarFila(usuario);

                    pendentes = fila.filter(
                        i => i.status !== "confirmed"
                    );

                    const conflitos = fila.filter(
                        i => i.status === "conflict"
                    ).length;

                    const bloqueados = fila.filter(
                        i => i.status === "blocked"
                    ).length;

                    const detalhes = {
                        enviados,
                        pendentes: pendentes.length,
                        confirmados: fila.length - pendentes.length,
                        conflitos,
                        bloqueados,
                        snapshot
                    };

                    if (pendentes.length) {
                        erroAtual = pendentes[0].lastError || null;

                        emitirStatus(
                            conflitos ? "conflict" :
                            bloqueados ? "blocked" : "pending",
                            {
                                ...detalhes,
                                mensagem: erroAtual
                            }
                        );

                        return false;
                    }

                    if (!snapshot) {
                        emitirStatus("pending", detalhes);
                        return false;
                    }

                    if (snapshot?.ignorado === true && snapshot.pendentes > 0) {
                        emitirStatus("pending", {
                            ...detalhes,
                            mensagem: snapshot.motivo
                        });

                        return false;
                    }

                    ultimaSincronizacao =
                        new Date().toISOString();

                    emitirStatus("synced", detalhes);

                    return true;
                }
            );

        } catch (erro) {
            erroAtual = String(erro?.message || erro);

            emitirStatus("error", {
                mensagem: erroAtual
            });

            return false;

        } finally {
            sincronizando = false;
        }
    }

    function aoConectar() {
        sincronizar();
    }

    function aoDesconectar() {
        emitirStatus("offline");
    }

    function aoVisualizar() {
        if (document.visibilityState === "visible") {
            sincronizar();
        }
    }

    function parar() {
        if (sincronizando) {
            throw new Error(
                "Aguarde a sincronizacao atual terminar."
            );
        }

        clearInterval(temporizador);
        temporizador = null;

        globalThis.removeEventListener(
            "online", aoConectar
        );

        globalThis.removeEventListener(
            "offline", aoDesconectar
        );

        globalThis.removeEventListener(
            "focus", aoConectar
        );

        document.removeEventListener(
            "visibilitychange", aoVisualizar
        );

        iniciado = false;
        clienteSupabase = null;
        usuarioAtual = null;
    }

    async function iniciar(supabase, userId) {
        if (!supabase || !userId) {
            throw new Error(
                "Cliente Supabase ou usuario invalido."
            );
        }

        if (iniciado) parar();

        clienteSupabase = supabase;
        usuarioAtual = userId;

        await banco().abrirBanco();

        iniciado = true;

        globalThis.addEventListener(
            "online", aoConectar
        );

        globalThis.addEventListener(
            "offline", aoDesconectar
        );

        globalThis.addEventListener(
            "focus", aoConectar
        );

        document.addEventListener(
            "visibilitychange", aoVisualizar
        );

        temporizador = setInterval(
            sincronizar, 15000
        );

        if (navigator.onLine) {
            sincronizar();
        } else {
            emitirStatus("offline");
        }
    }

    async function obterStatus() {
        const fila = usuarioAtual
            ? await banco().listarFila(usuarioAtual)
            : [];

        return {
            iniciado,
            online: navigator.onLine,
            sincronizando,
            ultimaSincronizacao,
            erro: erroAtual,
            pendentes: fila.filter(
                i => i.status === "pending"
            ).length,
            confirmados: fila.filter(
                i => i.status === "confirmed"
            ).length,
            conflitos: fila.filter(
                i => i.status === "conflict"
            ).length,
            bloqueados: fila.filter(
                i => i.status === "blocked"
            ).length
        };
    }

    globalThis.PacocaOfflineSync = Object.freeze({
        iniciar,
        parar,
        sincronizar,
        obterStatus,
        aceitarVersaoServidor,
        agendarRestauracao,
        consultarRestauracao
    });
})();




