/* =====================================================
   DELTA STUDY 1.2
   MISSÃO 17.9.5.4
   BIBLIOTECA E CADASTRO DE MATERIAIS

   - Cadastro manual independente
   - Biblioteca organizada
   - Conteúdos recolhíveis
   - Preservação dos registros existentes
===================================================== */

(function () {

    "use strict";

    const VERSION = "1.2.0";

    let DS;
    let initialized = false;

    const expandedMaterials = new Set();
    let renderSequence = 0;

    const catalog = [
        ["Direito Penal", "Caderno de Direito Penal", "Caderno_Direito_Penal_EAA (1).pdf"],
        ["Criminologia", "Criminologia", "Criminologia_EAA_DELTA_06-11-2026.pdf"],
        ["Direito Administrativo", "Direito Administrativo", "Direito_Administrativo_EAA (1).pdf"],
        ["Direito Ambiental", "Direito Ambiental", "Direito_Ambiental_EAA (1).pdf"],
        ["Direito Civil", "Direito Civil", "Direito_Civil_EAA_ (1).pdf"],
        ["Direito Constitucional", "Direito Constitucional", "Direito_Constitucional_EAA (2).pdf"],
        ["Direito Processual Civil", "Direito Processual Civil", "Direito_Processual_Civil_EAA (1) (3).pdf"],
        ["Direitos Humanos", "Direitos Humanos", "Direitos_Humanos_EAA_DELTA (1).pdf"],
        ["Medicina Legal", "Medicina Legal", "Medicina_Legal_EAA_DELTA.pdf"],
        ["Legislação Penal Especial", "Legislação Penal Especial", "Legislacao_Penal_Especial_EAA (3).pdf"],
        ["Direito Processual Penal", "Direito Processual Penal", "Direito_Processual_Penal_EAA_FINAL.pdf"],
        ["Direito Processual Penal", "Prisão Temporária", "prisao-temporaria-aprofundamento.pdf"],
        ["Direito Processual Penal", "Provas Digitais", "provas-digitais.pdf"],
        ["Jurisprudência", "Revisão TJPE", "revisao-juiz-de-direito-do-estado-de-pernambuco-tjpe- jurisprudência.pdf"],
        ["Jurisprudência", "Revisão PC-PR", "revisao-jurisprudência-do-parana-pc-pr.pdf"],
        ["Jurisprudência", "Revisão PC-MA", "revisao-jurisprudência-pc-ma-1.pdf"],
        ["Legislação Penal Especial", "ECA", "ECA_EAA_DELTA.pdf"],
        ["Legislação Penal Especial", "Execução Penal", "Execucao_Penal_EAA.pdf"],
        ["Legislação Penal Especial", "Lei Henry Borel", "lei-henry-borel.pdf"],
        ["Língua Portuguesa", "Fonologia", "fonologia.pdf"],
        ["Língua Portuguesa", "Morfologia", "morfologia.pdf", 84],
        ["Língua Portuguesa", "Sintaxe", "caderno-de-sintaxe.pdf"],
        ["Língua Portuguesa", "Interpretação de Texto", "interpretacao-de-texto-lingua-portuguesa.pdf", 8]
    ];

    const state = () => DS.getState();

    const $ = id => document.getElementById(id);

    const esc = value =>
        DS.escapeHTML(String(value ?? ""));

    /* =====================================================
       NORMALIZAÇÃO
    ===================================================== */

    function normalize(value) {

        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();

    }

    /* =====================================================
       DISCIPLINAS
    ===================================================== */

    function findSubject(name) {

        const key = normalize(name);

        return state().subjects.find(subject => {

            const current = normalize(subject.name);

            return current === key ||
                (
                    key === "lingua portuguesa" &&
                    current === "portugues"
                );

        });

    }

    function ensureSubject(name) {

        let subject = findSubject(name);

        if (!subject) {

            subject = {
                id: DS.uid(),
                name,
                priority: 2,
                active: name !== "Jurisprudência",
                targetMinutes: null,
                hasLegislation:
                    name !== "Língua Portuguesa" &&
                    name !== "Jurisprudência",
                createdAt: DS.today()
            };

            state().subjects.push(subject);

        }

        if (
            name === "Língua Portuguesa" ||
            name === "Jurisprudência"
        ) {

            subject.hasLegislation = false;

        }

        return subject;

    }

    /* =====================================================
       IMPORTAÇÃO DO CATÁLOGO ORIGINAL
    ===================================================== */

    function importCatalog() {

        let added = 0;

        catalog.forEach(entry => {

            const [
                subjectName,
                title,
                filename,
                pages
            ] = entry;

            const subject = ensureSubject(subjectName);

            const exists = state().materials.some(
                material =>
                    normalize(material.filename) ===
                    normalize(filename)
            );

            if (exists) return;

            state().materials.push({
                id: DS.uid(),
                subjectId: subject.id,
                title,
                filename,
                totalPages: pages || 0,
                active: true,
                createdAt: DS.today()
            });

            added++;

        });

        DS.commit(
            added
                ? `${added} materiais cadastrados.`
                : "Catálogo já cadastrado."
        );

    }

    /* =====================================================
       CONTEÚDOS
    ===================================================== */

    function getContents(materialId) {

        return state().contents.filter(
            content => content.materialId === materialId
        );

    }

    /* =====================================================
       PROGRESSO DO MATERIAL
    ===================================================== */

    function getProgress(material) {

        const contents = getContents(material.id);

        const pages = new Set();

        contents.forEach(content => {

            const start = Number(content.startPage);
            const end = Number(content.endPage);

            if (
                !Number.isInteger(start) ||
                !Number.isInteger(end) ||
                start < 1 ||
                end < start
            ) return;

            const last = content.completed === true
                ? end
                : Math.min(
                    end,
                    start - 1 +
                    Math.max(
                        0,
                        Number(content.pagesRead) || 0
                    )
                );

            for (let page = start; page <= last; page++) {

                pages.add(page);

            }

        });

        const total = Number(material.totalPages) || 0;

        return {
            read: pages.size,
            total,
            percent: total
                ? Math.min(
                    100,
                    Math.round(pages.size / total * 100)
                )
                : 0
        };

    }

    /* =====================================================
       OPÇÕES DE DISCIPLINAS
    ===================================================== */

    function subjectOptions() {

        return state().subjects.map(subject => `

            <option value="${esc(subject.id)}">
                ${esc(subject.name)}
            </option>

        `).join("");

    }

    /* =====================================================
       ESTILO DA BIBLIOTECA
    ===================================================== */

    function installStyles() {

        if ($("delta-materials-style")) return;

        const style = document.createElement("style");

        style.id = "delta-materials-style";

        style.textContent = `

            .delta-material-title { flex: 1; min-width: 0; }
            .delta-material-toggle {
                display: flex; align-items: center; gap: 12px;
                text-align: left; color: inherit; font: inherit;
                background: transparent; border: 0; padding: 4px 0;
                cursor: pointer; max-width: 100%;
            }
            .delta-material-toggle:focus-visible {
                outline: 2px solid #d8b66a; outline-offset: 4px;
            }
            .delta-material-chevron {
                display: inline-block; width: 10px; height: 10px;
                flex-shrink: 0; border-right: 2px solid #d8b66a;
                border-bottom: 2px solid #d8b66a;
                transform: rotate(45deg); margin: 0 4px 4px;
            }
            .delta-material-toggle[aria-expanded="true"] .delta-material-chevron {
                transform: rotate(225deg); margin-bottom: 0;
            }
            .delta-material-details > summary[hidden],
            .delta-material-details:not([open]) { display: none !important; }

            .delta-material-details {
                margin-top: 20px;
                border: 1px solid #344052;
                border-radius: 10px;
                background: #111a26;
                overflow: hidden;
            }

            .delta-material-details > summary {
                padding: 16px;
                cursor: pointer;
                color: #d8b66a;
                font-weight: 600;
                user-select: none;
                list-style: none;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
            }

            .delta-material-details > summary::-webkit-details-marker {
                display: none;
            }

            .delta-material-details > summary::after {
                content: "⌄";
                font-size: 22px;
                color: #d8b66a;
                transition: transform .2s ease;
            }

            .delta-material-details[open] > summary::after {
                transform: rotate(180deg);
            }

            .delta-material-details > summary:hover {
                background: rgba(216,182,106,.07);
            }

            .delta-material-details[open] > summary {
                border-bottom: 1px solid #344052;
            }

            .delta-material-details-body {
                padding: 14px;
            }

            .delta-material-details-body .content-card {
                margin-bottom: 12px;
            }

            .delta-material-details-body .content-card:last-child {
                margin-bottom: 0;
            }

            .delta-material-options {
                margin-top: 24px;
                padding: 15px;
                border: 1px solid #344052;
                border-radius: 10px;
            }

            .delta-material-options > summary {
                cursor: pointer;
                color: #d8b66a;
            }

            .delta-material-empty {
                padding: 18px;
                text-align: center;
                color: #91a4ba;
            }

        `;

        document.head.appendChild(style);

    }

    /* =====================================================
       CADASTRO MANUAL INDEPENDENTE
    ===================================================== */

    function renderManual() {

        const manual = $("material-manager-manual");

        if (!manual) return;

        /*
         * Preserva os campos enquanto o usuário
         * estiver preenchendo o formulário.
         */

        const previous = {
            subject: $("material-subject")?.value || "",
            title: $("material-title")?.value || "",
            filename: $("material-filename")?.value || "",
            pages: $("material-pages")?.value || "",
            optionsOpen:
                $("material-extra-options")?.open || false
        };

        manual.innerHTML = `

            <article class="panel">

                <h2>＋ Cadastro manual de materiais</h2>

                <p>
                    Cadastre novos materiais de estudo
                    e vincule-os às suas disciplinas.
                </p>

                <form id="material-form" class="mt-20">

                    <label for="material-subject">
                        Disciplina
                    </label>

                    <select id="material-subject" required>

                        <option value="">
                            Selecione uma disciplina
                        </option>

                        ${subjectOptions()}

                    </select>

                    <p class="text-muted">
                        Caso a disciplina não esteja na lista,
                        cadastre-a primeiro na aba Disciplinas.
                    </p>

                    <label for="material-title">
                        Título do material
                    </label>

                    <input
                        id="material-title"
                        required
                        placeholder="Ex.: Caderno de Direito Tributário">

                    <label for="material-filename">
                        Nome do arquivo PDF
                    </label>

                    <input
                        id="material-filename"
                        required
                        placeholder="material.pdf">

                    <label for="material-pages">
                        Total de páginas
                    </label>

                    <input
                        id="material-pages"
                        type="number"
                        min="1"
                        max="20000"
                        required>

                    <button
                        type="submit"
                        class="primary-button mt-10">

                        Cadastrar material

                    </button>

                </form>

                <p class="text-muted mt-20">
                    Após cadastrar o material, acesse
                    Materiais de estudo para vincular
                    o PDF privado ou adicionar conteúdos.
                    Você também poderá utilizar a
                    importação inteligente nesta aba.
                </p>

                <details
                    id="material-extra-options"
                    class="delta-material-options">

                    <summary>
                        Opções adicionais de cadastro
                    </summary>

                    <div style="margin-top:15px;">

                        <button
                            id="import-materials"
                            class="secondary-button">

                            Importar catálogo inicial

                        </button>

                    </div>

                </details>

            </article>

        `;

        $("material-subject").value = previous.subject;

        $("material-title").value = previous.title;

        $("material-filename").value = previous.filename;

        $("material-pages").value = previous.pages;

        $("material-extra-options").open =
            previous.optionsOpen;

        $("material-form").addEventListener(
            "submit",
            addMaterial
        );

        $("import-materials").addEventListener(
            "click",
            importCatalog
        );

    }

    /* =====================================================
       BIBLIOTECA DE MATERIAIS
    ===================================================== */

    function renderLibrary() {

        const container = $("materials-list");

        if (!container) return;

        const previousSearch =
            $("material-search")?.value || "";

        container.innerHTML = `

            <div class="panel">

                <h2>Minha biblioteca</h2>

                <p>
                    Consulte seus materiais, acompanhe
                    seu progresso e acesse seus conteúdos.
                </p>

                <label for="material-search">
                    Pesquisar material
                </label>

                <input
                    id="material-search"
                    placeholder="Título ou disciplina">

                <div
                    id="material-cards"
                    class="mt-20">
                </div>

            </div>

        `;

        $("material-search").value = previousSearch;

        $("material-search").addEventListener(
            "input",
            event => {

                renderCards(event.target.value);

            }
        );

        renderCards(previousSearch);

    }

    /* =====================================================
       RENDERIZAÇÃO PRINCIPAL
    ===================================================== */

    function render() {

        installStyles();

        renderManual();

        renderLibrary();

    }

    /* =====================================================
       CADASTRAR MATERIAL
    ===================================================== */

    function addMaterial(event) {

        event.preventDefault();

        const subjectId =
            $("material-subject").value;

        const title =
            $("material-title").value.trim();

        const filename =
            $("material-filename").value.trim();

        const totalPages = Number(
            $("material-pages").value
        );

        if (
            !subjectId ||
            !title ||
            !filename ||
            !Number.isInteger(totalPages) ||
            totalPages < 1 ||
            totalPages > 20000
        ) {

            DS.notify(
                "Preencha todos os campos corretamente.",
                "error"
            );

            return;

        }

        const validSubject = state().subjects.some(
            subject => subject.id === subjectId
        );

        if (!validSubject) {

            DS.notify(
                "Disciplina não encontrada.",
                "error"
            );

            return;

        }

        const exists = state().materials.some(
            item =>
                normalize(item.filename) ===
                normalize(filename)
        );

        if (exists) {

            DS.notify(
                "Material já cadastrado.",
                "error"
            );

            return;

        }

        state().materials.push({

            id: DS.uid(),

            subjectId,

            title,

            filename,

            totalPages,

            active: true,

            createdAt: DS.today()

        });

        const saved = DS.commit(
            "Material cadastrado com sucesso."
        );

        if (saved !== false) {

            $("material-form")?.reset();

        }

    }

    /* =====================================================
       CARDS DA BIBLIOTECA
    ===================================================== */

    function renderCards(search = "") {

        const container = $("material-cards");

        if (!container) return;

        const term = normalize(search);

        const materials = state().materials.filter(
            material => normalize(

                material.title + " " +

                DS.subjectName(material.subjectId)

            ).includes(term)
        );

        if (!materials.length) {

            container.innerHTML = `

                <div class="empty-state">

                    Nenhum material encontrado.

                </div>

            `;

            return;

        }

        const sequence = ++renderSequence;
        container.innerHTML = materials.map((material, index) => {
            const panelId = `delta-material-topics-${sequence}-${index}`;

            const progress = getProgress(material);

            const contents = getContents(material.id);

            const completed = contents.filter(
                content => content.completed === true
            ).length;

            const isOpen = expandedMaterials.has(
                String(material.id)
            );

            return `

                <article class="material-card">

                    <div class="section-header">

                        <h3 class="delta-material-title">
                            <button type="button" class="delta-material-toggle"
                                aria-expanded="${isOpen}"
                                aria-controls="${panelId}"
                                data-material-toggle="${esc(material.id)}">
                                <span>${esc(material.title)}</span>
                                <span class="delta-material-chevron" aria-hidden="true"></span>
                            </button>
                        </h3>

                        <span class="badge">

                            ${material.active === false
                                ? "Suspenso"
                                : "Ativo"}

                        </span>

                    </div>

                    <p class="text-gold">

                        ${esc(
                            DS.subjectName(material.subjectId)
                        )}

                    </p>

                    <p class="text-muted">

                        ${esc(material.filename)}

                    </p>

                    <p>

                        Páginas estudadas:

                        ${progress.read} /

                        ${progress.total || "A conferir"}

                    </p>

                    <div class="progress-track">

                        <div
                            class="progress-fill"
                            style="width:${progress.percent}%">
                        </div>

                    </div>

                    <p class="mt-10">

                        ${progress.percent}% concluído

                    </p>

                    <p>

                        Conteúdos cadastrados:

                        ${contents.length}

                    </p>

                    <p class="text-muted">

                        Conteúdos finalizados:

                        ${completed} de ${contents.length}

                    </p>

                    <div class="card-actions">

                        <button
                            class="secondary-button"
                            data-material-action="pages"
                            data-id="${esc(material.id)}">

                            Editar páginas

                        </button>

                        <button
                            class="primary-button"
                            data-material-action="content"
                            data-id="${esc(material.id)}">

                            Adicionar conteúdo

                        </button>

                        <button
                            class="secondary-button"
                            data-material-action="toggle"
                            data-id="${esc(material.id)}">

                            ${material.active === false
                                ? "Reativar"
                                : "Suspender"}

                        </button>

                    </div>

                    <details
                        id="${panelId}"
                        class="delta-material-details mt-20"
                        data-material-details="${esc(material.id)}"
                        ${isOpen ? "open" : ""}>

                        <summary hidden aria-hidden="true"></summary>

                        <div class="delta-material-details-body">

                            ${contents.length

                                ? contents.map(content => `

                                    <div class="content-card">

                                        <strong>

                                            ${esc(content.title)}

                                        </strong>

                                        <p>

                                            ${esc(
                                                content.subtitle || ""
                                            )}

                                        </p>

                                        <p>

                                            Páginas

                                            ${Number(content.startPage)}

                                            a

                                            ${Number(content.endPage)}

                                        </p>

                                        <span class="badge ${
                                            content.completed
                                                ? "status-completed"
                                                : "status-pending"
                                        }">

                                            ${content.completed
                                                ? "Concluído"
                                                : "Pendente"}

                                        </span>

                                    </div>

                                `).join("")

                                : `

                                    <div class="delta-material-empty">

                                        Nenhum conteúdo cadastrado.

                                        Utilize o cadastro manual
                                        ou a importação inteligente.

                                    </div>

                                `

                            }

                        </div>

                    </details>

                </article>

            `;

        }).join("");

        /* Preserva os botões originais */

        container.querySelectorAll(
            "[data-material-action]"
        ).forEach(button => {

            button.addEventListener("click", () => {

                handleAction(

                    button.dataset.materialAction,

                    button.dataset.id

                );

            });

        });

        /* Controle no título; mantém details e cartões originais. */
        container.querySelectorAll("[data-material-toggle]").forEach(button => {
            const details = $(button.getAttribute("aria-controls"));
            if (!details) return;
            const id = button.dataset.materialToggle;
            function sync() {
                button.setAttribute("aria-expanded", String(details.open));
                if (details.open) expandedMaterials.add(id);
                else expandedMaterials.delete(id);
            }
            button.addEventListener("click", () => {
                details.open = !details.open;
                sync();
            });
            details.addEventListener("toggle", sync);
        });

    }

    /* =====================================================
       AÇÕES DOS MATERIAIS
    ===================================================== */

    function handleAction(action, id) {

        const material = state().materials.find(
            item => item.id === id
        );

        if (!material) return;

        /* Suspender ou reativar */

        if (action === "toggle") {

            material.active = material.active === false;

            DS.commit(
                "Situação do material atualizada."
            );

        }

        /* Editar total de páginas */

        if (action === "pages") {

            const answer = prompt(

                "Informe o total de páginas do PDF:",

                material.totalPages || ""

            );

            if (answer === null) return;

            const pages = Number(answer);

            const highest = Math.max(

                0,

                ...getContents(id).map(

                    content =>
                        Number(content.endPage) || 0

                )

            );

            if (

                !Number.isInteger(pages) ||

                pages < 1 ||

                pages > 20000 ||

                pages < highest

            ) {

                DS.notify(

                    "Quantidade de páginas inválida.",

                    "error"

                );

                return;

            }

            material.totalPages = pages;

            DS.commit(
                "Total de páginas atualizado."
            );

        }

        /* Adicionar conteúdo manualmente */

        if (action === "content") {

            addContent(material);

        }

    }

    /* =====================================================
       CADASTRO MANUAL DE CONTEÚDOS
    ===================================================== */

    function addContent(material) {

        const title = prompt(
            "Título do conteúdo:"
        );

        if (!title || !title.trim()) return;

        const subtitle = prompt(
            "Subtítulo ou assuntos complementares:"
        );

        if (subtitle === null) return;

        const startInput = prompt(
            "Página inicial do PDF:"
        );

        if (startInput === null) return;

        const endInput = prompt(
            "Página final do PDF:"
        );

        if (endInput === null) return;

        const startPage = Number(startInput);

        const endPage = Number(endInput);

        if (

            !Number.isInteger(startPage) ||

            !Number.isInteger(endPage) ||

            startPage < 1 ||

            endPage < startPage ||

            endPage > 20000 ||

            (
                material.totalPages &&
                endPage > material.totalPages
            )

        ) {

            DS.notify(

                "Intervalo de páginas inválido.",

                "error"

            );

            return;

        }

        const exists = getContents(material.id).some(

            item =>

                normalize(item.title) === normalize(title) &&

                item.startPage === startPage &&

                item.endPage === endPage

        );

        if (exists) {

            DS.notify(

                "Conteúdo já cadastrado.",

                "error"

            );

            return;

        }

        const totalPages =
            endPage - startPage + 1;

        const speed = Math.max(

            1,

            Number(state().settings.readingSpeed) || 10

        );

        state().contents.push({

            id: DS.uid(),

            materialId: material.id,

            subjectId: material.subjectId,

            title: title.trim(),

            subtitle: subtitle.trim(),

            startPage,

            endPage,

            totalPages,

            pagesRead: 0,

            estimatedMinutes:
                Math.ceil(totalPages / speed * 60),

            completed: false,

            status: "pending",

            createdAt: DS.today()

        });

        expandedMaterials.add(
            String(material.id)
        );

        DS.commit(
            "Conteúdo cadastrado com sucesso."
        );

    }

    /* =====================================================
       INICIALIZAÇÃO
    ===================================================== */

    function init() {

        if (initialized || !window.DeltaStudy) return;

        DS = window.DeltaStudy;

        if (!DS.getState()) return;

        initialized = true;

        render();

        document.addEventListener(
            "delta:updated",
            () => {

                render();

            }
        );

        document.addEventListener(
            "delta:page",
            event => {

                const page = event.detail?.page;

                if (page === "materials") {

                    renderLibrary();

                }

                if (page === "material-manager") {

                    renderManual();

                }

            }
        );

        console.log(

            "DELTA STUDY — Materials " +

            VERSION +

            " carregado."

        );

    }

    /* =====================================================
       API PÚBLICA
    ===================================================== */

    window.DeltaMaterials = {

        version: VERSION,

        init,

        importCatalog,

        getContents,

        getProgress,

        render,

        renderManual,

        renderLibrary,

        renderCards,

        catalog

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

})();
