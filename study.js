
/* =====================================================
   DELTA STUDY 1.0
   CONTROLE DIÁRIO DE ESTUDOS
   study.js
===================================================== */

"use strict";

const DeltaDailyStudy = (() => {

    const DS = window.DeltaStudy;
    const DP = window.DeltaPlanner;

    const $ = id => document.getElementById(id);
    const esc = value => DS.escapeHTML(value);

    let selectedDate = null;

    function state() {
        return DS.getState();
    }

    function currentDate() {
        return selectedDate || DS.today();
    }

    function getDay() {
        return DP.getDay(currentDate());
    }

    function getTask(id) {
        return getDay()?.tasks.find(
            task => task.id === id
        );
    }

    /* =================================================
       STATUS DAS ATIVIDADES
    ================================================= */

    function statusLabel(task) {

        if (task.completed) return "Finalizada";

        if (task.status === "partial") {
            return "Parcialmente estudada";
        }

        if (task.status === "in-progress") {
            return "Em andamento";
        }

        if (currentDate() < DS.today()) {
            return "Pendente em atraso";
        }

        return "Pendente";
    }

    function statusClass(task) {

        if (task.completed) {
            return "status-completed";
        }

        if (task.status === "partial") {
            return "status-partial";
        }

        if (currentDate() < DS.today()) {
            return "status-overdue";
        }

        return "status-pending";
    }

    /* =================================================
       CONTROLE DE HORAS
    ================================================= */

    function externalMinutes(day, task) {

        if (
            !["questions", "simulation"].includes(
                task.type
            )
        ) return 0;

        return state().studyLogs
            .filter(log =>

                log.date === day.date &&

                log.type === task.type &&

                log.taskId !== task.id &&

                (
                    task.type === "simulation" ||
                    log.subjectId === day.subjectId
                )

            )
            .reduce(
                (sum, log) =>
                    sum + Number(log.minutes || 0),
                0
            );
    }

    function syncTaskLog(day, task) {

        state().studyLogs =
            state().studyLogs.filter(
                log => log.taskId !== task.id
            );

        const external = externalMinutes(day, task);

        const minutes = Math.max(

            0,

            Number(task.actualMinutes || 0) -
            external

        );

        if (minutes <= 0) return;

        state().studyLogs.push({

            id: DS.uid(),

            taskId: task.id,

            date: day.date,

            subjectId: day.subjectId,

            type: task.type,

            title: task.title,

            minutes,

            source: "daily-study"

        });
    }

    function reconcileLogs() {

        state().planning.forEach(day => {

            (day.tasks || []).forEach(task => {

                if (
                    ["questions", "simulation"]
                        .includes(task.type)
                ) {

                    syncTaskLog(day, task);

                }

            });

        });
    }

    function totalDayMinutes(date) {

        return state().studyLogs

            .filter(log => log.date === date)

            .reduce(

                (sum, log) =>
                    sum + Number(log.minutes || 0),

                0

            );
    }

    /* =================================================
       PROGRESSO REAL DOS PDFs
    ================================================= */

    function rebuildContentProgress() {

        state().contents.forEach(content => {

            const start = Number(content.startPage);
            const end = Number(content.endPage);

            if (
                !Number.isInteger(start) ||
                !Number.isInteger(end) ||
                start < 1 ||
                end < start
            ) return;

            if (
                content.initialLastPage === undefined
            ) {

                content.initialLastPage = Number(
                    content.lastPage ?? start - 1
                );

            }

            if (
                content.initialCompleted === undefined
            ) {

                content.initialCompleted =
                    content.completed === true;

            }

            const ranges = [];

            const initial = Math.min(

                end,

                Math.max(
                    start - 1,
                    content.initialLastPage
                )

            );

            if (initial >= start) {

                ranges.push([start, initial]);

            }

            if (content.initialCompleted) {

                ranges.push([start, end]);

            }

            state().planning.forEach(day => {

                (day.tasks || []).forEach(task => {

                    if (task.type !== "theory") return;

                    (task.readingProgress || [])
                        .filter(item =>

                            item.contentId === content.id

                        )
                        .forEach(item => {

                            const first = Math.max(
                                start,
                                Number(item.startPage)
                            );

                            const last = Math.min(
                                end,
                                Number(item.lastPage)
                            );

                            if (
                                Number.isFinite(first) &&
                                Number.isFinite(last) &&
                                last >= first
                            ) {

                                ranges.push([first, last]);

                            }

                        });

                });

            });

            ranges.sort((a, b) => a[0] - b[0]);

            let cursor = start - 1;

            for (const range of ranges) {

                if (range[0] > cursor + 1) break;

                cursor = Math.max(cursor, range[1]);

            }

            content.lastPage = Math.min(cursor, end);

            content.completed = cursor >= end;

        });
    }

    /* =================================================
       CAMPOS DE LEITURA
    ================================================= */

    function renderReadingFields(task) {

        if (
            task.type !== "theory" ||
            !task.contents?.length
        ) return "";

        return task.contents.map((content, index) => {

            const previous =
                (task.readingProgress || []).find(

                    item =>
                        item.contentId === content.contentId &&
                        item.startPage === content.startPage

                );

            const lastPage =
                previous?.lastPage ??
                Number(content.startPage) - 1;

            return `

                <div class="content-card mt-10">

                    <strong>
                        ${esc(content.title)}
                    </strong>

                    <p>
                        ${esc(content.subtitle || "")}
                    </p>

                    <p>
                        Páginas programadas:
                        ${esc(content.startPage)}
                        a
                        ${esc(content.endPage)}
                    </p>

                    <label>

                        Última página efetivamente lida

                    </label>

                    <input
                        type="number"
                        data-reading-index="${index}"
                        min="${Number(content.startPage) - 1}"
                        max="${Number(content.endPage)}"
                        step="1"
                        value="${esc(lastPage)}">

                    <small>

                        Informe a página anterior à inicial
                        caso ainda não tenha começado.

                    </small>

                </div>

            `;

        }).join("");
    }

    function renderArticles(task) {

        if (!task.articles?.length) return "";

        return `

            <div class="content-card">

                <strong>Artigos programados</strong>

                <ul>

                    ${task.articles.map(item => `

                        <li>

                            ${esc(item.law)}

                            — ${esc(item.articles)}

                        </li>

                    `).join("")}

                </ul>

            </div>

        `;
    }

    /* =================================================
       INTEGRAÇÃO COM DELTA JURIS
    ================================================= */

    function renderIntegration(task) {

        if (
            !["jurisprudence", "questions"]
                .includes(task.type)
        ) return "";

        const url = state().settings.deltaJurisUrl;

        let valid = false;

        try {

            valid = ["https:", "http:"].includes(
                new URL(url).protocol
            );

        } catch {

            valid = false;

        }

        return `

            <div class="card-actions">

                ${valid ? `

                    <a
                        class="secondary-button"
                        href="${esc(url)}"
                        target="_blank"
                        rel="noopener noreferrer">

                        Abrir Delta Juris

                    </a>

                ` : ""}

                ${task.type === "questions" ? `

                    <button
                        type="button"
                        class="secondary-button"
                        data-study-action="questions">

                        Registrar questões

                    </button>

                ` : ""}

            </div>

        `;
    }

    /* =================================================
       RENDERIZAÇÃO DAS TAREFAS
    ================================================= */

    function renderTask(day, task) {

        const external = externalMinutes(day, task);

        const actual = Math.max(

            Number(task.actualMinutes || 0),

            external

        );

        const future = day.date > DS.today();

        return `

            <article
                class="task-card task-${esc(task.type)}
                ${task.completed ? "completed" : ""}
                ${task.status === "partial" ? "partial" : ""}"
                data-study-task="${esc(task.id)}">

                <div class="task-header">

                    <h3>
                        ${esc(task.title)}
                    </h3>

                    <span class="task-duration">

                        ${DS.formatMinutes(
                            task.plannedMinutes
                        )}

                    </span>

                </div>

                <span class="status-badge
                    ${statusClass(task)}">

                    ${statusLabel(task)}

                </span>

                <p>
                    ${esc(task.description || "")}
                </p>

                ${task.topics?.length ? `

                    <p>

                        <strong>Assuntos:</strong>

                        ${task.topics.map(esc).join("; ")}

                    </p>

                ` : ""}

                ${renderIntegration(task)}

                <fieldset ${future ? "disabled" : ""}>

                    ${renderReadingFields(task)}

                    ${renderArticles(task)}

                    <label>

                        Tempo efetivamente estudado
                        (minutos)

                    </label>

                    <input
                        type="number"
                        data-actual-minutes
                        min="0"
                        max="1440"
                        step="1"
                        value="${actual}">

                    ${external > 0 ? `

                        <small>

                            ${external} minutos já registrados
                            no histórico de ${task.type ===
                                "questions"
                                ? "questões"
                                : "simulados"}.

                            Esse tempo está incluído
                            no total acima.

                        </small>

                    ` : ""}

                    <div class="card-actions">

                        <button
                            type="button"
                            class="secondary-button"
                            data-study-action="timer">

                            Utilizar tempo do cronômetro

                        </button>

                    </div>

                    <label>Anotações pessoais</label>

                    <textarea
                        data-task-notes
                        rows="3"
                        placeholder="Dificuldades, observações e pontos para revisão...">${esc(task.notes || "")}</textarea>

                    <label class="task-checkbox">

                        <input
                            type="checkbox"
                            data-task-completed
                            ${task.completed ? "checked" : ""}>

                        <span>

                            Marcar tarefa como finalizada

                        </span>

                    </label>

                    <div class="card-actions">

                        <button
                            type="button"
                            class="primary-button"
                            data-study-action="save">

                            Salvar registro

                        </button>

                        <button
                            type="button"
                            class="secondary-button"
                            data-study-action="partial">

                            Salvar como parcial

                        </button>

                        ${task.completed ? `

                            <button
                                type="button"
                                class="danger-button"
                                data-study-action="reopen">

                                Reabrir tarefa

                            </button>

                        ` : ""}

                    </div>

                </fieldset>

                ${future ? `

                    <small>

                        Atividade futura.
                        O registro será liberado na data.

                    </small>

                ` : ""}

            </article>

        `;
    }

    /* =================================================
       SALVAR ATIVIDADES
    ================================================= */

    function saveTask(card, task, mode = "save") {

        const day = getDay();

        if (!day || day.date > DS.today()) return;

        const raw = card.querySelector(
            "[data-actual-minutes]"
        ).value;

        const minutes = Number(raw);

        if (

            raw === "" ||

            !Number.isInteger(minutes) ||

            minutes < 0 ||

            minutes > 1440

        ) {

            DS.notify(
                "Informe um tempo válido em minutos.",
                "error"
            );

            return;

        }

        const external = externalMinutes(day, task);

        if (minutes < external) {

            DS.notify(

                "O tempo não pode ser inferior ao já registrado em questões ou simulados.",

                "error"

            );

            return;

        }

        const checkbox = card.querySelector(
            "[data-task-completed]"
        );

        const completed =
            mode === "partial" || mode === "reopen"

                ? false

                : checkbox.checked;

        const notes = card.querySelector(
            "[data-task-notes]"
        ).value.trim();

        const readingProgress = [];

        let invalidReading = false;

        card.querySelectorAll("[data-reading-index]")
            .forEach(input => {

                const index = Number(
                    input.dataset.readingIndex
                );

                const content = task.contents[index];

                const lastPage = Number(input.value);

                if (

                    input.value === "" ||

                    !Number.isInteger(lastPage) ||

                    lastPage <
                        Number(content.startPage) - 1 ||

                    lastPage >
                        Number(content.endPage)

                ) {

                    invalidReading = true;

                    return;

                }

                readingProgress.push({

                    contentId: content.contentId,

                    startPage: Number(
                        content.startPage
                    ),

                    lastPage

                });

            });

        if (invalidReading) {

            DS.notify(
                "Confira as páginas informadas.",
                "error"
            );

            return;

        }

        if (completed && minutes <= 0) {

            DS.notify(

                "Informe o tempo efetivamente estudado antes de finalizar.",

                "error"

            );

            return;

        }

        if (
            completed &&
            task.type === "theory" &&
            task.contents?.length
        ) {

            const allRead = task.contents.every(
                content =>

                    readingProgress.some(item =>

                        item.contentId ===
                            content.contentId &&

                        item.startPage ===
                            content.startPage &&

                        item.lastPage >=
                            Number(content.endPage)

                    )
            );

            if (!allRead) {

                DS.notify(

                    "Ainda existem páginas pendentes. Salve como parcial.",

                    "error"

                );

                return;

            }

        }

        task.actualMinutes = minutes;

        task.notes = notes;

        task.readingProgress = readingProgress;

        task.completed = completed;

        task.completedAt = completed

            ? task.completedAt ||
                new Date().toISOString()

            : null;

        const hasReading = readingProgress.some(
            item => item.lastPage >= item.startPage
        );

        task.status = completed

            ? "completed"

            : minutes > 0 || hasReading

                ? "partial"

                : "pending";

        task.updatedAt = new Date().toISOString();

        syncTaskLog(day, task);

        rebuildContentProgress();

        DS.commit(

            completed

                ? "Tarefa finalizada com sucesso."

                : mode === "reopen"

                    ? "Tarefa reaberta."

                    : "Registro de estudo salvo."

        );
    }

    /* =================================================
       NAVEGAÇÃO ENTRE DATAS
    ================================================= */

    function renderDateControls() {

        const dateElement = $("daily-date");

        if (!dateElement) return;

        if (!$("study-date-controls")) {

            const controls =
                document.createElement("div");

            controls.id = "study-date-controls";

            controls.className = "card-actions";

            controls.innerHTML = `

                <button
                    type="button"
                    class="secondary-button"
                    id="study-previous-day">

                    Dia anterior

                </button>

                <input
                    type="date"
                    id="study-selected-date">

                <button
                    type="button"
                    class="secondary-button"
                    id="study-next-day">

                    Próximo dia

                </button>

                <button
                    type="button"
                    class="secondary-button"
                    id="study-today">

                    Hoje

                </button>

            `;

            dateElement.insertAdjacentElement(
                "afterend",
                controls
            );

            $("study-previous-day").addEventListener(
                "click",
                () => {

                    selectedDate = DS.addDays(
                        currentDate(), -1
                    );

                    render();

                }
            );

            $("study-next-day").addEventListener(
                "click",
                () => {

                    selectedDate = DS.addDays(
                        currentDate(), 1
                    );

                    render();

                }
            );

            $("study-today").addEventListener(
                "click",
                () => {

                    selectedDate = DS.today();

                    render();

                }
            );

            $("study-selected-date").addEventListener(
                "change",
                event => {

                    if (!event.target.value) return;

                    selectedDate = event.target.value;

                    render();

                }
            );

        }

        $("study-selected-date").value =
            currentDate();
    }

    /* =================================================
       HISTÓRICO DIÁRIO
    ================================================= */

    function renderHistory() {

        const container = $("daily-tasks");

        if (!container) return;

        if (!$("daily-study-history")) {

            const history =
                document.createElement("div");

            history.id = "daily-study-history";

            history.className = "panel";

            container.insertAdjacentElement(
                "afterend",
                history
            );

        }

        const days = {};

        state().studyLogs.forEach(log => {

            if (Number(log.minutes || 0) <= 0) return;

            days[log.date] =

                (days[log.date] || 0) +

                Number(log.minutes || 0);

        });

        const dates = Object.keys(days)

            .sort((a, b) => b.localeCompare(a))

            .slice(0, 30);

        DS.setHTML(

            "daily-study-history",

            `

                <h3>Histórico de estudos</h3>

                ${dates.length ? dates.map(date => `

                    <article class="history-card">

                        <div class="section-header">

                            <strong>

                                ${DS.formatDate(date)}

                            </strong>

                            <span class="text-gold">

                                ${DS.formatMinutes(
                                    days[date]
                                )}

                            </span>

                        </div>

                        <p>

                            ${esc(
                                DP.getDay(date)?.subjectName ||
                                "Estudo registrado"
                            )}

                        </p>

                        <button
                            type="button"
                            class="secondary-button"
                            data-history-date="${esc(date)}">

                            Visualizar atividades

                        </button>

                    </article>

                `).join("") : `

                    <div class="empty-state">

                        Nenhum estudo registrado.

                    </div>

                `}

            `

        );
    }

    /* =================================================
       RESUMO DA MISSÃO
    ================================================= */

    function renderSummary(day) {

        const tasks = day?.tasks || [];

        const completed = tasks.filter(
            task => task.completed === true
        ).length;

        const progress = DS.percentage(
            completed,
            tasks.length
        );

        DS.setText(

            "daily-progress-text",

            `${completed}/${tasks.length} tarefas — ` +
            DS.formatPercentage(progress)

        );

        if ($("daily-progress-bar")) {

            $("daily-progress-bar").style.width =
                progress + "%";

        }

        if (!$("daily-study-summary")) {

            const element =
                document.createElement("div");

            element.id = "daily-study-summary";

            element.className = "result-grid";

            $("daily-tasks")?.insertAdjacentElement(
                "beforebegin",
                element
            );

        }

        const planned = day?.availableMinutes || 0;

        const actual = totalDayMinutes(currentDate());

        DS.setHTML(

            "daily-study-summary",

            `

                <div class="result-item">

                    <small>Meta diária</small>

                    <strong>

                        ${DS.formatMinutes(planned)}

                    </strong>

                </div>

                <div class="result-item">

                    <small>Tempo estudado</small>

                    <strong class="text-gold">

                        ${DS.formatMinutes(actual)}

                    </strong>

                </div>

                <div class="result-item">

                    <small>Tarefas finalizadas</small>

                    <strong class="correct">

                        ${completed}/${tasks.length}

                    </strong>

                </div>

            `

        );
    }

    /* =================================================
       RENDERIZAÇÃO PRINCIPAL
    ================================================= */

    function render() {

        const day = getDay();

        renderDateControls();

        DS.setText(
            "daily-date",
            DS.formatDate(currentDate())
        );

        DS.setText(

            "daily-subject",

            day

                ? day.subjectId

                    ? DS.subjectName(day.subjectId)

                    : day.subjectName

                : "Nenhuma disciplina programada"

        );

        renderSummary(day);

        if (!day) {

            DS.setHTML(

                "daily-tasks",

                `<div class="empty-state">

                    Nenhuma atividade programada
                    para esta data.

                </div>`

            );

        } else if (!day.tasks.length) {

            DS.setHTML(

                "daily-tasks",

                `<div class="empty-state">

                    Dia reservado para descanso.

                </div>`

            );

        } else {

            DS.setHTML(

                "daily-tasks",

                day.tasks.map(task =>

                    renderTask(day, task)

                ).join("")

            );

        }

        renderHistory();
    }

    /* =================================================
       EVENTOS
    ================================================= */

    function initEvents() {

        $("daily-tasks")?.addEventListener(

            "click",

            event => {

                const button = event.target.closest(
                    "[data-study-action]"
                );

                if (!button) return;

                const card = button.closest(
                    "[data-study-task]"
                );

                if (!card) return;

                const task = getTask(
                    card.dataset.studyTask
                );

                if (!task) return;

                const action =
                    button.dataset.studyAction;

                if (action === "questions") {

                    DS.navigate("questions");

                    if ($("question-subject")) {

                        $("question-subject").value =
                            getDay()?.subjectId || "";

                    }

                    if ($("question-date")) {

                        $("question-date").value =
                            currentDate();

                    }

                    if ($("question-topic")) {

                        $("question-topic").value =

                            (task.topics || [])
                                .join("; ");

                    }

                    return;

                }

                if (currentDate() > DS.today()) return;

                if (action === "timer") {

                    const minutes = Math.floor(
                        DS.elapsedSeconds() / 60
                    );

                    if (minutes <= 0) {

                        DS.notify(

                            "O cronômetro ainda não possui um minuto completo.",

                            "error"

                        );

                        return;

                    }

                    card.querySelector(
                        "[data-actual-minutes]"
                    ).value = minutes;

                    DS.notify(

                        "Tempo copiado. Confira e salve o registro."

                    );

                    return;

                }

                if (action === "save") {

                    saveTask(card, task);

                }

                if (action === "partial") {

                    card.querySelector(
                        "[data-task-completed]"
                    ).checked = false;

                    saveTask(card, task, "partial");

                }

                if (action === "reopen") {

                    if (
                        !confirm("Reabrir esta tarefa?")
                    ) return;

                    card.querySelector(
                        "[data-task-completed]"
                    ).checked = false;

                    saveTask(card, task, "reopen");

                }

            }

        );

        document.addEventListener(

            "click",

            event => {

                const button = event.target.closest(
                    "[data-history-date]"
                );

                if (!button) return;

                selectedDate =
                    button.dataset.historyDate;

                render();

                window.scrollTo({
                    top: 0,
                    behavior: "smooth"
                });

            }

        );

        document.addEventListener(

            "delta:page",

            event => {

                if (event.detail.page === "daily") {

                    render();

                }

            }

        );

        document.addEventListener(

            "delta:updated",

            () => {

                reconcileLogs();

                DS.saveState();

                render();

            }

        );
    }

    /* =================================================
       INICIALIZAÇÃO
    ================================================= */

    function init() {

        selectedDate = DS.today();

        initEvents();

        reconcileLogs();

        DS.saveState();

        render();

        console.log(

            "DELTA STUDY — Controle diário carregado."

        );
    }

    return {

        init,

        render,

        getDay,

        getTask,

        totalDayMinutes,

        rebuildContentProgress,

        reconcileLogs

    };

})();

window.DeltaDailyStudy = DeltaDailyStudy;

document.addEventListener(

    "delta:ready",

    () => DeltaDailyStudy.init()

);

/* =====================================================
   FIM DO STUDY.JS
===================================================== */
