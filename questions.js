
/* =====================================================
   DELTA STUDY 1.0
   MISSÃO 11 — CENTRAL DE QUESTÕES E SIMULADOS
===================================================== */

(() => {
    "use strict";

    let DS;
    let initialized = false;
    let evolutionChart = null;
    let subjectChart = null;

    const $ = id => document.getElementById(id);

    const state = () => DS.getState();

    const esc = value =>
        DS.escapeHTML(String(value ?? ""));

    const num = value =>
        Math.max(0, Number(value) || 0);

    const norm = value =>
        String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();

    const percent = (correct, total) =>
        total > 0
            ? Math.round(correct / total * 1000) / 10
            : 0;

    function ensureState() {

        const s = state();

        if (!Array.isArray(s.questions)) {
            s.questions = [];
        }

        if (!Array.isArray(s.simulations)) {
            s.simulations = [];
        }

        if (!Array.isArray(s.errorNotebook)) {
            s.errorNotebook = [];
        }

    }

    /* =================================================
       ESTATÍSTICAS
    ================================================= */

    function getStatistics(records = state().questions) {

        const correct = records.reduce(
            (sum, item) => sum + num(item.correct), 0
        );

        const wrong = records.reduce(
            (sum, item) => sum + num(item.wrong), 0
        );

        const blank = records.reduce(
            (sum, item) => sum + num(item.blank), 0
        );

        const answered = correct + wrong;

        const total = answered + blank;

        const minutes = records.reduce(
            (sum, item) => sum + num(item.minutes), 0
        );

        return {
            correct,
            wrong,
            blank,
            answered,
            total,
            minutes,
            accuracy: percent(correct, answered),
            overallAccuracy: percent(correct, total)
        };

    }

    function getSubjectStatistics() {

        return state().subjects.map(subject => {

            const records = state().questions.filter(
                item => item.subjectId === subject.id
            );

            return {
                subjectId: subject.id,
                name: subject.name,
                ...getStatistics(records)
            };

        })
        .filter(item => item.total > 0)
        .sort((a, b) => b.accuracy - a.accuracy);

    }

    function getTopicStatistics(subjectId = "") {

        const groups = new Map();

        state().questions.forEach(item => {

            if (
                subjectId &&
                item.subjectId !== subjectId
            ) return;

            const topic = item.topic || "Geral";

            const key =
                item.subjectId + "|" + norm(topic);

            if (!groups.has(key)) {

                groups.set(key, {
                    subjectId: item.subjectId,
                    topic,
                    records: []
                });

            }

            groups.get(key).records.push(item);

        });

        return Array.from(groups.values())
            .map(group => ({
                subjectId: group.subjectId,
                topic: group.topic,
                ...getStatistics(group.records)
            }))
            .sort((a, b) => a.accuracy - b.accuracy);

    }

    function performanceColor(accuracy) {

        if (accuracy >= 80) return "#36b584";

        if (accuracy >= 70) return "#d8b66a";

        return "#ef6464";

    }

    /* =================================================
       REGISTRO COMPLEMENTAR DE QUESTÕES
    ================================================= */

    function enhanceQuestionForm() {

        const form = $("questions-form");

        if (!form || $("questions-blank")) return;

        const field = document.createElement("div");

        field.innerHTML = `
            <label for="questions-blank">
                Questões em branco
            </label>

            <input
                id="questions-blank"
                type="number"
                min="0"
                step="1"
                value="0">

            <p class="text-muted">
                Campo opcional.
                O aproveitamento principal considera
                acertos e erros.
            </p>
        `;

        const submit = form.querySelector(
            'button[type="submit"]'
        );

        if (submit) {

            submit.before(field);

        } else {

            form.appendChild(field);

        }

        form.addEventListener(
            "submit",
            event => {

                const blank = Number(
                    $("questions-blank").value
                );

                if (
                    !Number.isInteger(blank) ||
                    blank < 0
                ) {

                    event.preventDefault();

                    event.stopImmediatePropagation();

                    DS.notify(
                        "Quantidade de questões em branco inválida.",
                        "error"
                    );

                    return;

                }

                const before = new Set(
                    state().questions.map(item => item.id)
                );

                /*
                   Aguarda o app.js registrar a sessão.
                   Evita criar registros duplicados.
                */

                queueMicrotask(() => {

                    const record = state().questions.find(
                        item => !before.has(item.id)
                    );

                    if (!record) return;

                    record.blank = blank;

                    record.total =
                        num(record.correct) +
                        num(record.wrong) +
                        blank;

                    record.accuracy = percent(
                        num(record.correct),
                        num(record.correct) +
                        num(record.wrong)
                    );

                    record.overallAccuracy = percent(
                        num(record.correct),
                        record.total
                    );

                    record.source =
                        record.source || "manual";

                    if ($("questions-blank")) {

                        $("questions-blank").value = "0";

                    }

                    DS.commit();

                });

            },
            true
        );

    }

    /* =================================================
       FILTROS
    ================================================= */

    function subjectOptions() {

        return state().subjects.map(subject => `
            <option value="${esc(subject.id)}">
                ${esc(subject.name)}
            </option>
        `).join("");

    }

    function filteredQuestions() {

        const subjectId =
            $("question-filter-subject")?.value || "";

        const start =
            $("question-filter-start")?.value || "";

        const end =
            $("question-filter-end")?.value || "";

        const bank = norm(
            $("question-filter-bank")?.value || ""
        );

        return state().questions.filter(item => {

            if (
                subjectId &&
                item.subjectId !== subjectId
            ) return false;

            if (start && item.date < start) return false;

            if (end && item.date > end) return false;

            if (
                bank &&
                !norm(item.bank).includes(bank)
            ) return false;

            return true;

        });

    }

    /* =================================================
       GRÁFICOS
    ================================================= */

    function destroyCharts() {

        if (evolutionChart) {

            evolutionChart.destroy();

            evolutionChart = null;

        }

        if (subjectChart) {

            subjectChart.destroy();

            subjectChart = null;

        }

    }

    function renderCharts(records) {

        destroyCharts();

        if (typeof window.Chart !== "function") return;

        const evolutionCanvas =
            $("questions-evolution-chart");

        const subjectCanvas =
            $("questions-subject-chart");

        const days = {};

        records.forEach(item => {

            const date = item.date || DS.today();

            if (!days[date]) {

                days[date] = {
                    correct: 0,
                    wrong: 0
                };

            }

            days[date].correct += num(item.correct);

            days[date].wrong += num(item.wrong);

        });

        const dates = Object.keys(days)
            .sort()
            .slice(-30);

        const accuracy = dates.map(date => {

            const day = days[date];

            return percent(
                day.correct,
                day.correct + day.wrong
            );

        });

        const commonOptions = {

            responsive: true,

            maintainAspectRatio: false,

            plugins: {

                legend: {
                    display: false
                }

            },

            scales: {

                x: {

                    ticks: {
                        color: "#9baabd"
                    },

                    grid: {
                        color: "#293548"
                    }

                },

                y: {

                    min: 0,

                    max: 100,

                    ticks: {
                        color: "#9baabd",
                        callback: value => value + "%"
                    },

                    grid: {
                        color: "#293548"
                    }

                }

            }

        };

        if (evolutionCanvas) {

            evolutionChart = new Chart(
                evolutionCanvas,
                {
                    type: "line",

                    data: {

                        labels: dates.map(
                            date => DS.formatDate(date)
                        ),

                        datasets: [{

                            label: "Aproveitamento",

                            data: accuracy,

                            borderColor: "#36b584",

                            backgroundColor:
                                "rgba(54,181,132,.12)",

                            pointBackgroundColor:
                                "#d8b66a",

                            fill: true,

                            tension: 0.3

                        }]

                    },

                    options: commonOptions

                }
            );

        }

        const subjects = state().subjects.map(subject => ({

            name: subject.name,

            ...getStatistics(
                records.filter(
                    item => item.subjectId === subject.id
                )
            )

        }))
        .filter(item => item.answered > 0);

        if (subjectCanvas) {

            subjectChart = new Chart(
                subjectCanvas,
                {

                    type: "bar",

                    data: {

                        labels: subjects.map(
                            item => item.name
                        ),

                        datasets: [{

                            label: "Aproveitamento",

                            data: subjects.map(
                                item => item.accuracy
                            ),

                            backgroundColor: subjects.map(
                                item => performanceColor(
                                    item.accuracy
                                )
                            ),

                            borderRadius: 5

                        }]

                    },

                    options: commonOptions

                }
            );

        }

    }

    /* =================================================
       PAINEL DE QUESTÕES
    ================================================= */

    function renderQuestionResults() {

        const root = $("question-results");

        if (!root) return;

        const records = filteredQuestions();

        const stats = getStatistics(records);

        root.innerHTML = `

            <div class="result-grid">

                <div class="result-item">

                    <small>Questões respondidas</small>

                    <h3>${stats.answered}</h3>

                </div>

                <div class="result-item">

                    <small>Acertos</small>

                    <h3 class="correct">
                        ${stats.correct}
                    </h3>

                </div>

                <div class="result-item">

                    <small>Erros</small>

                    <h3 class="wrong">
                        ${stats.wrong}
                    </h3>

                </div>

                <div class="result-item">

                    <small>Em branco</small>

                    <h3>${stats.blank}</h3>

                </div>

                <div class="result-item">

                    <small>Aproveitamento</small>

                    <h3 style="color:${
                        performanceColor(stats.accuracy)
                    }">

                        ${
                            stats.answered
                                ? stats.accuracy + "%"
                                : "—"
                        }

                    </h3>

                </div>

                <div class="result-item">

                    <small>Tempo de resolução</small>

                    <h3>
                        ${DS.formatMinutes(stats.minutes)}
                    </h3>

                </div>

            </div>

            <div class="progress-track mt-20">

                <div
                    class="progress-fill"
                    style="
                        width:${stats.accuracy}%;
                        background:${
                            performanceColor(stats.accuracy)
                        };
                    ">

                </div>

            </div>

            <div class="mt-20">

                <h3>Evolução dos últimos 30 dias registrados</h3>

                <div style="height:260px">

                    <canvas id="questions-evolution-chart">
                    </canvas>

                </div>

            </div>

            <div class="mt-20">

                <h3>Desempenho por disciplina</h3>

                <div style="height:300px">

                    <canvas id="questions-subject-chart">
                    </canvas>

                </div>

            </div>

            <div class="mt-20">

                <h3>Desempenho por assunto</h3>

                ${renderTopicTable(records)}

            </div>

        `;

        renderCharts(records);

    }

    function renderTopicTable(records) {

        const groups = new Map();

        records.forEach(item => {

            const topic = item.topic || "Geral";

            const key =
                item.subjectId + "|" + norm(topic);

            if (!groups.has(key)) {

                groups.set(key, {
                    subjectId: item.subjectId,
                    topic,
                    records: []
                });

            }

            groups.get(key).records.push(item);

        });

        const topics = Array.from(groups.values())
            .map(item => ({
                ...item,
                ...getStatistics(item.records)
            }))
            .sort((a, b) => a.accuracy - b.accuracy);

        if (!topics.length) {

            return `
                <div class="empty-state">
                    Nenhuma questão registrada.
                </div>
            `;

        }

        return `

            <div class="table-wrapper">

                <table>

                    <thead>

                        <tr>

                            <th>Disciplina</th>

                            <th>Assunto</th>

                            <th>Acertos</th>

                            <th>Erros</th>

                            <th>Aproveitamento</th>

                        </tr>

                    </thead>

                    <tbody>

                        ${topics.map(item => `

                            <tr>

                                <td>
                                    ${esc(
                                        DS.subjectName(
                                            item.subjectId
                                        )
                                    )}
                                </td>

                                <td>${esc(item.topic)}</td>

                                <td class="correct">
                                    ${item.correct}
                                </td>

                                <td class="wrong">
                                    ${item.wrong}
                                </td>

                                <td style="color:${
                                    performanceColor(
                                        item.accuracy
                                    )
                                }">

                                    ${
                                        item.answered
                                            ? item.accuracy + "%"
                                            : "—"
                                    }

                                </td>

                            </tr>

                        `).join("")}

                    </tbody>

                </table>

            </div>

        `;

    }

    function renderQuestionPanel() {

        const page = $("questions");

        if (!page) return;

        let panel = $("questions-intelligence");

        const previousSubject =
            $("question-filter-subject")?.value || "";

        const previousStart =
            $("question-filter-start")?.value || "";

        const previousEnd =
            $("question-filter-end")?.value || "";

        const previousBank =
            $("question-filter-bank")?.value || "";

        if (!panel) {

            panel = document.createElement("article");

            panel.id = "questions-intelligence";

            panel.className = "panel";

            page.prepend(panel);

        }

        destroyCharts();

        panel.innerHTML = `

            <h2>Central de questões</h2>

            <p>
                Acompanhe seu desempenho
                independentemente da banca examinadora.
            </p>

            <div class="settings-grid mt-20">

                <div>

                    <label>Disciplina</label>

                    <select id="question-filter-subject">

                        <option value="">Todas</option>

                        ${subjectOptions()}

                    </select>

                </div>

                <div>

                    <label>Data inicial</label>

                    <input
                        id="question-filter-start"
                        type="date">

                </div>

                <div>

                    <label>Data final</label>

                    <input
                        id="question-filter-end"
                        type="date">

                </div>

                <div>

                    <label>Banca</label>

                    <input
                        id="question-filter-bank"
                        placeholder="Todas as bancas">

                </div>

            </div>

            <div id="question-results" class="mt-20"></div>

        `;

        $("question-filter-subject").value =
            previousSubject;

        $("question-filter-start").value =
            previousStart;

        $("question-filter-end").value =
            previousEnd;

        $("question-filter-bank").value =
            previousBank;

        [
            "question-filter-subject",
            "question-filter-start",
            "question-filter-end",
            "question-filter-bank"
        ].forEach(id => {

            $(id).addEventListener(
                "input",
                renderQuestionResults
            );

        });

        renderQuestionResults();

    }

    /* =================================================
       CADERNO DE ERROS
    ================================================= */

    function addError(event) {

        event.preventDefault();

        const subjectId = $("error-subject").value;

        const topic = $("error-topic").value.trim();

        const question = $("error-question").value.trim();

        const correctAnswer =
            $("error-answer").value.trim();

        const explanation =
            $("error-explanation").value.trim();

        const bank = $("error-bank").value.trim();

        if (
            !subjectId ||
            !topic ||
            !question ||
            !correctAnswer
        ) {

            DS.notify(
                "Preencha os campos obrigatórios.",
                "error"
            );

            return;

        }

        state().errorNotebook.push({

            id: DS.uid(),

            subjectId,

            topic,

            question,

            correctAnswer,

            explanation,

            bank,

            date: DS.today(),

            reviewed: false,

            reviewedAt: null,

            reviewCount: 0,

            source: "manual"

        });

        DS.commit("Questão adicionada ao caderno de erros.");

    }

    function toggleErrorReview(id, reviewed) {

        const item = state().errorNotebook.find(
            entry => entry.id === id
        );

        if (!item) return;

        const wasReviewed = item.reviewed === true;

        item.reviewed = Boolean(reviewed);

        item.reviewedAt = reviewed
            ? new Date().toISOString()
            : null;

        if (reviewed && !wasReviewed) {

            item.reviewCount =
                num(item.reviewCount) + 1;

        }

        DS.commit(
            reviewed
                ? "Questão revisada."
                : "Questão reaberta para revisão."
        );

    }

    function deleteError(id) {

        if (!confirm(
            "Excluir esta questão do caderno de erros?"
        )) return;

        state().errorNotebook =
            state().errorNotebook.filter(
                item => item.id !== id
            );

        DS.commit("Questão excluída.");

    }

    function editError(id) {

        const item = state().errorNotebook.find(
            entry => entry.id === id
        );

        if (!item) return;

        const explanation = prompt(
            "Atualize seu comentário ou fundamento:",
            item.explanation || ""
        );

        if (explanation === null) return;

        item.explanation = explanation.trim();

        DS.commit("Comentário atualizado.");

    }

    function renderErrorCards() {

        const root = $("error-cards");

        if (!root) return;

        const subjectId =
            $("error-filter-subject")?.value || "";

        const status =
            $("error-filter-status")?.value || "";

        const search = norm(
            $("error-search")?.value || ""
        );

        const records = state().errorNotebook.filter(
            item => {

                if (
                    subjectId &&
                    item.subjectId !== subjectId
                ) return false;

                if (
                    status === "pending" &&
                    item.reviewed
                ) return false;

                if (
                    status === "reviewed" &&
                    !item.reviewed
                ) return false;

                return norm(
                    item.topic + " " +
                    item.question + " " +
                    item.explanation
                ).includes(search);

            }
        );

        if (!records.length) {

            root.innerHTML = `

                <div class="empty-state">
                    Nenhuma questão encontrada.
                </div>

            `;

            return;

        }

        root.innerHTML = records
            .slice()
            .reverse()
            .map(item => `

                <article class="question-card">

                    <div class="section-header">

                        <h3>${esc(item.topic)}</h3>

                        <span class="badge ${
                            item.reviewed
                                ? "status-completed"
                                : "status-pending"
                        }">

                            ${
                                item.reviewed
                                    ? "Revisada"
                                    : "Pendente"
                            }

                        </span>

                    </div>

                    <p class="text-gold">

                        ${esc(
                            DS.subjectName(item.subjectId)
                        )}

                    </p>

                    <p class="text-muted">

                        ${esc(item.bank || "Banca não informada")}

                        · ${esc(DS.formatDate(item.date))}

                    </p>

                    <div class="content-card">

                        <strong>Questão</strong>

                        <p style="white-space:pre-wrap">

                            ${esc(item.question)}

                        </p>

                    </div>

                    <details class="mt-10">

                        <summary style="cursor:pointer">

                            Exibir resposta e fundamento

                        </summary>

                        <div class="content-card mt-10">

                            <strong class="correct">
                                Resposta correta
                            </strong>

                            <p style="white-space:pre-wrap">

                                ${esc(item.correctAnswer)}

                            </p>

                            <strong>Meu comentário</strong>

                            <p style="white-space:pre-wrap">

                                ${esc(
                                    item.explanation ||
                                    "Sem comentário."
                                )}

                            </p>

                        </div>

                    </details>

                    <label class="task-completion mt-10">

                        <input
                            type="checkbox"
                            data-error-review="${esc(item.id)}"
                            ${item.reviewed ? "checked" : ""}
                            style="
                                appearance:auto;
                                width:22px;
                                height:22px;
                                accent-color:#36b584;
                                cursor:pointer;
                            ">

                        <span>Questão revisada</span>

                    </label>

                    <p class="text-muted">

                        Revisões realizadas:
                        ${num(item.reviewCount)}

                    </p>

                    <div class="card-actions">

                        <button
                            type="button"
                            class="secondary-button"
                            data-error-edit="${esc(item.id)}">

                            Editar comentário

                        </button>

                        <button
                            type="button"
                            class="danger-button"
                            data-error-delete="${esc(item.id)}">

                            Excluir

                        </button>

                    </div>

                </article>

            `).join("");

        root.querySelectorAll(
            "[data-error-review]"
        ).forEach(input => {

            input.addEventListener("change", () => {

                toggleErrorReview(
                    input.dataset.errorReview,
                    input.checked
                );

            });

        });

        root.querySelectorAll(
            "[data-error-edit]"
        ).forEach(button => {

            button.addEventListener("click", () => {

                editError(button.dataset.errorEdit);

            });

        });

        root.querySelectorAll(
            "[data-error-delete]"
        ).forEach(button => {

            button.addEventListener("click", () => {

                deleteError(button.dataset.errorDelete);

            });

        });

    }

    function renderErrorNotebook() {

        const page = $("questions");

        if (!page) return;

        let panel = $("error-notebook");

        const previousSubject =
            $("error-filter-subject")?.value || "";

        const previousStatus =
            $("error-filter-status")?.value || "";

        const previousSearch =
            $("error-search")?.value || "";

        if (!panel) {

            panel = document.createElement("article");

            panel.id = "error-notebook";

            panel.className = "panel";

            page.appendChild(panel);

        }

        const total = state().errorNotebook.length;

        const reviewed = state().errorNotebook.filter(
            item => item.reviewed
        ).length;

        panel.innerHTML = `

            <h2>Caderno de erros</h2>

            <p>
                Registre questões importantes e
                revise os fundamentos dos seus erros.
            </p>

            <div class="result-grid mt-20">

                <div class="result-item">

                    <small>Questões cadastradas</small>

                    <h3>${total}</h3>

                </div>

                <div class="result-item">

                    <small>Revisadas</small>

                    <h3 class="correct">${reviewed}</h3>

                </div>

                <div class="result-item">

                    <small>Pendentes</small>

                    <h3 class="text-gold">
                        ${total - reviewed}
                    </h3>

                </div>

            </div>

            <details class="mt-20">

                <summary style="cursor:pointer">

                    Adicionar questão ao caderno

                </summary>

                <form id="error-form" class="mt-20">

                    <label>Disciplina</label>

                    <select id="error-subject" required>

                        <option value="">Selecione</option>

                        ${subjectOptions()}

                    </select>

                    <label>Assunto</label>

                    <input
                        id="error-topic"
                        required
                        placeholder="Ex.: Prisão preventiva">

                    <label>Banca examinadora</label>

                    <input
                        id="error-bank"
                        placeholder="Opcional">

                    <label>Enunciado ou resumo da questão</label>

                    <textarea
                        id="error-question"
                        rows="5"
                        required>
                    </textarea>

                    <label>Resposta correta</label>

                    <textarea
                        id="error-answer"
                        rows="3"
                        required>
                    </textarea>

                    <label>
                        Comentário, artigo ou fundamento
                    </label>

                    <textarea
                        id="error-explanation"
                        rows="5">
                    </textarea>

                    <button
                        type="submit"
                        class="primary-button mt-10">

                        Salvar no caderno de erros

                    </button>

                </form>

            </details>

            <div class="settings-grid mt-20">

                <div>

                    <label>Disciplina</label>

                    <select id="error-filter-subject">

                        <option value="">Todas</option>

                        ${subjectOptions()}

                    </select>

                </div>

                <div>

                    <label>Situação</label>

                    <select id="error-filter-status">

                        <option value="">Todas</option>

                        <option value="pending">
                            Pendentes
                        </option>

                        <option value="reviewed">
                            Revisadas
                        </option>

                    </select>

                </div>

                <div>

                    <label>Pesquisar</label>

                    <input
                        id="error-search"
                        placeholder="Assunto ou questão">

                </div>

            </div>

            <div id="error-cards" class="mt-20"></div>

        `;

        $("error-filter-subject").value =
            previousSubject;

        $("error-filter-status").value =
            previousStatus;

        $("error-search").value =
            previousSearch;

        $("error-form").addEventListener(
            "submit",
            addError
        );

        [
            "error-filter-subject",
            "error-filter-status",
            "error-search"
        ].forEach(id => {

            $(id).addEventListener(
                "input",
                renderErrorCards
            );

        });

        renderErrorCards();

    }

    /* =================================================
       SIMULADOS
    ================================================= */

    function getSimulationStatistics() {

        const records = state().simulations;

        const stats = getStatistics(records);

        const ordered = records.slice().sort(
            (a, b) => String(a.date)
                .localeCompare(String(b.date))
        );

        const results = ordered.map(item => {

            const total =
                num(item.correct) +
                num(item.wrong) +
                num(item.blank);

            return percent(
                num(item.correct),
                total
            );

        });

        const latest = results.length
            ? results[results.length - 1]
            : 0;

        const previous = results.length > 1
            ? results[results.length - 2]
            : null;

        return {

            ...stats,

            count: records.length,

            latest,

            best: results.length
                ? Math.max(...results)
                : 0,

            evolution: previous === null
                ? null
                : Math.round(
                    (latest - previous) * 10
                ) / 10

        };

    }

    function getNextSimulation() {

        const today = DS.today();

        /*
           Prioriza o planejamento real,
           inclusive datas remanejadas.
        */

        const planned = state().planning
            .filter(day =>
                day.type === "simulation" &&
                day.date >= today &&
                !(day.tasks || []).some(
                    task =>
                        task.type === "simulation" &&
                        task.completed === true
                )
            )
            .sort(
                (a, b) => a.date.localeCompare(b.date)
            );

        if (planned.length) {

            return planned[0].date;

        }

        const schedule = DS.simulationSchedule();

        const next = schedule.find(
            item => item.date >= today
        );

        return next ? next.date : null;

    }

    function daysUntil(date) {

        if (!date) return null;

        const start = new Date(
            DS.today() + "T00:00:00Z"
        );

        const end = new Date(
            date + "T00:00:00Z"
        );

        return Math.round(
            (end - start) / 86400000
        );

    }

    function renderSimulationPanel() {

        const page = $("simulations");

        if (!page) return;

        let panel = $("simulation-intelligence");

        if (!panel) {

            panel = document.createElement("article");

            panel.id = "simulation-intelligence";

            panel.className = "panel";

            page.prepend(panel);

        }

        const stats = getSimulationStatistics();

        const next = getNextSimulation();

        const remaining = daysUntil(next);

        const interval = Math.max(
            1,
            num(state().settings.simulationInterval) || 20
        );

        panel.innerHTML = `

            <h2>Central de simulados</h2>

            <p>

                Avaliação periódica de desempenho.

                Intervalo configurado:
                <strong>${interval} dias.</strong>

            </p>

            <div class="result-grid mt-20">

                <div class="result-item">

                    <small>Simulados realizados</small>

                    <h3>${stats.count}</h3>

                </div>

                <div class="result-item">

                    <small>Último resultado</small>

                    <h3 class="text-gold">

                        ${
                            stats.count
                                ? stats.latest + "%"
                                : "—"
                        }

                    </h3>

                </div>

                <div class="result-item">

                    <small>Melhor resultado</small>

                    <h3 class="correct">

                        ${
                            stats.count
                                ? stats.best + "%"
                                : "—"
                        }

                    </h3>

                </div>

                <div class="result-item">

                    <small>Evolução</small>

                    <h3 class="${
                        stats.evolution >= 0
                            ? "correct"
                            : "wrong"
                    }">

                        ${
                            stats.evolution === null
                                ? "—"
                                : (
                                    stats.evolution > 0
                                        ? "+"
                                        : ""
                                ) +
                                stats.evolution +
                                " p.p."
                        }

                    </h3>

                </div>

            </div>

            <div class="content-card mt-20">

                <h3 class="text-gold">Próximo simulado</h3>

                <h2>

                    ${
                        next
                            ? esc(DS.formatDate(next))
                            : "Não programado"
                    }

                </h2>

                <p>

                    ${
                        remaining === null
                            ? "Gere o planejamento."
                            : remaining === 0
                                ? "Simulado previsto para hoje."
                                : "Faltam " +
                                  remaining +
                                  " dias."
                    }

                </p>

                <button
                    id="open-simulation-planning"
                    type="button"
                    class="secondary-button">

                    Consultar planejamento

                </button>

            </div>

            <div class="content-card mt-20">

                <h3>Resultado acumulado</h3>

                <p>Acertos: ${stats.correct}</p>

                <p>Erros: ${stats.wrong}</p>

                <p>Em branco: ${stats.blank}</p>

                <p>

                    Aproveitamento geral:

                    <strong class="text-gold">

                        ${
                            stats.total
                                ? stats.overallAccuracy + "%"
                                : "—"
                        }

                    </strong>

                </p>

                <p class="text-muted">

                    Nos simulados, as questões em branco
                    integram o total da prova.

                    Não há desconto de pontos por erros.

                </p>

            </div>

        `;

        $("open-simulation-planning")
            .addEventListener("click", () => {

                DS.navigate("planning");

            });

    }

    /* =================================================
       PREPARAÇÃO PARA DELTA JURIS
    ================================================= */

    function renderIntegrationPanel() {

        const page = $("questions");

        if (!page) return;

        let panel = $("questions-integration");

        if (!panel) {

            panel = document.createElement("article");

            panel.id = "questions-integration";

            panel.className = "panel";

            page.appendChild(panel);

        }

        let url = "";

        try {

            const parsed = new URL(
                state().settings.deltaJurisUrl || ""
            );

            if (
                parsed.protocol === "https:" ||
                parsed.protocol === "http:"
            ) {

                url = parsed.href;

            }

        } catch (_) {}

        panel.innerHTML = `

            <h2>Integração Delta Juris</h2>

            <p>

                Resolva questões no Delta Juris
                e registre seu desempenho nesta plataforma.

            </p>

            <span class="badge status-pending">

                Sincronização automática pendente

            </span>

            <div class="card-actions mt-20">

                ${url ? `

                    <a
                        class="primary-button"
                        href="${esc(url)}"
                        target="_blank"
                        rel="noopener noreferrer">

                        Abrir Delta Juris

                    </a>

                ` : ""}

                <button
                    id="configure-delta-juris"
                    type="button"
                    class="secondary-button">

                    Configurar endereço

                </button>

            </div>

            <p class="text-muted mt-10">

                O compartilhamento automático de questões
                e resultados será implementado
                após a configuração do banco de dados.

            </p>

        `;

        $("configure-delta-juris")
            .addEventListener("click", () => {

                DS.navigate("settings");

            });

    }

    /* =================================================
       RECOMENDAÇÕES DE DESEMPENHO
    ================================================= */

    function renderRecommendations() {

        const page = $("performance");

        if (!page) return;

        let panel = $("questions-recommendations");

        if (!panel) {

            panel = document.createElement("article");

            panel.id = "questions-recommendations";

            panel.className = "panel";

            page.appendChild(panel);

        }

        const subjects = getSubjectStatistics();

        const weak = subjects.filter(
            item =>
                item.answered >= 20 &&
                item.accuracy < 70
        );

        panel.innerHTML = `

            <h2>Diagnóstico de desempenho</h2>

            <p>
                Recomendações baseadas
                nos resultados registrados.
            </p>

            ${subjects.length ? subjects.map(item => `

                <div class="subject-progress-item mt-20">

                    <div class="section-header">

                        <strong>${esc(item.name)}</strong>

                        <strong style="color:${
                            performanceColor(item.accuracy)
                        }">

                            ${
                                item.answered
                                    ? item.accuracy + "%"
                                    : "—"
                            }

                        </strong>

                    </div>

                    <div class="progress-track">

                        <div
                            class="progress-fill"
                            style="
                                width:${item.accuracy}%;
                                background:${
                                    performanceColor(
                                        item.accuracy
                                    )
                                };
                            ">

                        </div>

                    </div>

                    <p class="text-muted">

                        ${item.answered} respondidas

                        · ${item.correct} acertos

                        · ${item.wrong} erros

                    </p>

                    <p>

                        ${
                            item.answered < 20
                                ? "Amostra insuficiente."
                                : item.accuracy >= 80
                                    ? "Manter revisões."
                                    : item.accuracy >= 70
                                        ? "Reforçar pontos específicos."
                                        : "Priorizar revisão e questões."
                        }

                    </p>

                </div>

            `).join("") : `

                <div class="empty-state">

                    Registre questões para receber
                    recomendações de desempenho.

                </div>

            `}

            ${weak.length ? `

                <div class="mentor-recommendation mt-20">

                    <h3 class="text-gold">

                        Disciplinas que precisam de reforço

                    </h3>

                    ${weak.map(item => `

                        <p>

                            ${esc(item.name)}
                            — ${item.accuracy}%

                        </p>

                    `).join("")}

                    <p>

                        Revise os conteúdos correspondentes
                        e utilize o caderno de erros.

                    </p>

                </div>

            ` : ""}

        `;

    }

    /* =================================================
       EXPORTAÇÃO DE DADOS
       PREPARAÇÃO PARA INTEGRAÇÃO FUTURA
    ================================================= */

    function getIntegrationData() {

        return {

            version: 1,

            exportedAt: new Date().toISOString(),

            questions: state().questions.map(
                item => ({ ...item })
            ),

            simulations: state().simulations.map(
                item => ({ ...item })
            ),

            errorNotebook: state().errorNotebook.map(
                item => ({ ...item })
            ),

            subjects: state().subjects.map(item => ({

                id: item.id,

                name: item.name

            }))

        };

    }

    /* =================================================
       ATUALIZAÇÃO DA INTERFACE
    ================================================= */

    function refresh() {

        ensureState();

        enhanceQuestionForm();

        const active = document.querySelector(
            ".page.active"
        )?.id;

        if (active === "questions") {

            renderQuestionPanel();

            renderErrorNotebook();

            renderIntegrationPanel();

        }

        if (active === "simulations") {

            renderSimulationPanel();

        }

        if (active === "performance") {

            renderRecommendations();

        }

    }

    /* =================================================
       INICIALIZAÇÃO
    ================================================= */

    function init() {

        if (
            initialized ||
            !window.DeltaStudy
        ) return;

        DS = window.DeltaStudy;

        if (!DS.getState()) return;

        initialized = true;

        ensureState();

        DS.saveState();

        refresh();

        document.addEventListener(
            "delta:updated",
            refresh
        );

        document.addEventListener(
            "delta:page",
            refresh
        );

    }

    window.DeltaQuestions = {

        init,

        refresh,

        getStatistics,

        getSubjectStatistics,

        getTopicStatistics,

        getSimulationStatistics,

        getNextSimulation,

        getIntegrationData,

        toggleErrorReview

    };

    document.addEventListener(
        "delta:ready",
        init
    );

    if (document.readyState === "complete") {

        init();

    }

})();

/* =====================================================
   FIM — QUESTIONS.JS
===================================================== */
