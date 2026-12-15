
/* =====================================================
   DELTA STUDY
   MISSÃO 16.7.1
   PÁGINA INDEPENDENTE DO CADERNO DE ERROS
   Versão 1.0
   ===================================================== */

(() => {
    "use strict";

    let initialized = false;

    const PAGE_ID = "error-book-page";

    const $ = id =>
        document.getElementById(id);

    function openPage() {

        const page = $(PAGE_ID);

        if (!page) return;

        // Ocultar as demais páginas
        document.querySelectorAll(".page")
            .forEach(item => {
                item.classList.remove("active");
            });

        // Remover seleção dos demais menus
        document.querySelectorAll(".nav-item")
            .forEach(item => {
                item.classList.remove("active");
            });

        // Ativar página independente
        page.classList.add("active");

        // Destacar menu correto
        $("ds-eb-nav")?.classList.add("active");

        // Atualizar título superior
        const title = $("page-title");

        if (title) {
            title.textContent = "Caderno de erros";
        }

        // Fechar menu no celular
        const sidebar = $("sidebar");

        if (sidebar) {
            sidebar.classList.remove("open");
            sidebar.classList.remove("active");
        }

        // Atualizar dados do caderno
        const book = window.DeltaErrorBook;

        if (book) {

            if (typeof book.scanHistory === "function") {
                book.scanHistory();
            }

            if (typeof book.refresh === "function") {
                book.refresh();
            }
        }

        // Retornar ao início da página
        window.scrollTo(0, 0);

        const main = document.querySelector(
            ".main-content"
        );

        if (main) {
            main.scrollTop = 0;
        }
    }

    function init() {

        if (initialized) return;

        const book = window.DeltaErrorBook;

        if (!book) return;

        if (typeof book.init === "function") {
            book.init();
        }

        const panel = $("ds-error-book");
        const questionsPage = $("questions");
        const oldButton = $("ds-eb-nav");

        if (
            !panel ||
            !questionsPage ||
            !oldButton
        ) return;

        // Criar página independente
        let page = $(PAGE_ID);

        if (!page) {

            page = document.createElement("section");

            page.id = PAGE_ID;
            page.className = "page";

            questionsPage.insertAdjacentElement(
                "afterend",
                page
            );
        }

        // Mover painel sem apagar dados
        page.appendChild(panel);

        // Remover o evento antigo que abria Questões
        const newButton = oldButton.cloneNode(true);

        newButton.removeAttribute("data-page");
        newButton.classList.remove("active");

        oldButton.replaceWith(newButton);

        // Vincular nova navegação
        newButton.addEventListener(
            "click",
            event => {

                event.preventDefault();
                event.stopPropagation();

                openPage();
            }
        );

        // Atualizar caderno quando houver alterações
        document.addEventListener(
            "delta:updated",
            () => {

                if (
                    !page.classList.contains("active")
                ) return;

                const focused =
                    document.activeElement?.id || "";

                // Preservar edição de anotações
                if (
                    focused.startsWith("ds-eb-note-") ||
                    focused === "ds-eb-search"
                ) return;

                if (typeof book.refresh === "function") {
                    book.refresh();
                }
            }
        );

        initialized = true;

        console.log(
            "DELTA STUDY — Página independente " +
            "do caderno de erros carregada."
        );
    }

    window.DeltaErrorBookPage = {
        version: "1.0",
        init,
        open: openPage
    };

    document.addEventListener(
        "delta:ready",
        init
    );

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            init
        );

    } else {

        init();
    }

    window.addEventListener("load", init);

})();
