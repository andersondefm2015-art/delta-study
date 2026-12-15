
/* =========================================================
   DELTA STUDY
   MISSÃO 16.5 — CENTRAL DE QUESTÕES INTEGRADA
   Versão 1.0
   Integração com Delta Juris 4.0
   ========================================================= */

(() => {
    "use strict";

    let DS;
    let initialized = false;
    let bank = [];
    let session = null;
    let timer = null;
    let loading = false;

    const ROOT =
        "https://raw.githubusercontent.com/" +
        "andersondefm2015-art/Delta-juris/main/data/questoes/";

    const $ = id => document.getElementById(id);

    const arr = value =>
        Array.isArray(value) ? value : [];

    const str = value =>
        String(value ?? "");

    const esc = value =>
        str(value).replace(/[&<>"']/g, c => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[c]);

    const normalize = value =>
        str(value)
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim();

    const subjectKey = value =>
        normalize(value)
            .replace(/^direito /, "")
            .replace(/^processo /, "processual ");

    const notify = (message, type = "success") => {
        if (DS && typeof DS.notify === "function") {
            DS.notify(message, type);
        } else {
            console.log(message);
        }
    };

    const state = () => DS.getState();

    const unique = values =>
        [...new Set(values.filter(Boolean))]
            .sort((a, b) =>
                a.localeCompare(b, "pt-BR")
            );

    function uid() {
        return typeof DS.uid === "function"
            ? DS.uid()
            : crypto.randomUUID();
    }

    function today() {
        return DS.today();
    }

    function formatTime(seconds) {
        const s = Math.max(0, Math.floor(seconds));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);

        return [h, m, s % 60]
            .map(n => String(n).padStart(2, "0"))
            .join(":");
    }

    function percentage(correct, total) {
        return total > 0
            ? (correct / total * 100)
                .toFixed(1)
                .replace(".", ",") + "%"
            : "—";
    }

    function shuffle(items) {
        const result = [...items];

        for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));

            [result[i], result[j]] =
                [result[j], result[i]];
        }

        return result;
    }

    /* =====================================================
       1. NORMALIZAÇÃO DO BANCO
       ===================================================== */

    function normalizeQuestion(q, discipline = "") {
        if (!q || typeof q !== "object") {
            return null;
        }

        if (normalize(q.status) !== "validada") {
            return null;
        }

        const options = q.opts ?? q.options;
        const right = q.right ?? q.correctIndex;

        if (
            !q.id ||
            !str(q.prompt ?? q.question).trim() ||
            !Array.isArray(options) ||
            options.length < 2 ||
            !options.every(o => typeof o === "string") ||
            right === null ||
            right === undefined ||
            right === "" ||
            !Number.isInteger(Number(right)) ||
            Number(right) < 0 ||
            Number(right) >= options.length
        ) {
            return null;
        }

        const disc = str(
            q.disc ?? q.discipline ?? discipline
        );

        if (!disc) return null;

        return {
            id: str(q.id),
            title: str(q.title),
            disc,
            topic: str(q.topic || "Geral"),
            subtopic: str(q.subtopic),
            contentType: str(q.contentType),
            court: str(q.court),
            sumula: str(q.sumula),
            bank: str(q.bank || "Autoral"),
            difficulty: str(q.difficulty || "Não informada"),
            careers: arr(q.careers),
            prompt: str(q.prompt ?? q.question),
            opts: options.map(str),
            right: Number(right),
            comment: str(q.comment),
            optionComments: arr(q.optionComments),
            legalBasis: str(q.legalBasis),
            reference: str(q.reference),
            sources: arr(q.sources),
            status: "validada"
        };
    }

    function normalizeBank(items) {
        const result = new Map();

        arr(items).forEach(item => {
            const q = normalizeQuestion(item);

            if (q && !result.has(q.id)) {
                result.set(q.id, q);
            }
        });

        return [...result.values()];
    }

    /* =====================================================
       2. CONEXÃO COM DELTA JURIS
       ===================================================== */

    async function fetchJSON(url) {
        const response = await fetch(url, {
            cache: "no-cache"
        });

        if (!response.ok) {
            throw new Error(
                "HTTP " + response.status
            );
        }

        return response.json();
    }

    async function loadBank(force = false) {
        if (loading) return;

        if (bank.length && !force) {
            renderFilters();
            return;
        }

        loading = true;

        const status = $("dq-status");

        if (status) {
            status.textContent =
                "Carregando banco de questões...";
        }

        try {
            let imported = [];

            /*
             * Prioridade para o módulo integration.js.
             * Não altera nem substitui suas funções.
             */

            const integration = window.DeltaIntegration;

            if (
                !force &&
                integration &&
                typeof integration.filter === "function"
            ) {
                try {
                    const result = await integration.filter({});

                    imported = normalizeBank(
                        Array.isArray(result)
                            ? result
                            : result?.questions
                    );
                } catch (error) {
                    console.warn(
                        "Delta Quiz: usando fonte alternativa.",
                        error
                    );
                }
            }

            /*
             * Fonte alternativa: arquivos originais
             * do Delta Juris.
             */

            const warnings = [];

            if (!imported.length) {
                const manifest = await fetchJSON(
                    ROOT + "manifest.json"
                );

                const disciplines = arr(
                    manifest.disciplines
                ).filter(d =>
                    d.enabled !== false &&
                    typeof d.file === "string" &&
                    /^[a-z0-9_-]+\.json$/i.test(d.file)
                );

                const results = await Promise.all(
                    disciplines.map(async d => {
                        try {
                            const data = await fetchJSON(
                                ROOT + d.file
                            );

                            const questions = Array.isArray(data)
                                ? data
                                : arr(data.questions);

                            return questions
                                .map(q =>
                                    normalizeQuestion(q, d.name)
                                )
                                .filter(Boolean);

                        } catch (error) {
                            warnings.push(d.name);
                            return [];
                        }
                    })
                );

                imported = normalizeBank(
                    results.flat()
                );
            }

            if (!imported.length) {
                throw new Error(
                    "Nenhuma questão validada disponível."
                );
            }

            bank = imported;

            if (status) {
                status.textContent =
                    bank.length +
                    " questões validadas disponíveis." +
                    (
                        warnings.length
                            ? " Disciplinas indisponíveis: " +
                              warnings.join(", ") + "."
                            : ""
                    );
            }

            renderFilters();

            notify("Banco de questões carregado.");

        } catch (error) {
            console.error("Delta Quiz:", error);

            if (status) {
                status.textContent =
                    "Falha na atualização: " +
                    error.message +
                    (
                        bank.length
                            ? " Banco anterior preservado."
                            : ""
                    );
            }

            notify(
                "Não foi possível atualizar as questões.",
                "error"
            );

        } finally {
            loading = false;
        }
    }

    /* =====================================================
       3. FILTROS
       ===================================================== */

    function setOptions(id, values, firstLabel) {
        const element = $(id);

        if (!element) return;

        const previous = element.value;

        element.innerHTML =
            `<option value="">${esc(firstLabel)}</option>` +
            values.map(value => `
                <option value="${esc(value)}">
                    ${esc(value)}
                </option>
            `).join("");

        if (values.includes(previous)) {
            element.value = previous;
        }
    }

    function getDailySubject() {
        const day = arr(state().planning)
            .find(d => d.date === today());

        if (!day) return "";

        const subject = arr(state().subjects)
            .find(s => s.id === day.subjectId);

        return subject?.name || day.subjectName || "";
    }

    function selectDailySubject() {
        const daily = getDailySubject();

        if (!daily) return;

        const match = unique(
            bank.map(q => q.disc)
        ).find(d =>
            subjectKey(d) === subjectKey(daily)
        );

        if (match && $("dq-discipline")) {
            $("dq-discipline").value = match;
        }
    }

    function renderFilters() {
        setOptions(
            "dq-discipline",
            unique(bank.map(q => q.disc)),
            "Selecione a disciplina"
        );

        if (!$("dq-discipline").value) {
            selectDailySubject();
        }

        renderDependentFilters();
    }

    function renderDependentFilters() {
        const discipline = $("dq-discipline")?.value;

        const items = bank.filter(q =>
            !discipline || q.disc === discipline
        );

        setOptions(
            "dq-bank",
            unique(items.map(q => q.bank)),
            "Todas as bancas"
        );

        setOptions(
            "dq-difficulty",
            unique(items.map(q => q.difficulty)),
            "Todos os níveis"
        );

        setOptions(
            "dq-topic",
            unique(items.map(q => q.topic)),
            "Todos os assuntos"
        );

        updateAvailable();
    }

    function filteredQuestions() {
        const discipline = $("dq-discipline")?.value;
        const examBank = $("dq-bank")?.value;
        const difficulty = $("dq-difficulty")?.value;
        const topic = $("dq-topic")?.value;

        return bank.filter(q =>
            (!discipline || q.disc === discipline) &&
            (!examBank || q.bank === examBank) &&
            (!difficulty || q.difficulty === difficulty) &&
            (!topic || q.topic === topic)
        );
    }

    function updateAvailable() {
        const element = $("dq-available");

        if (element) {
            element.textContent =
                filteredQuestions().length +
                " questões correspondem aos filtros.";
        }
    }

    /* =====================================================
       4. INTERFACE PRINCIPAL
       ===================================================== */

    function mount() {
        const page = $("questions");

        if (!page || $("delta-quiz-panel")) return;

        const panel = document.createElement("article");

        panel.id = "delta-quiz-panel";
        panel.className = "panel";

        panel.innerHTML = `
            <h2>Central de questões — Delta Juris</h2>

            <p class="text-muted">
                Resolva questões diretamente no Delta Study.
            </p>

            <p id="dq-status" class="text-gold">
                Banco aguardando carregamento.
            </p>

            <div id="dq-config">

                <button
                    type="button"
                    id="dq-reload"
                    class="secondary-button">
                    Atualizar questões
                </button>

                <div class="dq-grid mt-20">

                    <label>
                        Disciplina
                        <select id="dq-discipline"></select>
                    </label>

                    <label>
                        Banca
                        <select id="dq-bank"></select>
                    </label>

                    <label>
                        Dificuldade
                        <select id="dq-difficulty"></select>
                    </label>

                    <label>
                        Assunto
                        <select id="dq-topic"></select>
                    </label>

                    <label>
                        Quantidade de questões
                        <select id="dq-count">
                            ${[5,10,15,20,30,50,60,80,100]
                                .map(n => `
                                    <option value="${n}"
                                        ${n === 10 ? "selected" : ""}>
                                        ${n} questões
                                    </option>
                                `).join("")}
                        </select>
                    </label>

                    <label>
                        Modo de correção
                        <select id="dq-mode">
                            <option value="immediate">
                                Imediata
                            </option>
                            <option value="end">
                                Ao final da sessão
                            </option>
                        </select>
                    </label>

                </div>

                <p id="dq-available"
                    class="text-muted mt-10"></p>

                <button
                    type="button"
                    id="dq-start"
                    class="primary-button mt-10">
                    Iniciar sessão de questões
                </button>

            </div>

            <div id="dq-session" hidden></div>

            <div id="dq-result" hidden></div>

        `;

        page.prepend(panel);

        $("dq-reload").addEventListener(
            "click",
            () => loadBank(true)
        );

        $("dq-discipline").addEventListener(
            "change",
            renderDependentFilters
        );

        ["dq-bank", "dq-difficulty", "dq-topic"]
            .forEach(id => {
                $(id).addEventListener(
                    "change",
                    updateAvailable
                );
            });

        $("dq-start").addEventListener(
            "click",
            startSession
        );

        renderFilters();
    }

    /* =====================================================
       5. INÍCIO DA SESSÃO
       ===================================================== */

    function startSession() {
        if (session && !session.finished) {
            return;
        }

        if (!bank.length) {
            notify(
                "Carregue o banco de questões primeiro.",
                "error"
            );
            return;
        }

        const discipline = $("dq-discipline").value;

        if (!discipline) {
            notify(
                "Selecione uma disciplina.",
                "error"
            );
            return;
        }

        const subject = arr(state().subjects).find(s =>
            subjectKey(s.name) === subjectKey(discipline)
        );

        if (!subject) {
            notify(
                "Cadastre essa disciplina no Delta Study " +
                "antes de iniciar a sessão.",
                "error"
            );
            return;
        }

        const pool = filteredQuestions();

        const requested = Number(
            $("dq-count").value
        );

        if (!pool.length) {
            notify(
                "Nenhuma questão encontrada.",
                "error"
            );
            return;
        }

        if (pool.length < requested) {
            const accepted = confirm(
                "Existem apenas " +
                pool.length +
                " questões com esses filtros. Continuar?"
            );

            if (!accepted) return;
        }

        const questions = shuffle(pool)
            .slice(0, requested);

        session = {
            id: uid(),
            ownerState: state(),
            date: today(),
            subjectId: subject.id,
            discipline,
            bank: $("dq-bank").value || "Mista",
            topic: $("dq-topic").value || "Assuntos variados",
            difficulty: $("dq-difficulty").value,
            mode: $("dq-mode").value,
            questions,
            answers: {},
            index: 0,
            startedAt: Date.now(),
            endedAt: null,
            finished: false,
            saved: false,
            saving: false
        };

        $("dq-config").hidden = true;
        $("dq-result").hidden = true;
        $("dq-session").hidden = false;

        startTimer();
        renderQuestion();
    }

    /* =====================================================
       6. CRONÔMETRO
       ===================================================== */

    function elapsedSeconds() {
        if (!session) return 0;

        const end = session.endedAt || Date.now();

        return Math.max(
            0,
            Math.floor(
                (end - session.startedAt) / 1000
            )
        );
    }

    function startTimer() {
        stopTimer();

        timer = setInterval(() => {
            const element = $("dq-timer");

            if (element) {
                element.textContent =
                    formatTime(elapsedSeconds());
            }
        }, 1000);
    }

    function stopTimer() {
        if (timer !== null) {
            clearInterval(timer);
            timer = null;
        }
    }

    /* =====================================================
       7. EXIBIÇÃO DAS QUESTÕES
       ===================================================== */

    function renderQuestion() {
        if (!session || session.finished) return;

        const q = session.questions[session.index];

        const answer = session.answers[q.id];

        const answered =
            Number.isInteger(answer);

        const showCorrection =
            answered &&
            session.mode === "immediate";

        const total = session.questions.length;

        const progress =
            Object.keys(session.answers).length /
            total * 100;

        $("dq-session").innerHTML = `

            <div class="dq-header">
                <strong>
                    Questão ${session.index + 1} de ${total}
                </strong>

                <strong id="dq-timer" class="text-gold">
                    ${formatTime(elapsedSeconds())}
                </strong>
            </div>

            <div class="progress-track mt-10">
                <div class="progress-fill"
                    style="width:${progress}%">
                </div>
            </div>

            <div class="dq-question mt-20">

                <div class="dq-tags">
                    <span>${esc(q.bank)}</span>
                    <span>${esc(q.difficulty)}</span>
                    <span>${esc(q.disc)}</span>
                </div>

                <h3>${esc(q.title || q.topic)}</h3>

                <p class="text-muted">
                    ${esc(q.topic)}
                    ${q.subtopic ? " • " + esc(q.subtopic) : ""}
                </p>

                <p class="dq-prompt">
                    ${esc(q.prompt)}
                </p>

                <div id="dq-options">

                    ${q.opts.map((option, index) => {

                        let css = "dq-option";

                        if (answer === index) {
                            css += " selected";
                        }

                        if (showCorrection) {
                            if (index === q.right) {
                                css += " correct";
                            } else if (answer === index) {
                                css += " wrong";
                            }
                        }

                        return `
                            <label class="${css}">

                                <input
                                    type="radio"
                                    name="dq-answer"
                                    value="${index}"
                                    ${answer === index ? "checked" : ""}
                                    ${answered ? "disabled" : ""}
                                >

                                <span>
                                    ${
                                        q.opts.length === 2
                                            ? ""
                                            : String.fromCharCode(65 + index) + ") "
                                    }
                                    ${esc(option)}
                                </span>

                            </label>
                        `;

                    }).join("")}

                </div>

                ${
                    !answered
                        ? `
                            <button
                                type="button"
                                id="dq-confirm"
                                class="primary-button mt-20">
                                Confirmar resposta
                            </button>
                        `
                        : ""
                }

                ${
                    showCorrection
                        ? correctionHTML(q, answer)
                        : ""
                }

                ${
                    answered && !showCorrection
                        ? `
                            <p class="text-success mt-20">
                                Resposta registrada.
                                A correção será exibida ao final.
                            </p>
                        `
                        : ""
                }

            </div>

            <div class="dq-navigation mt-20">

                <button
                    type="button"
                    id="dq-prev"
                    class="secondary-button"
                    ${session.index === 0 ? "disabled" : ""}>
                    Anterior
                </button>

                <button
                    type="button"
                    id="dq-next"
                    class="primary-button">
                    ${
                        session.index === total - 1
                            ? "Finalizar sessão"
                            : answered
                                ? "Próxima questão"
                                : "Pular questão"
                    }
                </button>

            </div>

            <div class="dq-navigation mt-20">

                <button
                    type="button"
                    id="dq-finish"
                    class="secondary-button">
                    Encerrar e calcular resultado
                </button>

                <button
                    type="button"
                    id="dq-cancel"
                    class="danger-button">
                    Cancelar sessão
                </button>

            </div>

        `;

        $("dq-confirm")?.addEventListener(
            "click",
            confirmAnswer
        );

        $("dq-prev").addEventListener("click", () => {
            if (session.index > 0) {
                session.index--;
                renderQuestion();
            }
        });

        $("dq-next").addEventListener("click", () => {
            if (
                session.index <
                session.questions.length - 1
            ) {
                session.index++;
                renderQuestion();
            } else {
                finishSession();
            }
        });

        $("dq-finish").addEventListener(
            "click",
            finishSession
        );

        $("dq-cancel").addEventListener(
            "click",
            cancelSession
        );
    }

    function confirmAnswer() {
        if (!session || session.finished) return;

        const selected = document.querySelector(
            '#dq-session input[name="dq-answer"]:checked'
        );

        if (!selected) {
            notify(
                "Selecione uma alternativa.",
                "error"
            );
            return;
        }

        const q = session.questions[session.index];

        if (
            Number.isInteger(session.answers[q.id])
        ) {
            return;
        }

        const answer = Number(selected.value);

        if (
            !Number.isInteger(answer) ||
            answer < 0 ||
            answer >= q.opts.length
        ) {
            return;
        }

        session.answers[q.id] = answer;

        renderQuestion();
    }

    /* =====================================================
       8. COMENTÁRIOS E FUNDAMENTAÇÃO
       ===================================================== */

    function safeURL(value) {
        try {
            const url = new URL(str(value));

            return url.protocol === "https:"
                ? url.href
                : "";
        } catch {
            return "";
        }
    }

    function correctionHTML(q, answer) {
        const correct = answer === q.right;

        const blank = !Number.isInteger(answer);

        const sources = q.sources.map(source => {
            const url = safeURL(source?.url);

            if (!url) return "";

            return `
                <p>
                    <a href="${esc(url)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        ${esc(source.title || url)}
                    </a>
                </p>
            `;
        }).join("");

        return `

            <div class="dq-correction mt-20">

                <h3 class="${
                    correct
                        ? "text-success"
                        : blank
                            ? "text-warning"
                            : "text-danger"
                }">
                    ${
                        blank
                            ? "Questão não respondida"
                            : correct
                                ? "Resposta correta!"
                                : "Resposta incorreta"
                    }
                </h3>

                <p>
                    <strong>Gabarito:</strong>
                    ${esc(q.opts[q.right])}
                </p>

                <h4>Comentário jurídico</h4>

                <p>
                    ${esc(
                        q.comment ||
                        "Comentário não disponível."
                    )}
                </p>

                ${
                    q.legalBasis
                        ? `
                            <h4>Fundamentação legal</h4>
                            <p>${esc(q.legalBasis)}</p>
                        `
                        : ""
                }

                ${
                    q.reference
                        ? `
                            <h4>Referência</h4>
                            <p>${esc(q.reference)}</p>
                        `
                        : ""
                }

                ${
                    q.court || q.sumula
                        ? `
                            <h4>Jurisprudência e súmulas</h4>
                            <p>
                                ${esc(q.court)}
                                ${esc(q.sumula)}
                            </p>
                        `
                        : ""
                }

                <details class="mt-20">

                    <summary>
                        Análise individual das alternativas
                    </summary>

                    ${q.opts.map((option, index) => `

                        <div class="dq-analysis">

                            <strong class="${
                                index === q.right
                                    ? "text-success"
                                    : "text-muted"
                            }">

                                ${esc(option)}

                            </strong>

                            <p>
                                ${esc(
                                    q.optionComments[index] ||
                                    "Comentário individual não disponível."
                                )}
                            </p>

                        </div>

                    `).join("")}

                </details>

                ${
                    sources
                        ? `
                            <details class="mt-20">
                                <summary>Fontes oficiais</summary>
                                ${sources}
                            </details>
                        `
                        : ""
                }

            </div>
        `;
    }

    /* =====================================================
       9. RESULTADO DA SESSÃO
       ===================================================== */

    function calculateResult() {
        if (!session) return null;

        let correct = 0;
        let wrong = 0;
        let blank = 0;

        const details = session.questions.map(q => {
            const answer = session.answers[q.id];

            let result;

            if (!Number.isInteger(answer)) {
                blank++;
                result = "blank";
            } else if (answer === q.right) {
                correct++;
                result = "correct";
            } else {
                wrong++;
                result = "wrong";
            }

            return {
                questionId: q.id,
                title: q.title,
                topic: q.topic,
                selected: Number.isInteger(answer)
                    ? answer
                    : null,
                right: q.right,
                result
            };
        });

        const answered = correct + wrong;

        return {
            correct,
            wrong,
            blank,
            answered,
            total: session.questions.length,
            accuracy: answered
                ? correct / answered * 100
                : 0,
            seconds: elapsedSeconds(),
            minutes: Math.floor(elapsedSeconds() / 60),
            details
        };
    }

    function finishSession() {
        if (!session || session.finished) return;

        const unanswered =
            session.questions.length -
            Object.keys(session.answers).length;

        if (unanswered > 0) {
            const accepted = confirm(
                "Ainda existem " +
                unanswered +
                " questões sem resposta. Finalizar mesmo assim?"
            );

            if (!accepted) return;
        }

        session.endedAt = Date.now();
        session.finished = true;

        stopTimer();
        renderResult();
    }

    function renderResult() {
        const result = calculateResult();

        if (!result) return;

        $("dq-session").hidden = true;
        $("dq-result").hidden = false;

        $("dq-result").innerHTML = `

            <div class="dq-result-header">

                <h2>Resultado da sessão</h2>

                <p>${esc(session.discipline)}</p>

                <strong class="dq-score">
                    ${percentage(
                        result.correct,
                        result.answered
                    )}
                </strong>

                <p class="text-muted">
                    Aproveitamento das questões respondidas
                </p>

            </div>

            <div class="dq-result-grid">

                <div class="dq-stat">
                    <span>Total de questões</span>
                    <strong>${result.total}</strong>
                </div>

                <div class="dq-stat">
                    <span>Acertos</span>
                    <strong class="text-success">
                        ${result.correct}
                    </strong>
                </div>

                <div class="dq-stat">
                    <span>Erros</span>
                    <strong class="text-danger">
                        ${result.wrong}
                    </strong>
                </div>

                <div class="dq-stat">
                    <span>Em branco</span>
                    <strong class="text-warning">
                        ${result.blank}
                    </strong>
                </div>

                <div class="dq-stat">
                    <span>Tempo da sessão</span>
                    <strong>
                        ${formatTime(result.seconds)}
                    </strong>
                </div>

                <div class="dq-stat">
                    <span>Acertos sobre o total</span>
                    <strong>
                        ${percentage(
                            result.correct,
                            result.total
                        )}
                    </strong>
                </div>

            </div>

            <div class="dq-navigation mt-20">

                <button
                    type="button"
                    id="dq-save"
                    class="primary-button"
                    ${
                        session.saved ||
                        session.saving ||
                        !result.answered
                            ? "disabled"
                            : ""
                    }>
                    ${
                        session.saved
                            ? "Resultado registrado"
                            : "Salvar no histórico de estudos"
                    }
                </button>

                <button
                    type="button"
                    id="dq-new"
                    class="secondary-button">
                    Nova sessão
                </button>

            </div>

            <p class="text-muted mt-20">
                O registro não finaliza automaticamente
                a tarefa diária de questões.
            </p>

            <h3 class="mt-20">Gabarito comentado</h3>

            ${session.questions.map((q, index) => {

                const answer = session.answers[q.id];

                return `

                    <details class="dq-review">

                        <summary>

                            ${index + 1}.
                            ${esc(q.title || q.topic)}

                            <span class="${
                                answer === q.right
                                    ? "text-success"
                                    : Number.isInteger(answer)
                                        ? "text-danger"
                                        : "text-warning"
                            }">
                                ${
                                    answer === q.right
                                        ? "Acerto"
                                        : Number.isInteger(answer)
                                            ? "Erro"
                                            : "Em branco"
                                }
                            </span>

                        </summary>

                        <p class="dq-prompt">
                            ${esc(q.prompt)}
                        </p>

                        <p>
                            <strong>Sua resposta:</strong>
                            ${
                                Number.isInteger(answer)
                                    ? esc(q.opts[answer])
                                    : "Não respondida"
                            }
                        </p>

                        ${correctionHTML(q, answer)}

                    </details>

                `;

            }).join("")}

        `;

        $("dq-save").addEventListener(
            "click",
            saveResult
        );

        $("dq-new").addEventListener(
            "click",
            newSession
        );
    }

    /* =====================================================
       10. REGISTRO NO HISTÓRICO
       ===================================================== */

    async function saveResult() {
        if (
            !session ||
            !session.finished ||
            session.saved ||
            session.saving
        ) {
            return;
        }

        const result = calculateResult();

        if (!result.answered) {
            notify(
                "Nenhuma questão foi respondida.",
                "error"
            );
            return;
        }

        const s = state();

        /*
         * Evita registrar uma sessão iniciada
         * antes de uma troca do estado da conta.
         */

        if (s !== session.ownerState) {
            notify(
                "O estado da conta mudou. Inicie uma nova sessão.",
                "error"
            );
            return;
        }

        if (
            !Array.isArray(s.questions) ||
            !Array.isArray(s.studyLogs)
        ) {
            notify(
                "Estrutura do histórico indisponível.",
                "error"
            );
            return;
        }

        if (
            !arr(s.subjects).some(
                subject => subject.id === session.subjectId
            )
        ) {
            notify(
                "A disciplina não está mais cadastrada.",
                "error"
            );
            return;
        }

        if (
            s.questions.some(q =>
                q.id === session.id
            )
        ) {
            session.saved = true;
            renderResult();
            return;
        }

        session.saving = true;
        renderResult();

        const record = {
            id: session.id,
            date: session.date,
            subjectId: session.subjectId,
            topic: session.topic,
            bank: session.bank,
            correct: result.correct,
            wrong: result.wrong,
            blank: result.blank,
            total: result.total,
            minutes: result.minutes,
            accuracy: result.accuracy,
            source: "delta-juris",
            difficulty: session.difficulty,
            createdAt: new Date().toISOString(),
            answers: result.details
        };

        const log = {
            id: uid(),
            sourceId: record.id,
            date: record.date,
            subjectId: record.subjectId,
            type: "questions",
            title: "Questões Delta Juris — " + record.topic,
            minutes: record.minutes,
            source: "delta-juris"
        };

        s.questions.push(record);
        s.studyLogs.push(log);

        try {
            /*
             * Utiliza o núcleo existente do Delta Study.
             * Não grava diretamente nas tabelas Supabase.
             */

            if (typeof DS.commit !== "function") {
                throw new Error(
                    "Função de persistência indisponível."
                );
            }

            const saved = await DS.commit();

            if (saved === false) {
                throw new Error(
                    "Falha na persistência."
                );
            }

            session.saved = true;

            notify(
                "Resultado registrado no histórico de estudos."
            );

        } catch (error) {
            const qi = s.questions.findIndex(
                q => q.id === record.id
            );

            const li = s.studyLogs.findIndex(
                item => item.id === log.id
            );

            if (qi >= 0) s.questions.splice(qi, 1);
            if (li >= 0) s.studyLogs.splice(li, 1);

            console.error("Delta Quiz:", error);

            notify(
                "Não foi possível confirmar o registro. " +
                "Verifique o histórico antes de tentar novamente.",
                "error"
            );

        } finally {
            session.saving = false;
            renderResult();
        }
    }

    /* =====================================================
       11. CONTROLE DA SESSÃO
       ===================================================== */

    function newSession() {
        if (session?.saving) return;

        if (
            session &&
            session.finished &&
            !session.saved &&
            calculateResult().answered > 0
        ) {
            const accepted = confirm(
                "O resultado ainda não foi salvo. " +
                "Deseja descartá-lo?"
            );

            if (!accepted) return;
        }

        stopTimer();

        session = null;

        $("dq-session").hidden = true;
        $("dq-result").hidden = true;
        $("dq-config").hidden = false;

        renderFilters();
    }

    function cancelSession() {
        if (!session || session.saving) return;

        const accepted = confirm(
            "Cancelar esta sessão? " +
            "As respostas não serão registradas."
        );

        if (!accepted) return;

        stopTimer();

        session = null;

        $("dq-session").hidden = true;
        $("dq-result").hidden = true;
        $("dq-config").hidden = false;
    }

    /* =====================================================
       12. IDENTIDADE VISUAL
       ===================================================== */

    function injectStyles() {
        if ($("delta-quiz-styles")) return;

        const style = document.createElement("style");

        style.id = "delta-quiz-styles";

        style.textContent = `

            #delta-quiz-panel {
                margin-bottom: 24px;
            }

            #delta-quiz-panel [hidden] {
                display: none !important;
            }

            #delta-quiz-panel .dq-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 16px;
            }

            #delta-quiz-panel .dq-grid label {
                display: flex;
                flex-direction: column;
                gap: 8px;
                min-width: 0;
            }

            #delta-quiz-panel .dq-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
            }

            #delta-quiz-panel .dq-question {
                background: #1b2737;
                border: 1px solid #2c3a4b;
                border-radius: 12px;
                padding: 24px;
            }

            #delta-quiz-panel .dq-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-bottom: 18px;
            }

            #delta-quiz-panel .dq-tags span {
                padding: 5px 10px;
                border-radius: 20px;
                background: #101925;
                color: #d8b66a;
                font-size: 12px;
            }

            #delta-quiz-panel .dq-prompt {
                font-size: 16px;
                line-height: 1.8;
                white-space: pre-wrap;
                margin: 20px 0;
            }

            #delta-quiz-panel .dq-option {
                display: flex;
                align-items: flex-start;
                gap: 12px;
                background: #0e1521;
                border: 1px solid #304052;
                padding: 16px;
                margin-bottom: 10px;
                border-radius: 9px;
                cursor: pointer;
                line-height: 1.6;
            }

            #delta-quiz-panel .dq-option:hover {
                border-color: #d8b66a;
            }

            #delta-quiz-panel .dq-option input {
                width: 18px;
                height: 18px;
                flex: 0 0 18px;
                margin-top: 4px;
                accent-color: #d8b66a;
            }

            #delta-quiz-panel .dq-option.selected {
                border-color: #d8b66a;
                background: #29271f;
            }

            #delta-quiz-panel .dq-option.correct {
                border-color: #36b584;
                background: #15352f;
                color: #b5ead4;
            }

            #delta-quiz-panel .dq-option.wrong {
                border-color: #ef6464;
                background: #3a2229;
                color: #ffc2c2;
            }

            #delta-quiz-panel .dq-correction {
                border: 1px solid #344254;
                border-left: 4px solid #d8b66a;
                background: #111b28;
                padding: 20px;
                border-radius: 10px;
                overflow-wrap: anywhere;
            }

            #delta-quiz-panel .dq-correction h4 {
                color: #d8b66a;
                margin-top: 18px;
                margin-bottom: 8px;
            }

            #delta-quiz-panel .dq-correction p {
                white-space: pre-wrap;
                line-height: 1.7;
            }

            #delta-quiz-panel .dq-correction a {
                color: #d8b66a;
            }

            #delta-quiz-panel .dq-analysis {
                padding: 14px 0;
                border-bottom: 1px solid #344254;
            }

            #delta-quiz-panel .dq-navigation {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                justify-content: space-between;
            }

            #delta-quiz-panel .dq-result-header {
                text-align: center;
                padding: 28px 16px;
                border-top: 3px solid #d8b66a;
                border-radius: 12px;
                background: #101925;
            }

            #delta-quiz-panel .dq-score {
                display: block;
                color: #d8b66a;
                font-size: 48px;
                margin: 15px 0;
            }

            #delta-quiz-panel .dq-result-grid {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 14px;
                margin-top: 20px;
            }

            #delta-quiz-panel .dq-stat {
                background: #101925;
                border: 1px solid #293748;
                padding: 18px;
                border-radius: 10px;
                text-align: center;
            }

            #delta-quiz-panel .dq-stat span {
                display: block;
                color: #94a3b8;
                font-size: 13px;
                margin-bottom: 10px;
            }

            #delta-quiz-panel .dq-stat strong {
                display: block;
                font-size: 22px;
            }

            #delta-quiz-panel .dq-review {
                background: #101925;
                border: 1px solid #293748;
                padding: 16px;
                border-radius: 10px;
                margin-top: 12px;
            }

            #delta-quiz-panel summary {
                cursor: pointer;
                color: #d8b66a;
                line-height: 1.6;
            }

            #delta-quiz-panel .dq-review summary span {
                margin-left: 12px;
            }

            #delta-quiz-panel button:disabled {
                opacity: 0.45;
                cursor: not-allowed;
            }

            @media (max-width: 650px) {

                #delta-quiz-panel .dq-grid {
                    grid-template-columns: 1fr;
                }

                #delta-quiz-panel .dq-result-grid {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }

                #delta-quiz-panel .dq-question {
                    padding: 15px;
                }

                #delta-quiz-panel .dq-navigation button {
                    flex: 1 1 140px;
                }

                #delta-quiz-panel .dq-correction {
                    padding: 14px;
                }

            }

        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       13. INICIALIZAÇÃO
       ===================================================== */

    function init() {
        if (initialized) return;

        DS = window.DeltaStudy;

        if (
            !DS ||
            typeof DS.getState !== "function" ||
            !DS.getState() ||
            !$("questions")
        ) {
            return;
        }

        initialized = true;

        injectStyles();
        mount();

        document.addEventListener(
            "delta:page",
            event => {
                if (
                    event.detail?.page === "questions" ||
                    $("questions")?.classList.contains("active")
                ) {
                    mount();

                    if (!bank.length && !loading) {
                        loadBank();
                    }
                }
            }
        );

        window.addEventListener(
            "beforeunload",
            event => {
                if (session && !session.saved) {
                    event.preventDefault();
                    event.returnValue = "";
                }
            }
        );

        if ($("questions")?.classList.contains("active")) {
            loadBank();
        }

        console.log(
            "DELTA STUDY — Quiz 1.0 carregado."
        );
    }

    /* =====================================================
       14. API PÚBLICA
       ===================================================== */

    window.DeltaQuiz = Object.freeze({
        version: "1.0.0",
        init,
        loadBank,
        getBank: () => [...bank],
        getSession: () => session
            ? {
                id: session.id,
                discipline: session.discipline,
                finished: session.finished,
                saved: session.saved
            }
            : null,
        calculateResult
    });

    document.addEventListener(
        "delta:ready",
        init
    );

    document.addEventListener(
        "DOMContentLoaded",
        init
    );

    if (document.readyState !== "loading") {
        init();
    }

})();
