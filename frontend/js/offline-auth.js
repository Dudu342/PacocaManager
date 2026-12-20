(() => {
    "use strict";

    const CHAVE = "pacoca-autorizacao-offline-v1";
    const CHAVE_LOGOUT = "pacoca-logout-local-v1";
    const VALIDADE = 7 * 24 * 60 * 60 * 1000;

    function logoutLocal() {
        return localStorage.getItem(CHAVE_LOGOUT) === "1";
    }

    function revogar() {
        localStorage.setItem(CHAVE_LOGOUT, "1");
        localStorage.removeItem(CHAVE);
    }

    function obterAutorizacao() {
        try {
            if (logoutLocal()) return null;

            const dados = JSON.parse(
                localStorage.getItem(CHAVE) || "null"
            );

            if (!dados || !dados.userId) return null;

            if (!Number.isFinite(dados.validadoEm)) {
                return null;
            }

            const idade = Date.now() - dados.validadoEm;

            if (idade < 0 || idade > VALIDADE) {
                return null;
            }

            return dados;

        } catch (_) {
            return null;
        }
    }

    function falhaDeConexao(erro) {
        return (
            erro?.name === "AuthRetryableFetchError" ||
            erro?.name === "TypeError" ||
            /failed to fetch|network error|load failed/i.test(
                String(erro?.message || "")
            )
        );
    }

    async function autorizarOnline(
        supabase,
        loginExplicito = false
    ) {
        if (logoutLocal() && !loginExplicito) {
            throw new Error("Realize o login novamente.");
        }

        if (!navigator.onLine) {
            throw new Error("Conexao necessaria.");
        }

        const { data, error } = await supabase.auth.getUser();

        if (error || !data?.user?.id) {
            throw error ||
                new Error("Usuario nao autenticado.");
        }

        if (logoutLocal() && !loginExplicito) {
            throw new Error("Sessao encerrada localmente.");
        }

        const autorizacao = {
            userId: data.user.id,
            validadoEm: Date.now()
        };

        localStorage.setItem(
            CHAVE,
            JSON.stringify(autorizacao)
        );

        if (loginExplicito) {
            localStorage.removeItem(CHAVE_LOGOUT);
        }

        return autorizacao;
    }

    function verificarOffline(userId) {
        const autorizacao = obterAutorizacao();

        return Boolean(
            autorizacao &&
            userId &&
            autorizacao.userId === userId
        );
    }

    async function resolverOffline(supabase) {
        const autorizacao = obterAutorizacao();

        if (!autorizacao) {
            throw new Error(
                "Conecte-se para autenticar sua conta."
            );
        }

        // A sessão persistida identifica a conta mesmo com o token vencido.
        const chaveSessao = supabase?.auth?.storageKey;
        const sessao = chaveSessao ? JSON.parse(localStorage.getItem(chaveSessao) || "null") : null;
        if (!verificarOffline(sessao?.user?.id)) {
            throw new Error("Sessão local indisponível ou divergente.");
        }

        return {
            userId: autorizacao.userId,
            modo: "offline"
        };
    }

    async function resolverAcesso(supabase) {
        if (logoutLocal()) {
            throw new Error("Realize o login novamente.");
        }

        if (!navigator.onLine) {
            return resolverOffline(supabase);
        }

        try {
            const autorizacao =
                await autorizarOnline(supabase);

            return {
                userId: autorizacao.userId,
                modo: "online"
            };

        } catch (erro) {
            if (falhaDeConexao(erro)) {
                return resolverOffline(supabase);
            }

            throw erro;
        }
    }

    async function sair(supabase) {
        revogar();

        if (navigator.onLine) {
            try {
                const { error } =
                    await supabase.auth.signOut({
                        scope: "local"
                    });

                if (error) throw error;

            } catch (erro) {
                console.warn(
                    "[Pacoca Auth] Logout remoto indisponivel:",
                    erro.message
                );
            }
        }

        return true;
    }

    function obterStatus() {
        const autorizacao = obterAutorizacao();

        return {
            autorizado: !!autorizacao,
            logoutLocal: logoutLocal(),
            online: navigator.onLine,
            validadeDias: VALIDADE / 86400000,
            validadoEm: autorizacao
                ? new Date(autorizacao.validadoEm).toISOString()
                : null
        };
    }

    window.addEventListener("storage", evento => {
        if (location.pathname.endsWith("/login.html")) return;
        if (evento.key === CHAVE_LOGOUT && evento.newValue === "1") {
            location.replace("./login.html");
        }
        if (evento.key === CHAVE && evento.oldValue &&
            JSON.parse(evento.oldValue)?.userId !== obterAutorizacao()?.userId) {
            location.replace("./login.html");
        }
    });

    globalThis.PacocaOfflineAuth = Object.freeze({
        autorizarOnline,
        resolverAcesso,
        sair,
        logoutLocal,
        obterAutorizacao,
        verificarOffline,
        revogar,
        obterStatus
    });
})();