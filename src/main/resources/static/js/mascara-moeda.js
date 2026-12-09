
document.addEventListener("DOMContentLoaded", function () {

    document.querySelectorAll("[data-moeda]").forEach(function (input) {

        const casas = Number(input.dataset.moeda) || 2;

        function formatar(digitos) {
            digitos = digitos.replace(/\D/g, "");

            if (!digitos) digitos = "0";

            digitos = digitos.padStart(casas + 1, "0");

            const inteiro = digitos.slice(0, -casas);
            const decimal = digitos.slice(-casas);

            const inteiroFormatado = Number(inteiro).toLocaleString("pt-BR");

            return inteiroFormatado + "," + decimal;
        }

        input.value = formatar(input.value);

        input.addEventListener("focus", function () {
            this.select();
        });

        input.addEventListener("input", function () {
            const digitos = this.value.replace(/\D/g, "");
            this.value = formatar(digitos);
        });

    });

});

/**
 * Retorna o valor monetário como número.
 * Exemplo: "1,25" retorna 1.25.
 * Exemplo: "0,2248" retorna 0.2248.
 */
window.lerMoeda = function (inputOuId) {

    const input = typeof inputOuId === "string"
        ? document.getElementById(inputOuId)
        : inputOuId;

    if (!input) return 0;

    const casas = Number(input.dataset.moeda) || 2;
    const digitos = input.value.replace(/\D/g, "");

    return Number(digitos || 0) / Math.pow(10, casas);

};
