
/* =====================================================
   DELTA STUDY 1.1
   CONTROLE DIÁRIO DE ESTUDOS
   CORREÇÃO DA CONCLUSÃO MANUAL
   Missão 17.9.8 — identificação e acompanhamento por disciplina
===================================================== */

"use strict";

const DeltaDailyStudy = (() => {

    const DS = window.DeltaStudy;
    const DP = window.DeltaPlanner;

    const $ = id => document.getElementById(id);
    const esc = value => DS.escapeHTML(value ?? "");

    let selectedDate = null;
    let initialized = false;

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

    function taskSubjectId(day, task) {
        return task?.subjectId ?? day?.subjectId ?? null;
    }

    function daySubjects(day) {
        if (!day || day.type !== "study") return [];
        const items = new Map();
        function add(id, task = null) {
            if (id == null || id === "") return;
            const key = String(id);
            const item = items.get(key) || {
                id,
                name: state().subjects.find(subject => String(subject.id) === key)?.name ||
                    task?.subjectName || DS.subjectName(id),
                planned: 0, total: 0, completed: 0
            };
            if (task) {
                item.planned += Math.max(0, Number(task.plannedMinutes || 0));
                item.total++;
                if (task.completed === true) item.completed++;
            }
            items.set(key, item);
        }
        for (const task of day.tasks || []) add(taskSubjectId(day, task), task);
        if (!items.size) {
            for (const id of day.subjectIds || []) add(id);
            if (!items.size) add(day.subjectId);
        }
        return [...items.values()];
    }

    function dayLabel(day) {
        if (!day) return "Nenhuma disciplina programada";
        const subjects = daySubjects(day);
        return subjects.length ? subjects.map(item => item.name).join(" • ") :
            day.subjectName || "Nenhuma disciplina programada";
    }

    function subjectSummary(day) {
        const subjects = daySubjects(day);
        if (subjects.length <= 1) return "";
        return subjects.map(item => `
            <div class="result-item">
                <small>${esc(item.name)}</small>
                <strong>${item.completed}/${item.total} tarefas</strong>
                <small>${formatMinutes(item.planned)} programados</small>
            </div>
        `).join("");
    }

    function formatMinutes(minutes) {

        minutes = Math.max(
            0, Number(minutes) || 0
        );

        return Math.floor(minutes / 60) +
            "h " +
            String(minutes % 60).padStart(2, "0") +
            "min";
    }

    /* =================================================
       CONTROLE DE HORAS
    ================================================= */

    function externalMinutes(day, task) {

        if (!["questions", "simulation"]
            .includes(task.type)) return 0;

        return state().studyLogs
            .filter(log =>
                log.date === day.date &&
                log.type === task.type &&
                !log.taskId &&
                (
                    task.type === "simulation" ||
                    String(log.subjectId) === String(taskSubjectId(day, task))
                )
            )
            .reduce(
                (sum, log) =>
                    sum + Number(log.minutes || 0),
                0
            );
    }

    function syncTaskLog(day, task) {
        if (!task || task.id == null) return;
        const logs = state().studyLogs;
        const previous = logs.find(log => log.taskId === task.id);

        // Um registro antigo sem o campo de duração não deve ser apagado.
        if (previous && task.actualMinutes == null) return;

        const minutes = Math.max(
            0,
            Number(task.actualMinutes || 0) - externalMinutes(day, task)
        );
        if (!Number.isFinite(minutes)) return;

        if (minutes <= 0) {
            if (previous) state().studyLogs = logs.filter(log => log.taskId !== task.id);
            return;
        }

        const next = {
            ...previous,
            id: previous?.id || DS.uid(),
            taskId: task.id,
            date: day.date,
            subjectId: taskSubjectId(day, task),
            type: task.type,
            title: task.title,
            minutes,
            source: "daily-study"
        };

        if (!previous) {
            logs.push(next);
            return;
        }

        // Conserva a posição do registro, seu ID e os campos de outros módulos.
        const position = logs.indexOf(previous);
        if (Object.keys(next).some(key => next[key] !== previous[key])) {
            logs[position] = next;
        }
        if (logs.some((log, index) => index !== position && log.taskId === task.id)) {
            state().studyLogs = logs.filter((log, index) => index === position || log.taskId !== task.id);
        }
    }

    function reconcileLogs() {

        state().planning.forEach(day => {

            (day.tasks || []).forEach(task => {

                syncTaskLog(day, task);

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
       PROGRESSO DOS CONTEÚDOS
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
                Number(content.initialLastPage)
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
       STATUS
    ================================================= */

    function statusLabel(task) {

        if (task.completed === true) {
            return "Finalizada";
        }

        if (task.status === "partial") {
            return "Parcialmente estudada";
        }

        if (currentDate() < DS.today()) {
            return "Pendente em atraso";
        }

        return "Pendente";
    }

    function statusClass(task) {

        if (task.completed === true) {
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

    function hasProgress(task) {

        return Number(task.actualMinutes || 0) > 0 ||

            (task.readingProgress || []).some(
                item => item.lastPage >= item.startPage
            );
    }

    /* =================================================
       CONCLUSÃO MANUAL IMEDIATA
    ================================================= */

    function setTaskCompleted(taskId, completed) {

        const day = getDay();
        const task = getTask(taskId);

        if (!day || !task) return false;

        if (day.date > DS.today()) {

            DS.notify(
                "Não é possível finalizar uma tarefa futura.",
                "error"
            );

            return false;
        }

        task.completed = Boolean(completed);

        task.completedAt = completed
            ? task.completedAt ||
                new Date().toISOString()
            : null;

        task.status = completed

            ? "completed"

            : hasProgress(task) ||
              externalMinutes(day, task) > 0

                ? "partial"

                : "pending";

        task.updatedAt = new Date().toISOString();

        syncTaskLog(day, task);

        return DS.commit(

            completed

                ? "Tarefa finalizada com sucesso!"

                : "Tarefa reaberta com sucesso."

        );
    }

    /* =================================================
       LEITURA DOS CAMPOS DO FORMULÁRIO
    ================================================= */

    function readFields(card, task, day) {

        const timeInput = card.querySelector(
            "[data-actual-minutes]"
        );

        const raw = timeInput.value;

        const minutes = raw === ""
            ? 0
            : Number(raw);

        if (
            !Number.isInteger(minutes) ||
            minutes < 0 ||
            minutes > 1440
        ) {

            return {
                valid: false,
                message: "Informe um tempo válido."
            };
        }

        const external = externalMinutes(day, task);

        if (minutes < external) {

            return {
                valid: false,
                message:
                    "O tempo informado é inferior ao " +
                    "já registrado nas questões ou simulados."
            };
        }

        const notes = card.querySelector(
            "[data-task-notes]"
        ).value.trim();

        const readingProgress = [];

        let invalid = false;

        card.querySelectorAll("[data-reading-index]")
            .forEach(input => {

                const content = task.contents[
                    Number(input.dataset.readingIndex)
                ];

                if (!content) return;

                const first = Number(
                    content.startPage
                );

                const last = Number(
                    content.endPage
                );

                const page = input.value === ""

                    ? first - 1

                    : Number(input.value);

                if (
                    !Number.isInteger(page) ||
                    page < first - 1 ||
                    page > last
                ) {

                    invalid = true;
                    return;

                }

                readingProgress.push({

                    contentId: content.contentId,

                    startPage: first,

                    lastPage: page

                });

            });

        if (invalid) {

            return {
                valid: false,
                message: "Confira as páginas informadas."
            };
        }

        return {

            valid: true,

            minutes,

            notes,

            readingProgress

        };
    }

    function applyFields(task, data) {

        task.actualMinutes = data.minutes;

        task.notes = data.notes;

        task.readingProgress = data.readingProgress;

        task.updatedAt = new Date().toISOString();

    }

    /* =================================================
       SALVAR REGISTRO DE ESTUDO
    ================================================= */

    function saveTask(card, task, partial = false) {

        const day = getDay();

        if (!day || day.date > DS.today()) return;

        const data = readFields(card, task, day);

        if (!data.valid) {

            DS.notify(data.message, "error");

            return;
        }

        applyFields(task, data);

        if (partial) {

            task.completed = false;

            task.completedAt = null;

            task.status = "partial";

        } else {

            task.status = task.completed

                ? "completed"

                : hasProgress(task)

                    ? "partial"

                    : "pending";

        }

        syncTaskLog(day, task);

        rebuildContentProgress();

        DS.commit(

            partial

                ? "Estudo parcial registrado."

                : "Registro salvo com sucesso."

        );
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
                        item.startPage ===
                            Number(content.startPage)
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
                        ${esc(content.subtitle)}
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
                        Registre somente as páginas
                        efetivamente estudadas.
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
       DELTA JURIS
    ================================================= */

    function renderIntegration(task) {

        if (!["questions", "jurisprudence"]
            .includes(task.type)) return "";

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
                        href="${esc(url)}"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="secondary-button">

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
       CARTÃO DA TAREFA
    ================================================= */

    function renderTask(day, task) {

        const future = day.date > DS.today();

        const external = externalMinutes(day, task);

        const actual = Math.max(
            Number(task.actualMinutes || 0),
            external
        );

        return `

            <article
                class="task-card task-${esc(task.type)}
                ${task.completed ? "completed" : ""}
                ${task.status === "partial" ? "partial" : ""}"
                data-study-task="${esc(task.id)}">

                <div class="task-header">

                    <h3>${esc(task.title)}</h3>

                    <span class="task-duration">

                        ${formatMinutes(
                            task.plannedMinutes
                        )}

                    </span>

                </div>

                <span class="status-badge
                    ${statusClass(task)}">

                    ${statusLabel(task)}

                </span>

                <p>${esc(task.description)}</p>

                ${task.topics?.length ? `

                    <p>
                        <strong>Assuntos:</strong>
                        ${task.topics.map(esc).join("; ")}
                    </p>

                ` : ""}

                ${renderIntegration(task)}

                <div style="
                    margin:16px 0;
                    padding:14px;
                    border:1px solid #36b584;
                    border-radius:10px;
                    background:rgba(54,181,132,0.08);
                ">

                    <label style="
                        display:flex;
                        align-items:center;
                        gap:12px;
                        cursor:pointer;
                    ">

                        <input
                            type="checkbox"
                            data-task-completed
                            ${task.completed ? "checked" : ""}
                            ${future ? "disabled" : ""}
                            style="
                                appearance:auto;
                                -webkit-appearance:checkbox;
                                display:inline-block;
                                position:static;
                                opacity:1;
                                visibility:visible;
                                pointer-events:auto;
                                width:24px;
                                height:24px;
                                min-width:24px;
                                margin:0;
                                cursor:pointer;
                                accent-color:#36b584;
                            ">

                        <span style="
                            font-weight:600;
                            color:#36b584;
                        ">

                            ${
                                task.completed

                                ? "Tarefa finalizada"

                                : "Marcar tarefa como finalizada"

                            }

                        </span>

                    </label>

                    <small>
                        A conclusão é salva imediatamente.
                    </small>

                </div>

                <fieldset
                    ${future ? "disabled" : ""}
                    style="border:0;padding:0;margin:0;">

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
                            no histórico de questões ou simulados.

                        </small>

                    ` : ""}

                    <div class="card-actions">

                        <button
                            type="button"
                            class="secondary-button"
                            data-study-action="timer">

                            Utilizar cronômetro

                        </button>

                    </div>

                    <label>Anotações pessoais</label>

                    <textarea
                        data-task-notes
                        rows="3"
                        placeholder="Anotações e dificuldades...">${esc(task.notes)}</textarea>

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

                        <button
                            type="button"
                            class="${
                                task.completed
                                    ? "danger-button"
                                    : "success-button"
                            }"
                            data-study-action="toggle">

                            ${
                                task.completed

                                ? "Reabrir tarefa"

                                : "Finalizar tarefa"

                            }

                        </button>

                    </div>

                </fieldset>

                ${future ? `

                    <small>
                        Atividade futura.
                        Registro liberado na data programada.
                    </small>

                ` : ""}

            </article>

        `;
    }

    /* =================================================
       ALTERAÇÃO DA DATA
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
       HISTÓRICO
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

        const dates = new Set();

        state().studyLogs.forEach(log => {

            if (Number(log.minutes || 0) > 0) {
                dates.add(log.date);
            }

        });

        state().planning.forEach(day => {

            if (
                (day.tasks || []).some(
                    task =>
                        task.completed ||
                        hasProgress(task) ||
                        Boolean(task.notes)
                )
            ) {
                dates.add(day.date);
            }

        });

        const sorted = [...dates]
            .sort((a, b) => b.localeCompare(a))
            .slice(0, 30);

        DS.setHTML(

            "daily-study-history",

            `

                <h3>Histórico de estudos</h3>

                ${sorted.length ? sorted.map(date => {

                    const day = DP.getDay(date);

                    const tasks = day?.tasks || [];

                    const completed = tasks.filter(
                        task => task.completed
                    ).length;

                    return `

                        <article class="history-card">

                            <div class="section-header">

                                <strong>
                                    ${DS.formatDate(date)}
                                </strong>

                                <span class="text-gold">

                                    ${formatMinutes(
                                        totalDayMinutes(date)
                                    )}

                                </span>

                            </div>

                            <p>

                                ${esc(
                                    day ? dayLabel(day) : "Estudo registrado"
                                )}

                            </p>

                            <p>
                                ${completed}/${tasks.length}
                                tarefas finalizadas
                            </p>

                            <button
                                type="button"
                                class="secondary-button"
                                data-history-date="${esc(date)}">

                                Visualizar atividades

                            </button>

                        </article>

                    `;

                }).join("") : `

                    <div class="empty-state">
                        Nenhum estudo registrado.
                    </div>

                `}

            `
        );
    }

    /* =================================================
       PROGRESSO DIÁRIO
    ================================================= */

    function renderSummary(day) {

        const tasks = day?.tasks || [];

        const completed = tasks.filter(
            task => task.completed === true
        ).length;

        const progress = tasks.length

            ? Math.round(
                completed / tasks.length * 100
            )

            : 0;

        DS.setText(

            "daily-progress-text",

            `${completed}/${tasks.length} tarefas — ` +
            `${progress}%`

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

        DS.setHTML(

            "daily-study-summary",

            `

                <div class="result-item">

                    <small>Meta diária</small>

                    <strong>

                        ${formatMinutes(
                            day?.availableMinutes || 0
                        )}

                    </strong>

                </div>

                <div class="result-item">

                    <small>Tempo estudado</small>

                    <strong class="text-gold">

                        ${formatMinutes(
                            totalDayMinutes(currentDate())
                        )}

                    </strong>

                </div>

                <div class="result-item">

                    <small>Tarefas finalizadas</small>

                    <strong class="correct">

                        ${completed}/${tasks.length}

                    </strong>

                </div>

                ${subjectSummary(day)}

                ${tasks.length && progress === 100 ? `

                    <div class="result-item">

                        <strong style="color:#36b584;">

                            MISSÃO DO DIA CUMPRIDA!

                        </strong>

                    </div>

                ` : ""}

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

            dayLabel(day)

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

                day.tasks.map(
                    task => renderTask(day, task)
                ).join("")

            );

        }

        renderHistory();
        document.dispatchEvent(new CustomEvent("delta:daily-date", {
            detail: {date: currentDate()}
        }));
    }

    /* =================================================
       PRESERVAR CAMPOS ANTES DA CONCLUSÃO
    ================================================= */

    function completeFromCard(card, task, completed) {

        const day = getDay();

        if (!day || day.date > DS.today()) return;

        const data = readFields(card, task, day);

        if (data.valid) {

            applyFields(task, data);

            rebuildContentProgress();

        } else {

            const proceed = confirm(

                data.message +

                "\n\nDeseja alterar somente a conclusão " +

                "da tarefa, sem salvar os campos inválidos?"

            );

            if (!proceed) {

                const checkbox = card.querySelector(
                    "[data-task-completed]"
                );

                if (checkbox) {
                    checkbox.checked = task.completed;
                }

                return;
            }
        }

        setTaskCompleted(task.id, completed);
    }

    /* =================================================
       EVENTOS — CHECKBOX
    ================================================= */

    function initEvents() {

        const container = $("daily-tasks");

        if (!container) return;

        container.addEventListener(

            "change",

            event => {

                const checkbox = event.target.closest(
                    "[data-task-completed]"
                );

                if (!checkbox) return;

                const card = checkbox.closest(
                    "[data-study-task]"
                );

                if (!card) return;

                const task = getTask(
                    card.dataset.studyTask
                );

                if (!task) return;

                completeFromCard(
                    card,
                    task,
                    checkbox.checked
                );

            }

        );

        /* =============================================
           EVENTOS — BOTÕES
        ============================================= */

        container.addEventListener(

            "click",

            event => {

                const button = event.target.closest(
                    "[data-study-action]"
                );

                if (!button) return;

                event.preventDefault();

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
                            taskSubjectId(getDay(), task) ?? "";

                    }

                    if ($("question-date")) {

                        $("question-date").value =
                            currentDate();

                    }

                    if ($("question-topic")) {

                        $("question-topic").value =
                            (task.topics || []).join("; ");

                    }

                    return;
                }

                if (currentDate() > DS.today()) return;

                if (action === "toggle") {

                    completeFromCard(
                        card,
                        task,
                        !task.completed
                    );

                    return;
                }

                if (action === "save") {

                    saveTask(card, task);

                    return;
                }

                if (action === "partial") {

                    saveTask(card, task, true);

                    return;
                }

                if (action === "timer") {

                    const minutes = Math.floor(
                        DS.elapsedSeconds() / 60
                    );

                    if (minutes <= 0) {

                        DS.notify(

                            "O cronômetro ainda não possui " +

                            "um minuto completo.",

                            "error"

                        );

                        return;
                    }

                    card.querySelector(
                        "[data-actual-minutes]"
                    ).value = minutes;

                    DS.notify(
                        "Tempo copiado. Salve o registro."
                    );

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
       INICIALIZAÇÃO SEGURA
    ================================================= */

    function init() {

        if (initialized) return;

        if (!DS || !DP || !$("daily-tasks")) {

            console.error(

                "DELTA STUDY: dependências não carregadas."

            );

            return;
        }

        initialized = true;

        selectedDate = DS.today();

        initEvents();

        reconcileLogs();

        DS.saveState();

        render();

        console.log(

            "DELTA STUDY — study.js 1.3 carregado."

        );
    }

    return {

        version: "1.3.0",

        init,

        render,

        dayLabel,

        daySubjects,

        getDay,

        getTask,

        setTaskCompleted,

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

if (document.readyState === "complete") {

    DeltaDailyStudy.init();

}

/* =====================================================
   FIM DO STUDY.JS — VERSÃO 1.3
===================================================== */
