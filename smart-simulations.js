
/* ==========================================================
   DELTA STUDY
   MISSAO 16.6 - SIMULADOS INTELIGENTES
   Integracao Delta Juris 4.0
   Versao 1.0
   ========================================================== */

(() => {
    "use strict";

    let DS;
    let initialized = false;
    let bank = [];
    let session = null;
    let timer = null;
    let loading = false;

    const $ = id => document.getElementById(id);

    const state = () => DS.getState();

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

    const normalize = value =>
        String(value ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim();

    const percentage = (a, b) =>
        b > 0 ? (a / b) * 100 : 0;

    const percentText = value =>
        Number(value || 0).toLocaleString("pt-BR", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
        }) + "%";

    const DISCIPLINES = {
        "penal": "Direito Penal",
        "processo-penal": "Direito Processual Penal",
        "constitucional": "Direito Constitucional",
        "administrativo": "Direito Administrativo",
        "civil": "Direito Civil",
        "processo-civil": "Direito Processual Civil",
        "legislacao-especial": "Legislação Penal Especial",
        "criminologia": "Criminologia",
        "direitos-humanos": "Direitos Humanos",
        "ambiental": "Direito Ambiental",
        "medicina-legal": "Medicina Legal"
    };

    function disciplineKey(value) {

        const text = normalize(value);

        for (const [id, name] of Object.entries(DISCIPLINES)) {

            if (
                text === normalize(id) ||
                text === normalize(name)
            ) {
                return normalize(name);
            }
        }

        return text;
    }

    function notify(message, type = "success") {

        if (DS && typeof DS.notify === "function") {
            DS.notify(message, type);
        } else {
            console.log(message);
        }
    }

    function today() {

        return DS.today();
    }

    function formatTime(seconds) {

        seconds = Math.max(0, Math.floor(seconds));

        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;

        return [h, m, s]
            .map(n => String(n).padStart(2, "0"))
            .join(":");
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

    /* ======================================================
       ESTILO VISUAL
       ====================================================== */

    function installStyles() {

        if ($("ds-smart-simulation-style")) return;

        const style = document.createElement("style");

        style.id = "ds-smart-simulation-style";

        style.textContent = `
            #ds-smart-simulations {
                margin-top: 24px;
                margin-bottom: 24px;
            }

            #ds-smart-simulations .ss-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(180px, 1fr));
                gap: 14px;
                margin: 18px 0;
            }

            #ds-smart-simulations .ss-stat {
                background: #101923;
                border: 1px solid #293646;
                border-radius: 12px;
                padding: 20px 12px;
                text-align: center;
            }

            #ds-smart-simulations .ss-stat strong {
                display: block;
                margin-top: 12px;
                font-size: 24px;
            }

            #ds-smart-simulations .ss-gold {
                color: #d8b66a;
            }

            #ds-smart-simulations .ss-green {
                color: #36b584;
            }

            #ds-smart-simulations .ss-red {
                color: #ef6464;
            }

            #ds-smart-simulations .ss-muted {
                color: #91a3b8;
            }

            #ds-smart-simulations .ss-field {
                margin-bottom: 16px;
            }

            #ds-smart-simulations .ss-field label {
                display: block;
                margin-bottom: 8px;
            }

            #ds-smart-simulations .ss-discipline {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 12px;
                margin-bottom: 8px;
                border: 1px solid #293646;
                border-radius: 8px;
                background: #101923;
            }

            #ds-smart-simulations input[type="checkbox"],
            #ds-smart-simulations input[type="radio"] {
                width: 18px;
                height: 18px;
                flex-shrink: 0;
                accent-color: #d8b66a;
            }

            #ds-smart-simulations .ss-option {
                display: flex;
                align-items: flex-start;
                gap: 12px;
                padding: 16px;
                margin: 10px 0;
                border: 1px solid #344254;
                border-radius: 10px;
                background: #101923;
                cursor: pointer;
                overflow-wrap: anywhere;
            }

            #ds-smart-simulations .ss-option.selected {
                border-color: #d8b66a;
                background: rgba(216,182,106,.08);
            }

            #ds-smart-simulations .ss-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin: 18px 0;
            }

            #ds-smart-simulations .ss-number-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fill, minmax(42px, 1fr));
                gap: 7px;
                margin: 18px 0;
            }

            #ds-smart-simulations .ss-number {
                min-height: 42px;
                padding: 6px;
                border: 1px solid #344254;
                border-radius: 7px;
                color: #b7c5d5;
                background: #101923;
                cursor: pointer;
            }

            #ds-smart-simulations .ss-number.answered {
                background: #1b4038;
                color: #6de0b2;
                border-color: #36b584;
            }

            #ds-smart-simulations .ss-number.current {
                outline: 2px solid #d8b66a;
            }

            #ds-smart-simulations .ss-question {
                font-size: 16px;
                line-height: 1.8;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
                margin: 22px 0;
            }

            #ds-smart-simulations .ss-result-header {
                background: #101923;
                border-radius: 12px;
                padding: 30px 16px;
                text-align: center;
            }

            #ds-smart-simulations .ss-score {
                font-size: 44px;
                font-weight: 800;
                color: #d8b66a;
                margin: 20px 0;
            }

            #ds-smart-simulations .ss-review {
                border: 1px solid #293646;
                border-left: 4px solid #d8b66a;
                border-radius: 8px;
                padding: 16px;
                margin: 14px 0;
                background: #101923;
                overflow-wrap: anywhere;
            }

            #ds-smart-simulations .ss-review.correct {
                border-left-color: #36b584;
            }

            #ds-smart-simulations .ss-review.wrong {
                border-left-color: #ef6464;
            }

            #ds-smart-simulations .ss-bar {
                height: 9px;
                background: #293646;
                border-radius: 20px;
                overflow: hidden;
                margin: 10px 0;
            }

            #ds-smart-simulations .ss-bar span {
                display: block;
                height: 100%;
                background: #d8b66a;
                border-radius: 20px;
            }

            #ds-smart-simulations .ss-history {
                padding: 16px;
                border: 1px solid #293646;
                border-radius: 10px;
                margin: 12px 0;
            }

            #ds-smart-simulations details {
                margin: 15px 0;
            }

            #ds-smart-simulations summary {
                cursor: pointer;
                color: #d8b66a;
                padding: 10px 0;
            }

            #ds-smart-simulations button:disabled {
                opacity: .5;
                cursor: not-allowed;
            }

            @media(max-width: 600px) {
                #ds-smart-simulations .ss-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                #ds-smart-simulations .ss-actions button {
                    flex: 1 1 140px;
                }

                #ds-smart-simulations .ss-score {
                    font-size: 36px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ======================================================
       NORMALIZACAO DAS QUESTOES
       ====================================================== */

    function normalizeQuestion(raw) {

        if (!raw || typeof raw !== "object") {
            return null;
        }

        if (
            raw.status &&
            normalize(raw.status) !== "validada"
        ) {
            return null;
        }

        const originalOptions =
            raw.opts ??
            raw.options ??
            raw.alternatives ??
            [];

        const options = arr(originalOptions).map(option => {

            if (typeof option === "string") {
                return option;
            }

            return String(
                option?.text ??
                option?.label ??
                option?.value ??
                ""
            );
        });

        let right =
            raw.right ??
            raw.correctIndex ??
            raw.correctAnswer ??
            raw.answer;

        if (typeof right === "string") {

            const value = right.trim();

            if (/^\d+$/.test(value)) {

                right = Number(value);

            } else if (/^[A-E]$/i.test(value)) {

                right =
                    value.toUpperCase().charCodeAt(0) - 65;

            } else {

                right = options.findIndex(option =>
                    normalize(option) === normalize(value)
                );
            }
        }

        const prompt = String(
            raw.prompt ??
            raw.statement ??
            raw.question ??
            raw.enunciado ??
            ""
        ).trim();

        const discipline = String(
            raw.disc ??
            raw.discipline ??
            raw.subject ??
            ""
        ).trim();

        if (
            !raw.id ||
            !prompt ||
            !discipline ||
            options.length < 2 ||
            options.some(option => !option.trim()) ||
            !Number.isInteger(right) ||
            right < 0 ||
            right >= options.length
        ) {
            return null;
        }

        return {
            id: String(raw.id),
            discipline,
            key: disciplineKey(discipline),
            title: String(raw.title ?? ""),
            topic: String(raw.topic ?? ""),
            subtopic: String(raw.subtopic ?? ""),
            bank: String(raw.bank ?? ""),
            difficulty: String(raw.difficulty ?? ""),
            prompt,
            options,
            right,
            comment: String(raw.comment ?? ""),
            optionComments: arr(raw.optionComments),
            legalBasis: String(
                raw.legalBasis ??
                raw.reference ??
                ""
            ),
            sources: arr(raw.sources)
        };
    }

    /* ======================================================
       INTEGRACAO COM DELTA JURIS
       ====================================================== */

    function extractQuestions(result) {

        if (Array.isArray(result)) {
            return result;
        }

        return arr(
            result?.questions ??
            result?.items ??
            result?.bank ??
            result?.data
        );
    }

    async function loadBank(force = false) {

        if (loading) return false;

        if (bank.length && !force) {
            return true;
        }

        loading = true;

        const status = $("ss-bank-status");

        if (status) {
            status.textContent =
                "Consultando banco Delta Juris...";
        }

        try {

            let raw = [];

            const integration = window.DeltaIntegration;

            if (
                integration &&
                typeof integration.filter === "function"
            ) {

                if (typeof integration.load === "function") {
                    await integration.load(force);
                }

                raw = extractQuestions(
                    await integration.filter({})
                );
            }

            if (!raw.length) {

                const quiz = window.DeltaQuiz;

                if (quiz) {

                    if (typeof quiz.loadBank === "function") {
                        await quiz.loadBank(force);
                    }

                    if (typeof quiz.getBank === "function") {

                        raw = extractQuestions(
                            await quiz.getBank()
                        );
                    }
                }
            }

            const unique = new Map();

            for (const item of raw) {

                const question = normalizeQuestion(item);

                if (
                    question &&
                    !unique.has(question.id)
                ) {
                    unique.set(question.id, question);
                }
            }

            const imported = [...unique.values()];

            if (!imported.length) {

                throw new Error(
                    "Nenhuma questão compatível encontrada."
                );
            }

            bank = imported;

            if (status) {

                status.textContent =
                    `${bank.length} questões disponíveis ` +
                    "para simulados.";
            }

            if (!session) {
                renderSetup();
            }

            return true;

        } catch (error) {

            console.error(
                "Delta Study - Simulados:",
                error
            );

            if (status) {

                status.textContent =
                    "Falha ao consultar o banco. " +
                    "Atualize a integração Delta Juris.";
            }

            notify(
                "Não foi possível carregar as questões.",
                "error"
            );

            return false;

        } finally {

            loading = false;
        }
    }

    /* ======================================================
       DISCIPLINAS ESTUDADAS
       ====================================================== */

    function subjectName(subjectId) {

        const subject = arr(state().subjects)
            .find(item => item.id === subjectId);

        return subject?.name ?? "";
    }

    function studiedDisciplines() {

        const keys = new Set();

        const lastSimulation = arr(state().simulations)
            .map(item => item.date)
            .filter(date => date && date <= today())
            .sort()
            .pop();

        for (const log of arr(state().studyLogs)) {

            if (
                !log.date ||
                log.date > today() ||
                num(log.minutes) <= 0
            ) {
                continue;
            }

            if (
                lastSimulation &&
                log.date < lastSimulation
            ) {
                continue;
            }

            const name = subjectName(log.subjectId);

            if (name) {
                keys.add(disciplineKey(name));
            }
        }

        for (const day of arr(state().planning)) {

            if (
                !day.date ||
                day.date > today() ||
                (
                    lastSimulation &&
                    day.date < lastSimulation
                )
            ) {
                continue;
            }

            const completed = arr(day.tasks).some(task =>
                task.completed === true &&
                [
                    "theory",
                    "law",
                    "jurisprudence",
                    "questions",
                    "review"
                ].includes(task.type)
            );

            if (completed) {

                const name =
                    subjectName(day.subjectId) ||
                    day.subjectName;

                if (name) {
                    keys.add(disciplineKey(name));
                }
            }
        }

        return keys;
    }

    function activeDisciplines() {

        return new Set(
            arr(state().subjects)
                .filter(subject => subject.active !== false)
                .map(subject => disciplineKey(subject.name))
        );
    }

    function availableDisciplines() {

        const map = new Map();

        for (const question of bank) {

            if (!map.has(question.key)) {

                map.set(question.key, {
                    key: question.key,
                    name: question.discipline,
                    count: 0
                });
            }

            map.get(question.key).count++;
        }

        return [...map.values()].sort((a, b) =>
            a.name.localeCompare(b.name, "pt-BR")
        );
    }

    function automaticSelection() {

        const studied = studiedDisciplines();
        const active = activeDisciplines();

        const available = availableDisciplines();

        const studiedAvailable = available.filter(item =>
            studied.has(item.key)
        );

        if (studiedAvailable.length) {

            return {
                keys: studiedAvailable.map(item => item.key),
                reason:
                    "Disciplinas estudadas desde o último " +
                    "simulado registrado."
            };
        }

        const activeAvailable = available.filter(item =>
            active.has(item.key)
        );

        if (activeAvailable.length) {

            return {
                keys: activeAvailable.map(item => item.key),
                reason:
                    "Sem histórico recente compatível. " +
                    "Foram selecionadas as disciplinas ativas."
            };
        }

        return {
            keys: [],
            reason:
                "Nenhuma disciplina estudada ou ativa " +
                "possui questões disponíveis. " +
                "Utilize a seleção manual."
        };
    }

    /* ======================================================
       CALENDARIO DE SIMULADOS
       ====================================================== */

    function simulationInfo() {

        const interval =
            Math.max(
                1,
                Math.floor(
                    num(state().settings?.simulationInterval) ||
                    20
                )
            );

        let date = "";

        const scheduled = arr(state().planning)
            .filter(day =>
                day.type === "simulation" &&
                day.date >= today() &&
                !arr(day.tasks).some(task =>
                    task.type === "simulation" &&
                    task.completed === true
                )
            )
            .sort((a, b) =>
                a.date.localeCompare(b.date)
            );

        if (scheduled.length) {

            date = scheduled[0].date;

        } else if (
            typeof DS.simulationSchedule === "function"
        ) {

            const next = arr(DS.simulationSchedule())
                .find(item => item.date >= today());

            date = next?.date ?? "";
        }

        return {
            interval,
            date
        };
    }

    function renderSchedule() {

        const target = $("ss-schedule");

        if (!target) return;

        const info = simulationInfo();

        target.innerHTML = `
            <div class="ss-grid">
                <div class="ss-stat">
                    <small>Periodicidade</small>
                    <strong class="ss-gold">
                        ${info.interval} dias
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Próximo simulado planejado</small>
                    <strong class="ss-gold">
                        ${
                            info.date
                            ? esc(DS.formatDate(info.date))
                            : "A definir"
                        }
                    </strong>
                </div>
            </div>
        `;
    }

    /* ======================================================
       CONFIGURACAO DO SIMULADO
       ====================================================== */

    function renderSetup() {

        const root = $("ss-workspace");

        if (!root || session) return;

        const disciplines = availableDisciplines();

        const automatic = automaticSelection();

        const banks = [...new Set(
            bank.map(question => question.bank)
                .filter(Boolean)
        )].sort();

        const difficulties = [...new Set(
            bank.map(question => question.difficulty)
                .filter(Boolean)
        )].sort();

        root.innerHTML = `
            <h3>Configurar novo simulado</h3>

            <div class="ss-field">
                <label for="ss-name">
                    Nome do simulado
                </label>

                <input
                    id="ss-name"
                    type="text"
                    maxlength="150"
                    value="Simulado Delta Study"
                >
            </div>

            <div class="ss-field">
                <label for="ss-mode">
                    Seleção das disciplinas
                </label>

                <select id="ss-mode">
                    <option value="automatic">
                        Automática — disciplinas estudadas
                    </option>
                    <option value="manual">
                        Seleção manual
                    </option>
                </select>
            </div>

            <p class="ss-muted" id="ss-selection-reason">
                ${esc(automatic.reason)}
            </p>

            <div id="ss-disciplines">
                ${
                    disciplines.length
                    ? disciplines.map(item => `
                        <label class="ss-discipline">

                            <input
                                type="checkbox"
                                class="ss-discipline-check"
                                value="${esc(item.key)}"
                                ${
                                    automatic.keys.includes(
                                        item.key
                                    )
                                    ? "checked"
                                    : ""
                                }
                                disabled
                            >

                            <span>
                                ${esc(item.name)}
                                — ${item.count} questões
                            </span>

                        </label>
                    `).join("")
                    : `<p class="ss-muted">
                        Carregue o banco de questões.
                       </p>`
                }
            </div>

            <div class="ss-grid">

                <div class="ss-field">
                    <label for="ss-count">
                        Quantidade de questões
                    </label>

                    <select id="ss-count">
                        ${[5,10,15,20,30,50,60,80,100]
                            .map(count => `
                                <option
                                    value="${count}"
                                    ${count === 20
                                        ? "selected"
                                        : ""}
                                >
                                    ${count} questões
                                </option>
                            `).join("")}
                    </select>
                </div>

                <div class="ss-field">
                    <label for="ss-bank">
                        Banca
                    </label>

                    <select id="ss-bank">
                        <option value="">
                            Todas as bancas
                        </option>

                        ${banks.map(value => `
                            <option value="${esc(value)}">
                                ${esc(value)}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="ss-field">
                    <label for="ss-difficulty">
                        Dificuldade
                    </label>

                    <select id="ss-difficulty">
                        <option value="">
                            Todos os níveis
                        </option>

                        ${difficulties.map(value => `
                            <option value="${esc(value)}">
                                ${esc(value)}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="ss-field">
                    <label for="ss-duration">
                        Tempo limite (minutos)
                    </label>

                    <input
                        id="ss-duration"
                        type="number"
                        min="0"
                        max="1440"
                        step="1"
                        value="60"
                    >

                    <small class="ss-muted">
                        Utilize 0 para tempo livre.
                    </small>
                </div>

            </div>

            <p id="ss-eligible" class="ss-muted"></p>

            <p class="ss-muted">
                Correção ao final, sem desconto de pontos
                por respostas incorretas.
            </p>

            <button
                type="button"
                id="ss-start"
                class="primary-button"
            >
                Iniciar simulado
            </button>
        `;

        $("ss-mode").addEventListener("change", () => {

            const automaticMode =
                $("ss-mode").value === "automatic";

            const selection = automaticSelection();

            document.querySelectorAll(
                "#ss-disciplines .ss-discipline-check"
            ).forEach(input => {

                input.disabled = automaticMode;

                if (automaticMode) {

                    input.checked =
                        selection.keys.includes(input.value);
                }
            });

            $("ss-selection-reason").textContent =
                automaticMode
                ? selection.reason
                : "Escolha as disciplinas desejadas.";

            updateEligible();
        });

        root.querySelectorAll("input, select")
            .forEach(element => {

                element.addEventListener(
                    "change",
                    updateEligible
                );
            });

        $("ss-start").addEventListener(
            "click",
            startSimulation
        );

        updateEligible();
    }

    function selectedKeys() {

        return [...document.querySelectorAll(
            "#ss-disciplines .ss-discipline-check:checked"
        )].map(input => input.value);
    }

    function eligibleQuestions() {

        const keys = selectedKeys();

        const selectedBank =
            $("ss-bank")?.value ?? "";

        const difficulty =
            $("ss-difficulty")?.value ?? "";

        return bank.filter(question =>

            keys.includes(question.key) &&

            (
                !selectedBank ||
                question.bank === selectedBank
            ) &&

            (
                !difficulty ||
                question.difficulty === difficulty
            )
        );
    }

    function updateEligible() {

        const target = $("ss-eligible");

        if (!target) return;

        const count = eligibleQuestions().length;

        const requested = num($("ss-count")?.value);

        target.textContent =
            `${count} questões disponíveis ` +
            "com os filtros selecionados.";

        $("ss-start").disabled =
            count === 0 || count < requested;

        if (count > 0 && count < requested) {

            target.textContent +=
                " Reduza a quantidade de questões.";
        }
    }

    /* ======================================================
       DISTRIBUICAO EQUILIBRADA
       ====================================================== */

    function balancedSample(questions, count) {

        const groups = new Map();

        for (const question of shuffle(questions)) {

            if (!groups.has(question.key)) {
                groups.set(question.key, []);
            }

            groups.get(question.key).push(question);
        }

        const keys = shuffle([...groups.keys()]);

        const selected = [];

        while (selected.length < count) {

            let added = false;

            for (const key of keys) {

                const group = groups.get(key);

                if (group.length) {

                    selected.push(group.pop());

                    added = true;
                }

                if (selected.length >= count) {
                    break;
                }
            }

            if (!added) break;
        }

        return shuffle(selected);
    }

    /* ======================================================
       INICIAR SIMULADO
       ====================================================== */

    function startSimulation() {

        if (session) return;

        const eligible = eligibleQuestions();

        const count = Number($("ss-count").value);

        const duration =
            Number($("ss-duration").value);

        if (
            !Number.isInteger(duration) ||
            duration < 0 ||
            duration > 1440
        ) {

            notify(
                "Informe um tempo limite válido.",
                "error"
            );

            return;
        }

        if (
            !Number.isInteger(count) ||
            count < 1 ||
            eligible.length < count
        ) {

            notify(
                "Quantidade insuficiente de questões.",
                "error"
            );

            return;
        }

        const questions =
            balancedSample(eligible, count);

        session = {
            id: DS.uid(),
            date: today(),
            name:
                $("ss-name").value.trim() ||
                "Simulado Delta Study",
            mode: $("ss-mode").value,
            questions,
            answers: Array(questions.length).fill(null),
            current: 0,
            startedAt: Date.now(),
            finishedAt: null,
            duration,
            finished: false,
            saved: false,
            result: null
        };

        renderQuestion();

        startTimer();

        notify("Simulado iniciado.");
    }

    /* ======================================================
       CRONOMETRO
       ====================================================== */

    function elapsedSeconds() {

        if (!session) return 0;

        const end =
            session.finishedAt ?? Date.now();

        return Math.max(
            0,
            Math.floor(
                (end - session.startedAt) / 1000
            )
        );
    }

    function stopTimer() {

        if (timer !== null) {

            clearInterval(timer);

            timer = null;
        }
    }

    function updateTimer() {

        if (!session || session.finished) return;

        const elapsed = elapsedSeconds();

        const target = $("ss-timer");

        if (session.duration > 0) {

            const remaining = Math.max(
                0,
                session.duration * 60 - elapsed
            );

            if (target) {

                target.textContent =
                    formatTime(remaining);

                target.style.color =
                    remaining <= 300
                    ? "#ef6464"
                    : "#d8b66a";
            }

            if (remaining === 0) {

                finishSimulation(true);
            }

        } else if (target) {

            target.textContent =
                formatTime(elapsed);
        }
    }

    function startTimer() {

        stopTimer();

        timer = setInterval(updateTimer, 1000);

        updateTimer();
    }

    /* ======================================================
       INTERFACE DE RESOLUCAO
       ====================================================== */

    function renderQuestion() {

        if (!session || session.finished) return;

        const root = $("ss-workspace");

        if (!root) return;

        const question =
            session.questions[session.current];

        const total = session.questions.length;

        const answered = session.answers.filter(
            answer => answer !== null
        ).length;

        const selected =
            session.answers[session.current];

        root.innerHTML = `
            <h3>${esc(session.name)}</h3>

            <div class="ss-grid">

                <div class="ss-stat">
                    <small>Questão</small>
                    <strong>
                        ${session.current + 1}/${total}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Respondidas</small>
                    <strong class="ss-green">
                        ${answered}/${total}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>
                        ${
                            session.duration
                            ? "Tempo restante"
                            : "Tempo decorrido"
                        }
                    </small>

                    <strong
                        id="ss-timer"
                        class="ss-gold"
                    >
                        00:00:00
                    </strong>
                </div>

            </div>

            <div class="ss-bar">
                <span style="
                    width:${percentage(answered,total)}%
                "></span>
            </div>

            <div class="ss-number-grid">
                ${session.questions.map((item, index) => `
                    <button
                        type="button"
                        data-ss-jump="${index}"
                        class="ss-number
                            ${
                                session.answers[index] !== null
                                ? "answered"
                                : ""
                            }
                            ${
                                session.current === index
                                ? "current"
                                : ""
                            }"
                    >
                        ${index + 1}
                    </button>
                `).join("")}
            </div>

            <p class="ss-gold">
                ${esc(question.discipline)}
                ${question.bank
                    ? " • " + esc(question.bank)
                    : ""}
            </p>

            <p class="ss-muted">
                ${esc(question.topic)}
                ${question.difficulty
                    ? " • " + esc(question.difficulty)
                    : ""}
            </p>

            <div class="ss-question">
                ${esc(question.prompt)}
            </div>

            <div>
                ${question.options.map((option,index) => `
                    <label class="ss-option
                        ${selected === index
                            ? "selected"
                            : ""}">

                        <input
                            type="radio"
                            name="ss-answer"
                            value="${index}"
                            ${selected === index
                                ? "checked"
                                : ""}
                        >

                        <span>
                            <strong>
                                ${
                                    String.fromCharCode(
                                        65 + index
                                    )
                                })
                            </strong>

                            ${esc(option)}
                        </span>

                    </label>
                `).join("")}
            </div>

            <div class="ss-actions">

                <button
                    type="button"
                    id="ss-previous"
                    class="secondary-button"
                    ${session.current === 0
                        ? "disabled"
                        : ""}
                >
                    Anterior
                </button>

                <button
                    type="button"
                    id="ss-clear"
                    class="secondary-button"
                >
                    Deixar em branco
                </button>

                <button
                    type="button"
                    id="ss-next"
                    class="primary-button"
                    ${session.current === total - 1
                        ? "disabled"
                        : ""}
                >
                    Próxima
                </button>

            </div>

            <div class="ss-actions">

                <button
                    type="button"
                    id="ss-finish"
                    class="primary-button"
                >
                    Finalizar simulado
                </button>

                <button
                    type="button"
                    id="ss-cancel"
                    class="secondary-button"
                >
                    Cancelar simulado
                </button>

            </div>

            <p class="ss-muted">
                O gabarito será exibido somente ao final.
            </p>
        `;

        root.querySelectorAll(
            'input[name="ss-answer"]'
        ).forEach(input => {

            input.addEventListener("change", () => {

                session.answers[session.current] =
                    Number(input.value);

                renderQuestion();
            });
        });

        root.querySelectorAll("[data-ss-jump]")
            .forEach(button => {

                button.addEventListener("click", () => {

                    session.current =
                        Number(button.dataset.ssJump);

                    renderQuestion();
                });
            });

        $("ss-previous").onclick = () => {

            if (session.current > 0) {

                session.current--;

                renderQuestion();
            }
        };

        $("ss-next").onclick = () => {

            if (
                session.current <
                session.questions.length - 1
            ) {

                session.current++;

                renderQuestion();
            }
        };

        $("ss-clear").onclick = () => {

            session.answers[session.current] = null;

            renderQuestion();
        };

        $("ss-finish").onclick = () =>
            finishSimulation(false);

        $("ss-cancel").onclick = () => {

            if (
                !confirm(
                    "Cancelar o simulado? " +
                    "As respostas não salvas serão perdidas."
                )
            ) {
                return;
            }

            resetSession();
        };

        updateTimer();
    }

    /* ======================================================
       CALCULO DOS RESULTADOS
       ====================================================== */

    function calculateResult() {

        if (!session) return null;

        let correct = 0;
        let wrong = 0;
        let blank = 0;

        const disciplines = new Map();

        const details = [];

        session.questions.forEach((question,index) => {

            const answer = session.answers[index];

            if (!disciplines.has(question.key)) {

                disciplines.set(question.key, {
                    key: question.key,
                    name: question.discipline,
                    total: 0,
                    correct: 0,
                    wrong: 0,
                    blank: 0
                });
            }

            const group =
                disciplines.get(question.key);

            group.total++;

            let status;

            if (answer === null) {

                blank++;
                group.blank++;
                status = "blank";

            } else if (answer === question.right) {

                correct++;
                group.correct++;
                status = "correct";

            } else {

                wrong++;
                group.wrong++;
                status = "wrong";
            }

            details.push({
                questionId: question.id,
                discipline: question.discipline,
                topic: question.topic,
                bank: question.bank,
                answer,
                right: question.right,
                status
            });
        });

        const total = session.questions.length;

        const byDiscipline = [...disciplines.values()]
            .map(item => ({
                ...item,

                accuracy: percentage(
                    item.correct,
                    item.total
                ),

                answeredAccuracy: percentage(
                    item.correct,
                    item.correct + item.wrong
                )
            }))
            .sort((a,b) =>
                a.accuracy - b.accuracy
            );

        return {
            total,
            correct,
            wrong,
            blank,

            accuracy: percentage(correct,total),

            answeredAccuracy: percentage(
                correct,
                correct + wrong
            ),

            seconds: elapsedSeconds(),

            byDiscipline,

            details
        };
    }

    function finishSimulation(automatic = false) {

        if (!session || session.finished) return;

        const blank = session.answers.filter(
            answer => answer === null
        ).length;

        if (!automatic) {

            const message = blank
                ? `Existem ${blank} questões em branco. ` +
                  "Deseja finalizar o simulado?"
                : "Deseja finalizar e consultar o gabarito?";

            if (!confirm(message)) return;
        }

        session.finishedAt = Date.now();

        session.finished = true;

        stopTimer();

        session.result = calculateResult();

        renderResult();

        if (automatic) {

            notify(
                "Tempo encerrado. Simulado finalizado."
            );
        }
    }

    /* ======================================================
       COMPARACAO COM SIMULADOS ANTERIORES
       ====================================================== */

    function previousSimulation() {

        return arr(state().simulations)
            .filter(item =>
                item.id !== session?.id &&
                item.date <= today() &&
                num(
                    item.total ||
                    (
                        num(item.correct) +
                        num(item.wrong) +
                        num(item.blank)
                    )
                ) > 0
            )
            .sort((a,b) => {

                const dateA =
                    a.createdAt || a.date || "";

                const dateB =
                    b.createdAt || b.date || "";

                return dateB.localeCompare(dateA);
            })[0] ?? null;
    }

    function simulationAccuracy(item) {

        const total =
            num(item.total) ||
            (
                num(item.correct) +
                num(item.wrong) +
                num(item.blank)
            );

        return percentage(
            num(item.correct),
            total
        );
    }

    function comparisonHTML(result) {

        const previous = previousSimulation();

        if (!previous) {

            return `
                <p class="ss-muted">
                    Este é o primeiro simulado disponível
                    para comparação.
                </p>
            `;
        }

        const previousAccuracy =
            simulationAccuracy(previous);

        const difference =
            result.accuracy - previousAccuracy;

        return `
            <h3>Comparação de desempenho</h3>

            <div class="ss-grid">

                <div class="ss-stat">
                    <small>Simulado anterior</small>
                    <strong>
                        ${percentText(previousAccuracy)}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Simulado atual</small>
                    <strong class="ss-gold">
                        ${percentText(result.accuracy)}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Variação</small>
                    <strong class="${
                        difference >= 0
                        ? "ss-green"
                        : "ss-red"
                    }">
                        ${difference > 0 ? "+" : ""}
                        ${difference.toFixed(1)
                            .replace(".",",")} p.p.
                    </strong>
                </div>

            </div>

            <p class="ss-muted">
                Comparação descritiva. Simulados podem
                apresentar disciplinas e dificuldades
                diferentes.
            </p>
        `;
    }

    /* ======================================================
       FONTES OFICIAIS
       ====================================================== */

    function safeURL(value) {

        try {

            const url = new URL(value);

            return url.protocol === "https:"
                ? url.href
                : "";

        } catch {

            return "";
        }
    }

    function sourcesHTML(question) {

        const sources = question.sources.map(source => {

            const url = safeURL(
                typeof source === "string"
                ? source
                : source?.url
            );

            if (!url) return "";

            const title =
                typeof source === "string"
                ? source
                : source?.title ??
                  source?.name ??
                  url;

            return `
                <p>
                    <a
                        href="${esc(url)}"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        ${esc(title)}
                    </a>
                </p>
            `;
        }).filter(Boolean);

        return sources.length
            ? `<strong>Fontes:</strong>${sources.join("")}`
            : "";
    }

    /* ======================================================
       GABARITO COMENTADO
       ====================================================== */

    function reviewHTML(result) {

        return session.questions.map((question,index) => {

            const detail = result.details[index];

            const answer = detail.answer;

            const status = detail.status;

            const label =
                status === "correct"
                ? "Correta"
                : status === "wrong"
                    ? "Incorreta"
                    : "Em branco";

            return `
                <article class="ss-review ${status}">

                    <strong class="ss-gold">
                        Questão ${index + 1}
                        — ${esc(label)}
                    </strong>

                    <p class="ss-muted">
                        ${esc(question.discipline)}
                        • ${esc(question.topic)}
                    </p>

                    <p class="ss-question">
                        ${esc(question.prompt)}
                    </p>

                    ${question.options.map((option,i) => `

                        <p class="${
                            i === question.right
                            ? "ss-green"
                            : i === answer
                                ? "ss-red"
                                : ""
                        }">

                            <strong>
                                ${String.fromCharCode(65+i)})
                            </strong>

                            ${esc(option)}

                            ${
                                i === question.right
                                ? " — Gabarito"
                                : ""
                            }

                            ${
                                i === answer
                                ? " — Sua resposta"
                                : ""
                            }

                        </p>

                        ${
                            question.optionComments[i]
                            ? `<small class="ss-muted">
                                ${esc(
                                    question.optionComments[i]
                                )}
                               </small>`
                            : ""
                        }

                    `).join("")}

                    <p>
                        <strong>Gabarito:</strong>
                        ${esc(
                            question.options[question.right]
                        )}
                    </p>

                    <p>
                        <strong>Sua resposta:</strong>
                        ${
                            answer === null
                            ? "Em branco"
                            : esc(question.options[answer])
                        }
                    </p>

                    ${
                        question.comment
                        ? `<p>
                            <strong>Comentário:</strong>
                            ${esc(question.comment)}
                           </p>`
                        : ""
                    }

                    ${
                        question.legalBasis
                        ? `<p>
                            <strong>Fundamentação:</strong>
                            ${esc(question.legalBasis)}
                           </p>`
                        : ""
                    }

                    ${sourcesHTML(question)}

                </article>
            `;
        }).join("");
    }

    /* ======================================================
       TELA DE RESULTADOS
       ====================================================== */

    function renderResult() {

        if (!session?.result) return;

        const root = $("ss-workspace");

        const result = session.result;

        const weak = result.byDiscipline
            .filter(item => item.accuracy < 70);

        root.innerHTML = `
            <div class="ss-result-header">

                <h2>Resultado do simulado</h2>

                <p>${esc(session.name)}</p>

                <div class="ss-score">
                    ${percentText(result.accuracy)}
                </div>

                <p class="ss-muted">
                    Acertos sobre o total de questões
                </p>

            </div>

            <div class="ss-grid">

                <div class="ss-stat">
                    <small>Total</small>
                    <strong>${result.total}</strong>
                </div>

                <div class="ss-stat">
                    <small>Acertos</small>
                    <strong class="ss-green">
                        ${result.correct}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Erros</small>
                    <strong class="ss-red">
                        ${result.wrong}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Em branco</small>
                    <strong class="ss-gold">
                        ${result.blank}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Tempo realizado</small>
                    <strong>
                        ${formatTime(result.seconds)}
                    </strong>
                </div>

                <div class="ss-stat">
                    <small>Acertos entre respondidas</small>
                    <strong>
                        ${percentText(
                            result.answeredAccuracy
                        )}
                    </strong>
                </div>

            </div>

            <h3>Desempenho por disciplina</h3>

            ${result.byDiscipline.map(item => `

                <div class="ss-history">

                    <strong>
                        ${esc(item.name)}
                    </strong>

                    <p class="ss-gold">
                        ${percentText(item.accuracy)}
                    </p>

                    <div class="ss-bar">
                        <span style="
                            width:${item.accuracy}%;
                            background:${
                                item.accuracy >= 70
                                ? "#36b584"
                                : "#ef6464"
                            }
                        "></span>
                    </div>

                    <small>
                        ${item.total} questões |
                        ${item.correct} acertos |
                        ${item.wrong} erros |
                        ${item.blank} em branco
                    </small>

                </div>

            `).join("")}

            <h3>Diagnóstico de desempenho</h3>

            ${
                weak.length
                ? weak.map(item => `
                    <p class="ss-red">
                        Priorizar revisão de
                        ${esc(item.name)}
                        — ${percentText(item.accuracy)}
                        (${item.total} questões).
                    </p>
                `).join("")
                : `<p class="ss-green">
                    Todas as disciplinas atingiram
                    o parâmetro de 70%.
                   </p>`
            }

            <p class="ss-muted">
                O diagnóstico considera somente
                esta amostra de questões.
            </p>

            ${comparisonHTML(result)}

            <div class="ss-actions">

                <button
                    type="button"
                    id="ss-save"
                    class="primary-button"
                    ${session.saved ? "disabled" : ""}
                >
                    ${
                        session.saved
                        ? "Simulado salvo"
                        : "Salvar no histórico de estudos"
                    }
                </button>

                <button
                    type="button"
                    id="ss-new"
                    class="secondary-button"
                >
                    Novo simulado
                </button>

            </div>

            <p class="ss-muted">
                O registro não finaliza automaticamente
                a tarefa diária de simulado.
            </p>

            <details>
                <summary>
                    Consultar gabarito comentado
                </summary>

                ${reviewHTML(result)}
            </details>
        `;

        $("ss-save").onclick = saveSimulation;

        $("ss-new").onclick = () => {

            if (
                !session.saved &&
                !confirm(
                    "O resultado ainda não foi salvo. " +
                    "Deseja descartá-lo?"
                )
            ) {
                return;
            }

            resetSession();
        };
    }

    /* ======================================================
       SALVAR NO HISTORICO EXISTENTE
       ====================================================== */

    function saveSimulation() {

        if (
            !session ||
            !session.finished ||
            !session.result ||
            session.saved
        ) {
            return;
        }

        const data = state();

        if (!Array.isArray(data.simulations)) {
            data.simulations = [];
        }

        if (!Array.isArray(data.studyLogs)) {
            data.studyLogs = [];
        }

        if (
            data.simulations.some(item =>
                item.id === session.id
            )
        ) {

            session.saved = true;

            renderResult();

            return;
        }

        const result = session.result;

        const minutes =
            Math.round(result.seconds / 60);

        const createdAt =
            new Date().toISOString();

        const record = {
            id: session.id,
            date: session.date,
            name: session.name,

            total: result.total,
            correct: result.correct,
            wrong: result.wrong,
            blank: result.blank,

            minutes,
            seconds: result.seconds,

            accuracy: result.accuracy,

            answeredAccuracy:
                result.answeredAccuracy,

            notes:
                "Simulado inteligente integrado " +
                "ao Delta Juris.",

            source: "delta-juris",
            mode: "smart-simulation",
            selectionMode: session.mode,

            byDiscipline: result.byDiscipline,

            questionResults: result.details,

            createdAt
        };

        const log = {
            id: DS.uid(),
            sourceId: record.id,
            date: record.date,
            subjectId: null,
            type: "simulation",
            title: record.name,
            minutes,
            source: "smart-simulation",
            createdAt
        };

        const oldSimulations = [...data.simulations];

        const oldLogs = [...data.studyLogs];

        data.simulations.push(record);

        data.studyLogs.push(log);

        try {

            const saved = DS.commit();

            if (saved === false) {

                throw new Error(
                    "Falha ao persistir os dados."
                );
            }

            session.saved = true;

            notify(
                "Simulado salvo no histórico de estudos."
            );

            renderResult();

            renderHistory();

        } catch (error) {

            data.simulations = oldSimulations;

            data.studyLogs = oldLogs;

            console.error(error);

            notify(
                "Não foi possível salvar o simulado.",
                "error"
            );
        }
    }

    /* ======================================================
       HISTORICO DE EVOLUCAO
       ====================================================== */

    function renderHistory() {

        const root = $("ss-history");

        if (!root) return;

        const simulations = arr(state().simulations)
            .filter(item =>
                item.mode === "smart-simulation"
            )
            .sort((a,b) =>
                (b.createdAt || b.date || "")
                    .localeCompare(
                        a.createdAt || a.date || ""
                    )
            );

        if (!simulations.length) {

            root.innerHTML = `
                <p class="ss-muted">
                    Nenhum simulado inteligente registrado.
                </p>
            `;

            return;
        }

        root.innerHTML = simulations.map(item => {

            const accuracy =
                simulationAccuracy(item);

            return `
                <article class="ss-history">

                    <strong class="ss-gold">
                        ${esc(item.name)}
                    </strong>

                    <p class="ss-muted">
                        ${esc(DS.formatDate(item.date))}
                    </p>

                    <div class="ss-grid">

                        <div class="ss-stat">
                            <small>Aproveitamento</small>
                            <strong class="ss-gold">
                                ${percentText(accuracy)}
                            </strong>
                        </div>

                        <div class="ss-stat">
                            <small>Acertos</small>
                            <strong class="ss-green">
                                ${num(item.correct)}
                            </strong>
                        </div>

                        <div class="ss-stat">
                            <small>Erros</small>
                            <strong class="ss-red">
                                ${num(item.wrong)}
                            </strong>
                        </div>

                        <div class="ss-stat">
                            <small>Em branco</small>
                            <strong>
                                ${num(item.blank)}
                            </strong>
                        </div>

                    </div>

                    <div class="ss-bar">
                        <span style="
                            width:${Math.min(
                                100,
                                accuracy
                            )}%
                        "></span>
                    </div>

                    <details>

                        <summary>
                            Desempenho por disciplina
                        </summary>

                        ${arr(item.byDiscipline)
                            .map(discipline => `
                                <p>
                                    ${esc(discipline.name)}
                                    —
                                    ${percentText(
                                        discipline.accuracy
                                    )}
                                    (${num(discipline.correct)}
                                    /
                                    ${num(discipline.total)})
                                </p>
                            `).join("")}

                    </details>

                </article>
            `;
        }).join("");
    }

    /* ======================================================
       REINICIAR SESSAO
       ====================================================== */

    function resetSession() {

        stopTimer();

        session = null;

        renderSetup();

        renderHistory();

        renderSchedule();
    }

    /* ======================================================
       CRIACAO DO PAINEL
       ====================================================== */

    function mount() {

        if ($("ds-smart-simulations")) {
            return true;
        }

        const page = $("simulations");

        if (!page) return false;

        const panel = document.createElement("article");

        panel.id = "ds-smart-simulations";

        panel.className = "panel";

        panel.innerHTML = `
            <h2>Simulados inteligentes — Delta Juris</h2>

            <p class="ss-muted">
                Avaliação periódica do aprendizado,
                com questões integradas ao Delta Juris.
            </p>

            <div id="ss-schedule"></div>

            <p
                id="ss-bank-status"
                class="ss-muted"
            >
                Banco de questões aguardando conexão.
            </p>

            <button
                type="button"
                id="ss-load-bank"
                class="secondary-button"
            >
                Conectar / atualizar banco
            </button>

            <div id="ss-workspace"
                style="margin-top:24px">
            </div>

            <div style="margin-top:30px">

                <h3>Histórico de simulados inteligentes</h3>

                <div id="ss-history"></div>

            </div>
        `;

        page.prepend(panel);

        $("ss-load-bank").onclick = async () => {

            if (session) {

                notify(
                    "Finalize ou encerre a sessão atual.",
                    "error"
                );

                return;
            }

            const button = $("ss-load-bank");

            button.disabled = true;

            try {

                await loadBank(true);

            } finally {

                button.disabled = false;
            }
        };

        renderSchedule();

        renderSetup();

        renderHistory();

        return true;
    }

    /* ======================================================
       PROTECAO CONTRA SAIDA ACIDENTAL
       ====================================================== */

    function beforeUnload(event) {

        if (session && !session.saved) {

            event.preventDefault();

            event.returnValue = "";
        }
    }

    /* ======================================================
       INICIALIZACAO
       ====================================================== */

    function init() {

        if (initialized) return;

        DS = window.DeltaStudy;

        if (
            !DS ||
            typeof DS.getState !== "function" ||
            typeof DS.commit !== "function"
        ) {
            return;
        }
       
       // Aguarda a inicializacao do Delta Study
if (!DS.getState() || !DS.getState().settings) {
    return;
}

        installStyles();

        if (!mount()) return;

        initialized = true;

        document.addEventListener(
            "delta:updated",
            () => {

                renderSchedule();

                renderHistory();
            }
        );

        document.addEventListener(
            "delta:page",
            event => {

                if (
                    event.detail?.page === "simulations"
                ) {

                    renderSchedule();

                    renderHistory();

                    if (!session) {

                        if (!bank.length) {

                            loadBank(false);

                        } else {

                            renderSetup();
                        }
                    }
                }
            }
        );

        window.addEventListener(
            "beforeunload",
            beforeUnload
        );

        document.addEventListener(
            "visibilitychange",
            () => {

                if (!document.hidden) {
                    updateTimer();
                }
            }
        );

        console.log(
            "DELTA STUDY - Smart Simulations 1.0 carregado."
        );

        if (
            $("simulations")?.classList.contains("active")
        ) {

            loadBank(false);
        }
    }

    /* ======================================================
       API PUBLICA
       ====================================================== */

    window.DeltaSmartSimulations = Object.freeze({

        version: "1.0",

        init,

        loadBank,

        calculateResult,

        getBank: () => [...bank],

        getSession: () => session,

        getHistory: () =>
            arr(state().simulations).filter(item =>
                item.mode === "smart-simulation"
            )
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
