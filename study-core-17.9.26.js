/* =====================================================
   DELTA STUDY 1.0
   Inteligência aplicada à aprovação
   Núcleo principal da plataforma
   Missão 17.9.26 — sincronização automática por conta
===================================================== */

"use strict";

const DeltaStudy = (() => {

    const STORAGE_KEY = "delta_study_v1";
    const protectedStudy = () => document.documentElement?.getAttribute?.("data-ds-page") === "study" || !!document.getElementById?.("ds-access-gate") || document.documentElement?.dataset?.dsPage === "study";
    const storageKey = () => protectedStudy()
        ? window.DeltaAccess.storageKey(STORAGE_KEY) : STORAGE_KEY;

    const DAYS = [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday"
    ];

    const DAY_NAMES = [
        "Segunda-feira",
        "Terça-feira",
        "Quarta-feira",
        "Quinta-feira",
        "Sexta-feira",
        "Sábado",
        "Domingo"
    ];

    const PAGE_TITLES = {
        dashboard: "Visão geral",
        planning: "Meu planejamento",
        daily: "Missão do dia",
        subjects: "Disciplinas",
        materials: "Materiais de estudo",
        legislation: "Lei seca",
        jurisprudence: "Delta Juris",
        questions: "Questões",
        simulations: "Simulados",
        reviews: "Revisões",
        performance: "Desempenho",
        reports: "Relatórios",
        mentor: "Mentor inteligente",
        settings: "Configurações"
    };

    const QUOTES = [
        "A obsessão vence o talento.",
        "Um vencedor é apenas um perdedor que tentou mais uma vez.",
        "A vida vai te cobrar e você tem que estar preparado para pagar o preço.",
        "Disciplina é cumprir o compromisso mesmo quando falta motivação.",
        "A constância transforma esforço em resultado.",
        "Cada página estudada é um passo em direção à aprovação.",
        "O resultado de amanhã depende das escolhas de hoje."
    ];

    let state;
    let bootComplete = false, booting = false;
    let charts = {};
    let notificationTimeout = null;

    let timerSeconds = 0;
    let timerStartedAt = null;
    let timerInterval = null;

    let quoteIndex = 0;

    /* =================================================
       FUNÇÕES AUXILIARES
    ================================================= */

    function $(id) {
        return document.getElementById(id);
    }

    function uid() {

        if (
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
        ) {
            return crypto.randomUUID();
        }

        return Date.now().toString(36) +
            Math.random().toString(36).slice(2);

    }

    function today() {

        const date = new Date();

        const year = date.getFullYear();

        const month = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            date.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;

    }

    function parseDate(value) {

        if (!value) return new Date(NaN);

        return new Date(`${value}T12:00:00`);

    }

    function dateKey(date) {

        const year = date.getFullYear();

        const month = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            date.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;

    }

    function addDays(value, days) {

        const date = parseDate(value);

        date.setDate(date.getDate() + Number(days));

        return dateKey(date);

    }

    function formatDate(value) {

        const date = parseDate(value);

        if (Number.isNaN(date.getTime())) {
            return "—";
        }

        return date.toLocaleDateString("pt-BR");

    }

    function formatMinutes(minutes) {

        const total = Math.max(
            0,
            Math.round(Number(minutes) || 0)
        );

        const hours = Math.floor(total / 60);

        const remaining = total % 60;

        return `${hours}h ${String(remaining)
            .padStart(2, "0")}min`;

    }

    function percentage(correct, total) {

        if (!total) return 0;

        return Math.round(
            (correct / total) * 1000
        ) / 10;

    }

    function formatPercentage(value) {

        return Number(value).toLocaleString(
            "pt-BR",
            {
                maximumFractionDigits: 1
            }
        ) + "%";

    }

    function escapeHTML(value) {

        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

    }

    function setText(id, value) {

        const element = $(id);

        if (element) {
            element.textContent = value;
        }

    }

    function setHTML(id, value) {

        const element = $(id);

        if (element) {
            element.innerHTML = value;
        }

    }

    function bind(id, event, callback) {

        const element = $(id);

        if (element) {
            element.addEventListener(event, callback);
        }

    }

    function emptyState(message) {

        return `
            <div class="empty-state">
                ${escapeHTML(message)}
            </div>
        `;

    }

    /* =================================================
       BANCO DE DADOS LOCAL
    ================================================= */

    function defaultState() {

        return {

            version: 1,

            settings: {

                startDate: today(),

                availability: {
                    monday: 4,
                    tuesday: 4,
                    wednesday: 4,
                    thursday: 4,
                    friday: 4,
                    saturday: 4,
                    sunday: 3
                },

                dateOverrides: {},

                subjectsPerDay: 1,

                jurisprudenceMinutes: 60,

                questionsMinutes: 60,

                simulationInterval: 20,

                readingSpeed: 10,

                theoryPercentage: 67,

                deltaJurisUrl: ""

            },

            subjects: [],

            materials: [],

            contents: [],

            legislation: [],

            planning: [],

            studyLogs: [],

            questions: [],

            simulations: [],

            reviews: [],

            notes: []

        };

    }

    function loadState() {

        const defaults = defaultState();

        try {

            const saved = localStorage.getItem(
                storageKey()
            );

            if (!saved) {
                return defaults;
            }

            const parsed = JSON.parse(saved);

            if (
                !parsed ||
                typeof parsed !== "object"
            ) {
                return defaults;
            }

            const loaded = {
                ...defaults,
                ...parsed,

                settings: {

                    ...defaults.settings,

                    ...parsed.settings,

                    availability: {

                        ...defaults.settings.availability,

                        ...parsed.settings?.availability

                    }

                }

            };

            Object.keys(defaults).forEach(key => {

                if (
                    Array.isArray(defaults[key]) &&
                    !Array.isArray(loaded[key])
                ) {
                    loaded[key] = [];
                }

            });

            return loaded;

        } catch (error) {

            console.error(
                "Erro ao carregar os dados:",
                error
            );

            return defaults;

        }

    }

    function saveState() {

        try {

            if (protectedStudy() && !window.DeltaCloudSync?.beforeLocalWrite()) {
                notify("Não foi possível registrar com segurança. Verifique a sincronização.", "error");
                return false;
            }
            const raw = JSON.stringify(state);
            localStorage.setItem(storageKey(), raw);
            if (protectedStudy()) window.DeltaCloudSync.localSaved(raw);
            return true;

        } catch (error) {

            console.error(
                "Erro ao salvar:",
                error
            );

            notify(
                "Não foi possível salvar os dados.",
                "error"
            );

            return false;

        }

    }

    function commit(message) {

        if (saveState()) {

            refreshAll();

            if (message) {
                notify(message, "success");
            }

            return true;

        }

        return false;

    }

    /* =================================================
       NOTIFICAÇÕES
    ================================================= */

    function notify(message, type = "success") {

        const element = $("notification");

        if (!element) return;

        clearTimeout(notificationTimeout);

        element.textContent = message;

        element.className = `show ${type}`;

        notificationTimeout = setTimeout(() => {

            element.classList.remove("show");

        }, 3500);

    }

    /* =================================================
       NAVEGAÇÃO
    ================================================= */

    function navigate(page) {

        const target = $(page);

        if (!target) return;

        document.querySelectorAll(".page")
            .forEach(element => {

                element.classList.remove("active");

            });

        target.classList.add("active");

        document.querySelectorAll(".nav-item")
            .forEach(button => {

                button.classList.toggle(
                    "active",
                    button.dataset.page === page
                );

            });

        setText(
            "page-title",
            PAGE_TITLES[page] || "Delta Study"
        );

        $("sidebar")?.classList.remove("open");

        window.scrollTo({
            top: 0,
            behavior: "instant"
        });

        if (page === "dashboard") {
            renderDashboard();
        }

        if (page === "simulations") {
            renderSimulations();
        }

        if (page === "performance") {
            renderPerformance();
        }

        document.dispatchEvent(

            new CustomEvent(
                "delta:page",
                {
                    detail: { page }
                }
            )

        );

    }

    function initNavigation() {

        document.addEventListener(
            "click",
            event => {

                const button = event.target.closest(
                    "[data-page]"
                );

                if (button) {

                    navigate(button.dataset.page);

                }

                const sidebar = $("sidebar");

                if (
                    sidebar?.classList.contains("open") &&
                    !sidebar.contains(event.target) &&
                    !event.target.closest("#menu-toggle")
                ) {

                    sidebar.classList.remove("open");

                }

            }
        );

        bind(
            "menu-toggle",
            "click",
            () => {

                $("sidebar")?.classList.toggle("open");

            }
        );

        document.addEventListener(
            "keydown",
            event => {

                if (event.key === "Escape") {

                    $("sidebar")?.classList.remove("open");

                }

            }
        );

    }

    /* =================================================
       DATA E FRASES MOTIVACIONAIS
    ================================================= */

    function initDate() {

        const formatted = new Date()
            .toLocaleDateString(
                "pt-BR",
                {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );

        setText("current-date", formatted);

        setText("daily-date", formatted);

        [
            "question-date",
            "simulation-date"
        ].forEach(id => {

            if ($(id)) {
                $(id).value = today();
            }

        });

    }

    function initQuotes() {

        setText(
            "motivational-quote",
            QUOTES[0]
        );

        setInterval(() => {

            quoteIndex =
                (quoteIndex + 1) % QUOTES.length;

            setText(
                "motivational-quote",
                QUOTES[quoteIndex]
            );

        }, 12000);

    }

    /* =================================================
       CONFIGURAÇÕES
    ================================================= */

    function weeklyHours() {

        return DAYS.reduce(
            (sum, day) => {

                return sum +
                    Number(
                        state.settings.availability[day]
                    );

            },
            0
        );

    }

    function getAvailableMinutes(date) {

        const overrides =
            state.settings.dateOverrides || {};

        if (
            Object.prototype.hasOwnProperty.call(
                overrides,
                date
            )
        ) {

            return Math.round(
                Number(overrides[date]) * 60
            );

        }

        const day = parseDate(date).getDay();

        const index = (day + 6) % 7;

        return Math.round(

            Number(
                state.settings.availability[DAYS[index]]
            ) * 60

        );

    }

    // A edição acontece no próprio formulário original de configurações.
    // null = cálculo automático; 0 = bloco de estudo desativado.
    const ACTIVITY_SETTINGS = [
        { key: "jurisprudence", id: "jurisprudence-minutes", label: "Jurisprudência diária", fallback: 60, min: 0, automatic: false },
        { key: "questions", id: "questions-minutes", label: "Questões diárias", fallback: 60, min: 0, automatic: false },
        { key: "theory", id: "ds-minutes-theory", label: "Doutrina — PDF", fallback: null, min: 0, automatic: true },
        { key: "law", id: "ds-minutes-law", label: "Lei seca", fallback: null, min: 0, automatic: true },
        { key: "simulation", id: "ds-minutes-simulation", label: "Duração do simulado", fallback: null, min: 1, automatic: true }
    ];

    function validActivityMinutes(value, field) {
        return value !== null && value !== undefined && value !== "" &&
            Number.isInteger(Number(value)) && Number(value) >= field.min && Number(value) <= 1440;
    }

    function readActivitySettings() {
        const saved = state.settings.activityTimes || {};
        const result = {};
        for (const field of ACTIVITY_SETTINGS) {
            const value = saved[field.key];
            const legacy = state.settings[field.key + "Minutes"];
            result[field.key] = validActivityMinutes(value, field) ? Number(value)
                : !field.automatic && validActivityMinutes(legacy, field) ? Number(legacy)
                : field.fallback;
        }
        return result;
    }

    function renderActivitySettings() {
        const form = $("settings-form");
        if (!form) return;

        // Os campos estáticos do index.html vinham marcados como readonly.
        // Liberar os minutos e manter a quantidade de disciplinas configurável.
        const nextAnchor = $("simulation-interval");
        const insertionPoint = form.querySelector('label[for="simulation-interval"]') ||
            (nextAnchor?.parentNode === form ? nextAnchor : form.querySelector('button[type="submit"]'));
        const values = readActivitySettings();

        for (const field of ACTIVITY_SETTINGS) {
            let input = $(field.id);

            if (!input) {
                const label = document.createElement("label");
                label.htmlFor = field.id;
                label.textContent = field.label + " (minutos)";

                input = document.createElement("input");
                input.id = field.id;
                input.type = "number";

                // O ponto de inserção fica no formulário, antes do intervalo
                // entre simulados; caso o HTML varie, usar o fim do formulário.
                const before = insertionPoint?.parentNode === form ? insertionPoint : null;
                form.insertBefore(label, before);
                form.insertBefore(input, before);
            }

            input.readOnly = false;
            input.disabled = false;
            input.removeAttribute("readonly");
            input.removeAttribute("disabled");
            input.type = "number";
            input.min = String(field.min);
            input.max = "1440";
            input.step = "1";
            input.required = !field.automatic;
            if (field.automatic) input.placeholder = "Automático";
            input.value = values[field.key] ?? "";
        }

        if (!$("ds-activity-times-help")) {
            const help = document.createElement("small");
            help.id = "ds-activity-times-help";
            help.textContent = "60 minutos = 1 hora. Use 0 para desativar um bloco de estudo. Deixe doutrina, lei seca ou simulado em branco para calcular automaticamente. Se o total superar a disponibilidade diária, os tempos fixos serão reduzidos proporcionalmente.";
            const before = insertionPoint?.parentNode === form ? insertionPoint : null;
            form.insertBefore(help, before);

            const reset = document.createElement("button");
            reset.id = "ds-activity-times-reset";
            reset.type = "button";
            reset.className = "secondary-button";
            reset.textContent = "Restaurar tempos padrão";
            reset.addEventListener("click", () => {
                for (const field of ACTIVITY_SETTINGS) {
                    $(field.id).value = field.fallback ?? "";
                }
                notify("Valores padrão preenchidos. Clique em Salvar configurações para confirmar.");
            });
            form.insertBefore(reset, before);
        }
    }

    function collectActivitySettings() {
        const next = {};
        for (const field of ACTIVITY_SETTINGS) {
            const input = $(field.id);
            if (!input || input.validity?.badInput) {
                notify("Confira o tempo de " + field.label + ".", "error");
                return null;
            }
            const raw = input.value.trim();
            if (field.automatic && raw === "") {
                next[field.key] = null;
                continue;
            }
            if (!validActivityMinutes(raw, field)) {
                notify("Informe um número inteiro de minutos válido para " + field.label + ".", "error");
                return null;
            }
            next[field.key] = Number(raw);
        }
        if (["theory", "law", "jurisprudence", "questions"].every(key => next[key] === 0)) {
            notify("Mantenha pelo menos uma atividade de estudo ativa.", "error");
            return null;
        }
        return next;
    }

    function renderSettings() {

        const settings = state.settings;

        $("start-date").value = settings.startDate;

        DAYS.forEach(day => {

            $(day).min = "0";
            $(day).max = "24";
            $(day).step = "any";
            $(day).value =
                settings.availability[day];

        });

        renderActivitySettings();

        const subjectsInput = $("subjects-per-day");
        if (subjectsInput) {
            subjectsInput.readOnly = false;
            subjectsInput.disabled = false;
            subjectsInput.removeAttribute("readonly");
            subjectsInput.removeAttribute("disabled");
            subjectsInput.type = "number";
            subjectsInput.min = "1";
            subjectsInput.max = "100";
            subjectsInput.step = "1";
            subjectsInput.required = true;
            const saved = Number(settings.subjectsPerDay);
            subjectsInput.value = Number.isInteger(saved) && saved >= 1 && saved <= 100 ? saved : 1;
        }

        $("simulation-interval").value =
            settings.simulationInterval;

        $("reading-speed").value =
            settings.readingSpeed;

        $("theory-percentage").value =
            settings.theoryPercentage;

        $("delta-juris-url").value =
            settings.deltaJurisUrl || "";

    }

    function validURL(value) {

        if (!value) return true;

        try {

            const url = new URL(value);

            return [
                "https:",
                "http:"
            ].includes(url.protocol);

        } catch {

            return false;

        }

    }

    function initSettings() {

        renderSettings();

        bind(
            "settings-form",
            "submit",
            event => {

                event.preventDefault();

                const availability = {};

                for (const day of DAYS) {

                    const rawHours = $(day).value.trim();
                    const hours = Number(rawHours);

                    if (
                        rawHours === "" ||
                        !Number.isFinite(hours) ||
                        hours < 0 ||
                        hours > 24
                    ) {

                        notify(
                            "Informe uma carga horária válida.",
                            "error"
                        );

                        return;

                    }

                    availability[day] = hours;

                }

                const url =
                    $("delta-juris-url").value.trim();

                if (!validURL(url)) {

                    notify(
                        "Informe um endereço válido para o Delta Juris.",
                        "error"
                    );

                    return;

                }

                const activityTimes = collectActivitySettings();
                if (!activityTimes) return;

                const rawSubjects = $("subjects-per-day")?.value.trim() || "";
                const subjectsPerDay = Number(rawSubjects);
                if (!rawSubjects || !Number.isInteger(subjectsPerDay) || subjectsPerDay < 1 || subjectsPerDay > 100) {
                    notify("Informe uma quantidade inteira de disciplinas por dia entre 1 e 100.", "error");
                    return;
                }

                const previousSettings = state.settings;
                state.settings = {

                    ...state.settings,

                    activityTimes: { ...activityTimes },
                    jurisprudenceMinutes: activityTimes.jurisprudence,
                    questionsMinutes: activityTimes.questions,

                    startDate: $("start-date").value,

                    availability,

                    subjectsPerDay,

                    simulationInterval: Math.max(
                        1,
                        Math.round(
                            Number(
                                $("simulation-interval").value
                            )
                        )
                    ),

                    readingSpeed: Math.max(
                        1,
                        Number($("reading-speed").value)
                    ),

                    theoryPercentage: Math.min(
                        100,
                        Math.max(
                            0,
                            Number(
                                $("theory-percentage").value
                            )
                        )
                    ),

                    deltaJurisUrl: url

                };

                if (!commit("Configurações salvas. Gere novamente o planejamento para aplicar a metodologia.")) {
                    state.settings = previousSettings;
                    return;
                }
                renderActivitySettings();

            }
        );

    }

    /* =================================================
       DISCIPLINAS
    ================================================= */

    function subjectName(id) {

        return state.subjects.find(
            subject => subject.id === id
        )?.name || "Disciplina não identificada";

    }

    function activeSubjects() {

        return state.subjects.filter(
            subject => subject.active
        );

    }

    function priorityName(priority) {

        return {

            1: "Baixa",
            2: "Normal",
            3: "Alta",
            4: "Muito alta"

        }[priority] || "Normal";

    }

    function initSubjects() {

        bind(
            "subject-form",
            "submit",
            event => {

                event.preventDefault();

                const name =
                    $("subject-name").value.trim();

                const priority = Number(
                    $("subject-priority").value
                );

                if (!name) return;

                const exists = state.subjects.some(

                    subject =>
                        subject.name.toLowerCase() ===
                        name.toLowerCase()

                );

                if (exists) {

                    notify(
                        "Essa disciplina já está cadastrada.",
                        "error"
                    );

                    return;

                }

                state.subjects.push({

                    id: uid(),

                    name,

                    priority,

                    active: true,

                    targetMinutes: null,

                    createdAt: today()

                });

                if (
                    commit("Disciplina cadastrada.")
                ) {

                    event.target.reset();

                }

            }
        );

        bind(
            "subjects-list",
            "click",
            event => {

                const button = event.target.closest(
                    "[data-subject-action]"
                );

                if (!button) return;

                const subject = state.subjects.find(

                    item =>
                        item.id === button.dataset.id

                );

                if (!subject) return;

                if (
                    button.dataset.subjectAction === "toggle"
                ) {

                    subject.active = !subject.active;

                    commit(

                        subject.active
                            ? "Disciplina ativada."
                            : "Disciplina suspensa."

                    );

                }

                if (
                    button.dataset.subjectAction === "edit"
                ) {

                    const name = prompt(
                        "Nome da disciplina:",
                        subject.name
                    );

                    if (!name?.trim()) return;

                    const duplicate =
                        state.subjects.some(

                            item =>
                                item.id !== subject.id &&
                                item.name.toLowerCase() ===
                                name.trim().toLowerCase()

                        );

                    if (duplicate) {

                        notify(
                            "Já existe uma disciplina com esse nome.",
                            "error"
                        );

                        return;

                    }

                    const priority = prompt(
                        "Prioridade: 1 (baixa) a 4 (muito alta)",
                        subject.priority
                    );

                    if (priority === null) return;

                    const number = Number(priority);

                    if (
                        !Number.isInteger(number) ||
                        number < 1 ||
                        number > 4
                    ) {

                        notify(
                            "Prioridade inválida.",
                            "error"
                        );

                        return;

                    }

                    subject.name = name.trim();

                    subject.priority = number;

                    commit("Disciplina atualizada.");

                }

            }
        );

    }

    function renderSubjects() {

        if (!state.subjects.length) {

            setHTML(
                "subjects-list",
                emptyState(
                    "Nenhuma disciplina cadastrada."
                )
            );

            return;

        }

        const html = state.subjects.map(subject => {

            const logs = state.studyLogs.filter(

                log => log.subjectId === subject.id

            );

            const minutes = logs.reduce(

                (sum, log) =>
                    sum + Number(log.minutes || 0),

                0

            );

            return `

                <article class="subject-card">

                    <div class="section-header">

                        <h3>
                            ${escapeHTML(subject.name)}
                        </h3>

                        <span class="badge ${
                            subject.active
                                ? "success"
                                : "warning"
                        }">

                            ${
                                subject.active
                                    ? "Ativa"
                                    : "Suspensa"
                            }

                        </span>

                    </div>

                    <p>
                        Prioridade:
                        ${priorityName(subject.priority)}
                    </p>

                    <p>
                        Tempo estudado:
                        ${formatMinutes(minutes)}
                    </p>

                    <div class="card-actions">

                        <button
                            class="secondary-button"
                            data-subject-action="edit"
                            data-id="${escapeHTML(subject.id)}">

                            Editar

                        </button>

                        <button
                            class="secondary-button"
                            data-subject-action="toggle"
                            data-id="${escapeHTML(subject.id)}">

                            ${
                                subject.active
                                    ? "Suspender"
                                    : "Ativar"
                            }

                        </button>

                    </div>

                </article>

            `;

        }).join("");

        setHTML("subjects-list", html);

    }

    function renderSubjectOptions() {

        const select = $("question-subject");

        if (!select) return;

        const previous = select.value;

        select.innerHTML = `

            <option value="">
                Selecione uma disciplina
            </option>

            ${state.subjects.map(subject => `

                <option
                    value="${escapeHTML(subject.id)}">

                    ${escapeHTML(subject.name)}

                </option>

            `).join("")}

        `;

        if (
            state.subjects.some(
                subject => subject.id === previous
            )
        ) {

            select.value = previous;

        }

        refreshQuestionContent();

    }

    /* =================================================
       CRONÔMETRO
    ================================================= */

    function elapsedSeconds() {

        if (timerStartedAt === null) {

            return timerSeconds;

        }

        return timerSeconds + Math.floor(

            (Date.now() - timerStartedAt) / 1000

        );

    }

    function renderTimer() {

        const seconds = elapsedSeconds();

        const hours = Math.floor(seconds / 3600);

        const minutes = Math.floor(
            (seconds % 3600) / 60
        );

        const remaining = seconds % 60;

        setText(

            "study-timer",

            [hours, minutes, remaining]

                .map(value =>
                    String(value).padStart(2, "0")
                )

                .join(":")

        );

    }

    function startTimer() {

        if (timerStartedAt !== null) return;

        timerStartedAt = Date.now();

        timerInterval = setInterval(
            renderTimer,
            250
        );

        renderTimer();

    }

    function pauseTimer() {

        timerSeconds = elapsedSeconds();

        timerStartedAt = null;

        clearInterval(timerInterval);

        timerInterval = null;

        renderTimer();

    }

    function resetTimer() {

        pauseTimer();

        timerSeconds = 0;

        renderTimer();

    }

    function initTimer() {

        bind("timer-start", "click", startTimer);

        bind("timer-pause", "click", pauseTimer);

        bind("timer-reset", "click", () => {

            if (
                elapsedSeconds() > 0 &&
                !confirm("Deseja zerar o cronômetro?")
            ) return;

            resetTimer();

        });

        renderTimer();

    }

    /* =================================================
       REGISTRO DE QUESTÕES
    ================================================= */

    /* =================================================
       MISSÃO 17.9.14 — VÍNCULO EXPLÍCITO AO CATÁLOGO
       Mantém o registro original de questões e de tempo.
    ================================================= */

    const QUESTION_CONTENT_VERSION = "1.0.0";
    const QUESTION_MIXED = "Assuntos variados";
    let questionContentSubject = "", questionContentSignature = "", questionContentChoice = "";

    function getQuestionContentOptions(subjectId) {
        if (!state || !subjectId || !state.subjects.some(x => String(x.id) === String(subjectId))) return [];
        const all = Array.isArray(state.contents) ? state.contents : [];
        const counts = new Map();
        for (const c of all) {
            const id = String(c?.id ?? "").trim();
            if (id) counts.set(id, (counts.get(id) || 0) + 1);
        }
        return all.filter(c => c && String(c.subjectId) === String(subjectId) &&
            String(c.id ?? "").trim() && counts.get(String(c.id).trim()) === 1 &&
            typeof c.title === "string" && c.title.trim())
            .map(c => {
                const materials = state.materials.filter(m => m && String(m.id) === String(c.materialId));
                const m = materials.length === 1 ? materials[0] : null;
                const a = Number(c.startPage), b = Number(c.endPage);
                const pages = Number.isInteger(a) && a > 0 && Number.isInteger(b) && b >= a ? `p. ${a}–${b}` : "";
                return {id: String(c.id).trim(), title: c.title.trim(), materialId: String(c.materialId ?? ""),
                    material: String(m?.filename ?? m?.name ?? m?.title ?? "Material não identificado"),
                    pages, order: Number.isFinite(Number(c.order)) ? Number(c.order) : (Number.isFinite(a) ? a : 0)};
            }).sort((a,b) => a.material.localeCompare(b.material,"pt-BR") || a.order-b.order || a.title.localeCompare(b.title,"pt-BR") || a.id.localeCompare(b.id));
    }

    function questionOption(value, label) {
        const option = document.createElement("option");
        option.value = value; option.textContent = label;
        return option;
    }

    function questionTopicKey(value) {
        return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
    }

    function applyQuestionContent(options, clearManual = false) {
        const select = $("question-content"), topic = $("question-topic");
        if (!select || !topic) return;
        const choice = select.value;
        const content = options.find(x => choice === "content:" + x.id);

        if (content) {
            topic.value = content.title;
            topic.readOnly = true;
        } else if (choice === "mixed") {
            topic.value = QUESTION_MIXED;
            topic.readOnly = true;
        } else {
            if (clearManual) topic.value = "";
            topic.readOnly = false;
        }
        topic.placeholder = choice === "manual" ? "Digite o assunto estudado" : "Selecione um conteúdo ou a opção de assunto";
        questionContentChoice = choice;
    }

    function refreshQuestionContent({reset = false, prefill = false} = {}) {
        const subject = $("question-subject"), select = $("question-content"), topic = $("question-topic");
        if (!subject || !select || !topic || !state) return;
        const sid = subject.value, changed = sid !== questionContentSubject;
        const options = getQuestionContentOptions(sid), typed = topic.value;
        const previous = changed || reset ? "" : select.value;
        const signature = JSON.stringify([sid, options]);
        if (questionContentSignature !== signature) {
            select.replaceChildren(questionOption("", sid ? "Selecione o conteúdo ou o tipo de assunto" : "Selecione a disciplina primeiro"));
            if (sid) {
                select.append(questionOption("mixed", QUESTION_MIXED), questionOption("manual", "Outro assunto (digitar)"));
                const groups = new Map();
                for (const c of options) {
                    const groupKey = JSON.stringify([c.materialId, c.material]);
                    if (!groups.has(groupKey)) {
                        const g = document.createElement("optgroup"); g.label = c.material;
                        groups.set(groupKey, g); select.appendChild(g);
                    }
                    const duplicates = options.filter(x => x.materialId === c.materialId && x.title === c.title && x.pages === c.pages).length;
                    const suffix = duplicates > 1 ? " · ID: " + c.id : "";
                    groups.get(groupKey).appendChild(questionOption("content:" + c.id, c.title + (c.pages ? " · " + c.pages : "") + suffix));
                }
            }
            questionContentSignature = signature;
        }
        questionContentSubject = sid;
        select.disabled = !sid;
        select.value = previous;
        if (reset || changed && !prefill) topic.value = "";
        if (prefill && sid && typed.trim()) {
            // A Missão do dia preenche os campos depois de navegar.
            // Só pré-seleciona um título integral inequívoco; vários temas exigem escolha.
            const choice = options.find(x => "content:" + x.id === select.value);
            const currentConsistent = choice ? typed === choice.title :
                select.value === "mixed" ? typed === QUESTION_MIXED : false;
            if (!currentConsistent) {
                const matches = options.filter(x => questionTopicKey(x.title) === questionTopicKey(typed));
                select.value = matches.length === 1 ? "content:" + matches[0].id : "";
                topic.value = typed;
            }
        }
        applyQuestionContent(options);
        const help = $("question-content-help");
        if (help) help.textContent = sid && !options.length ?
            "Nenhum conteúdo cadastrado nesta disciplina. Use Assuntos variados ou Outro assunto." :
            "Selecione um conteúdo do PDF. Para uma bateria de vários temas, escolha Assuntos variados.";
    }

    function initQuestionContent() {
        const form = $("questions-form"), subject = $("question-subject"), topic = $("question-topic");
        if (!form || !subject || !topic || $("question-content")) return;
        const topicLabel = form.querySelector('label[for="question-topic"]');
        if (!topicLabel) return;
        const label = document.createElement("label");
        label.htmlFor = "question-content"; label.textContent = "Conteúdo do catálogo";
        const select = document.createElement("select");
        select.id = "question-content"; select.required = true;
        const help = document.createElement("p");
        help.id = "question-content-help"; help.style.cssText = "font-size:.82rem;line-height:1.45;margin:4px 0 12px;color:var(--muted,#95aac1)";
        select.setAttribute("aria-describedby", help.id);
        topicLabel.before(label, select, help);
        subject.addEventListener("change", () => refreshQuestionContent({reset: true}));
        select.addEventListener("change", () => {
            const clear = select.value === "manual" && (questionContentChoice === "mixed" || questionContentChoice.startsWith("content:"));
            applyQuestionContent(getQuestionContentOptions(subject.value), clear);
        });
        form.addEventListener("reset", () => queueMicrotask(() => refreshQuestionContent({reset: true})));
        document.addEventListener("delta:page", event => {
            if (event.detail?.page !== "questions") return;
            const priorSubject = subject.value, priorTopic = topic.value;
            queueMicrotask(() => refreshQuestionContent({prefill: subject.value !== priorSubject || topic.value !== priorTopic}));
        });
        refreshQuestionContent();
    }

    function getQuestionLink(subjectId, topicText) {
        const select = $("question-content");
        // Sem a nova interface, manter o fluxo anterior sem gravar vínculo fictício.
        if (!select) return {scope: "manual", contentId: null, topic: String(topicText ?? "").trim()};
        if (questionContentSubject !== String(subjectId)) return null;
        const choice = select.value;
        if (choice === "mixed") return {scope: "mixed", contentId: null, topic: QUESTION_MIXED};
        if (choice === "manual") return {scope: "manual", contentId: null, topic: String(topicText ?? "").trim()};
        const matched = getQuestionContentOptions(subjectId).find(c => "content:" + c.id === choice);
        return matched ? {scope: "catalog", contentId: matched.id, topic: matched.title} : null;
    }

    function questionLinkDescription(item) {
        if (item.contentScope === "mixed") return "Bateria de assuntos variados";
        if (item.contentScope === "catalog") return getQuestionContentOptions(item.subjectId).some(c => c.id === String(item.contentId)) ?
            "Vínculo direto com o catálogo" : "Conteúdo vinculado não localizado no catálogo atual";
        if (item.contentScope === "manual") return "Assunto informado manualmente";
        return "";
    }

    function initQuestions() {

        initQuestionContent();

        bind(
            "questions-form",
            "submit",
            event => {

                event.preventDefault();

                const correct = Number(
                    $("correct-questions").value
                );

                const wrong = Number(
                    $("wrong-questions").value
                );

                const minutes = Number(
                    $("question-minutes").value
                );

                const subjectId =
                    $("question-subject").value;

                const date =
                    $("question-date").value;

                const link = getQuestionLink(subjectId, $("question-topic").value);
                const topic = link?.topic ?? "";
                if (!link) {
                    notify("Selecione um conteúdo válido da disciplina ou a opção Assuntos variados.", "error");
                    return;
                }

                if (

                    !Number.isInteger(correct) ||
                    !Number.isInteger(wrong) ||
                    correct < 0 ||
                    wrong < 0 ||
                    correct + wrong <= 0 ||
                    !Number.isFinite(minutes) ||
                    minutes <= 0 ||
                    !subjectId ||
                    !topic ||
                    !date ||
                    date > today()

                ) {

                    notify(
                        "Confira os dados das questões.",
                        "error"
                    );

                    return;

                }

                const id = uid();

                state.questions.push({

                    id,

                    date,

                    subjectId,

                    topic,

                    contentScope: link.scope,
                    ...(link.contentId ? {contentId: link.contentId} : {}),

                    bank: $("question-bank").value.trim(),

                    correct,

                    wrong,

                    minutes,

                    createdAt: new Date().toISOString()

                });

                const logId = uid();
                state.studyLogs.push({

                    id: logId,

                    sourceId: id,

                    date,

                    subjectId,

                    type: "questions",

                    title: topic,

                    contentScope: link.scope,
                    ...(link.contentId ? {contentId: link.contentId} : {}),

                    minutes

                });

                if (commit("Questões registradas.")) {

                    event.target.reset();

                    $("question-date").value = today();
                    refreshQuestionContent({reset: true});

                } else {
                    // O armazenamento recusou a nova gravação; desfaz somente este registro em memória.
                    state.questions = state.questions.filter(item => item.id !== id);
                    state.studyLogs = state.studyLogs.filter(item => item.id !== logId);
                }

            }
        );

        bind(
            "questions-history",
            "click",
            event => {

                const button = event.target.closest(
                    "[data-delete-question]"
                );

                if (!button) return;

                if (
                    !confirm(
                        "Excluir este registro de questões?"
                    )
                ) return;

                const id = button.dataset.deleteQuestion;

                state.questions =
                    state.questions.filter(
                        item => item.id !== id
                    );

                state.studyLogs =
                    state.studyLogs.filter(
                        log => log.sourceId !== id
                    );

                commit("Registro excluído.");

            }
        );

    }

    function questionTotals() {

        return state.questions.reduce(

            (totals, item) => {

                totals.correct += Number(item.correct);

                totals.wrong += Number(item.wrong);

                totals.total +=
                    Number(item.correct) +
                    Number(item.wrong);

                return totals;

            },

            {
                correct: 0,
                wrong: 0,
                total: 0
            }

        );

    }

    function renderQuestions() {

        if (!state.questions.length) {

            setHTML(

                "questions-history",

                emptyState(
                    "Nenhum registro de questões."
                )

            );

            return;

        }

        const totals = questionTotals();

        const html = `

            <h3>Histórico de questões</h3>

            <div class="result-grid">

                <div class="result-item">
                    <small>Total</small>
                    <strong>${totals.total}</strong>
                </div>

                <div class="result-item">
                    <small>Acertos</small>
                    <strong class="correct">
                        ${totals.correct}
                    </strong>
                </div>

                <div class="result-item">
                    <small>Aproveitamento</small>
                    <strong class="text-gold">
                        ${formatPercentage(
                            percentage(
                                totals.correct,
                                totals.total
                            )
                        )}
                    </strong>
                </div>

            </div>

            ${[...state.questions]

                .sort((a, b) =>
                    b.date.localeCompare(a.date)
                )

                .map(item => `

                    <article class="question-card">

                        <h3>
                            ${escapeHTML(
                                subjectName(item.subjectId)
                            )}
                        </h3>

                        <p>
                            ${formatDate(item.date)} |
                            ${escapeHTML(item.topic)}
                        </p>

                        ${questionLinkDescription(item) ? `<p><small>${escapeHTML(questionLinkDescription(item))}</small></p>` : ""}

                        <p>
                            Banca:
                            ${escapeHTML(
                                item.bank || "Não informada"
                            )}
                        </p>

                        <p class="correct">
                            Acertos: ${item.correct}
                        </p>

                        <p class="wrong">
                            Erros: ${item.wrong}
                        </p>

                        <p>
                            Aproveitamento:

                            ${formatPercentage(
                                percentage(
                                    item.correct,
                                    item.correct + item.wrong
                                )
                            )}

                        </p>

                        <p>
                            Tempo:
                            ${formatMinutes(item.minutes)}
                        </p>

                        <div class="card-actions">

                            <button
                                class="danger-button"
                                data-delete-question="${
                                    escapeHTML(item.id)
                                }">

                                Excluir registro

                            </button>

                        </div>

                    </article>

                `).join("")}

        `;

        setHTML("questions-history", html);

    }

    /* =================================================
       SIMULADOS A CADA 20 DIAS
    ================================================= */

    function simulationSchedule() {

        const dates = [];

        const interval =
            state.settings.simulationInterval;

        const start =
            state.settings.startDate;

        const horizon = addDays(today(), 365);

        let date = addDays(start, interval - 1);

        let number = 1;

        while (
            date <= horizon &&
            number <= 10000
        ) {

            dates.push({
                number,
                date
            });

            date = addDays(date, interval);

            number++;

        }

        return dates;

    }

    function nextSimulation() {

        return simulationSchedule().find(

            item => item.date >= today()

        ) || null;

    }

    function initSimulations() {

        bind(
            "simulation-form",
            "submit",
            event => {

                event.preventDefault();

                const correct = Number(
                    $("simulation-correct").value
                );

                const wrong = Number(
                    $("simulation-wrong").value
                );

                const blank = Number(
                    $("simulation-blank").value
                );

                const minutes = Number(
                    $("simulation-minutes").value
                );

                const date =
                    $("simulation-date").value;

                const name =
                    $("simulation-name").value.trim();

                const total =
                    correct + wrong + blank;

                if (

                    ![correct, wrong, blank].every(
                        value =>
                            Number.isInteger(value) &&
                            value >= 0
                    ) ||

                    total <= 0 ||

                    !Number.isFinite(minutes) ||

                    minutes <= 0 ||

                    !date ||

                    date > today() ||

                    !name

                ) {

                    notify(
                        "Confira os dados do simulado.",
                        "error"
                    );

                    return;

                }

                const id = uid();

                state.simulations.push({

                    id,

                    date,

                    name,

                    correct,

                    wrong,

                    blank,

                    total,

                    minutes,

                    accuracy: percentage(
                        correct,
                        total
                    ),

                    notes:
                        $("simulation-notes").value.trim()

                });

                state.studyLogs.push({

                    id: uid(),

                    sourceId: id,

                    date,

                    subjectId: null,

                    type: "simulation",

                    title: name,

                    minutes

                });

                if (commit("Simulado registrado.")) {

                    event.target.reset();

                    $("simulation-date").value = today();

                    $("simulation-blank").value = 0;

                }

            }
        );

        bind(
            "simulation-history",
            "click",
            event => {

                const button = event.target.closest(
                    "[data-delete-simulation]"
                );

                if (!button) return;

                if (
                    !confirm("Excluir este simulado?")
                ) return;

                const id =
                    button.dataset.deleteSimulation;

                state.simulations =
                    state.simulations.filter(
                        item => item.id !== id
                    );

                state.studyLogs =
                    state.studyLogs.filter(
                        log => log.sourceId !== id
                    );

                commit("Simulado excluído.");

            }
        );

    }

    function renderSimulations() {

        const upcoming = simulationSchedule()

            .filter(item => item.date >= today())

            .slice(0, 5);

        setHTML(

            "simulation-calendar",

            `

                <h3>Próximas avaliações</h3>

                ${upcoming.map(item => `

                    <article class="simulation-card">

                        <strong>
                            Simulado ${String(item.number)
                                .padStart(2, "0")}
                        </strong>

                        <p>
                            ${formatDate(item.date)}
                        </p>

                    </article>

                `).join("")}

            `

        );

        if (!state.simulations.length) {

            setHTML(

                "simulation-history",

                emptyState(
                    "Nenhum simulado registrado."
                )

            );

        } else {

            setHTML(

                "simulation-history",

                [...state.simulations]

                    .sort((a, b) =>
                        b.date.localeCompare(a.date)
                    )

                    .map(item => `

                        <article class="simulation-card">

                            <h3>
                                ${escapeHTML(item.name)}
                            </h3>

                            <p>
                                ${formatDate(item.date)}
                            </p>

                            <div class="result-grid">

                                <div class="result-item">
                                    <small>Acertos</small>
                                    <strong class="correct">
                                        ${item.correct}
                                    </strong>
                                </div>

                                <div class="result-item">
                                    <small>Erros</small>
                                    <strong class="wrong">
                                        ${item.wrong}
                                    </strong>
                                </div>

                                <div class="result-item">
                                    <small>Aproveitamento</small>
                                    <strong class="text-gold">
                                        ${formatPercentage(
                                            item.accuracy
                                        )}
                                    </strong>
                                </div>

                            </div>

                            <p>
                                Em branco: ${item.blank}
                            </p>

                            <p>
                                Total: ${item.total}
                            </p>

                            <p>
                                Tempo:
                                ${formatMinutes(item.minutes)}
                            </p>

                            <p>
                                ${escapeHTML(item.notes)}
                            </p>

                            <div class="card-actions">

                                <button
                                    class="danger-button"
                                    data-delete-simulation="${
                                        escapeHTML(item.id)
                                    }">

                                    Excluir registro

                                </button>

                            </div>

                        </article>

                    `).join("")

            );

        }

        if (
            $("simulations")?.classList.contains("active")
        ) {

            renderSimulationChart();

        }

    }

    /* =================================================
       DELTA JURIS
    ================================================= */

    function renderDeltaJuris() {

        const link = $("delta-juris-link");

        if (!link) return;

        const url =
            state.settings.deltaJurisUrl;

        if (url && validURL(url)) {

            link.href = url;

            link.hidden = false;

        } else {

            link.removeAttribute("href");

            link.hidden = true;

        }

        setHTML(

            "jurisprudence-topics",

            url

                ? `<p>Meta diária: 60 minutos.</p>`

                : `<p>
                    Cadastre o endereço do Delta Juris
                    na aba Configurações.
                   </p>`

        );

    }

    /* =================================================
       ESTATÍSTICAS
    ================================================= */

    function getStatistics() {

        const minutes = state.studyLogs.reduce(

            (sum, log) =>
                sum + Number(log.minutes || 0),

            0

        );

        const questions = questionTotals();

        const days = new Set(

            state.studyLogs

                .filter(log => log.minutes > 0)

                .map(log => log.date)

        ).size;

        const completedContents =
            state.contents.filter(

                item => item.completed === true

            ).length;

        return {

            minutes,

            questions,

            days,

            completedContents,

            progress: state.contents.length

                ? percentage(
                    completedContents,
                    state.contents.length
                )

                : null

        };

    }

    function renderDashboard() {

        const stats = getStatistics();

        setText(
            "total-hours",
            formatMinutes(stats.minutes)
        );

        setText(
            "weekly-goal",
            weeklyHours() + "h"
        );

        setText(
            "total-questions",
            stats.questions.total
        );

        setText(

            "accuracy",

            stats.questions.total

                ? formatPercentage(
                    percentage(
                        stats.questions.correct,
                        stats.questions.total
                    )
                )

                : "—"

        );

        setText(
            "completed-contents",
            stats.completedContents
        );

        setText(

            "overall-progress",

            stats.progress === null

                ? "—"

                : formatPercentage(stats.progress)

        );

        setText("study-days", stats.days);

        const next = nextSimulation();

        setText(

            "next-simulation",

            next ? formatDate(next.date) : "—"

        );

        renderSubjectProgress();

        renderUpcomingActivities();

        renderMentorMessage();

        if (
            $("dashboard")?.classList.contains("active")
        ) {

            renderDashboardCharts();

        }

    }

    function renderSubjectProgress() {

        if (!state.subjects.length) {

            setHTML(

                "subject-progress",

                emptyState(
                    "Cadastre suas disciplinas para começar."
                )

            );

            return;

        }

        setHTML(

            "subject-progress",

            state.subjects.map(subject => {

                const contents = state.contents.filter(

                    item => item.subjectId === subject.id

                );

                const completed = contents.filter(

                    item => item.completed === true

                ).length;

                const progress = percentage(

                    completed,

                    contents.length

                );

                return `

                    <div class="subject-progress-item">

                        <div class="section-header">

                            <strong>
                                ${escapeHTML(subject.name)}
                            </strong>

                            <span>
                                ${
                                    contents.length
                                        ? formatPercentage(progress)
                                        : "Sem conteúdo cadastrado"
                                }
                            </span>

                        </div>

                        <div class="progress-track">

                            <div
                                class="progress-fill"
                                style="width:${progress}%">

                            </div>

                        </div>

                        <small>
                            ${completed} de
                            ${contents.length} conteúdos
                        </small>

                    </div>

                `;

            }).join("")

        );

    }

    function renderUpcomingActivities() {

        const next = nextSimulation();

        setHTML(

            "upcoming-activities",

            `

                <p>
                    ${
                        state.planning.length

                            ? "Planejamento cadastrado."

                            : "Planejamento ainda não gerado."
                    }
                </p>

                ${
                    next

                        ? `<p>
                            Próximo simulado:
                            ${formatDate(next.date)}
                           </p>`

                        : ""
                }

            `

        );

    }

    /* =================================================
       GRÁFICOS
    ================================================= */

    function createChart(id, config) {

        const canvas = $(id);

        if (
            !canvas ||
            typeof Chart === "undefined"
        ) return;

        if (charts[id]) {

            charts[id].destroy();

        }

        charts[id] = new Chart(

            canvas.getContext("2d"),

            config

        );

    }

    function chartOptions() {

        return {

            responsive: true,

            plugins: {

                legend: {

                    labels: {

                        color: "#a0aec0"

                    }

                }

            },

            scales: {

                x: {

                    ticks: {
                        color: "#a0aec0"
                    },

                    grid: {
                        color: "#293548"
                    }

                },

                y: {

                    beginAtZero: true,

                    ticks: {
                        color: "#a0aec0"
                    },

                    grid: {
                        color: "#293548"
                    }

                }

            }

        };

    }

    function renderDashboardCharts() {

        const now = new Date();

        const offset = (now.getDay() + 6) % 7;

        const monday = addDays(today(), -offset);

        const dates = DAYS.map(

            (_, index) => addDays(monday, index)

        );

        const actual = dates.map(date => {

            const minutes = state.studyLogs

                .filter(log => log.date === date)

                .reduce(

                    (sum, log) =>
                        sum + Number(log.minutes || 0),

                    0

                );

            return Math.round(minutes / 6) / 10;

        });

        createChart(

            "weekly-chart",

            {

                type: "bar",

                data: {

                    labels: [
                        "Seg",
                        "Ter",
                        "Qua",
                        "Qui",
                        "Sex",
                        "Sáb",
                        "Dom"
                    ],

                    datasets: [

                        {

                            label: "Meta (horas)",

                            data: dates.map(
                                date =>
                                    getAvailableMinutes(date) / 60
                            ),

                            backgroundColor: "#344152"

                        },

                        {

                            label: "Estudado (horas)",

                            data: actual,

                            backgroundColor: "#d8b66a"

                        }

                    ]

                },

                options: chartOptions()

            }

        );

        const categories = [

            ["theory", "Doutrina", "#5795e5"],

            ["law", "Lei seca", "#a78bfa"],

            ["jurisprudence", "Jurisprudência", "#d8b66a"],

            ["questions", "Questões", "#36b584"],

            ["review", "Revisões", "#e6ac48"],

            ["simulation", "Simulados", "#ef6464"]

        ];

        const values = categories.map(category => {

            return state.studyLogs

                .filter(log => log.type === category[0])

                .reduce(

                    (sum, log) =>
                        sum + Number(log.minutes || 0),

                    0

                );

        });

        createChart(

            "distribution-chart",

            {

                type: "doughnut",

                data: {

                    labels: categories.map(
                        item => item[1]
                    ),

                    datasets: [{

                        data: values,

                        backgroundColor: categories.map(
                            item => item[2]
                        ),

                        borderWidth: 0

                    }]

                },

                options: {

                    responsive: true,

                    plugins: {

                        legend: {

                            position: "bottom",

                            labels: {

                                color: "#a0aec0"

                            }

                        }

                    }

                }

            }

        );

    }

    function renderSimulationChart() {

        const records = [...state.simulations].sort(

            (a, b) => a.date.localeCompare(b.date)

        );

        const options = chartOptions();

        options.scales.y.max = 100;

        createChart(

            "simulation-chart",

            {

                type: "line",

                data: {

                    labels: records.map(

                        item => formatDate(item.date)

                    ),

                    datasets: [{

                        label: "Aproveitamento (%)",

                        data: records.map(

                            item => item.accuracy

                        ),

                        borderColor: "#d8b66a",

                        backgroundColor:
                            "rgba(216,182,106,0.12)",

                        fill: true,

                        tension: 0.25

                    }]

                },

                options

            }

        );

    }

    /* =================================================
       DESEMPENHO POR DISCIPLINA
    ================================================= */

    function subjectPerformance() {

        return state.subjects.map(subject => {

            const records = state.questions.filter(

                item => item.subjectId === subject.id

            );

            const correct = records.reduce(

                (sum, item) => sum + item.correct,

                0

            );

            const wrong = records.reduce(

                (sum, item) => sum + item.wrong,

                0

            );

            const total = correct + wrong;

            return {

                subjectId: subject.id,

                name: subject.name,

                correct,

                wrong,

                total,

                accuracy: total

                    ? percentage(correct, total)

                    : null

            };

        });

    }

    function renderPerformance() {

        const data = subjectPerformance();

        const measured = data.filter(

            item => item.total > 0

        );

        if (!measured.length) {

            setHTML(

                "performance-details",

                emptyState(
                    "Registre questões para acompanhar seu desempenho."
                )

            );

        } else {

            setHTML(

                "performance-details",

                `

                    <div class="table-wrapper">

                        <table>

                            <thead>

                                <tr>
                                    <th>Disciplina</th>
                                    <th>Questões</th>
                                    <th>Acertos</th>
                                    <th>Erros</th>
                                    <th>Aproveitamento</th>
                                </tr>

                            </thead>

                            <tbody>

                                ${measured.map(item => `

                                    <tr>

                                        <td>
                                            ${escapeHTML(item.name)}
                                        </td>

                                        <td>${item.total}</td>

                                        <td>${item.correct}</td>

                                        <td>${item.wrong}</td>

                                        <td>
                                            ${formatPercentage(
                                                item.accuracy
                                            )}
                                        </td>

                                    </tr>

                                `).join("")}

                            </tbody>

                        </table>

                    </div>

                `

            );

        }

        const options = chartOptions();

        options.scales.y.max = 100;

        createChart(

            "performance-chart",

            {

                type: "bar",

                data: {

                    labels: measured.map(
                        item => item.name
                    ),

                    datasets: [{

                        label: "Aproveitamento (%)",

                        data: measured.map(
                            item => item.accuracy
                        ),

                        backgroundColor: "#d8b66a"

                    }]

                },

                options

            }

        );

    }

    /* =================================================
       MENTOR INTELIGENTE — BASE INICIAL
    ================================================= */

    function mentorRecommendation() {

        if (!activeSubjects().length) {

            return "Cadastre as disciplinas da sua preparação.";

        }

        if (!state.questions.length) {

            return "Registre suas questões para que o sistema possa avaliar seu desempenho.";

        }

        const measured = subjectPerformance()

            .filter(item => item.total >= 20)

            .sort((a, b) =>
                a.accuracy - b.accuracy
            );

        if (!measured.length) {

            return "Continue registrando questões. Ainda há poucos dados para uma recomendação consistente.";

        }

        const weakest = measured[0];

        if (weakest.accuracy < 70) {

            return `${weakest.name} apresenta ${
                formatPercentage(weakest.accuracy)
            } de acertos. Priorize a revisão dos assuntos com maior índice de erros.`;

        }

        return "Mantenha a regularidade dos estudos e acompanhe sua evolução nos simulados.";

    }

    function renderMentorMessage() {

        setText(

            "mentor-message",

            mentorRecommendation()

        );

    }

    function initMentor() {

        bind(
            "analyze-performance",
            "click",
            () => {

                setHTML(

                    "mentor-analysis",

                    `

                        <div class="mentor-recommendation">

                            <h3>
                                Análise da preparação
                            </h3>

                            <p>
                                ${escapeHTML(
                                    mentorRecommendation()
                                )}
                            </p>

                            <p>
                                Meta semanal:
                                ${weeklyHours()} horas.
                            </p>

                            <p>
                                Disciplinas ativas:
                                ${activeSubjects().length}.
                            </p>

                            <p>
                                Simulados realizados:
                                ${state.simulations.length}.
                            </p>

                        </div>

                    `

                );

            }
        );

    }

    /* =================================================
       PREPARAÇÃO DOS MÓDULOS FUTUROS
    ================================================= */

    function initFutureModules() {

        const pending = {

            "generate-plan":
                "O algoritmo de planejamento será instalado no próximo módulo.",

            "reschedule-plan":
                "O módulo de reprogramação ainda não foi instalado.",

            "export-pdf":
                "A exportação PDF será instalada no módulo de relatórios.",

            "export-excel":
                "A exportação Excel será instalada no módulo de relatórios.",

            "export-csv":
                "A exportação CSV será instalada no módulo de relatórios."

        };

        Object.entries(pending).forEach(

            ([id, message]) => {

                bind(id, "click", () => {

                    if (
                        !$(id).dataset.moduleReady
                    ) {

                        notify(message);

                    }

                });

            }

        );

        bind(
            "report-form",
            "submit",
            event => {

                event.preventDefault();

                if (
                    !event.target.dataset.moduleReady
                ) {

                    notify(
                        "O módulo de relatórios ainda será instalado."
                    );

                }

            }
        );

    }

    /* =================================================
       ATUALIZAÇÃO GERAL
    ================================================= */

    function refreshAll() {

        renderSubjects();

        renderSubjectOptions();

        renderQuestions();

        renderSimulations();

        renderDeltaJuris();

        renderDashboard();

        if (
            $("performance")?.classList.contains("active")
        ) {

            renderPerformance();

        }

        document.dispatchEvent(

            new CustomEvent("delta:updated")

        );

    }

    /* =================================================
       INICIALIZAÇÃO
    ================================================= */

    function init() {
        if (protectedStudy() && !window.DeltaAccess?.isStudyReady()) return false;
        if (bootComplete) return true;
        if (booting || state !== undefined) return false;
        booting = true;

        state = loadState();

        initNavigation();

        initDate();

        initQuotes();

        initSettings();

        initSubjects();

        initTimer();

        initQuestions();

        initSimulations();

        initMentor();

        initFutureModules();

        refreshAll();

        console.log(
            "DELTA STUDY 1.0 inicializado."
        );

        document.dispatchEvent(

            new CustomEvent("delta:ready")

        );

        bootComplete = true;
        booting = false;
        return true;

    }

    /* =================================================
       INTERFACE PARA OS PRÓXIMOS MÓDULOS
    ================================================= */

    return {

        init,
        portalVersion: "17.9.26",
        bootReady: () => bootComplete,

        getState: () => state,

        questionContentVersion: QUESTION_CONTENT_VERSION,
        getQuestionContentOptions,

        saveState,

        commit,

        refreshAll,

        notify,

        navigate,

        uid,

        today,

        addDays,

        dateKey,

        formatDate,

        formatMinutes,

        formatPercentage,

        percentage,

        escapeHTML,

        setHTML,

        setText,

        getAvailableMinutes,

        activeSubjects,

        subjectName,

        subjectPerformance,

        simulationSchedule,

        nextSimulation,

        elapsedSeconds,

        resetTimer,

        getStatistics,

        DAYS,

        DAY_NAMES

    };

})();

window.DeltaStudy = DeltaStudy;

// Nas páginas protegidas, somente o portal pode iniciar o núcleo.
// Mantém a inicialização antiga exclusivamente para os testes/HTML legado sem portão.
if (document.documentElement?.getAttribute?.("data-ds-page") !== "study" &&
    document.documentElement?.dataset?.dsPage !== "study" &&
    !document.getElementById?.("ds-access-gate")) {
    if (document.readyState === "complete") DeltaStudy.init();
    else document.addEventListener("DOMContentLoaded", () => DeltaStudy.init());
}

/* =====================================================
   FIM DO APP.JS — DELTA STUDY 1.0
===================================================== */
