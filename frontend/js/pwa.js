(() => {
  "use strict";
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js", { scope: "./" })
        .catch(error => console.error("Falha ao registrar o Service Worker:", error));
    });
  }
  let instalacaoPendente = null;
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    instalacaoPendente = event;
    window.dispatchEvent(new Event("pacoca-pwa-instalavel"));
  });
  window.pacocaInstalarPWA = async () => {
    if (!instalacaoPendente) return false;
    instalacaoPendente.prompt();
    const escolha = await instalacaoPendente.userChoice;
    instalacaoPendente = null;
    return escolha?.outcome === "accepted";
  };
})();
