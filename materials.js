
/* =====================================================
   DELTA STUDY 1.0
   MISSÃO 08 — BIBLIOTECA DE MATERIAIS
===================================================== */

(function () {
    "use strict";

    let DS;
    let initialized = false;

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

    const esc = value =>
        DS.escapeHTML(String(value ?? ""));

    function normalize(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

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

    function getContents(materialId) {
        return state().contents.filter(
            content => content.materialId === materialId
        );
    }

    function getProgress(material) {
        const contents = getContents(material.id);

        const pages = new Set();

        contents.forEach(content => {
            const start = Number(content.startPage);
            const end = Number(content.endPage);

            if (!start || end < start) return;

            const last = content.completed === true
                ? end
                : Math.min(
                    end,
                    start - 1 +
                    Math.max(0, Number(content.pagesRead) || 0)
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
                ? Math.min(100, Math.round(pages.size / total * 100))
                : 0
        };
    }

    function subjectOptions() {
        return state().subjects.map(subject => `
            <option value="${esc(subject.id)}">
                ${esc(subject.name)}
            </option>
        `).join("");
    }

    function render() {
        const container =
            document.getElementById("materials-list");

        if (!container) return;

        container.innerHTML = `
            <div class="panel">
                <h2>Catálogo de materiais</h2>

                <p>
                    Cadastre seus PDFs e organize os
                    conteúdos por disciplina.
                </p>

                <div class="flex flex-wrap gap-10 mt-20">
                    <button
                        id="import-materials"
                        class="primary-button">
                        Importar catálogo inicial
                    </button>
                </div>

                <form id="material-form" class="mt-20">

                    <label>Disciplina</label>

                    <select id="material-subject" required>
                        <option value="">
                            Selecione
                        </option>
                        ${subjectOptions()}
                    </select>

                    <label>Título do material</label>

                    <input
                        id="material-title"
                        required
                        placeholder="Ex.: Direito Penal">

                    <label>Nome do arquivo PDF</label>

                    <input
                        id="material-filename"
                        required
                        placeholder="material.pdf">

                    <label>Total de páginas</label>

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
            </div>

            <div class="panel">

                <h2>Minha biblioteca</h2>

                <label>Pesquisar material</label>

                <input
                    id="material-search"
                    placeholder="Título ou disciplina">

                <div id="material-cards" class="mt-20"></div>

            </div>
        `;

        document
            .getElementById("import-materials")
            .addEventListener("click", importCatalog);

        document
            .getElementById("material-form")
            .addEventListener("submit", addMaterial);

        document
            .getElementById("material-search")
            .addEventListener("input", event => {
                renderCards(event.target.value);
            });

        renderCards();
    }

    function addMaterial(event) {
        event.preventDefault();

        const subjectId =
            document.getElementById("material-subject").value;

        const title =
            document.getElementById("material-title").value.trim();

        const filename =
            document.getElementById("material-filename").value.trim();

        const totalPages = Number(
            document.getElementById("material-pages").value
        );

        if (
            !subjectId ||
            !title ||
            !filename ||
            !Number.isInteger(totalPages) ||
            totalPages < 1
        ) {
            DS.notify("Preencha todos os campos.", "error");
            return;
        }

        const exists = state().materials.some(
            item =>
                normalize(item.filename) === normalize(filename)
        );

        if (exists) {
            DS.notify("Material já cadastrado.", "error");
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

        DS.commit("Material cadastrado.");
    }

    function renderCards(search = "") {
        const container =
            document.getElementById("material-cards");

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

        container.innerHTML = materials.map(material => {
            const progress = getProgress(material);

            const contents = getContents(material.id);

            return `
                <article class="material-card">

                    <div class="section-header">
                        <h3>${esc(material.title)}</h3>

                        <span class="badge">
                            ${material.active === false
                                ? "Suspenso"
                                : "Ativo"}
                        </span>
                    </div>

                    <p class="text-gold">
                        ${esc(DS.subjectName(material.subjectId))}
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

                    <div class="mt-20">

                        ${contents.map(content => `
                            <div class="content-card">

                                <strong>
                                    ${esc(content.title)}
                                </strong>

                                <p>
                                    ${esc(content.subtitle || "")}
                                </p>

                                <p>
                                    Páginas
                                    ${Number(content.startPage)} a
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
                        `).join("")}

                    </div>

                </article>
            `;
        }).join("");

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
    }

    function handleAction(action, id) {
        const material = state().materials.find(
            item => item.id === id
        );

        if (!material) return;

        if (action === "toggle") {
            material.active = material.active === false;

            DS.commit("Situação do material atualizada.");
        }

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
                    content => Number(content.endPage) || 0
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

            DS.commit("Total de páginas atualizado.");
        }

        if (action === "content") {
            addContent(material);
        }
    }

    function addContent(material) {
        const title = prompt("Título do conteúdo:");

        if (!title || !title.trim()) return;

        const subtitle = prompt(
            "Subtítulo ou assuntos complementares:"
        );

        if (subtitle === null) return;

        const startInput = prompt("Página inicial do PDF:");

        if (startInput === null) return;

        const endInput = prompt("Página final do PDF:");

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
            DS.notify("Intervalo de páginas inválido.", "error");
            return;
        }

        const exists = getContents(material.id).some(
            item =>
                normalize(item.title) === normalize(title) &&
                item.startPage === startPage &&
                item.endPage === endPage
        );

        if (exists) {
            DS.notify("Conteúdo já cadastrado.", "error");
            return;
        }

        const totalPages = endPage - startPage + 1;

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
            estimatedMinutes: Math.ceil(totalPages / speed * 60),
            completed: false,
            status: "pending",
            createdAt: DS.today()
        });

        DS.commit("Conteúdo cadastrado com sucesso.");
    }

    function init() {
        if (initialized || !window.DeltaStudy) return;

        DS = window.DeltaStudy;

        if (!DS.getState()) return;

        initialized = true;

        render();

        document.addEventListener("delta:updated", () => {
            render();
        });

        document.addEventListener("delta:page", event => {
            if (event.detail?.page === "materials") {
                render();
            }
        });
    }

    window.DeltaMaterials = {
        init,
        importCatalog,
        getContents,
        getProgress,
        render,
        catalog
    };

    document.addEventListener("delta:ready", init);

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();
