
/* =====================================================
   DELTA STUDY
   BIBLIOTECA INTELIGENTE DE PDFs
   Missão 17.8.6.1
   Versão 1.0.0
===================================================== */

(() => {
    'use strict';

    const VERSION = '1.0.0';

    let DS;
    let initialized = false;
    let busy = false;
    let observer;

    const $ = id => document.getElementById(id);

    const state = () => DS.getState();

    const cloud = () => window.DeltaCloud;

    const materialById = id =>
        state().materials.find(m => m.id === id);

    const contentById = id =>
        state().contents.find(c => c.id === id);

    function notify(message, type) {
        DS.notify(message, type);
    }

    /* =================================================
       1. COMPONENTES VISUAIS
    ================================================= */

    function installStyles() {

        if ($('ds-pdf-library-style')) return;

        const style = document.createElement('style');

        style.id = 'ds-pdf-library-style';

        style.textContent = `
            .ds-pdf-panel {
                margin: 16px 0;
                padding: 16px;
                border: 1px solid #394355;
                border-radius: 12px;
                background: rgba(10,16,25,.35);
            }

            .ds-pdf-panel h4 {
                color: #d8b66a;
                margin: 0 0 10px;
            }

            .ds-pdf-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin-top: 12px;
                align-items: center;
            }

            .ds-pdf-linked {
                color: #36b584;
                font-size: 13px;
            }

            .ds-pdf-pending {
                color: #d8b66a;
                font-size: 13px;
            }

            .ds-pdf-completion {
                display: flex;
                align-items: center;
                gap: 10px;
                margin-top: 14px;
                color: #36b584;
                cursor: pointer;
                font-weight: 600;
            }

            .ds-pdf-completion input {
                appearance: auto !important;
                -webkit-appearance: checkbox !important;
                position: static !important;
                display: inline-block !important;
                opacity: 1 !important;
                visibility: visible !important;
                pointer-events: auto !important;
                width: 21px !important;
                height: 21px !important;
                min-width: 21px !important;
                margin: 0 !important;
                accent-color: #36b584;
                cursor: pointer;
            }

            .ds-pdf-filename {
                overflow-wrap: anywhere;
                font-size: 13px;
                color: #aab7c9;
            }

            .ds-pdf-completed-card {
                border-color: #36b584 !important;
            }

            @media(max-width:600px) {
                .ds-pdf-actions button {
                    width: 100%;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function element(tag, className, text) {

        const el = document.createElement(tag);

        if (className) el.className = className;

        if (text !== undefined) {
            el.textContent = text;
        }

        return el;
    }

    function button(text, className, action) {

        const b = element(
            'button',
            className || 'secondary-button',
            text
        );

        b.type = 'button';

        b.addEventListener('click', action);

        return b;
    }

    /* =================================================
       2. AUTENTICAÇÃO
    ================================================= */

    async function requireSession() {

        if (!cloud()) {
            throw Error('DeltaCloud não está disponível.');
        }

        let user;

        try {
            user = await cloud().session();
        } catch {
            throw Error(
                'Entre na sua conta em Configurações.'
            );
        }

        if (!user) {
            throw Error(
                'Entre na sua conta em Configurações.'
            );
        }

        return user;
    }

    function getLink(material, user) {

        const link = material?.privatePdf;

        if (!link || !user) return null;

        if (link.ownerId !== user.id) return null;

        if (!String(link.storagePath || '')
            .startsWith(user.id + '/')) {
            return null;
        }

        return link;
    }

    /* =================================================
       3. ANEXAR PDF AO MATERIAL
    ================================================= */

    async function attachPDF(materialId, file) {

        if (busy) return false;

        busy = true;

        try {

            const material = materialById(materialId);

            if (!material) {
                throw Error('Material não encontrado.');
            }

            if (!file) {
                throw Error('Selecione um arquivo PDF.');
            }

            if (!file.name.toLowerCase().endsWith('.pdf')) {
                throw Error('Selecione um arquivo PDF válido.');
            }

            if (file.size > 50 * 1024 * 1024) {
                throw Error('O PDF deve ter até 50 MB.');
            }

            if (file.size === 0) {
                throw Error('O arquivo está vazio.');
            }

            const header = await file.slice(0, 5).text();

            if (header !== '%PDF-') {
                throw Error('O arquivo não possui cabeçalho PDF válido.');
            }

            const user = await requireSession();

            const previous = getLink(material, user);

            if (previous) {

                const proceed = confirm(
                    'Substituir o PDF vinculado a este material?\n\n' +
                    'Os tópicos e o progresso serão preservados.\n' +
                    'O arquivo anterior não será excluído.'
                );

                if (!proceed) return false;
            }

            const proceed = confirm(
                'Vincular o arquivo:\n' +
                file.name +
                '\n\nAo material:\n' +
                material.title +
                '\n\nConfira se a edição e a numeração ' +
                'das páginas correspondem ao catálogo.'
            );

            if (!proceed) return false;

            notify('Enviando PDF privado. Aguarde...');

            const path = await cloud().upload(file);

            const currentUser = await requireSession();

            if (
                currentUser.id !== user.id ||
                !String(path).startsWith(user.id + '/')
            ) {
                throw Error(
                    'A sessão mudou durante o envio. ' +
                    'Confira a biblioteca privada.'
                );
            }

            const currentMaterial = materialById(materialId);

            if (!currentMaterial) {
                throw Error(
                    'Material não encontrado após o envio.'
                );
            }

            currentMaterial.privatePdf = {

                ownerId: user.id,

                storagePath: path,

                filename: file.name,

                size: file.size,

                linkedAt: new Date().toISOString()

            };

            /*
             * Não alterar material.filename.
             * O catálogo original utiliza esse campo
             * para importar títulos e páginas.
             */

            const saved = DS.commit(
                'PDF vinculado com sucesso!'
            );

            if (saved === false) {
                throw Error(
                    'PDF enviado, mas o vínculo local ' +
                    'não pôde ser salvo.'
                );
            }

            return true;

        } catch (error) {

            notify(
                error.message || String(error),
                'error'
            );

            return false;

        } finally {

            busy = false;

            refresh();
        }
    }

    function choosePDF(materialId) {

        if (busy) {
            notify('Aguarde o envio atual.', 'error');
            return;
        }

        const input = document.createElement('input');

        input.type = 'file';

        input.accept = '.pdf,application/pdf';

        input.addEventListener('change', () => {

            const file = input.files?.[0];

            if (file) attachPDF(materialId, file);

        }, { once: true });

        input.click();
    }

    /* =================================================
       4. VINCULAR PDF JÁ ENVIADO
    ================================================= */

    async function linkExistingPDF(materialId) {

        if (busy) return;

        busy = true;

        try {

            const user = await requireSession();

            const material = materialById(materialId);

            if (!material) {
                throw Error('Material não encontrado.');
            }

            const files = (await cloud().files())
                .filter(file =>
                    String(file.storage_path || '')
                        .startsWith(user.id + '/')
                );

            if (!files.length) {
                throw Error(
                    'Nenhum PDF privado encontrado. ' +
                    'Utilize Anexar PDF.'
                );
            }

            const options = files.map((file, index) =>
                (index + 1) + ' — ' + file.title
            ).join('\n');

            const answer = prompt(
                'Selecione o número do PDF:\n\n' +
                options
            );

            if (answer === null) return;

            const index = Number(answer) - 1;

            if (
                !Number.isInteger(index) ||
                !files[index]
            ) {
                throw Error('Seleção inválida.');
            }

            const file = files[index];

            if (!confirm(
                'Vincular "' + file.title +
                '" ao material "' + material.title +
                '"?\n\nConfira a edição e as páginas.'
            )) return;

            const currentUser = await requireSession();

            if (currentUser.id !== user.id) {
                throw Error('A sessão foi alterada.');
            }

            const current = materialById(materialId);

            if (!current) {
                throw Error('Material não encontrado.');
            }

            current.privatePdf = {

                ownerId: user.id,

                storagePath: file.storage_path,

                filename: file.title,

                linkedAt: new Date().toISOString()

            };

            DS.commit('PDF existente vinculado.');

        } catch (error) {

            notify(error.message, 'error');

        } finally {

            busy = false;

            refresh();
        }
    }

    /* =================================================
       5. ABRIR PDF NA PÁGINA PROGRAMADA
    ================================================= */

    async function openPDF(materialId, page = 1) {

        const material = materialById(materialId);

        if (!material?.privatePdf) {

            notify(
                'Anexe primeiro o PDF deste material.',
                'error'
            );

            return false;
        }

        const targetPage = Number(page);

        if (
            !Number.isInteger(targetPage) ||
            targetPage < 1
        ) {
            notify('Página inválida.', 'error');
            return false;
        }

        /*
         * Abre a aba antes da operação assíncrona,
         * reduzindo bloqueios de pop-up.
         */

        const tab = window.open('about:blank', '_blank');

        if (!tab) {

            notify(
                'Permita a abertura de novas abas.',
                'error'
            );

            return false;
        }

        tab.opener = null;

        try {

            tab.document.title = 'Delta Study — PDF';

            tab.document.body.textContent =
                'Carregando PDF privado...';

            const user = await requireSession();

            const link = getLink(
                materialById(materialId),
                user
            );

            if (!link) {
                throw Error(
                    'PDF não vinculado à conta atual.'
                );
            }

            const signedUrl = await cloud().pdf(
                link.storagePath
            );

            const url = new URL(signedUrl);

            if (url.protocol !== 'https:') {
                throw Error('Endereço de PDF inválido.');
            }

            url.hash = 'page=' + targetPage;

            if (tab.closed) return false;

            tab.location.replace(url.href);

            return true;

        } catch (error) {

            if (!tab.closed) tab.close();

            notify(error.message, 'error');

            return false;
        }
    }

    function openContent(contentId) {

        const content = contentById(contentId);

        if (!content) {

            notify('Conteúdo não encontrado.', 'error');

            return;
        }

        return openPDF(
            content.materialId,
            Number(content.startPage)
        );
    }

    /* =================================================
       6. CONCLUSÃO MANUAL DOS CONTEÚDOS
    ================================================= */

    function setContentCompleted(contentId, completed) {

        const content = contentById(contentId);

        if (!content) return false;

        const start = Number(content.startPage);

        const end = Number(content.endPage);

        if (
            !Number.isInteger(start) ||
            !Number.isInteger(end) ||
            start < 1 ||
            end < start
        ) {
            notify('Intervalo de páginas inválido.', 'error');
            return false;
        }

        if (!window.DeltaDailyStudy?.rebuildContentProgress) {

            notify(
                'Módulo de progresso indisponível.',
                'error'
            );

            return false;
        }

        if (completed) {

            /*
             * Guarda o progresso anterior para permitir
             * desfazer a conclusão feita pela biblioteca.
             */

            if (!content.pdfManualCompletion) {

                content.pdfManualCompletion = {

                    previousInitialLastPage:
                        content.initialLastPage ??
                        content.lastPage ??
                        start - 1,

                    previousInitialCompleted:
                        content.initialCompleted ??
                        Boolean(content.completed),

                    previousCompletedAt:
                        content.completedAt || null

                };
            }

            content.initialLastPage = end;

            content.initialCompleted = true;

            content.completedAt =
                new Date().toISOString();

        } else {

            if (!content.pdfManualCompletion) {

                notify(
                    'Este conteúdo foi concluído por outro ' +
                    'registro. Utilize a Missão do Dia ' +
                    'para corrigir a leitura.',
                    'error'
                );

                return false;
            }

            const previous = content.pdfManualCompletion;

            content.initialLastPage =
                previous.previousInitialLastPage;

            content.initialCompleted =
                previous.previousInitialCompleted;

            content.completedAt =
                previous.previousCompletedAt;

            delete content.pdfManualCompletion;
        }

        /*
         * Reconstrói o progresso sem apagar os registros
         * existentes da Missão do Dia.
         */

        window.DeltaDailyStudy.rebuildContentProgress();

        content.pagesRead = Math.max(
            0,
            Math.min(end, Number(content.lastPage)) -
            start + 1
        );

        content.status = content.completed
            ? 'completed'
            : content.pagesRead > 0
                ? 'partial'
                : 'pending';

        content.updatedAt = new Date().toISOString();

        if (!content.completed) {
            content.completedAt = null;
        }

        const message = content.completed

            ? completed
                ? 'Conteúdo concluído com sucesso!'
                : 'Conclusão manual removida. A leitura registrada foi preservada.'

            : 'Conteúdo reaberto. Progresso anterior preservado.';

        const saved = DS.commit(message);

        return saved !== false;
    }

    /* =================================================
       7. PAINEL DO PDF NO MATERIAL PRINCIPAL
    ================================================= */

    function createMaterialPanel(material) {

        const panel = element(
            'div',
            'ds-pdf-panel'
        );

        panel.dataset.dsPdfMaterial = material.id;

        panel.appendChild(
            element('h4', '', 'Biblioteca privada de PDF')
        );

        const linked = Boolean(
            material.privatePdf?.storagePath
        );

        panel.appendChild(
            element(
                'p',
                linked
                    ? 'ds-pdf-linked'
                    : 'ds-pdf-pending',
                linked
                    ? 'PDF vinculado ao material'
                    : 'Nenhum PDF vinculado'
            )
        );

        if (linked) {

            panel.appendChild(
                element(
                    'p',
                    'ds-pdf-filename',
                    material.privatePdf.filename
                )
            );
        }

        const actions = element(
            'div',
            'ds-pdf-actions'
        );

        actions.appendChild(

            button(
                linked ? 'Substituir PDF' : 'Anexar PDF',
                'primary-button',
                () => choosePDF(material.id)
            )
        );

        actions.appendChild(

            button(
                'Vincular PDF existente',
                'secondary-button',
                () => linkExistingPDF(material.id)
            )
        );

        if (linked) {

            actions.appendChild(

                button(
                    'Abrir PDF completo',
                    'secondary-button',
                    () => openPDF(material.id, 1)
                )
            );
        }

        panel.appendChild(actions);

        panel.appendChild(
            element(
                'small',
                'ds-pdf-filename',
                'PDF privado de até 50 MB. ' +
                'Anexe apenas uma vez por material.'
            )
        );

        return panel;
    }

    /* =================================================
       8. CONTROLES DOS TÓPICOS
    ================================================= */

    function createContentControls(content, material) {

        const root = element(
            'div',
            'ds-pdf-content-controls'
        );

        root.dataset.dsPdfContent = content.id;

        const actions = element(
            'div',
            'ds-pdf-actions'
        );

        const read = button(

            'Estudar — páginas ' +
            content.startPage +
            ' a ' +
            content.endPage,

            'secondary-button',

            () => openContent(content.id)
        );

        read.disabled = !material.privatePdf?.storagePath;

        actions.appendChild(read);

        root.appendChild(actions);

        if (read.disabled) {

            root.appendChild(
                element(
                    'small',
                    'ds-pdf-pending',
                    'Anexe o PDF ao material principal.'
                )
            );
        }

        const label = element(
            'label',
            'ds-pdf-completion'
        );

        const checkbox = document.createElement('input');

        checkbox.type = 'checkbox';

        checkbox.checked = content.completed === true;

        checkbox.disabled =
            content.completed === true &&
            !content.pdfManualCompletion;

        const caption = element(

            'span',

            '',

            content.completed

                ? 'Conteúdo concluído'

                : 'Marcar conteúdo como concluído'
        );

        checkbox.addEventListener('change', () => {

            const result = setContentCompleted(
                content.id,
                checkbox.checked
            );

            if (!result) {

                checkbox.checked =
                    contentById(content.id)?.completed === true;
            }

            refresh();
        });

        label.append(checkbox, caption);

        root.appendChild(label);

        if (checkbox.disabled) {

            root.appendChild(
                element(
                    'small',
                    'ds-pdf-filename',
                    'Conclusão registrada por outro módulo.'
                )
            );
        }

        return root;
    }

    /* =================================================
       9. INTEGRAÇÃO COM OS CARTÕES EXISTENTES
    ================================================= */

    function refresh() {

        if (!DS) return;

        const container = $('material-cards');

        if (!container) return;

        container.querySelectorAll('.material-card')
            .forEach(card => {

                const originalButton = card.querySelector(
                    '[data-material-action="pages"][data-id]'
                );

                if (!originalButton) return;

                const material = materialById(
                    originalButton.dataset.id
                );

                if (!material) return;

                const existingPanel = card.querySelector(
                    '[data-ds-pdf-material]'
                );

                if (!existingPanel) {

                    const panel = createMaterialPanel(material);

                    const actions = originalButton.closest(
                        '.card-actions'
                    );

                    if (actions) {

                        actions.insertAdjacentElement(
                            'afterend',
                            panel
                        );

                    } else {

                        card.appendChild(panel);
                    }
                }

                const contents = state().contents.filter(
                    content => content.materialId === material.id
                );

                card.querySelectorAll('.content-card')
                    .forEach(contentCard => {

                        if (contentCard.querySelector(
                            '[data-ds-pdf-content]'
                        )) return;

                        const title = contentCard
                            .querySelector('strong')
                            ?.textContent.trim();

                        const pageText = Array.from(
                            contentCard.querySelectorAll('p')
                        ).map(p =>
                            p.textContent.replace(/\s+/g, ' ').trim()
                        );

                        const matches = contents.filter(c =>

                            String(c.title || '').trim() === title &&

                            pageText.includes(
                                'Páginas ' +
                                Number(c.startPage) +
                                ' a ' +
                                Number(c.endPage)
                            )
                        );

                        /*
                         * Não vincular automaticamente se
                         * houver identificação ambígua.
                         */

                        if (matches.length !== 1) return;

                        const content = matches[0];

                        contentCard.classList.toggle(
                            'ds-pdf-completed-card',
                            content.completed === true
                        );

                        contentCard.appendChild(
                            createContentControls(
                                content,
                                material
                            )
                        );
                    });
            });
    }

    /* =================================================
       10. OBSERVAR NOVAS RENDERIZAÇÕES
    ================================================= */

    function observeMaterials() {

        const root = $('materials');

        if (!root || observer) return;

        observer = new MutationObserver(() => {

            refresh();
        });

        observer.observe(root, {

            childList: true,

            subtree: true

        });
    }

    /* =================================================
       11. INICIALIZAÇÃO
    ================================================= */

    function init() {

        if (initialized) return;

        DS = window.DeltaStudy;

        if (!DS || !$('materials')) return;

        initialized = true;

        installStyles();

        observeMaterials();

        document.addEventListener(
            'delta:updated',
            refresh
        );

        document.addEventListener(
            'delta:page',
            event => {

                if (event.detail?.page === 'materials') {
                    refresh();
                }
            }
        );

        refresh();

        console.log(
            '%cDELTA STUDY — PDF Library ' +
            VERSION + ' carregada.',
            'color:#36b584;font-weight:bold;'
        );
    }

    /* =================================================
       12. API PÚBLICA
    ================================================= */

    window.DeltaPDFLibrary = {

        version: VERSION,

        init,

        refresh,

        attachPDF,

        linkExistingPDF,

        openPDF,

        openContent,

        setContentCompleted

    };

    document.addEventListener('delta:ready', init);

    if (document.readyState === 'complete') {
        init();
    }

})();

/* =====================================================
   FIM — PDF LIBRARY 1.0.0
===================================================== */
