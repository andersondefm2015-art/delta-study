/* =========================================================
   DELTA STUDY
   MISSÃO 17.9.6.2
   Editor Visual Inteligente de Sumários
   Versão 1.2.0

   - Análise de PDF
   - Modalidades de organização
   - Edição de títulos e subtítulos
   - Edição de intervalos
   - Cadastro manual
   - Validação de páginas
   - Prévia e exportação JSON
   - Importação definitiva com validação e preservação do histórico
   ========================================================= */

(() => {
    'use strict';

    const VERSION = '1.2.0';

    let DS;
    let initialized = false;
    let busy = false;
    let importing = false;

    let editor = {
        materialId: '',
        file: null,
        totalPages: 0,
        structure: null,
        mode: 'hierarchical',
        rows: [],
        confirmed: false
    };

    const $ = id => document.getElementById(id);

    const state = () => DS.getState();

    const esc = value => String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    function notify(message, type = 'success') {
        DS?.notify?.(message, type);
    }

    function setStatus(message) {
        const element = $('dpe-status');

        if (element) {
            element.textContent = message;
        }
    }

    function getMaterial() {
        return state().materials.find(
            item => String(item.id) === editor.materialId
        );
    }

    /* =====================================================
       ESTILOS
       ===================================================== */

    function installStyles() {

        if ($('dpe-styles')) return;

        const style = document.createElement('style');

        style.id = 'dpe-styles';

        style.textContent = `
            #dpe-root {
                margin: 24px 0;
                border: 1px solid #344154;
            }

            #dpe-root h2,
            #dpe-root h3 {
                color: #d8b66a;
            }

            #dpe-root .dpe-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(190px, 1fr));
                gap: 12px;
            }

            #dpe-root .dpe-field {
                display: flex;
                flex-direction: column;
                gap: 7px;
                margin-bottom: 12px;
            }

            #dpe-root input:not([type="checkbox"]),
            #dpe-root select,
            #dpe-root textarea {
                width: 100%;
                box-sizing: border-box;
                background: #0e1521;
                color: #edf2f8;
                border: 1px solid #344154;
                border-radius: 8px;
                padding: 11px;
            }

            #dpe-root textarea {
                resize: vertical;
                min-height: 65px;
            }

            #dpe-root .dpe-row {
                background: #1b2839;
                border: 1px solid #344154;
                border-radius: 10px;
                padding: 16px;
                margin-bottom: 12px;
            }

            #dpe-root .dpe-row-invalid {
                border-color: #ef6464;
            }

            #dpe-root .dpe-actions {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 10px;
                margin: 14px 0;
            }

            #dpe-root .dpe-stat {
                background: #111b29;
                padding: 16px;
                border-radius: 9px;
                border: 1px solid #344154;
            }

            #dpe-root .dpe-stat strong {
                display: block;
                font-size: 25px;
                color: #d8b66a;
                margin-top: 6px;
            }

            #dpe-root .dpe-muted {
                color: #9eafc4;
                font-size: 13px;
            }

            #dpe-root .dpe-success {
                color: #36b584;
            }

            #dpe-root .dpe-warning {
                color: #e9b85d;
            }

            #dpe-root .dpe-error {
                color: #ef6464;
            }

            #dpe-root .dpe-check {
                display: flex;
                align-items: center;
                gap: 10px;
                margin: 12px 0;
            }

            #dpe-root .dpe-check input {
                width: 19px;
                height: 19px;
                accent-color: #36b584;
            }

            #dpe-root button:disabled {
                opacity: .45;
                cursor: not-allowed;
            }

            #dpe-root [hidden] {
                display: none !important;
            }

            #dpe-list {
                max-height: 850px;
                overflow-y: auto;
                padding-right: 5px;
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       INTERFACE PRINCIPAL
       ===================================================== */

    function createInterface() {

        if ($('dpe-root')) return;

        const page = $('material-manager-intelligent');

        if (!page) return;

        const panel = document.createElement('article');

        panel.id = 'dpe-root';
        panel.className = 'panel';

        panel.innerHTML = `
            <h2>Importação inteligente de PDF</h2>

            <p class="dpe-muted">
                Organize seus próprios materiais de estudo
                a partir do sumário do PDF.
            </p>

            <div class="dpe-field">
                <label>Material de estudo</label>

                <select id="dpe-material">
                    <option value="">
                        Selecione um material
                    </option>
                </select>
            </div>

            <div class="dpe-field">
                <label>Selecionar PDF para análise</label>

                <input
                    id="dpe-file"
                    type="file"
                    accept="application/pdf,.pdf"
                >

                <small class="dpe-muted">
                    A análise não envia novamente o PDF
                    para o Supabase.
                </small>
            </div>

            <div class="dpe-grid">

                <div class="dpe-field">
                    <label>Modalidade de organização</label>

                    <select id="dpe-mode">
                        <option value="simplified">
                            Simplificada
                        </option>

                        <option value="hierarchical" selected>
                            Hierárquica — recomendada
                        </option>

                        <option value="detailed">
                            Detalhada
                        </option>

                        <option value="custom">
                            Personalizada
                        </option>
                    </select>
                </div>

                <div class="dpe-field">
                    <label>Total de páginas do PDF</label>

                    <input
                        id="dpe-total-pages"
                        type="number"
                        min="1"
                        placeholder="Identificação automática"
                    >
                </div>

            </div>

            <div class="dpe-actions">

                <button
                    id="dpe-analyze"
                    type="button"
                    class="primary-button"
                >
                    Analisar sumário
                </button>

                <button
                    id="dpe-manual"
                    type="button"
                    class="secondary-button"
                >
                    Cadastro manual
                </button>

                <button
                    id="dpe-reset"
                    type="button"
                    class="secondary-button"
                >
                    Limpar prévia
                </button>

            </div>

            <p id="dpe-status" role="status" class="dpe-muted">
                Selecione o material e o PDF correspondente.
            </p>

            <div id="dpe-preview" hidden>

                <h3>Conferência dos conteúdos</h3>

                <div id="dpe-statistics" class="dpe-grid"></div>

                <div class="dpe-actions">

                    <button
                        id="dpe-add"
                        type="button"
                        class="primary-button"
                    >
                        + Adicionar conteúdo
                    </button>

                    <button
                        id="dpe-select-all"
                        type="button"
                        class="secondary-button"
                    >
                        Selecionar todos
                    </button>

                    <button
                        id="dpe-unselect-all"
                        type="button"
                        class="secondary-button"
                    >
                        Desmarcar todos
                    </button>

                </div>

                <div class="dpe-field">
                    <label>Pesquisar na prévia</label>

                    <input
                        id="dpe-search"
                        placeholder="Título ou subtítulo"
                    >
                </div>

                <div id="dpe-warnings"></div>

                <div id="dpe-list"></div>

                <label class="dpe-check">

                    <input
                        id="dpe-confirm"
                        type="checkbox"
                    >

                    Conferi os títulos e intervalos
                    de páginas selecionados.

                </label>

                <div class="dpe-actions">
                    <button
                        id="dpe-import"
                        type="button"
                        class="primary-button"
                        disabled
                    >
                        Importar conteúdos selecionados
                    </button>

                    <button
                        id="dpe-export"
                        type="button"
                        class="secondary-button"
                        disabled
                    >
                        Confirmar e baixar prévia
                    </button>
                </div>

                <p class="dpe-muted">
                    Somente conteúdos novos serão cadastrados.
                    O histórico de estudos e os conteúdos anteriores
                    serão preservados. A importação salva neste navegador;
                    não anexa o PDF nem envia dados à nuvem.
                </p>

            </div>
        `;

        const welcome = $('material-manager-welcome');

         if (welcome) {
          welcome.remove();
}

          page.prepend(panel);

        bindEvents();
        refreshMaterials();
    }

    /* =====================================================
       MATERIAIS
       ===================================================== */

    function refreshMaterials() {

        const select = $('dpe-material');

        if (!select) return;

        const materials = state().materials || [];

        select.innerHTML = `
            <option value="">
                Selecione um material
            </option>

            ${materials.map(material => `
                <option value="${esc(material.id)}">
                    ${esc(material.title || material.filename)}
                </option>
            `).join('')}
        `;

        select.value = editor.materialId;
        if ($('dpe-statistics')) renderStatistics();
    }

    /* =====================================================
       NORMALIZAÇÃO DOS CONTEÚDOS
       ===================================================== */

    function normalizeRow(item = {}) {

        const subtitles =
            item.subtitle ??
            item.subtitles ??
            item.children ??
            '';

        const subtitle = Array.isArray(subtitles)
            ? subtitles.map(value =>
                typeof value === 'string'
                    ? value
                    : value.title || value.name || ''
            ).filter(Boolean).join('; ')
            : String(subtitles || '');

        return {
            id: DS.uid(),

            title: String(
                item.title ??
                item.name ??
                item.text ??
                ''
            ),

            subtitle,

            startPage: Number(
                item.startPage ??
                item.pageStart ??
                item.page ??
                0
            ),

            endPage: Number(
                item.endPage ??
                item.pageEnd ??
                item.startPage ??
                item.page ??
                0
            ),

            selected: true,

            level: Number(item.level || 0)
        };
    }

    function extractRows(result) {

        if (Array.isArray(result)) {
            return result;
        }

        for (const key of [
            'contents',
            'items',
            'rows',
            'entries',
            'topics'
        ]) {
            if (Array.isArray(result?.[key])) {
                return result[key];
            }
        }

        return null;
    }

    /* =====================================================
       ANÁLISE DO PDF
       ===================================================== */

    async function analyzePDF() {

        if (busy) return;

        if (!getMaterial()) {
            notify('Selecione um material.', 'error');
            return;
        }

        if (!editor.file) {
            notify('Selecione o PDF para análise.', 'error');
            return;
        }

        if (editor.rows.length &&
            !confirm('Substituir a prévia atual pela nova análise?')) {
            return;
        }

        if (!window.DeltaPDFSummary ||
            !window.DeltaPDFStructure) {

            notify(
                'Módulos de análise indisponíveis.',
                'error'
            );

            return;
        }

        busy = true;
        invalidateConfirmation();
        $('dpe-preview').inert = true;
        renderStatistics();

        $('dpe-analyze').disabled = true;
        $('dpe-material').disabled = true;
        $('dpe-file').disabled = true;
        $('dpe-mode').disabled = true;
        $('dpe-total-pages').disabled = true;
        $('dpe-manual').disabled = true;
        $('dpe-reset').disabled = true;

        try {

            setStatus('Analisando o sumário do PDF...');

            const summary =
                await window.DeltaPDFSummary.analyzeFile(
                    editor.file,
                    { maxPages: 30 }
                );

            setStatus('Organizando capítulos e subtópicos...');

            const structure =
                await window.DeltaPDFStructure.organize(
                    summary
                );

            const totalPages = Number(
                summary.totalPages ??
                summary.numPages ??
                summary.info?.numPages ??
                summary.info?.totalPages ??
                structure.totalPages ??
                structure.statistics?.totalPages ??
                getMaterial()?.totalPages ??
                0
            );

            const mode = editor.mode === 'custom'
                ? 'hierarchical'
                : editor.mode;

            const rows = extractRows(
                structure.modes?.[mode]
            );

            if (!rows || !rows.length) {

                throw new Error(
                    'Nenhum conteúdo reconhecido. ' +
                    'Utilize o cadastro manual ou confira o sumário.'
                );
            }

            editor.structure = structure;
            editor.mode = mode;
            $('dpe-mode').value = mode;
            editor.totalPages = totalPages;
            editor.rows = rows.map(normalizeRow);

            $('dpe-total-pages').value =
                editor.totalPages || '';

            invalidateConfirmation();

            render();

            setStatus(
                editor.rows.length +
                ' conteúdos identificados. Confira a prévia.'
            );

            notify('Sumário analisado com sucesso.');

        } catch (error) {

            console.error(
                'DELTA STUDY — PDF Editor:',
                error
            );

            setStatus(
                error.message || 'Falha na análise.'
            );

            notify(
                error.message || 'Falha na análise.',
                'error'
            );

        } finally {

            busy = false;
            $('dpe-preview').inert = false;
            renderStatistics();

            [
                'dpe-analyze',
                'dpe-material',
                'dpe-file',
                'dpe-mode',
                'dpe-total-pages',
                'dpe-manual',
                'dpe-reset'
            ].forEach(id => {
                $(id).disabled = false;
            });
        }
    }

    /* =====================================================
       MODALIDADES
       ===================================================== */

    function changeMode(mode) {

        if (mode === editor.mode) return;

        if (mode === 'custom') {

            editor.mode = mode;

            invalidateConfirmation();

            setStatus(
                'Modo personalizado. Edite livremente a prévia.'
            );

            render();

            return;
        }

        if (editor.structure) {

            if (editor.rows.length &&
                !confirm(
                    'Trocar a modalidade? ' +
                    'As edições desta prévia serão substituídas.'
                )) {

                $('dpe-mode').value = editor.mode;

                return;
            }

            const rows = extractRows(
                editor.structure.modes?.[mode]
            );

            if (!rows) {

                notify(
                    'Modalidade indisponível.',
                    'error'
                );

                $('dpe-mode').value = editor.mode;

                return;
            }

            editor.rows = rows.map(normalizeRow);
        }

        editor.mode = mode;

        invalidateConfirmation();

        render();
    }

    /* =====================================================
       CADASTRO MANUAL
       ===================================================== */

    function addRow() {

        if (!getMaterial()) {

            notify('Selecione um material.', 'error');

            return;
        }

        editor.rows.push(normalizeRow({
            title: '',
            subtitle: '',
            startPage: 1,
            endPage: 1
        }));

        editor.mode = 'custom';

        $('dpe-mode').value = 'custom';
        $('dpe-search').value = '';

        invalidateConfirmation();

        render();

        const list = $('dpe-list');

        list.scrollTop = list.scrollHeight;
    }

    function startManual() {

        if (!getMaterial()) {

            notify('Selecione um material.', 'error');

            return;
        }

        editor.totalPages = Number(
            $('dpe-total-pages').value ||
            getMaterial().totalPages ||
            0
        );

        $('dpe-total-pages').value =
            editor.totalPages || '';

        addRow();

        setStatus(
            'Cadastro manual habilitado.'
        );
    }

    /* =====================================================
       VALIDAÇÃO
       ===================================================== */

    function compareExisting(rows) {
        const existing = (state().contents || []).filter(item =>
            String(item.materialId) === editor.materialId);
        const normalize = value => String(value || '').normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
        const duplicates = [], conflicts = [];
        for (const row of rows) {
            for (const item of existing) {
                const start = Number(item.startPage), end = Number(item.endPage);
                const sameRange = start === Number(row.startPage) && end === Number(row.endPage);
                if (sameRange && normalize(item.title) === normalize(row.title)) {
                    duplicates.push({ rowId: row.id, title: row.title, existingTitle: item.title });
                } else if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start ||
                    (Number(row.startPage) <= end && Number(row.endPage) >= start)) {
                    conflicts.push({ rowId: row.id, title: row.title, existingTitle: item.title });
                }
            }
        }
        return { existingCount: existing.length, duplicates, conflicts };
    }

    function validate() {

        const selected = editor.rows.filter(
            row => row.selected
        );

        const invalid = [];
        const overlaps = [];

        const valid = selected.filter(row => {

            const start = Number(row.startPage);
            const end = Number(row.endPage);

            const isValid =
                row.title.trim().length > 0 &&
                Number.isInteger(start) &&
                Number.isInteger(end) &&
                start >= 1 &&
                end >= start &&
                Number.isInteger(editor.totalPages) &&
                editor.totalPages > 0 &&
                end <= editor.totalPages;

            if (!isValid) {
                invalid.push(row.id);
            }

            return isValid;
        });

        const sorted = [...valid].sort(
            (a, b) => a.startPage - b.startPage
        );

        let uniquePages = 0;
        let lastEnd = 0;
        let lastRow = null;

        for (const row of sorted) {

            if (row.startPage <= lastEnd && lastRow) {

                overlaps.push({
                    first: lastRow.title,
                    second: row.title,
                    startPage: row.startPage,
                    endPage: Math.min(
                        row.endPage,
                        lastEnd
                    )
                });
            }

            uniquePages += Math.max(
                0,
                row.endPage -
                Math.max(row.startPage, lastEnd + 1) +
                1
            );

            if (row.endPage > lastEnd) {
                lastEnd = row.endPage;
                lastRow = row;
            }
        }

        const comparison = compareExisting(valid);

        return {
            ...comparison,
            selected,
            invalid,
            overlaps,
            uniquePages,

            valid:
                selected.length > 0 &&
                invalid.length === 0 &&
                overlaps.length === 0 &&
                comparison.duplicates.length === 0 &&
                comparison.conflicts.length === 0
        };
    }

    // A prévia pode ser exportada sem alterar o catálogo.
    // O cadastro definitivo exige um material e uma disciplina válidos,
    // e deve usar o mesmo total de páginas já cadastrado na biblioteca.
    function importProblem() {
        const s = state();
        const material = getMaterial();

        if (!material) return 'Selecione um material existente.';

        if (!Array.isArray(s.contents) ||
            !Array.isArray(s.subjects) ||
            !s.subjects.some(item =>
                String(item.id) === String(material.subjectId))) {
            return 'O material precisa estar vinculado a uma disciplina cadastrada.';
        }

        const total = Number(material.totalPages);
        if (!Number.isInteger(total) || total < 1 || total > 20000) {
            return 'Informe o total de páginas em Editar páginas, na biblioteca, antes de importar.';
        }

        if (editor.totalPages !== total) {
            return 'O total de páginas da prévia (' + editor.totalPages +
                ') difere do material cadastrado (' + total +
                '). Confira o PDF e corrija o total antes de importar.';
        }

        return '';
    }

    /* =====================================================
       CONFIRMAÇÃO
       ===================================================== */

    function invalidateConfirmation() {

        editor.confirmed = false;

        if ($('dpe-confirm')) {
            $('dpe-confirm').checked = false;
        }

        if ($('dpe-export')) {
            $('dpe-export').disabled = true;
        }

        if ($('dpe-import')) {
            $('dpe-import').disabled = true;
        }
    }

    /* =====================================================
       ESTATÍSTICAS E AVISOS
       ===================================================== */

    function renderStatistics() {

        const result = validate();

        $('dpe-statistics').innerHTML = `

            <div class="dpe-stat">
                Conteúdos identificados
                <strong>${editor.rows.length}</strong>
            </div>

            <div class="dpe-stat">
                Selecionados
                <strong>${result.selected.length}</strong>
            </div>

            <div class="dpe-stat">
                Páginas únicas
                <strong>${result.uniquePages}</strong>
            </div>

            <div class="dpe-stat">
                Conteúdos já cadastrados
                <strong>${result.existingCount}</strong>
            </div>
            <div class="dpe-stat">
                Duplicidades com cadastro
                <strong>${result.duplicates.length}</strong>
            </div>
            <div class="dpe-stat">
                Conflitos com cadastro
                <strong>${result.conflicts.length}</strong>
            </div>
            <div class="dpe-stat">
                Sobreposições detectadas
                <strong>${result.overlaps.length}</strong>
            </div>
        `;

        const warnings = [];
        const problem = importProblem();
        if (problem && editor.materialId && editor.rows.length) warnings.push(problem);
        if (result.duplicates.length) warnings.push(
            'Duplicidades com o cadastro: ' + result.duplicates.length + '. Desmarque os conteúdos repetidos.');
        if (result.conflicts.length) warnings.push(
            'Conflitos com conteúdos existentes: ' + result.conflicts.length + '. Corrija ou desmarque os intervalos.');
        [...result.duplicates, ...result.conflicts].slice(0, 10).forEach(item =>
            warnings.push(item.title + ' × ' + item.existingTitle));


        if (editor.totalPages <= 0 ||
            !Number.isInteger(editor.totalPages)) {

            warnings.push(
                'Informe o total correto de páginas do PDF.'
            );
        }

        if (result.invalid.length) {

            warnings.push(
                result.invalid.length +
                ' conteúdo(s) com título ou páginas inválidas.'
            );
        }

        if (result.overlaps.length) {

            warnings.push(
                result.overlaps.length +
                ' conflito(s) de páginas. ' +
                'Corrija os intervalos ou desmarque os tópicos.'
            );

            result.overlaps.slice(0, 5).forEach(item => {

                warnings.push(
                    item.first + ' × ' + item.second +
                    ' — páginas ' +
                    item.startPage + ' a ' + item.endPage
                );
            });
        }

        const structureWarnings =
            editor.structure?.warnings;

        if (Array.isArray(structureWarnings)) {

            structureWarnings.forEach(warning => {

                if (typeof warning === 'string') {
                    warnings.push(warning);
                }
            });
        }

        $('dpe-warnings').innerHTML = warnings.length
            ? warnings.map(message => `
                <p class="dpe-warning">
                    ⚠ ${esc(message)}
                </p>
            `).join('')
            : `
                <p class="${result.selected.length ? 'dpe-success' : 'dpe-muted'}">
                    ${result.selected.length
                        ? 'Nenhum conflito de páginas identificado nos conteúdos selecionados.'
                        : 'Selecione pelo menos um conteúdo para conferir.'}
                </p>
            `;

        if (!result.valid && editor.confirmed) invalidateConfirmation();

        const unavailable = busy || importing ||
            !editor.confirmed || !result.valid || !getMaterial();

        $('dpe-confirm').disabled = busy || importing || !result.valid;
        $('dpe-export').disabled = unavailable;
        $('dpe-import').disabled = unavailable || Boolean(problem);

        return result;
    }

    /* =====================================================
       RENDERIZAÇÃO DOS CAPÍTULOS
       ===================================================== */

    function renderRows() {

        const search = String(
            $('dpe-search').value || ''
        ).toLowerCase();

        const result = validate();

        const visible = editor.rows.filter(row =>

            (
                row.title + ' ' + row.subtitle
            ).toLowerCase().includes(search)
        );

        $('dpe-list').innerHTML = visible.map(row => {

            const index = editor.rows.indexOf(row);
            const duplicate = result.duplicates.some(item => item.rowId === row.id);
            const conflict = result.conflicts.some(item => item.rowId === row.id);

            return `
                <div
                    class="dpe-row ${
                        (result.invalid.includes(row.id) || duplicate || conflict)
                            ? 'dpe-row-invalid'
                            : ''
                    }"
                    data-row="${esc(row.id)}"
                >

                    <label class="dpe-check">

                        <input
                            type="checkbox"
                            data-field="selected"
                            ${row.selected ? 'checked' : ''}
                        >

                        Conteúdo ${index + 1}

                    </label>

                    <p class="dpe-warning" data-row-conflict ${duplicate || conflict ? '' : 'hidden'}>
                        ${duplicate ? 'Conteúdo já cadastrado.' : conflict ? 'Conflito com páginas já cadastradas.' : ''}
                    </p>

                    <div class="dpe-field">

                        <label>Título</label>

                        <textarea
                            data-field="title"
                            rows="2"
                        >${esc(row.title)}</textarea>

                    </div>

                    <div class="dpe-field">

                        <label>Subtítulos</label>

                        <textarea
                            data-field="subtitle"
                            rows="3"
                        >${esc(row.subtitle)}</textarea>

                    </div>

                    <div class="dpe-grid">

                        <div class="dpe-field">

                            <label>Página inicial</label>

                            <input
                                type="number"
                                min="1"
                                data-field="startPage"
                                value="${esc(row.startPage)}"
                            >

                        </div>

                        <div class="dpe-field">

                            <label>Página final</label>

                            <input
                                type="number"
                                min="1"
                                data-field="endPage"
                                value="${esc(row.endPage)}"
                            >

                        </div>

                    </div>

                    <p class="dpe-muted" data-page-count>

                        ${Math.max(
                            0,
                            row.endPage - row.startPage + 1
                        )} páginas

                    </p>

                    <button
                        type="button"
                        class="secondary-button"
                        data-remove="${esc(row.id)}"
                    >
                        Remover da prévia
                    </button>

                </div>
            `;
        }).join('');

        if (!visible.length) {

            $('dpe-list').innerHTML = `
                <p class="dpe-muted">
                    Nenhum conteúdo encontrado.
                </p>
            `;
        }
    }

    function render() {

        $('dpe-preview').hidden =
            editor.rows.length === 0;

        renderStatistics();
        renderRows();
    }

    /* =====================================================
       EXPORTAÇÃO DA PRÉVIA
       Não modifica o banco de dados.
       ===================================================== */

    function getPreview() {

        const result = validate();

        return {
            version: VERSION,

            materialId: editor.materialId,

            materialTitle:
                getMaterial()?.title || '',

            filename:
                editor.file?.name ||
                getMaterial()?.filename ||
                '',

            mode: editor.mode,

            totalPages: editor.totalPages,

            uniquePages: result.uniquePages,
            existingCount: result.existingCount,
            duplicates: result.duplicates,
            conflicts: result.conflicts,

            confirmed:
                editor.confirmed && result.valid,

            valid: result.valid,

            contents: result.selected.map(row => ({
                title: row.title.trim(),
                subtitle: row.subtitle.trim(),
                startPage: Number(row.startPage),
                endPage: Number(row.endPage),
                totalPages:
                    row.endPage - row.startPage + 1,
                level: row.level
            }))
        };
    }

    function exportPreview() {

        if (busy || importing) return;
        const preview = getPreview();

        if (!preview.confirmed || !getMaterial()) {

            notify(
                'Confira e confirme a prévia.',
                'error'
            );

            return;
        }

        const blob = new Blob(
            [JSON.stringify(preview, null, 2)],
            { type: 'application/json' }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');

        link.href = url;

        link.download =
            'delta-study-previa-sumario.json';

        document.body.appendChild(link);

        link.click();

        link.remove();

        setTimeout(
            () => URL.revokeObjectURL(url),
            1000
        );

        notify(
            'Prévia confirmada e exportada. ' +
            'Nenhum conteúdo existente foi alterado.'
        );
    }

    /* =====================================================
       IMPORTAÇÃO DEFINITIVA
       Adiciona apenas conteúdos novos ao estado local.
       ===================================================== */

    function importSelected() {

        if (busy || importing) return;

        // Validar novamente: a biblioteca pode ter mudado desde a prévia.
        const problem = importProblem();
        const preview = getPreview();

        if (problem || !preview.confirmed) {
            const message = problem || 'Confira os conteúdos e confirme a prévia sem conflitos.';
            invalidateConfirmation();
            render();
            setStatus(message);
            notify(message, 'error');
            return;
        }

        const material = getMaterial();

        if (!confirm(
            'Importar ' + preview.contents.length + ' conteúdo(s) novo(s) em "' +
            (material.title || material.filename) + '"?\n\n' +
            'PDF de referência: ' + (preview.filename || 'não selecionado (cadastro manual)') +
            '\nTotal de páginas: ' + preview.totalPages +
            '\n\nConfirme que os intervalos correspondem à edição correta do PDF. ' +
            'Os conteúdos anteriores não serão substituídos. ' +
            'Esta operação salva somente neste navegador.'
        )) return;

        importing = true;
        renderStatistics();

        let saved = false;
        let added = 0;

        try {
            // Revalidação final, imediatamente antes de salvar.
            const latest = getPreview();
            const latestProblem = importProblem();
            if (!latest.confirmed || latestProblem) {
                throw new Error(latestProblem || 'A biblioteca mudou. Confira a prévia novamente.');
            }

            const s = state();
            const target = getMaterial();
            const previous = s.contents;
            const speed = Math.max(1, Number(s.settings?.readingSpeed) || 10);
            const safeSpeed = Number.isFinite(speed) ? speed : 10;
            const materialIndex = s.materials.indexOf(target);
            const usedIds = new Set(previous.map(item => String(item.id)));
            const records = latest.contents.map(item => {
                const id = DS.uid();
                if (!id || usedIds.has(String(id))) {
                    throw new Error('Não foi possível gerar um identificador único.');
                }
                usedIds.add(String(id));

                return {
                    id,
                    materialId: target.id,
                    subjectId: target.subjectId,
                    title: item.title,
                    subtitle: item.subtitle,
                    startPage: Number(item.startPage),
                    endPage: Number(item.endPage),
                    totalPages: item.totalPages,
                    level: Number(item.level) || 0,
                    order: materialIndex * 100000 + Number(item.startPage),
                    initialLastPage: Number(item.startPage) - 1,
                    lastPage: Number(item.startPage) - 1,
                    initialCompleted: false,
                    completed: false,
                    pagesRead: 0,
                    status: 'pending',
                    estimatedMinutes: Math.ceil(item.totalPages / safeSpeed * 60),
                    articles: [],
                    lawName: '',
                    createdAt: DS.today()
                };
            });

            // O núcleo saveState() retorna true apenas após salvar o estado.
            // Se falhar, restauramos a referência anterior sem alterar registros.
            s.contents = previous.concat(records);
            try {
                if (DS.saveState() !== true) {
                    throw new Error('Não foi possível salvar. Nenhum conteúdo novo foi mantido.');
                }
            } catch (error) {
                s.contents = previous;
                throw error;
            }

            saved = true;
            added = records.length;
            invalidateConfirmation();

            // Atualiza módulos existentes pelo fluxo normal do Delta Study.
            // Não recria o planejamento nem altera diretamente o histórico.
            DS.refreshAll();

            // Retira da prévia apenas as linhas efetivamente importadas.
            // As linhas desmarcadas permanecem disponíveis para edição.
            editor.rows = editor.rows.filter(row => !row.selected);

            const message = added + ' conteúdo(s) importado(s) com sucesso. ' +
                'Consulte Materiais de estudo.';
            setStatus(message);
            notify(message);

        } catch (error) {
            console.error('DELTA STUDY — Importação:', error);
            if (saved) {
                // Uma falha de renderização não desfaz um salvamento concluído.
                invalidateConfirmation();
                editor.rows = editor.rows.filter(row => !row.selected);
                const message = added + ' conteúdo(s) salvo(s). ' +
                    'Atualize a página para conferir a biblioteca.';
                setStatus(message);
                notify(message, 'error');
            } else {
                invalidateConfirmation();
                const message = error.message || 'Falha na importação.';
                setStatus(message);
                notify(message, 'error');
            }
        } finally {
            importing = false;
            render();
        }
    }

    /* =====================================================
       EVENTOS
       ===================================================== */

    function bindEvents() {

        $('dpe-material').onchange = event => {

            const newId = event.target.value;

            if (editor.rows.length &&
                !confirm(
                    'Trocar o material e limpar a prévia atual?'
                )) {

                event.target.value = editor.materialId;

                return;
            }

            editor.materialId = newId;
            editor.structure = null;
            editor.rows = [];
            editor.file = null;

            editor.totalPages = Number(
                getMaterial()?.totalPages || 0
            );

            $('dpe-file').value = '';

            $('dpe-total-pages').value =
                editor.totalPages || '';

            invalidateConfirmation();

            render();
        };

        $('dpe-file').onchange = event => {

            if (editor.rows.length &&
                !confirm('Limpar a prévia para selecionar outro PDF?')) {

                event.target.value = '';

                return;
            }

            editor.file =
                event.target.files?.[0] || null;

            editor.structure = null;
            editor.rows = [];

            invalidateConfirmation();

            render();

            if (editor.file) {

                setStatus(
                    'PDF selecionado: ' + editor.file.name
                );
            }
        };

        $('dpe-mode').onchange = event => {

            changeMode(event.target.value);
        };

        $('dpe-total-pages').oninput = event => {

            editor.totalPages = Number(
                event.target.value
            );

            invalidateConfirmation();

            renderStatistics();
        };

        $('dpe-analyze').onclick = analyzePDF;

        $('dpe-manual').onclick = startManual;

        $('dpe-add').onclick = addRow;

        $('dpe-reset').onclick = () => {

            if (!confirm('Limpar somente a prévia atual?')) {
                return;
            }

            editor.rows = [];
            editor.structure = null;

            invalidateConfirmation();

            render();

            setStatus('Prévia limpa.');
        };

        $('dpe-select-all').onclick = () => {

            editor.rows.forEach(row => {
                row.selected = true;
            });

            invalidateConfirmation();

            render();
        };

        $('dpe-unselect-all').onclick = () => {

            editor.rows.forEach(row => {
                row.selected = false;
            });

            invalidateConfirmation();

            render();
        };

        $('dpe-search').oninput = renderRows;

        $('dpe-confirm').onchange = event => {

            const result = validate();

            if (event.target.checked && !result.valid) {

                event.target.checked = false;

                notify(
                    'Corrija os conflitos antes de confirmar.',
                    'error'
                );
            }

            editor.confirmed = event.target.checked;

            renderStatistics();
        };

        $('dpe-export').onclick = exportPreview;
        $('dpe-import').onclick = importSelected;

        $('dpe-list').addEventListener(
            'input',
            event => {

                const field = event.target.dataset.field;

                if (!field) return;

                const container =
                    event.target.closest('[data-row]');

                const row = editor.rows.find(
                    item =>
                        item.id === container?.dataset.row
                );

                if (!row) return;

                if (field === 'selected') {

                    row.selected = event.target.checked;

                } else if (
                    field === 'startPage' ||
                    field === 'endPage'
                ) {

                    row[field] = Number(
                        event.target.value
                    );

                } else {

                    row[field] = event.target.value;
                }

                invalidateConfirmation();

                const result = renderStatistics();

                const duplicate = result.duplicates.some(item => item.rowId === row.id);
                const conflict = result.conflicts.some(item => item.rowId === row.id);
                container.classList.toggle(
                    'dpe-row-invalid',
                    result.invalid.includes(row.id) || duplicate || conflict
                );
                const warning = container.querySelector('[data-row-conflict]');
                if (warning) {
                    warning.hidden = !duplicate && !conflict;
                    warning.textContent = duplicate
                        ? 'Conteúdo já cadastrado.'
                        : conflict ? 'Conflito com páginas já cadastradas.' : '';
                }

                const count =
                    container.querySelector(
                        '[data-page-count]'
                    );

                if (count) {

                    count.textContent =
                        Math.max(
                            0,
                            row.endPage -
                            row.startPage + 1
                        ) + ' páginas';
                }
            }
        );

        $('dpe-list').addEventListener(
            'click',
            event => {

                const button =
                    event.target.closest('[data-remove]');

                if (!button) return;

                if (!confirm(
                    'Remover este conteúdo somente da prévia?'
                )) return;

                editor.rows = editor.rows.filter(
                    row => row.id !== button.dataset.remove
                );

                invalidateConfirmation();

                render();
            }
        );
    }

    /* =====================================================
       INICIALIZAÇÃO
       ===================================================== */

    function init() {

        if (initialized) return;

        DS = window.DeltaStudy;

        if (!DS || !$('material-manager-intelligent')) return;

        initialized = true;

        installStyles();

        createInterface();

        document.addEventListener(
            'delta:updated',
            refreshMaterials
        );

        document.addEventListener(
            'delta:page',
            event => {

                if (event.detail?.page === 'material-manager') {

                    refreshMaterials();
                }
            }
        );

        console.log(
            'DELTA STUDY — PDF Editor ' +
            VERSION +
            ' carregado.'
        );
    }

    /* =====================================================
       API PÚBLICA
       ===================================================== */

    window.DeltaPDFEditor = {
        version: VERSION,
        init,
        validate,
        getPreview,
        refresh: refreshMaterials
    };

    document.addEventListener(
        'delta:ready',
        init
    );

    if (document.readyState === 'complete') {

        init();
    }

})();
