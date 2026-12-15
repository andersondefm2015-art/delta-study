
/* =========================================================
   DELTA STUDY
   MISSAO 16.8 - REVISAO INTELIGENTE DE QUESTOES
   Versao 1.0
   ========================================================= */

(() => {
    "use strict";

    const VERSION = "1.0";

    const DEFAULT_INTERVALS = [
        7, 15, 30, 60, 90, 120, 180
    ];

    let DS;
    let initialized = false;
    let activeQuestion = null;
    let lastResult = null;
    let selectedSubject = "";
    let selectedStatus = "due";
    let searchTerm = "";
    let dailyOnly = false;

    const $ = id => document.getElementById(id);

    const arr = value =>
        Array.isArray(value) ? value : [];

    const num = value =>
        Math.max(0, Number(value) || 0);

    const esc = value =>
        String(value ?? "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]
        );

    const normalize = value =>
        String(value ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();

    const state = () => DS.getState();

    const today = () => DS.today();

    function validDate(value) {
        const text = String(value || "").slice(0, 10);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
            return null;
        }

        const date = new Date(text + "T12:00:00");

        if (Number.isNaN(date.getTime())) {
            return null;
        }

        const local = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        return local === text ? text : null;
    }

    function addDays(date, days) {
        const d = new Date(date + "T12:00:00");

        d.setDate(d.getDate() + Number(days));

        return [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, "0"),
            String(d.getDate()).padStart(2, "0")
        ].join("-");
    }

    function formatDate(date) {
        if (!validDate(date)) return "—";

        return date.split("-").reverse().join("/");
    }

    function percentage(correct, total) {
        if (!total) return "—";

        return (
            (correct / total) * 100
        ).toFixed(1).replace(".", ",") + "%";
    }

    /* =====================================================
       01 - ESTADO E CONFIGURACOES
       ===================================================== */

    function ensureState() {
        const S = state();

        if (!S.settings) S.settings = {};

        if (
            !S.smartQuestionReviews ||
            typeof S.smartQuestionReviews !== "object" ||
            Array.isArray(S.smartQuestionReviews)
        ) {
            S.smartQuestionReviews = {
                version: VERSION,
                entries: [],
                createdAt: new Date().toISOString()
            };
        }

        const data = S.smartQuestionReviews;

        if (!Array.isArray(data.entries)) {
            data.entries = [];
        }

        if (!S.settings.smartQuestionReviewConfig) {
            S.settings.smartQuestionReviewConfig = {
                intervals: [...DEFAULT_INTERVALS],
                allowEarlyReview: true
            };
        }

        return data;
    }

    function config() {
        ensureState();

        return state().settings.smartQuestionReviewConfig;
    }

    function intervals() {
        const values = arr(config().intervals)
            .map(Number);

        const valid =
            values.length === 7 &&
            values.every((value, index) =>
                Number.isInteger(value) &&
                value >= 7 &&
                value <= 3650 &&
                (
                    index === 0 ||
                    value > values[index - 1]
                )
            );

        return valid
            ? values
            : [...DEFAULT_INTERVALS];
    }

    function entries() {
        return ensureState().entries;
    }

    function getEntry(id) {
        return entries().find(
            item => String(item.id) === String(id)
        );
    }

    function save(message) {
        const result = DS.commit(message);

        if (result === false) {
            throw new Error(
                "Nao foi possivel salvar os dados."
            );
        }

        return result;
    }

    /* =====================================================
       02 - LEITURA DO CADERNO DE ERROS
       ===================================================== */

    function getErrorSources() {
        const book = window.DeltaErrorBook;

        if (
            book &&
            typeof book.getEntries === "function"
        ) {
            const result = book.getEntries();

            if (Array.isArray(result)) {
                return result;
            }
        }

        const source = state().errorNotebook;

        if (Array.isArray(source)) {
            return source;
        }

        if (source && Array.isArray(source.entries)) {
            return source.entries;
        }

        if (source && Array.isArray(source.items)) {
            return source.items;
        }

        return [];
    }

    function sourceId(source) {
        return String(
            source.questionId ??
            source.question?.id ??
            source.id ??
            ""
        ).trim();
    }

    function sourceErrorCount(source) {
        return Math.max(
            1,
            num(
                source.errorCount ??
                source.errors ??
                source.wrongCount ??
                1
            )
        );
    }

    function sourceErrorDate(source) {
        return (
            validDate(source.lastErrorAt) ||
            validDate(source.lastErrorDate) ||
            validDate(source.lastWrongAt) ||
            validDate(source.date) ||
            validDate(source.createdAt) ||
            null
        );
    }

    function sourceSubject(source) {
        return String(
            source.subjectName ||
            source.disc ||
            source.discipline ||
            source.question?.disc ||
            (
                source.subjectId &&
                typeof DS.subjectName === "function"
                    ? DS.subjectName(source.subjectId)
                    : ""
            ) ||
            "Disciplina nao identificada"
        );
    }

    function sourceTopic(source) {
        return String(
            source.topic ||
            source.question?.topic ||
            source.title ||
            "Assunto nao identificado"
        );
    }

    /* =====================================================
       03 - ADAPTADOR DO BANCO DE QUESTOES
       ===================================================== */

    function normalizeQuestion(raw) {
        if (!raw || typeof raw !== "object") {
            return null;
        }

        const prompt =
            raw.prompt ??
            raw.statement ??
            raw.enunciado ??
            raw.question;

        const options =
            raw.opts ??
            raw.options ??
            raw.alternatives;

        const right =
            raw.right ??
            raw.correctIndex ??
            raw.answerIndex;

        if (
            typeof prompt !== "string" ||
            !prompt.trim() ||
            !Array.isArray(options) ||
            options.length < 2 ||
            right === null ||
            right === undefined ||
            right === "" ||
            !Number.isInteger(Number(right)) ||
            Number(right) < 0 ||
            Number(right) >= options.length
        ) {
            return null;
        }

        if (
            raw.status &&
            normalize(raw.status) !== "validada"
        ) {
            return null;
        }

        const opts = options.map(option => {
            if (typeof option === "string") {
                return option;
            }

            return String(
                option?.text ??
                option?.label ??
                ""
            );
        });

        if (opts.some(option => !option.trim())) {
            return null;
        }

        return {
            id: String(raw.id ?? ""),
            disc: String(
                raw.disc ||
                raw.discipline ||
                ""
            ),
            topic: String(raw.topic || ""),
            title: String(raw.title || ""),
            bank: String(raw.bank || ""),
            prompt,
            opts,
            right: Number(right),
            comment: String(
                raw.comment ||
                raw.explanation ||
                ""
            ),
            optionComments: arr(
                raw.optionComments
            ).map(String),
            legalBasis: String(
                raw.legalBasis ||
                raw.reference ||
                ""
            )
        };
    }

    function unpackQuestions(result) {
        if (Array.isArray(result)) {
            return result;
        }

        return arr(
            result?.questions ||
            result?.items ||
            result?.results ||
            result?.data
        );
    }

    async function findQuestion(id, source) {
        const integration = window.DeltaIntegration;

        if (integration) {
            const methods = [
                "getQuestion",
                "getQuestionById",
                "findQuestion",
                "getById"
            ];

            for (const method of methods) {
                if (
                    typeof integration[method] !==
                    "function"
                ) continue;

                try {
                    const raw = await integration[method](id);

                    const question = normalizeQuestion(
                        raw?.question || raw
                    );

                    if (
                        question &&
                        question.id === String(id)
                    ) {
                        return question;
                    }
                } catch (error) {
                    console.debug(
                        "Smart Reviews:",
                        method,
                        error
                    );
                }
            }

            if (
                typeof integration.filter === "function"
            ) {
                try {
                    const result =
                        await integration.filter({});

                    const raw = unpackQuestions(result)
                        .find(item =>
                            String(item.id) === String(id)
                        );

                    if (raw) {
                        return normalizeQuestion(raw);
                    }
                } catch (error) {
                    console.debug(
                        "Smart Reviews: filtro indisponivel",
                        error
                    );
                }
            }
        }

        const candidates = [
            source?.question,
            source?.snapshot,
            source?.questionSnapshot,
            source?.originalQuestion,
            source
        ];

        for (const candidate of candidates) {
            const question = normalizeQuestion(candidate);

            if (
                question &&
                (
                    !question.id ||
                    question.id === String(id)
                )
            ) {
                question.id = String(id);

                return question;
            }
        }

        return null;
    }

    /* =====================================================
       04 - IMPORTACAO E AGENDAMENTO
       ===================================================== */

    function resetCycle(entry, anchor) {
        entry.stage = 0;
        entry.streak = 0;
        entry.mastered = false;
        entry.nextReview = addDays(
            anchor,
            intervals()[0]
        );
        entry.updatedAt = new Date().toISOString();
    }

    function importErrors() {
        const sources = getErrorSources();

        let imported = 0;
        let reset = 0;
        let changed = false;

        for (const source of sources) {
            const id = sourceId(source);

            if (!id) continue;

            const errorCount = sourceErrorCount(source);

            const errorDate = sourceErrorDate(source);

            const anchor = errorDate || today();

            let entry = getEntry(id);

            if (!entry) {
                entry = {
                    id,
                    subjectId: source.subjectId || null,
                    subject: sourceSubject(source),
                    topic: sourceTopic(source),
                    bank: String(source.bank || ""),
                    sourceErrorCount: errorCount,
                    sourceLastErrorDate: errorDate,
                    stage: 0,
                    streak: 0,
                    attempts: 0,
                    correct: 0,
                    wrong: 0,
                    mastered: false,
                    nextReview: addDays(
                        anchor,
                        intervals()[0]
                    ),
                    firstErrorDate: anchor,
                    lastReviewDate: null,
                    history: [],
                    notes: "",
                    createdAt: new Date().toISOString()
                };

                entries().push(entry);

                imported++;
                changed = true;

                continue;
            }

            const newError =
                errorCount >
                    num(entry.sourceErrorCount) ||
                (
                    errorDate &&
                    entry.sourceLastErrorDate &&
                    errorDate > entry.sourceLastErrorDate
                );

            if (newError) {
                resetCycle(
                    entry,
                    errorDate || today()
                );

                entry.sourceErrorCount = errorCount;

                entry.sourceLastErrorDate = errorDate;

                reset++;
                changed = true;
            }
        }

        return {
            imported,
            reset,
            changed
        };
    }

    function refreshImports() {
        const book = window.DeltaErrorBook;

        if (
            book &&
            typeof book.scanHistory === "function"
        ) {
            book.scanHistory();
        }

        const result = importErrors();

        if (result.changed) {
            save(
                result.imported +
                " novas revisoes e " +
                result.reset +
                " ciclos reiniciados."
            );
        } else {
            DS.notify("Revisoes atualizadas.");
        }

        render();
    }

    /* =====================================================
       05 - ESTATISTICAS
       ===================================================== */

    function getStatus(entry) {
        if (entry.mastered) return "mastered";

        if (!validDate(entry.nextReview)) {
            return "invalid";
        }

        if (entry.nextReview < today()) {
            return "overdue";
        }

        if (entry.nextReview === today()) {
            return "today";
        }

        return "scheduled";
    }

    function isDue(entry) {
        const status = getStatus(entry);

        return (
            status === "today" ||
            status === "overdue"
        );
    }

    function getStatistics() {
        const all = entries();

        const attempts = all.reduce(
            (total, entry) =>
                total + num(entry.attempts),
            0
        );

        const correct = all.reduce(
            (total, entry) =>
                total + num(entry.correct),
            0
        );

        return {
            total: all.length,

            due: all.filter(isDue).length,

            today: all.filter(
                entry => getStatus(entry) === "today"
            ).length,

            overdue: all.filter(
                entry => getStatus(entry) === "overdue"
            ).length,

            scheduled: all.filter(
                entry => getStatus(entry) === "scheduled"
            ).length,

            mastered: all.filter(
                entry => entry.mastered
            ).length,

            attempts,
            correct,

            accuracy: percentage(correct, attempts)
        };
    }

    function dailySubject() {
        const day =
            window.DeltaPlanner?.getDay?.(today()) ||
            arr(state().planning).find(
                item => item.date === today()
            );

        if (!day || day.type !== "study") {
            return null;
        }

        return {
            id: day.subjectId,
            name:
                day.subjectName ||
                DS.subjectName(day.subjectId)
        };
    }

    function matchesDailySubject(entry) {
        const subject = dailySubject();

        if (!subject) return false;

        return (
            (
                entry.subjectId &&
                String(entry.subjectId) ===
                String(subject.id)
            ) ||
            normalize(entry.subject) ===
                normalize(subject.name)
        );
    }

    function getDue(subjectId = null) {
        return entries()
            .filter(entry =>
                isDue(entry) &&
                (
                    !subjectId ||
                    String(entry.subjectId) ===
                    String(subjectId) ||
                    normalize(entry.subject) ===
                    normalize(
                        DS.subjectName(subjectId)
                    )
                )
            )
            .sort(sortEntries);
    }

    function sortEntries(a, b) {
        if (a.mastered !== b.mastered) {
            return a.mastered ? 1 : -1;
        }

        const dateOrder = String(
            a.nextReview || "9999-12-31"
        ).localeCompare(
            String(b.nextReview || "9999-12-31")
        );

        if (dateOrder !== 0) {
            return dateOrder;
        }

        return (
            num(b.sourceErrorCount) +
            num(b.wrong)
        ) - (
            num(a.sourceErrorCount) +
            num(a.wrong)
        );
    }

    /* =====================================================
       06 - RESOLUCAO DAS QUESTOES
       ===================================================== */

    async function openQuestion(id) {
        const entry = getEntry(id);

        if (!entry) return;

        if (entry.mastered) {
            DS.notify(
                "Esta questao ja foi dominada."
            );

            return;
        }

        if (
            !isDue(entry) &&
            !config().allowEarlyReview
        ) {
            DS.notify(
                "A revisao ainda nao esta disponivel."
            );

            return;
        }

        const source = getErrorSources().find(
            item => sourceId(item) === String(id)
        );

        const question = await findQuestion(
            id,
            source
        );

        if (!question) {
            DS.notify(
                "Questao indisponivel. Atualize o banco " +
                "Delta Juris e tente novamente.",
                "error"
            );

            return;
        }

        activeQuestion = {
            entryId: String(id),
            question,
            selected: null,
            startedAt: Date.now(),
            early: !isDue(entry)
        };

        lastResult = null;

        renderSession();

        $("ds-sr-session")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function submitAnswer() {
        if (!activeQuestion) return;

        if (activeQuestion.selected === null) {
            DS.notify("Selecione uma alternativa.");

            return;
        }

        const entry = getEntry(
            activeQuestion.entryId
        );

        if (!entry || entry.mastered) {
            return;
        }

        const question = activeQuestion.question;

        const selected = activeQuestion.selected;

        const correct =
            selected === question.right;

        const early = activeQuestion.early;

        const currentStage = num(entry.stage);

        const now = new Date().toISOString();

        const seconds = Math.max(
            0,
            Math.round(
                (Date.now() -
                    activeQuestion.startedAt) / 1000
            )
        );

        if (!Array.isArray(entry.history)) {
            entry.history = [];
        }

        entry.attempts = num(entry.attempts) + 1;

        if (correct) {
            entry.correct = num(entry.correct) + 1;

            /*
             * Acertos antecipados nao avancam o ciclo.
             * Isso preserva o intervalo minimo.
             */

            if (!early) {
                entry.streak = num(entry.streak) + 1;

                entry.stage = currentStage + 1;

                if (
                    entry.stage >= intervals().length
                ) {
                    entry.mastered = true;

                    entry.nextReview = null;
                } else {
                    entry.nextReview = addDays(
                        today(),
                        intervals()[entry.stage]
                    );
                }
            }
        } else {
            entry.wrong = num(entry.wrong) + 1;

            resetCycle(entry, today());
        }

        entry.lastReviewDate = today();

        entry.updatedAt = now;

        entry.history.push({
            id: DS.uid(),
            date: today(),
            createdAt: now,
            selected,
            right: question.right,
            correct,
            early,
            seconds,
            previousStage: currentStage,
            nextStage: entry.stage,
            nextReview: entry.nextReview,
            mastered: entry.mastered
        });

        lastResult = {
            question,
            selected,
            correct,
            early,
            mastered: entry.mastered,
            nextReview: entry.nextReview,
            stage: entry.stage
        };

        activeQuestion = null;

        save(
            correct
                ? "Revisao registrada com sucesso."
                : "Revisao registrada. Ciclo reiniciado."
        );

        render();
    }

    /* =====================================================
       07 - INTERFACE
       ===================================================== */

    function installStyles() {
        if ($("ds-smart-review-style")) return;

        const style = document.createElement("style");

        style.id = "ds-smart-review-style";

        style.textContent = `
            #ds-smart-reviews {
                margin-top: 24px;
                scroll-margin-top: 20px;
            }

            #ds-smart-reviews h2,
            #ds-smart-reviews h3 {
                color: #d8b66a;
            }

            .ds-sr-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(145px, 1fr));
                gap: 12px;
                margin: 20px 0;
            }

            .ds-sr-stat {
                background: #101923;
                border: 1px solid #293747;
                border-radius: 12px;
                padding: 20px 12px;
                text-align: center;
            }

            .ds-sr-stat span {
                display: block;
                font-size: 12px;
                color: #91a4ba;
                margin-bottom: 12px;
            }

            .ds-sr-stat strong {
                color: #d8b66a;
                font-size: 25px;
            }

            .ds-sr-card {
                background: #101923;
                border: 1px solid #293747;
                border-radius: 12px;
                padding: 18px;
                margin-bottom: 12px;
            }

            .ds-sr-card p {
                margin: 8px 0;
            }

            .ds-sr-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin: 14px 0;
            }

            .ds-sr-filters {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(180px, 1fr));
                gap: 12px;
                margin: 20px 0;
            }

            .ds-sr-cycle {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin: 15px 0;
            }

            .ds-sr-step {
                padding: 9px 13px;
                border: 1px solid #344252;
                border-radius: 8px;
                color: #91a4ba;
            }

            .ds-sr-step.done {
                color: #36b584;
                border-color: #36b584;
            }

            .ds-sr-step.current {
                color: #d8b66a;
                border-color: #d8b66a;
            }

            .ds-sr-option {
                display: flex;
                align-items: flex-start;
                gap: 12px;
                padding: 15px;
                margin: 10px 0;
                border: 1px solid #344252;
                border-radius: 8px;
                cursor: pointer;
                line-height: 1.6;
            }

            .ds-sr-option input {
                width: auto;
                margin-top: 5px;
            }

            .ds-sr-option.selected {
                border-color: #d8b66a;
                background: #202b36;
            }

            .ds-sr-correct {
                color: #36b584;
            }

            .ds-sr-wrong {
                color: #ef6464;
            }

            .ds-sr-muted {
                color: #91a4ba;
                font-size: 13px;
            }

            .ds-sr-settings {
                margin: 20px 0;
                padding: 15px;
                border: 1px solid #344252;
                border-radius: 10px;
            }

            .ds-sr-settings summary {
                color: #d8b66a;
                cursor: pointer;
            }

            #ds-sr-session {
                scroll-margin-top: 20px;
            }

            @media (max-width: 600px) {
                .ds-sr-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                .ds-sr-actions button {
                    flex: 1 1 auto;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function installPanel() {
        if ($("ds-smart-reviews")) return;

        const page = $("reviews");

        if (!page) return;

        const panel = document.createElement("article");

        panel.id = "ds-smart-reviews";

        panel.className = "panel";

        panel.innerHTML = `
            <h2>Revisao inteligente de questoes</h2>

            <p class="ds-sr-muted">
                Repeticao espacada integrada ao
                Caderno de erros.
            </p>

            <div class="ds-sr-actions">

                <button
                    type="button"
                    id="ds-sr-update"
                    class="primary-button">
                    Atualizar revisoes
                </button>

                <button
                    type="button"
                    id="ds-sr-start"
                    class="secondary-button">
                    Iniciar revisao
                </button>

                <button
                    type="button"
                    id="ds-sr-daily"
                    class="secondary-button">
                    Disciplina do dia
                </button>

            </div>

            <div id="ds-sr-stats"></div>

            <div id="ds-sr-settings"></div>

            <div class="ds-sr-filters">

                <label>
                    Disciplina

                    <select id="ds-sr-subject">
                        <option value="">
                            Todas
                        </option>
                    </select>
                </label>

                <label>
                    Situacao

                    <select id="ds-sr-status">

                        <option value="due">
                            Disponiveis para revisar
                        </option>

                        <option value="overdue">
                            Atrasadas
                        </option>

                        <option value="today">
                            Para hoje
                        </option>

                        <option value="scheduled">
                            Agendadas
                        </option>

                        <option value="mastered">
                            Dominadas
                        </option>

                        <option value="all">
                            Todas
                        </option>

                    </select>
                </label>

                <label>
                    Buscar assunto

                    <input
                        type="search"
                        id="ds-sr-search"
                        placeholder="Ex.: Inquerito policial">
                </label>

            </div>

            <div id="ds-sr-daily-info"></div>

            <div id="ds-sr-session"></div>

            <div id="ds-sr-list"></div>
        `;

        page.appendChild(panel);

        bindEvents();
    }

    function bindEvents() {
        $("ds-sr-update")?.addEventListener(
            "click",
            refreshImports
        );

        $("ds-sr-start")?.addEventListener(
            "click",
            () => {
                const available = filteredEntries()
                    .filter(isDue);

                if (!available.length) {
                    DS.notify(
                        "Nenhuma revisao vencida " +
                        "nos filtros selecionados."
                    );

                    return;
                }

                openQuestion(available[0].id);
            }
        );

        $("ds-sr-daily")?.addEventListener(
            "click",
            () => {
                dailyOnly = !dailyOnly;

                selectedSubject = "";

                selectedStatus = "due";

                render();
            }
        );

        $("ds-sr-subject")?.addEventListener(
            "change",
            event => {
                selectedSubject = event.target.value;

                dailyOnly = false;

                renderList();
            }
        );

        $("ds-sr-status")?.addEventListener(
            "change",
            event => {
                selectedStatus = event.target.value;

                renderList();
            }
        );

        $("ds-sr-search")?.addEventListener(
            "input",
            event => {
                searchTerm = event.target.value;

                renderList();
            }
        );
    }

    /* =====================================================
       08 - PAINEL DE INDICADORES
       ===================================================== */

    function renderStatistics() {
        const target = $("ds-sr-stats");

        if (!target) return;

        const stats = getStatistics();

        const cards = [
            ["Questoes cadastradas", stats.total],
            ["Disponiveis", stats.due],
            ["Para hoje", stats.today],
            ["Atrasadas", stats.overdue],
            ["Agendadas", stats.scheduled],
            ["Dominadas", stats.mastered],
            ["Revisoes realizadas", stats.attempts],
            ["Aproveitamento", stats.accuracy]
        ];

        target.innerHTML = `
            <div class="ds-sr-grid">

                ${cards.map(([label, value]) => `
                    <div class="ds-sr-stat">
                        <span>${esc(label)}</span>
                        <strong>${esc(value)}</strong>
                    </div>
                `).join("")}

            </div>
        `;
    }

    function renderSettings() {
        const target = $("ds-sr-settings");

        if (!target) return;

        /*
         * Evita apagar configuracoes em digitacao
         * durante atualizacoes de outros modulos.
         */

        if (
            target.contains(document.activeElement)
        ) return;

        const wasOpen =
            target.querySelector("details")?.open;

        target.innerHTML = `
            <details
                class="ds-sr-settings"
                ${wasOpen ? "open" : ""}>

                <summary>
                    Configurar intervalos de revisao
                </summary>

                <p class="ds-sr-muted">
                    Informe sete intervalos crescentes.
                    O minimo permitido e de 7 dias.
                </p>

                <div class="ds-sr-filters">

                    ${intervals().map((days, index) => `
                        <label>
                            Revisao ${index + 1}

                            <input
                                type="number"
                                id="ds-sr-interval-${index}"
                                min="7"
                                max="3650"
                                step="1"
                                value="${days}">
                        </label>
                    `).join("")}

                </div>

                <label class="ds-sr-option">

                    <input
                        type="checkbox"
                        id="ds-sr-early"
                        ${
                            config().allowEarlyReview
                                ? "checked"
                                : ""
                        }>

                    Permitir revisao antecipada sem
                    avancar o ciclo em caso de acerto.

                </label>

                <div class="ds-sr-actions">

                    <button
                        type="button"
                        id="ds-sr-save-settings"
                        class="primary-button">
                        Salvar intervalos
                    </button>

                    <button
                        type="button"
                        id="ds-sr-reset-settings"
                        class="secondary-button">
                        Restaurar padrao
                    </button>

                </div>

                <p class="ds-sr-muted">
                    As alteracoes valem para os
                    proximos agendamentos. Datas
                    existentes sao preservadas.
                </p>

            </details>
        `;

        $("ds-sr-save-settings")?.addEventListener(
            "click",
            saveSettings
        );

        $("ds-sr-reset-settings")?.addEventListener(
            "click",
            () => {
                DEFAULT_INTERVALS.forEach(
                    (days, index) => {
                        $(
                            "ds-sr-interval-" + index
                        ).value = days;
                    }
                );
            }
        );
    }

    function saveSettings() {
        const values = DEFAULT_INTERVALS.map(
            (_, index) => Number(
                $("ds-sr-interval-" + index)?.value
            )
        );

        const valid = values.every(
            (value, index) =>
                Number.isInteger(value) &&
                value >= 7 &&
                value <= 3650 &&
                (
                    index === 0 ||
                    value > values[index - 1]
                )
        );

        if (!valid) {
            DS.notify(
                "Informe intervalos crescentes " +
                "entre 7 e 3650 dias.",
                "error"
            );

            return;
        }

        config().intervals = values;

        config().allowEarlyReview =
            Boolean($("ds-sr-early")?.checked);

        save("Configuracoes de revisao salvas.");

        render();
    }

    /* =====================================================
       09 - FILTROS E LISTAGEM
       ===================================================== */

    function renderSubjects() {
        const select = $("ds-sr-subject");

        if (!select) return;

        const subjects = [
            ...new Set(
                entries().map(
                    entry => entry.subject
                )
            )
        ].sort((a, b) =>
            a.localeCompare(b, "pt-BR")
        );

        select.innerHTML = `
            <option value="">Todas</option>

            ${subjects.map(subject => `
                <option value="${esc(subject)}">
                    ${esc(subject)}
                </option>
            `).join("")}
        `;

        select.value = selectedSubject;

        if ($("ds-sr-status")) {
            $("ds-sr-status").value =
                selectedStatus;
        }
    }

    function filteredEntries() {
        return entries()
            .filter(entry => {
                const status = getStatus(entry);

                if (
                    selectedSubject &&
                    entry.subject !== selectedSubject
                ) return false;

                if (
                    dailyOnly &&
                    !matchesDailySubject(entry)
                ) return false;

                if (
                    selectedStatus === "due" &&
                    !isDue(entry)
                ) return false;

                if (
                    selectedStatus !== "all" &&
                    selectedStatus !== "due" &&
                    selectedStatus !== status
                ) return false;

                const search = normalize(
                    entry.subject + " " +
                    entry.topic + " " +
                    entry.id
                );

                if (
                    searchTerm &&
                    !search.includes(
                        normalize(searchTerm)
                    )
                ) return false;

                return true;
            })
            .sort(sortEntries);
    }

    function statusLabel(entry) {
        const labels = {
            overdue: "Atrasada",
            today: "Revisar hoje",
            scheduled: "Agendada",
            mastered: "Dominada",
            invalid: "Data indisponivel"
        };

        return labels[getStatus(entry)];
    }

    function renderCycle(entry) {
        return `
            <div class="ds-sr-cycle">

                ${intervals().map((days, index) => {
                    let css = "";

                    if (
                        entry.mastered ||
                        index < num(entry.stage)
                    ) {
                        css = "done";
                    } else if (
                        index === num(entry.stage)
                    ) {
                        css = "current";
                    }

                    return `
                        <span class="ds-sr-step ${css}">
                            ${days}d
                        </span>
                    `;
                }).join("")}

            </div>
        `;
    }

    function renderList() {
        const target = $("ds-sr-list");

        if (!target) return;

        const list = filteredEntries();

        const daily = dailySubject();

        if ($("ds-sr-daily-info")) {
            $("ds-sr-daily-info").textContent =
                dailyOnly
                    ? (
                        daily
                            ? "Filtro ativo: " + daily.name
                            : "Nenhuma disciplina de estudo " +
                              "planejada para hoje."
                    )
                    : "";
        }

        if (!list.length) {
            target.innerHTML = `
                <div class="empty-state">

                    Nenhuma questao encontrada
                    para os filtros selecionados.

                </div>
            `;

            return;
        }

        target.innerHTML = `
            <h3>
                Questoes de revisao (${list.length})
            </h3>

            ${list.map(entry => {
                const due = isDue(entry);

                const canReview =
                    !entry.mastered &&
                    (
                        due ||
                        config().allowEarlyReview
                    );

                const history = arr(entry.history)
                    .slice()
                    .reverse();

                return `
                    <div class="ds-sr-card">

                        <h3>${esc(entry.subject)}</h3>

                        <p>${esc(entry.topic)}</p>

                        <p class="ds-sr-muted">
                            ID: ${esc(entry.id)}
                            |
                            ${esc(statusLabel(entry))}
                        </p>

                        <p>
                            Proxima revisao:
                            <strong>
                                ${entry.mastered
                                    ? "Ciclo concluido"
                                    : formatDate(
                                        entry.nextReview
                                    )}
                            </strong>
                        </p>

                        <p class="ds-sr-muted">
                            Erros de origem:
                            ${num(entry.sourceErrorCount)}
                            |
                            Erros em revisoes:
                            ${num(entry.wrong)}
                            |
                            Acertos consecutivos:
                            ${num(entry.streak)}
                        </p>

                        ${renderCycle(entry)}

                        <div class="ds-sr-actions">

                            ${canReview ? `
                                <button
                                    type="button"
                                    class="primary-button"
                                    data-sr-open="${esc(entry.id)}">

                                    ${due
                                        ? "Revisar questao"
                                        : "Antecipar revisao"}

                                </button>
                            ` : ""}

                        </div>

                        <details>

                            <summary>
                                Historico de revisoes
                                (${history.length})
                            </summary>

                            ${history.length
                                ? history.map(item => `
                                    <p class="${
                                        item.correct
                                            ? "ds-sr-correct"
                                            : "ds-sr-wrong"
                                    }">

                                        ${formatDate(item.date)}
                                        —
                                        ${item.correct
                                            ? "Acerto"
                                            : "Erro"}

                                        ${item.early
                                            ? " (antecipada)"
                                            : ""}

                                    </p>
                                `).join("")
                                : `
                                    <p class="ds-sr-muted">
                                        Nenhuma revisao realizada.
                                    </p>
                                `
                            }

                        </details>

                        <details>

                            <summary>
                                Anotacoes pessoais
                            </summary>

                            <textarea
                                rows="4"
                                data-sr-note="${esc(entry.id)}"
                                placeholder="Registre sua dificuldade..."
                            >${esc(entry.notes || "")}</textarea>

                            <button
                                type="button"
                                class="secondary-button"
                                data-sr-save-note="${esc(entry.id)}">

                                Salvar anotacao

                            </button>

                        </details>

                    </div>
                `;
            }).join("")}
        `;

        target.querySelectorAll(
            "[data-sr-open]"
        ).forEach(button => {
            button.addEventListener(
                "click",
                () => openQuestion(
                    button.dataset.srOpen
                )
            );
        });

        target.querySelectorAll(
            "[data-sr-save-note]"
        ).forEach(button => {
            button.addEventListener(
                "click",
                () => {
                    const id =
                        button.dataset.srSaveNote;

                    const entry = getEntry(id);

                    const field = [
                        ...target.querySelectorAll(
                            "[data-sr-note]"
                        )
                    ].find(
                        item =>
                            item.dataset.srNote === id
                    );

                    if (!entry || !field) return;

                    entry.notes = field.value;

                    save("Anotacao salva.");
                }
            );
        });
    }

    /* =====================================================
       10 - SESSAO INTERATIVA
       ===================================================== */

    function renderSession() {
        const target = $("ds-sr-session");

        if (!target) return;

        if (activeQuestion) {
            const question =
                activeQuestion.question;

            target.innerHTML = `
                <div class="ds-sr-card">

                    <h3>Revisao em andamento</h3>

                    <p class="ds-sr-muted">
                        ${esc(question.disc)}
                        |
                        ${esc(question.topic)}
                        |
                        ${esc(question.bank)}
                    </p>

                    ${activeQuestion.early ? `
                        <p class="ds-sr-muted">
                            Revisao antecipada.
                            Um acerto nao altera
                            o proximo agendamento.
                        </p>
                    ` : ""}

                    <p style="
                        white-space:pre-wrap;
                        line-height:1.7;
                    ">${esc(question.prompt)}</p>

                    ${question.opts.map(
                        (option, index) => `
                            <label class="ds-sr-option ${
                                activeQuestion.selected === index
                                    ? "selected"
                                    : ""
                            }">

                                <input
                                    type="radio"
                                    name="ds-sr-answer"
                                    value="${index}"
                                    ${
                                        activeQuestion.selected === index
                                            ? "checked"
                                            : ""
                                    }>

                                <span>
                                    ${String.fromCharCode(65 + index)}.
                                    ${esc(option)}
                                </span>

                            </label>
                        `
                    ).join("")}

                    <div class="ds-sr-actions">

                        <button
                            type="button"
                            id="ds-sr-submit"
                            class="primary-button">

                            Confirmar resposta

                        </button>

                        <button
                            type="button"
                            id="ds-sr-cancel"
                            class="secondary-button">

                            Cancelar

                        </button>

                    </div>

                </div>
            `;

            target.querySelectorAll(
                'input[name="ds-sr-answer"]'
            ).forEach(input => {
                input.addEventListener(
                    "change",
                    () => {
                        activeQuestion.selected =
                            Number(input.value);

                        target.querySelectorAll(
                            ".ds-sr-option"
                        ).forEach(label => {
                            label.classList.toggle(
                                "selected",
                                Boolean(
                                    label.querySelector(
                                        "input:checked"
                                    )
                                )
                            );
                        });
                    }
                );
            });

            $("ds-sr-submit")?.addEventListener(
                "click",
                submitAnswer
            );

            $("ds-sr-cancel")?.addEventListener(
                "click",
                () => {
                    activeQuestion = null;

                    renderSession();
                }
            );

            return;
        }

        if (lastResult) {
            renderResult(target);

            return;
        }

        target.innerHTML = "";
    }

    function renderResult(target) {
        const result = lastResult;

        const question = result.question;

        target.innerHTML = `
            <div class="ds-sr-card">

                <h3 class="${
                    result.correct
                        ? "ds-sr-correct"
                        : "ds-sr-wrong"
                }">

                    ${result.correct
                        ? "Resposta correta!"
                        : "Resposta incorreta!"}

                </h3>

                <p>
                    Sua resposta:
                    ${esc(
                        question.opts[result.selected]
                    )}
                </p>

                <p class="ds-sr-correct">

                    Gabarito:
                    ${esc(
                        question.opts[question.right]
                    )}

                </p>

                <h3>Comentario juridico</h3>

                <p style="white-space:pre-wrap">
                    ${esc(
                        question.comment ||
                        "Comentario indisponivel."
                    )}
                </p>

                ${question.legalBasis ? `
                    <h3>Fundamentacao legal</h3>

                    <p>
                        ${esc(question.legalBasis)}
                    </p>
                ` : ""}

                ${question.optionComments.length ? `
                    <details>

                        <summary>
                            Analise das alternativas
                        </summary>

                        ${question.optionComments.map(
                            (comment, index) => `
                                <p>

                                    <strong>
                                        ${String.fromCharCode(65 + index)}.
                                    </strong>

                                    ${esc(comment)}

                                </p>
                            `
                        ).join("")}

                    </details>
                ` : ""}

                <hr>

                <p>

                    ${result.mastered
                        ? "Parabens! Questao dominada."
                        : "Proxima revisao: " +
                          formatDate(result.nextReview)}

                </p>

                ${!result.correct ? `
                    <p class="ds-sr-muted">
                        O ciclo foi reiniciado.
                    </p>
                ` : ""}

                <div class="ds-sr-actions">

                    <button
                        type="button"
                        id="ds-sr-next"
                        class="primary-button">

                        Proxima revisao

                    </button>

                    <button
                        type="button"
                        id="ds-sr-close"
                        class="secondary-button">

                        Encerrar revisao

                    </button>

                </div>

            </div>
        `;

        $("ds-sr-next")?.addEventListener(
            "click",
            () => {
                lastResult = null;

                const next = filteredEntries()
                    .find(isDue);

                if (!next) {
                    renderSession();

                    DS.notify(
                        "Nenhuma outra revisao disponivel."
                    );

                    return;
                }

                openQuestion(next.id);
            }
        );

        $("ds-sr-close")?.addEventListener(
            "click",
            () => {
                lastResult = null;

                renderSession();
            }
        );
    }

    /* =====================================================
       11 - INTEGRACAO COM A MISSAO DIARIA
       ===================================================== */

    function renderDailyNotice() {
        const page = $("daily");

        if (!page) return;

        let panel = $("ds-sr-daily-notice");

        if (!panel) {
            panel = document.createElement("article");

            panel.id = "ds-sr-daily-notice";

            panel.className = "panel";

            page.appendChild(panel);
        }

        const subject = dailySubject();

        if (!subject) {
            panel.hidden = true;

            return;
        }

        const available = entries().filter(
            entry =>
                isDue(entry) &&
                matchesDailySubject(entry)
        );

        panel.hidden = false;

        panel.innerHTML = `
            <h2>Revisao inteligente do dia</h2>

            <p>${esc(subject.name)}</p>

            <p>

                <strong>
                    ${available.length}
                </strong>

                questao(oes) disponivel(is)
                para revisao.

            </p>

            <p class="ds-sr-muted">

                Utilize parte do bloco diario
                de questoes para realizar as revisoes.

                A tarefa continua sendo finalizada
                exclusivamente por marcacao manual.

            </p>

            <button
                type="button"
                id="ds-sr-open-daily"
                class="secondary-button">

                Acessar revisoes da disciplina

            </button>
        `;

        $("ds-sr-open-daily")?.addEventListener(
            "click",
            () => {
                dailyOnly = true;

                selectedSubject = "";

                selectedStatus = "due";

                searchTerm = "";

                DS.navigate("reviews");

                render();

                $("ds-smart-reviews")?.scrollIntoView({
                    behavior: "smooth"
                });
            }
        );
    }

    /* =====================================================
       12 - ATUALIZACAO E INICIALIZACAO
       ===================================================== */

    function render() {
        if (!DS) return;

        ensureState();

        installPanel();

        renderStatistics();

        renderSettings();

        renderSubjects();

        renderList();

        renderSession();

        renderDailyNotice();
    }

    function onUpdated() {
        if (!DS) return;

        const result = importErrors();

        if (result.changed) {
            /*
             * Evita chamar commit novamente dentro
             * do evento delta:updated.
             */

            DS.saveState();
        }

        render();
    }

    function init() {
        if (initialized) return;

        DS = window.DeltaStudy;

        if (
            !DS ||
            typeof DS.getState !== "function" ||
            !DS.getState()
        ) return;

        initialized = true;

        ensureState();

        installStyles();

        installPanel();

        importErrors();

        DS.saveState();

        render();

        document.addEventListener(
            "delta:updated",
            onUpdated
        );

        document.addEventListener(
            "delta:page",
            () => {
                onUpdated();
            }
        );

        console.log(
            "DELTA STUDY - Smart Reviews " +
            VERSION +
            " carregado."
        );
    }

    /* =====================================================
       13 - API PUBLICA
       ===================================================== */

    window.DeltaSmartReviews = Object.freeze({
        version: VERSION,
        init,
        render,
        importErrors,
        refresh: refreshImports,
        getEntries: entries,
        getDue,
        getStatistics,
        getIntervals: intervals,
        openQuestion
    });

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
