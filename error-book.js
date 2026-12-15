
/* =========================================================
   DELTA STUDY
   MISSÃO 16.7 — CADERNO INTELIGENTE DE ERROS
   Arquivo: error-book.js
   Versão: 1.0
   Integração: Delta Juris 4.0
   ========================================================= */

(() => {
    "use strict";

    const VERSION = "1.0";
    const MODULE = "error-book-v1";

    let DS;
    let initialized = false;
    let activeQuestion = null;
    let selectedAnswer = null;
    let answered = false;
    let lastWarnings = [];

    const filters = {
        discipline: "",
        bank: "",
        status: "pending",
        search: ""
    };

    const $ = id => document.getElementById(id);

    const arr = value =>
        Array.isArray(value) ? value : [];

    const num = value =>
        Math.max(0, Number(value) || 0);

    const esc = value =>
        String(value ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[c]);

    function normalize(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function state() {
        return DS.getState();
    }

    function today() {
        return DS.today();
    }

    function now() {
        return new Date().toISOString();
    }

    function notebook() {
        const s = state();

        if (!Array.isArray(s.errorNotebook)) {
            s.errorNotebook = [];
        }

        return s.errorNotebook;
    }

    function entries() {
        return notebook().filter(
            item => item.module === MODULE
        );
    }

    function notify(message, type = "success") {
        DS.notify(message, type);
    }

    function save(message) {
        DS.commit(message);
    }

    function dateLabel(date) {
        if (!date) return "—";

        const value = String(date).slice(0, 10);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            return "—";
        }

        return value.split("-").reverse().join("/");
    }

    function subjectIdFor(discipline, fallback) {
        const subject = arr(state().subjects).find(
            item => normalize(item.name) ===
                normalize(discipline)
        );

        return subject?.id || fallback || null;
    }

    /* =====================================================
       01 — NORMALIZAÇÃO DAS QUESTÕES
       ===================================================== */

    function normalizeQuestion(raw, fallback = {}) {
        if (!raw || typeof raw !== "object") {
            return null;
        }

        const options = raw.opts ||
            raw.options ||
            raw.alternatives;

        const correct = raw.right ??
            raw.correctIndex ??
            raw.correctAnswer;

        const id = raw.id ??
            raw.questionId ??
            fallback.questionId;

        const prompt = raw.prompt ||
            raw.statement ||
            raw.enunciado;

        if (
            !id ||
            !prompt ||
            !Array.isArray(options) ||
            options.length < 2 ||
            correct === null ||
            correct === undefined ||
            correct === "" ||
            typeof correct === "boolean" ||
            !Number.isInteger(Number(correct)) ||
            Number(correct) < 0 ||
            Number(correct) >= options.length
        ) {
            return null;
        }

        return {
            id: String(id),
            title: raw.title || raw.topic || "Questão",
            disc: raw.disc ||
                raw.discipline ||
                fallback.discipline ||
                "Não classificada",
            topic: raw.topic ||
                fallback.topic ||
                "Assunto não informado",
            subtopic: raw.subtopic || "",
            bank: raw.bank ||
                fallback.bank ||
                "Não informada",
            difficulty: raw.difficulty || "",
            prompt: String(prompt),
            opts: options.map(option => {
                if (typeof option === "object") {
                    return String(
                        option.text ||
                        option.label ||
                        ""
                    );
                }

                return String(option);
            }),
            right: Number(correct),
            comment: raw.comment ||
                raw.explanation ||
                "",
            optionComments: arr(raw.optionComments),
            legalBasis: raw.legalBasis ||
                raw.reference ||
                "",
            sources: arr(raw.sources)
        };
    }

    function questionBank() {
        const integration = window.DeltaIntegration;

        if (
            !integration ||
            typeof integration.filter !== "function"
        ) {
            return [];
        }

        try {
            const result = integration.filter({});

            return arr(result).map(q =>
                normalizeQuestion(q)
            ).filter(Boolean);

        } catch (error) {
            console.warn(
                "Delta Study — Caderno de erros:",
                error
            );

            return [];
        }
    }

    /* =====================================================
       02 — IMPORTAÇÃO DOS HISTÓRICOS
       ===================================================== */

    function getAnswerDetails(record) {
        const candidates = [
            record.answers,
            record.details,
            record.detailedAnswers,
            record.results,
            record.detalhes,
            record.responses
        ];

        return candidates.find(
            value => Array.isArray(value) &&
                value.length > 0
        ) || [];
    }

    function answerIndex(value) {
        if (
            value === null ||
            value === undefined ||
            value === "" ||
            typeof value === "boolean"
        ) {
            return null;
        }

        if (
            typeof value === "string" &&
            /^[A-E]$/i.test(value.trim())
        ) {
            return value.trim()
                .toUpperCase()
                .charCodeAt(0) - 65;
        }

        const index = Number(value);

        return Number.isInteger(index) &&
            index >= 0 ? index : null;
    }

    function resolveQuestion(
        detail,
        record,
        index,
        bankMap
    ) {
        if (!detail || typeof detail !== "object") {
            return null;
        }

        const embedded =
            detail.question ||
            detail.q ||
            detail.questao ||
            arr(record.questions)[index] ||
            arr(record.items)[index] ||
            detail;

        const questionId =
            detail.questionId ??
            detail.question_id ??
            detail.qid ??
            embedded?.id ??
            detail.id;

        const fallback = {
            questionId,
            discipline: detail.disc ||
                detail.discipline ||
                "",
            topic: detail.topic ||
                record.topic ||
                "",
            bank: detail.bank ||
                record.bank ||
                ""
        };

        const fromBank = bankMap.get(
            String(questionId || "")
        );

        return fromBank ||
            normalizeQuestion(embedded, fallback) ||
            normalizeQuestion(detail, fallback);
    }

    function getSelectedAnswer(detail) {
        return answerIndex(
            detail.selected ??
            detail.selectedAnswer ??
            detail.selectedIndex ??
            detail.answerIndex ??
            detail.userAnswer ??
            detail.userIndex ??
            detail.chosen ??
            detail.answer ??
            detail.resposta
        );
    }

    function isWrong(detail, question) {
        const status = normalize(
            detail.status ||
            detail.result ||
            detail.outcome
        );

        if (
            detail.blank === true ||
            detail.isBlank === true ||
            ["blank", "em branco", "unanswered"]
                .includes(status)
        ) {
            return false;
        }

        const selected = getSelectedAnswer(detail);

        if (selected !== null) {
            if (selected >= question.opts.length) {
                return false;
            }

            return selected !== question.right;
        }

        return [
            "wrong",
            "incorrect",
            "erro",
            "errada",
            "incorreta"
        ].includes(status);
    }

    function registerError(question, event) {
        let item = entries().find(
            entry => entry.questionId === question.id
        );

        if (!item) {
            item = {
                id: DS.uid(),
                module: MODULE,
                questionId: question.id,
                subjectId: subjectIdFor(
                    question.disc,
                    event.subjectId
                ),
                discipline: question.disc,
                topic: question.topic,
                bank: question.bank,
                difficulty: question.difficulty,
                question: { ...question },
                date: event.date || today(),
                firstErrorAt: event.date || today(),
                lastErrorAt: event.date || today(),
                errorCount: 0,
                reviewAttempts: 0,
                reviewCorrect: 0,
                reviewWrong: 0,
                mastered: false,
                masteredAt: null,
                notes: "",
                events: [],
                reviewHistory: [],
                createdAt: now(),
                updatedAt: now()
            };

            notebook().push(item);
        }

        if (!Array.isArray(item.events)) {
            item.events = [];
        }

        if (
            item.events.some(
                old => old.id === event.id
            )
        ) {
            return false;
        }

        item.events.push(event);

        item.errorCount = num(item.errorCount) + 1;

        const eventDate = event.date || today();

        if (
            !item.lastErrorAt ||
            eventDate >= item.lastErrorAt
        ) {
            item.lastErrorAt = eventDate;
        }

        if (
            !item.firstErrorAt ||
            eventDate < item.firstErrorAt
        ) {
            item.firstErrorAt = eventDate;
        }

        if (
            !item.masteredAt ||
            eventDate >= String(
                item.masteredAt
            ).slice(0, 10)
        ) {
            item.mastered = false;
            item.masteredAt = null;
        }

        item.question = { ...question };
        item.updatedAt = now();

        return true;
    }

    function scanHistory() {
        const bankMap = new Map(
            questionBank().map(q => [q.id, q])
        );

        let imported = 0;
        const warnings = [];

        const collections = [
            {
                source: "quiz",
                records: arr(state().questions)
            },
            {
                source: "simulation",
                records: arr(state().simulations)
            }
        ];

        collections.forEach(collection => {
            collection.records.forEach(record => {
                const details = getAnswerDetails(record);

                if (
                    details.length === 0 &&
                    num(record.wrong) > 0
                ) {
                    warnings.push(
                        `${collection.source} — ${
                            dateLabel(record.date)
                        }: registro sem respostas individuais.`
                    );

                    return;
                }

                let recognizedErrors = 0;

                details.forEach((detail, index) => {
                    const question = resolveQuestion(
                        detail,
                        record,
                        index,
                        bankMap
                    );

                    if (!question) return;

                    if (!isWrong(detail, question)) {
                        return;
                    }

                    recognizedErrors++;

                    if (!record.id) {
                        warnings.push(
                            "Registro sem identificador estável."
                        );

                        return;
                    }

                    const event = {
                        id: [
                            collection.source,
                            record.id,
                            question.id,
                            index
                        ].join(":"),
                        source: collection.source,
                        recordId: record.id,
                        subjectId: record.subjectId || null,
                        date: record.date || today(),
                        selected: getSelectedAnswer(detail),
                        correct: question.right
                    };

                    if (registerError(question, event)) {
                        imported++;
                    }
                });

                if (
                    details.length > 0 &&
                    recognizedErrors < num(record.wrong)
                ) {
                    warnings.push(
                        `${collection.source} — ${
                            dateLabel(record.date)
                        }: ${
                            recognizedErrors
                        } de ${
                            record.wrong
                        } erros identificados.`
                    );
                }
            });
        });

        lastWarnings = [...new Set(warnings)];

        if (imported > 0) {
            DS.saveState();
        }

        return imported;
    }

    async function importErrors() {
        const button = $("ds-eb-import");

        if (button) {
            button.disabled = true;
            button.textContent = "Importando...";
        }

        try {
            const integration = window.DeltaIntegration;

            if (
                integration &&
                typeof integration.load === "function"
            ) {
                try {
                    await integration.load(false);
                } catch (error) {
                    console.warn(
                        "Banco indisponível. Usando histórico local.",
                        error
                    );
                }
            }

            const imported = scanHistory();

            render();

            notify(
                imported > 0
                    ? `${imported} novos erros importados.`
                    : "Nenhum novo erro identificado."
            );

        } catch (error) {
            console.error(error);

            notify(
                "Não foi possível importar os erros.",
                "error"
            );

        } finally {
            const current = $("ds-eb-import");

            if (current) {
                current.disabled = false;
                current.textContent = "Atualizar caderno";
            }
        }
    }

    /* =====================================================
       03 — ESTATÍSTICAS
       ===================================================== */

    function statistics() {
        const items = entries();

        const total = items.length;

        const mastered = items.filter(
            item => item.mastered === true
        ).length;

        const pending = total - mastered;

        const errors = items.reduce(
            (sum, item) =>
                sum + num(item.errorCount),
            0
        );

        const attempts = items.reduce(
            (sum, item) =>
                sum + num(item.reviewAttempts),
            0
        );

        const correct = items.reduce(
            (sum, item) =>
                sum + num(item.reviewCorrect),
            0
        );

        return {
            total,
            mastered,
            pending,
            errors,
            attempts,
            correct,
            masteryRate: total
                ? mastered / total * 100
                : 0,
            reviewAccuracy: attempts
                ? correct / attempts * 100
                : 0
        };
    }

    function ranking() {
        const map = new Map();

        entries().forEach(item => {
            const key =
                item.discipline + " — " + item.topic;

            const current = map.get(key) || {
                name: key,
                errors: 0,
                pending: 0
            };

            current.errors += num(item.errorCount);

            if (!item.mastered) {
                current.pending++;
            }

            map.set(key, current);
        });

        return [...map.values()].sort(
            (a, b) => b.errors - a.errors
        );
    }

    function percentage(value) {
        return Number(value || 0)
            .toFixed(1)
            .replace(".", ",") + "%";
    }

    function filteredEntries() {
        const search = normalize(filters.search);

        return entries().filter(item => {
            if (
                filters.discipline &&
                item.discipline !== filters.discipline
            ) return false;

            if (
                filters.bank &&
                item.bank !== filters.bank
            ) return false;

            if (
                filters.status === "pending" &&
                item.mastered
            ) return false;

            if (
                filters.status === "mastered" &&
                !item.mastered
            ) return false;

            if (
                filters.status === "recurrent" &&
                num(item.errorCount) < 2
            ) return false;

            if (search) {
                const text = normalize([
                    item.discipline,
                    item.topic,
                    item.question?.prompt,
                    item.question?.subtopic,
                    item.notes
                ].join(" "));

                if (!text.includes(search)) {
                    return false;
                }
            }

            return true;

        }).sort((a, b) =>
            num(b.errorCount) - num(a.errorCount) ||
            String(b.lastErrorAt).localeCompare(
                String(a.lastErrorAt)
            )
        );
    }

    /* =====================================================
       04 — RESOLUÇÃO DAS QUESTÕES
       ===================================================== */

    function findEntry(id) {
        return entries().find(
            item => item.id === id
        );
    }

    function openQuestion(id) {
        const item = findEntry(id);

        if (!item || !item.question) return;

        activeQuestion = id;
        selectedAnswer = null;
        answered = false;

        renderQuestion();

        $("ds-eb-question")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function renderQuestion() {
        const container = $("ds-eb-question");

        if (!container) return;

        const item = findEntry(activeQuestion);

        if (!item) {
            container.innerHTML = "";
            return;
        }

        const q = item.question;

        const options = arr(q.opts).map(
            (option, index) => {
                let cls = "";

                if (answered && index === q.right) {
                    cls = "ds-eb-correct";
                } else if (
                    answered &&
                    index === selectedAnswer
                ) {
                    cls = "ds-eb-wrong";
                } else if (index === selectedAnswer) {
                    cls = "ds-eb-selected";
                }

                return `
                    <button
                        type="button"
                        class="ds-eb-option ${cls}"
                        data-eb-action="answer"
                        data-index="${index}"
                        ${answered ? "disabled" : ""}
                    >
                        <strong>
                            ${String.fromCharCode(65 + index)}.
                        </strong>
                        ${esc(option)}
                    </button>
                `;
            }
        ).join("");

        const result = answered
            ? renderExplanation(q)
            : "";

        container.innerHTML = `
            <div class="ds-eb-review">
                <div class="ds-eb-header">
                    <div>
                        <h3>Revisão de questão</h3>
                        <p class="text-muted">
                            ${esc(item.discipline)}
                            • ${esc(item.bank)}
                        </p>
                    </div>

                    <button
                        type="button"
                        class="secondary-button"
                        data-eb-action="close"
                    >
                        Fechar
                    </button>
                </div>

                <p class="ds-eb-prompt">
                    ${esc(q.prompt)}
                </p>

                <div class="ds-eb-options">
                    ${options}
                </div>

                ${!answered ? `
                    <button
                        type="button"
                        class="primary-button"
                        data-eb-action="confirm"
                        ${selectedAnswer === null
                            ? "disabled"
                            : ""}
                    >
                        Confirmar resposta
                    </button>
                ` : ""}

                ${result}
            </div>
        `;
    }

    function safeSource(url) {
        try {
            const parsed = new URL(url);

            if (
                parsed.protocol !== "https:" &&
                parsed.protocol !== "http:"
            ) return "";

            return parsed.href;

        } catch {
            return "";
        }
    }

    function renderExplanation(q) {
        const correct = selectedAnswer === q.right;

        const comments = arr(q.optionComments)
            .map((comment, index) => `
                <p>
                    <strong>
                        ${String.fromCharCode(65 + index)}.
                    </strong>
                    ${esc(comment)}
                </p>
            `).join("");

        const sources = arr(q.sources)
            .map(source => {
                const url = safeSource(source?.url);

                if (!url) return "";

                return `
                    <p>
                        <a
                            href="${esc(url)}"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            ${esc(source.title ||
                                source.name ||
                                "Consultar fonte")}
                        </a>
                    </p>
                `;
            }).join("");

        return `
            <div class="ds-eb-explanation">
                <h3 class="${
                    correct
                        ? "text-success"
                        : "text-danger"
                }">
                    ${
                        correct
                            ? "Resposta correta!"
                            : "Resposta incorreta."
                    }
                </h3>

                <p>
                    <strong>Gabarito:</strong>
                    ${esc(q.opts[q.right])}
                </p>

                <h4>Comentário jurídico</h4>

                <p>
                    ${esc(q.comment ||
                        "Comentário não disponível.")}
                </p>

                <h4>Fundamentação legal</h4>

                <p>
                    ${esc(q.legalBasis ||
                        "Fundamentação não informada.")}
                </p>

                ${comments ? `
                    <details>
                        <summary>
                            Análise das alternativas
                        </summary>
                        ${comments}
                    </details>
                ` : ""}

                ${sources ? `
                    <details>
                        <summary>Fontes</summary>
                        ${sources}
                    </details>
                ` : ""}

                <p class="text-muted">
                    O acerto não marca automaticamente
                    a questão como dominada.
                </p>

                <button
                    type="button"
                    class="secondary-button"
                    data-eb-action="close"
                >
                    Voltar ao caderno
                </button>
            </div>
        `;
    }

    function confirmAnswer() {
        if (
            answered ||
            selectedAnswer === null
        ) return;

        const item = findEntry(activeQuestion);

        if (!item) return;

        const q = item.question;

        const correct =
            selectedAnswer === q.right;

        answered = true;

        item.reviewAttempts =
            num(item.reviewAttempts) + 1;

        if (!Array.isArray(item.reviewHistory)) {
            item.reviewHistory = [];
        }

        const attempt = {
            id: DS.uid(),
            date: today(),
            timestamp: now(),
            selected: selectedAnswer,
            correctAnswer: q.right,
            correct
        };

        item.reviewHistory.push(attempt);

        if (correct) {
            item.reviewCorrect =
                num(item.reviewCorrect) + 1;

        } else {
            item.reviewWrong =
                num(item.reviewWrong) + 1;

            registerError(q, {
                id: "review:" + attempt.id,
                source: "error-book",
                date: today(),
                selected: selectedAnswer,
                correct: q.right
            });
        }

        item.lastReviewAt = now();
        item.updatedAt = now();

        save(
            correct
                ? "Acerto registrado na revisão."
                : "Novo erro registrado no caderno."
        );

        render();
    }

    /* =====================================================
       05 — ANOTAÇÕES E DOMÍNIO MANUAL
       ===================================================== */

    function saveNotes(id) {
        const item = findEntry(id);
        const input = $("ds-eb-note-" + id);

        if (!item || !input) return;

        item.notes = input.value.trim();
        item.updatedAt = now();

        save("Anotação salva.");
    }

    function toggleMastered(id) {
        const item = findEntry(id);

        if (!item) return;

        item.mastered = !item.mastered;

        item.masteredAt = item.mastered
            ? now()
            : null;

        item.updatedAt = now();

        save(
            item.mastered
                ? "Questão marcada como dominada."
                : "Questão devolvida às revisões."
        );

        render();
    }

    /* =====================================================
       06 — INTERFACE
       ===================================================== */

    function installStyles() {
        if ($("ds-error-book-style")) return;

        const style = document.createElement("style");

        style.id = "ds-error-book-style";

        style.textContent = `
            #ds-error-book {
                margin-top: 24px;
                margin-bottom: 24px;
            }

            #ds-error-book h2,
            #ds-error-book h3 {
                color: #d8b66a;
            }

            .ds-eb-grid {
                display: grid;
                grid-template-columns:
                    repeat(4, minmax(0, 1fr));
                gap: 14px;
                margin: 20px 0;
            }

            .ds-eb-stat {
                background: #101923;
                border: 1px solid #293647;
                border-radius: 12px;
                padding: 20px 12px;
                text-align: center;
            }

            .ds-eb-stat span {
                display: block;
                font-size: 13px;
                color: #9caec3;
                margin-bottom: 10px;
            }

            .ds-eb-stat strong {
                display: block;
                font-size: 25px;
                color: #d8b66a;
            }

            .ds-eb-filters {
                display: grid;
                grid-template-columns:
                    repeat(2, minmax(0, 1fr));
                gap: 12px;
                margin: 20px 0;
            }

            .ds-eb-filters label {
                display: block;
            }

            .ds-eb-filters input,
            .ds-eb-filters select {
                width: 100%;
                margin-top: 6px;
            }

            .ds-eb-card {
                border: 1px solid #293647;
                border-left: 4px solid #ef6464;
                border-radius: 10px;
                background: #192433;
                padding: 18px;
                margin: 14px 0;
            }

            .ds-eb-card.ds-eb-mastered {
                border-left-color: #36b584;
            }

            .ds-eb-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
            }

            .ds-eb-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin-top: 15px;
            }

            .ds-eb-card textarea {
                width: 100%;
                min-height: 90px;
                margin: 10px 0;
            }

            .ds-eb-tag {
                display: inline-block;
                padding: 5px 10px;
                background: #303b4a;
                border-radius: 20px;
                font-size: 12px;
                color: #d8b66a;
            }

            .ds-eb-ranking {
                background: #101923;
                padding: 18px;
                border-radius: 10px;
                margin: 20px 0;
            }

            .ds-eb-track {
                height: 7px;
                background: #293647;
                border-radius: 20px;
                overflow: hidden;
                margin: 8px 0 16px;
            }

            .ds-eb-fill {
                height: 100%;
                background: #d8b66a;
                border-radius: 20px;
            }

            .ds-eb-review {
                border: 1px solid #d8b66a;
                border-radius: 12px;
                padding: 20px;
                margin: 20px 0;
                background: #101923;
            }

            .ds-eb-prompt {
                font-size: 16px;
                line-height: 1.7;
                white-space: pre-wrap;
                margin: 20px 0;
            }

            .ds-eb-options {
                display: grid;
                gap: 10px;
                margin: 20px 0;
            }

            .ds-eb-option {
                display: block;
                width: 100%;
                text-align: left;
                padding: 15px;
                color: #e2e8f0;
                background: #192433;
                border: 1px solid #344255;
                border-radius: 8px;
                line-height: 1.6;
                white-space: pre-wrap;
                cursor: pointer;
            }

            .ds-eb-selected {
                border-color: #d8b66a;
                background: #403824;
            }

            .ds-eb-correct {
                border-color: #36b584 !important;
                background: #15382d !important;
                opacity: 1 !important;
            }

            .ds-eb-wrong {
                border-color: #ef6464 !important;
                background: #40242a !important;
                opacity: 1 !important;
            }

            .ds-eb-explanation {
                padding: 18px;
                border-radius: 8px;
                background: #192433;
                line-height: 1.7;
            }

            .ds-eb-explanation p {
                white-space: pre-wrap;
            }

            #ds-error-book details {
                margin: 15px 0;
            }

            #ds-error-book summary {
                color: #d8b66a;
                cursor: pointer;
            }

            #ds-error-book a {
                color: #d8b66a;
            }

            #ds-error-book button:disabled {
                cursor: default;
            }

            @media (max-width: 700px) {
                .ds-eb-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                .ds-eb-filters {
                    grid-template-columns: 1fr;
                }

                .ds-eb-actions button {
                    width: 100%;
                }

                .ds-eb-card,
                .ds-eb-review {
                    padding: 14px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function installNavigation() {
        const nav = document.querySelector(
            ".navigation"
        );

        if (!nav || $("ds-eb-nav")) return;

        const button = document.createElement("button");

        button.id = "ds-eb-nav";
        button.type = "button";
        button.className = "nav-item";
        button.textContent = "✎ Caderno de erros";

        const questions = nav.querySelector(
            '[data-page="questions"]'
        );

        if (questions) {
            questions.insertAdjacentElement(
                "afterend",
                button
            );
        } else {
            nav.appendChild(button);
        }

        button.addEventListener("click", () => {
            DS.navigate("questions");

            render();

            requestAnimationFrame(() => {
                $("ds-error-book")?.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            });
        });
    }

    function installPanel() {
        if ($("ds-error-book")) return;

        const page = $("questions");

        if (!page) return;

        const panel = document.createElement("article");

        panel.id = "ds-error-book";
        panel.className = "panel";

        panel.innerHTML = `
            <h2>Caderno inteligente de erros</h2>

            <p class="text-muted">
                Transforme seus erros em conhecimento.
                Revise, anote e acompanhe sua evolução.
            </p>

            <button
                type="button"
                id="ds-eb-import"
                class="primary-button"
                data-eb-action="import"
            >
                Atualizar caderno
            </button>

            <div id="ds-eb-stats"></div>
            <div id="ds-eb-warnings"></div>
            <div id="ds-eb-ranking"></div>

            <div class="ds-eb-filters">
                <label>
                    Disciplina
                    <select id="ds-eb-discipline"></select>
                </label>

                <label>
                    Banca
                    <select id="ds-eb-bank"></select>
                </label>

                <label>
                    Situação
                    <select id="ds-eb-status">
                        <option value="pending">
                            Pendentes de revisão
                        </option>
                        <option value="mastered">
                            Dominadas
                        </option>
                        <option value="recurrent">
                            Erros recorrentes
                        </option>
                        <option value="all">
                            Todas as questões
                        </option>
                    </select>
                </label>

                <label>
                    Buscar assunto
                    <input
                        type="search"
                        id="ds-eb-search"
                        placeholder="Ex.: Prisão preventiva"
                    >
                </label>
            </div>

            <div id="ds-eb-question"></div>
            <div id="ds-eb-list"></div>
        `;

        page.appendChild(panel);

        panel.addEventListener("click", handleClick);

        panel.addEventListener("change", event => {
            const target = event.target;

            const map = {
                "ds-eb-discipline": "discipline",
                "ds-eb-bank": "bank",
                "ds-eb-status": "status"
            };

            if (map[target.id]) {
                filters[map[target.id]] = target.value;
                renderList();
            }
        });

        $("ds-eb-search").addEventListener(
            "input",
            event => {
                filters.search = event.target.value;
                renderList();
            }
        );
    }

    function renderStats() {
        const container = $("ds-eb-stats");

        if (!container) return;

        const s = statistics();

        const cards = [
            ["Questões erradas", s.total],
            ["Pendentes", s.pending],
            ["Dominadas", s.mastered],
            ["Taxa de domínio", percentage(s.masteryRate)],
            ["Erros acumulados", s.errors],
            ["Tentativas de revisão", s.attempts],
            ["Acertos nas revisões", s.correct],
            [
                "Aproveitamento nas revisões",
                s.attempts
                    ? percentage(s.reviewAccuracy)
                    : "—"
            ]
        ];

        container.innerHTML = `
            <div class="ds-eb-grid">
                ${cards.map(([label, value]) => `
                    <div class="ds-eb-stat">
                        <span>${esc(label)}</span>
                        <strong>${esc(value)}</strong>
                    </div>
                `).join("")}
            </div>
        `;
    }

    function renderWarnings() {
        const container = $("ds-eb-warnings");

        if (!container) return;

        container.innerHTML = lastWarnings.length
            ? `
                <details>
                    <summary>
                        Avisos de importação
                        (${lastWarnings.length})
                    </summary>

                    <p class="text-muted">
                        Registros sem identificação
                        individual não geram questões
                        fictícias no caderno.
                    </p>

                    ${lastWarnings.map(warning => `
                        <p>${esc(warning)}</p>
                    `).join("")}
                </details>
            `
            : "";
    }

    function renderRanking() {
        const container = $("ds-eb-ranking");

        if (!container) return;

        const items = ranking().slice(0, 5);

        if (!items.length) {
            container.innerHTML = "";
            return;
        }

        const max = Math.max(
            ...items.map(item => item.errors),
            1
        );

        container.innerHTML = `
            <div class="ds-eb-ranking">
                <h3>Assuntos com maior dificuldade</h3>

                ${items.map(item => `
                    <div class="ds-eb-header">
                        <span>${esc(item.name)}</span>

                        <strong>
                            ${item.errors} erro(s)
                        </strong>
                    </div>

                    <div class="ds-eb-track">
                        <div
                            class="ds-eb-fill"
                            style="width:${
                                item.errors / max * 100
                            }%"
                        ></div>
                    </div>
                `).join("")}
            </div>
        `;
    }

    function renderFilters() {
        const discipline = $("ds-eb-discipline");
        const bank = $("ds-eb-bank");

        if (!discipline || !bank) return;

        const items = entries();

        const disciplines = [...new Set(
            items.map(item => item.discipline)
                .filter(Boolean)
        )].sort();

        const banks = [...new Set(
            items.map(item => item.bank)
                .filter(Boolean)
        )].sort();

        discipline.innerHTML = `
            <option value="">Todas as disciplinas</option>

            ${disciplines.map(value => `
                <option value="${esc(value)}">
                    ${esc(value)}
                </option>
            `).join("")}
        `;

        bank.innerHTML = `
            <option value="">Todas as bancas</option>

            ${banks.map(value => `
                <option value="${esc(value)}">
                    ${esc(value)}
                </option>
            `).join("")}
        `;

        if (!disciplines.includes(filters.discipline)) {
            filters.discipline = "";
        }

        if (!banks.includes(filters.bank)) {
            filters.bank = "";
        }

        discipline.value = filters.discipline;
        bank.value = filters.bank;

        $("ds-eb-status").value = filters.status;
        $("ds-eb-search").value = filters.search;
    }

    function renderList() {
        const container = $("ds-eb-list");

        if (!container) return;

        const items = filteredEntries();

        if (!items.length) {
            container.innerHTML = `
                <div class="empty-state">
                    Nenhuma questão encontrada.
                    Atualize o caderno ou altere os filtros.
                </div>
            `;

            return;
        }

        container.innerHTML = `
            <p class="text-muted">
                ${items.length} questão(ões) encontrada(s).
            </p>

            ${items.map(item => {
                const q = item.question || {};

                return `
                    <div class="ds-eb-card ${
                        item.mastered
                            ? "ds-eb-mastered"
                            : ""
                    }">

                        <div class="ds-eb-header">
                            <h3>
                                ${esc(item.discipline)}
                            </h3>

                            <span class="ds-eb-tag">
                                ${
                                    item.mastered
                                        ? "Dominada"
                                        : "Revisar"
                                }
                            </span>
                        </div>

                        <h4>${esc(item.topic)}</h4>

                        <p class="text-muted">
                            ${esc(item.bank)}
                            • ${esc(item.difficulty || "—")}
                            • ${num(item.errorCount)} erro(s)
                        </p>

                        <p>
                            ${esc(q.prompt || "")}
                        </p>

                        <p class="text-muted">
                            Último erro:
                            ${dateLabel(item.lastErrorAt)}
                            |
                            Revisões:
                            ${num(item.reviewAttempts)}
                            |
                            Acertos:
                            ${num(item.reviewCorrect)}
                        </p>

                        <div class="ds-eb-actions">
                            <button
                                type="button"
                                class="primary-button"
                                data-eb-action="open"
                                data-id="${esc(item.id)}"
                            >
                                Resolver novamente
                            </button>

                            <button
                                type="button"
                                class="secondary-button"
                                data-eb-action="master"
                                data-id="${esc(item.id)}"
                            >
                                ${
                                    item.mastered
                                        ? "Reabrir questão"
                                        : "Marcar como dominada"
                                }
                            </button>
                        </div>

                        <details>
                            <summary>
                                Minhas anotações
                            </summary>

                            <textarea
                                id="ds-eb-note-${esc(item.id)}"
                                placeholder="Registre a razão do erro, artigos e pontos importantes..."
                            >${esc(item.notes || "")}</textarea>

                            <button
                                type="button"
                                class="secondary-button"
                                data-eb-action="notes"
                                data-id="${esc(item.id)}"
                            >
                                Salvar anotação
                            </button>
                        </details>
                    </div>
                `;
            }).join("")}
        `;
    }

    function render() {
        if (!DS) return;

        installPanel();

        renderStats();
        renderWarnings();
        renderRanking();
        renderFilters();
        renderList();
        renderQuestion();
    }

    /* =====================================================
       07 — EVENTOS
       ===================================================== */

    function handleClick(event) {
        const button = event.target.closest(
            "[data-eb-action]"
        );

        if (!button) return;

        const action = button.dataset.ebAction;
        const id = button.dataset.id;

        switch (action) {
            case "import":
                importErrors();
                break;

            case "open":
                openQuestion(id);
                break;

            case "answer":
                if (!answered) {
                    selectedAnswer = Number(
                        button.dataset.index
                    );

                    renderQuestion();
                }
                break;

            case "confirm":
                confirmAnswer();
                break;

            case "close":
                activeQuestion = null;
                selectedAnswer = null;
                answered = false;

                renderQuestion();
                break;

            case "master":
                toggleMastered(id);
                break;

            case "notes":
                saveNotes(id);
                break;
        }
    }

    function handleUpdate() {
        if (!initialized) return;

        scanHistory();

        if (
            $("questions")?.classList.contains("active")
        ) {
            const editingNote =
                document.activeElement?.id
                    ?.startsWith("ds-eb-note-");

            const editingSearch =
                document.activeElement?.id ===
                    "ds-eb-search";

            if (!editingNote && !editingSearch) {
                render();
            }
        }
    }

    /* =====================================================
       08 — INICIALIZAÇÃO
       ===================================================== */

    function init() {
        if (initialized) return;

        DS = window.DeltaStudy;

        if (
            !DS ||
            typeof DS.getState !== "function"
        ) return;

        try {
            notebook();
        } catch {
            return;
        }

        initialized = true;

        installStyles();
        installNavigation();
        installPanel();

        scanHistory();
        render();

        document.addEventListener(
            "delta:updated",
            handleUpdate
        );

        document.addEventListener(
            "delta:page",
            event => {
                if (event.detail?.page === "questions") {
                    scanHistory();
                    render();
                }
            }
        );

        console.log(
            "DELTA STUDY — Caderno inteligente de erros " +
            VERSION + " carregado."
        );
    }

    /* =====================================================
       09 — API PARA REVISÕES E MENTOR IA
       ===================================================== */

    window.DeltaErrorBook = {
        version: VERSION,

        init,

        refresh: render,

        importErrors,

        scanHistory,

        getEntries: () => entries(),

        getPending: () => entries().filter(
            item => !item.mastered
        ),

        getMastered: () => entries().filter(
            item => item.mastered
        ),

        getStatistics: statistics,

        getRanking: ranking,

        getWarnings: () => [...lastWarnings],

        openQuestion,

        registerError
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
