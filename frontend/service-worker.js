const CACHE_NAME = "pacoca-manager-shell-v22-whatsapp-v2";
const CACHE_PREFIX = "pacoca-manager-shell-";

const APP_SHELL = [
    "./backup.html",
    "./clientes.html",
    "./custos.html",
    "./despesas.html",
    "./historico.html",
    "./index.html",
    "./login.html",
    "./manifest.webmanifest",
    "./notificacoes.html",
    "./offline.html",
    "./pagamentos.html",
    "./relatorios.html",
    "./vendas.html",

    "./css/identidade-visual.css",

    "./images/favicon.png",
    "./images/icon-192.png",
    "./images/icon-512.png",
    "./images/mascote-comemorando.png",
    "./images/mascote-feliz.png",
    "./images/mascote-pensativa.png",
    "./images/mascote-triste.png",

    "./js/mascara-moeda.js",
    "./js/offline-db.js",
    "./js/offline-auth.js",
    "./js/offline-sync.js",
    "./js/validar-backup.js",
    "./js/push-config.js",
    "./js/pwa.js",

    "./js/vendor/docx.min.js",
    "./js/vendor/jspdf-autotable.min.js",
    "./js/vendor/jspdf.min.js",
    "./js/vendor/supabase.min.js"
];

const APP_URLS = new Set(
    APP_SHELL.map(
        caminho => new URL(
            caminho,
            self.registration.scope
        ).href
    )
);

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);

        await cache.addAll(
            APP_SHELL.map(
                caminho => new Request(
                    new URL(
                        caminho,
                        self.registration.scope
                    ).href,
                    { cache: "reload" }
                )
            )
        );

        await self.skipWaiting();
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const chaves = await caches.keys();

        await Promise.all(
            chaves
                .filter(chave =>
                    chave.startsWith(CACHE_PREFIX) &&
                    chave !== CACHE_NAME
                )
                .map(chave => caches.delete(chave))
        );

        await self.clients.claim();
    })());
});

self.addEventListener("fetch", event => {
    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) return;

    if (!url.href.startsWith(self.registration.scope)) {
        return;
    }

    const navegacao = request.mode === "navigate";

    url.search = "";
    url.hash = "";

    if (url.href === self.registration.scope) {
        url.href = new URL(
            "./index.html",
            self.registration.scope
        ).href;
    }

    const chave = url.href;

    if (!APP_URLS.has(chave)) {
        if (navegacao) {
            event.respondWith((async () => {
                try {
                    return await fetch(request);
                } catch (_) {
                    const cache = await caches.open(CACHE_NAME);
                    return await cache.match("./offline.html") ||
                        Response.error();
                }
            })());
        }

        return;
    }

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);

        const paginaClientes = new URL("./clientes.html", self.registration.scope).href;

        if (navegacao && chave === paginaClientes) {
            let respostaAtual;
            try {
                respostaAtual = await fetch(request, {
                    cache: "no-cache",
                    signal: AbortSignal.timeout(4000)
                });
            } catch (_) {
                // Sem conexão ou após o limite de espera, use a página em cache.
            }

            if (respostaAtual?.ok) {
                await cache.put(chave, respostaAtual.clone()).catch(() => {});
                return respostaAtual;
            }

            return await cache.match(chave) ||
                respostaAtual ||
                await cache.match("./offline.html") ||
                Response.error();
        }

        const armazenado = await cache.match(chave);

        if (armazenado) {
            return armazenado;
        }

        try {
            const resposta = await fetch(request);

            if (resposta.ok) {
                await cache.put(
                    chave,
                    resposta.clone()
                );
            }

            return resposta;

        } catch (_) {
            if (navegacao) {
                return await cache.match("./offline.html") ||
                    Response.error();
            }

            return Response.error();
        }
    })());
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) { payload = { body: event.data?.text() || "Você tem pendências para conferir." }; }
  event.waitUntil(self.registration.showNotification(payload.title || "Paçoca Manager", {
    body: payload.body || "Há clientes com valores pendentes.",
    icon: "./images/icon-192.png", badge: "./images/icon-192.png",
    tag: payload.tag || "pacoca-pendencias", renotify: false,
    data: { url: payload.url || "./clientes.html" }
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || "clientes.html", self.registration.scope).href;
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) if (client.url.startsWith(self.location.origin) && "focus" in client) return client.navigate(destination).then(c => c.focus());
    return clients.openWindow(destination);
  }));
});

