
/* ==========================================================
   DELTA STUDY
   MISSÃO 17.1 — MENTOR INTELIGENTE
   Versão 1.0
   Motor independente de análise de desempenho
   ========================================================== */

(() => {

    "use strict";

    let DS = null;
    let initialized = false;
    let selectedPeriod = 30;
    let currentAnalysis = null;

    const CONFIG = {
        minimumQuestions: 20,
        excellentAccuracy: 85,
        goodAccuracy: 75,
        regularAccuracy: 60,
        targetConsistency: 80,
        defaultReadingSpeed: 10
    };

    const TYPES = {
        theory: "Doutrina / PDF",
        law: "Lei seca",
        jurisprudence: "Jurisprudência",
        questions: "Questões",
        review: "Revisões",
        simulation: "Simulados"
    };

    const $ = id => document.getElementById(id);

    const arr = value =>
        Array.isArray(value) ? value : [];

    const num = value => {
        const n = Number(value);
        return Number.isFinite(n)
            ? Math.max(0, n)
            : 0;
    };

    const state = () => DS.getState();

    const esc = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[char]));

    function percentage(value, total) {
        return total > 0
            ? value / total * 100
            : null;
    }

    function percent(value) {
        if (value === null || !Number.isFinite(value)) {
            return "—";
        }

        return value.toLocaleString("pt-BR", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
        }) + "%";
    }

    function minutesLabel(value) {

        const minutes = Math.round(num(value));
        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;

        return `${hours}h ${String(remaining).padStart(2, "0")}min`;
    }

    function normalize(value) {

        return String(value ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function dateValue(value) {

        if (!value) return "";

        const text = String(value);

        return /^\d{4}-\d{2}-\d{2}/.test(text)
            ? text.slice(0, 10)
            : "";
    }

    function today() {

        if (typeof DS.today === "function") {
            return DS.today();
        }

        const date = new Date();

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function addDays(value, days) {

        const date = new Date(value + "T12:00:00");

        date.setDate(date.getDate() + days);

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function dateLabel(value) {

        const date = dateValue(value);

        if (!date) return "—";

        return date.split("-").reverse().join("/");
    }

    function periodRange(days) {

        return {
            start: addDays(today(), -(days - 1)),
            end: today(),
            days
        };
    }

    function inPeriod(value, range) {

        const date = dateValue(value);

        return Boolean(
            date &&
            date >= range.start &&
            date <= range.end
        );
    }

    function recordDate(record) {

        return record.date ||
            record.studyDate ||
            record.completedAt ||
            record.createdAt ||
            "";
    }

    function subjectName(id) {

        const subject = arr(state().subjects)
            .find(item => String(item.id) === String(id));

        return subject?.name || "Sem disciplina";
    }

    /* ======================================================
       LEITURA DO HISTÓRICO
       ====================================================== */

    function getLogs(range) {

        return arr(state().studyLogs)
            .filter(item => inPeriod(recordDate(item), range));
    }

    function getQuestions(range) {

        return arr(state().questions)
            .filter(item => inPeriod(recordDate(item), range));
    }

    function getSimulations(range) {

        return arr(state().simulations)
            .filter(item => inPeriod(recordDate(item), range));
    }

    function getPlanning(range) {

        return arr(state().planning)
            .filter(item => inPeriod(item.date, range));
    }

    function matchesSubject(record, subject) {

        if (
            record.subjectId != null &&
            String(record.subjectId) === String(subject.id)
        ) {
            return true;
        }

        const name = record.subjectName ||
            record.discipline ||
            record.disc ||
            "";

        return Boolean(
            name &&
            normalize(name) === normalize(subject.name)
        );
    }

    /* ======================================================
       ANÁLISE DAS HORAS DE ESTUDO
       ====================================================== */

    function analyzeTime(range) {

        const logs = getLogs(range);
        const planning = getPlanning(range);

        let actualMinutes = 0;
        let plannedMinutes = 0;
        let completedTasks = 0;
        let totalTasks = 0;

        const studiedDays = new Set();
        const plannedDays = new Set();

        const distribution = {};

        Object.keys(TYPES).forEach(type => {
            distribution[type] = 0;
        });

        logs.forEach(log => {

            const minutes = num(log.minutes);

            actualMinutes += minutes;

            if (minutes > 0) {

                const date = dateValue(recordDate(log));

                if (date) studiedDays.add(date);
            }

            const type = log.type || "other";

            distribution[type] =
                (distribution[type] || 0) + minutes;
        });

        planning.forEach(day => {

            if (day.type === "rest") return;

            const tasks = arr(day.tasks);

            const dayMinutes = tasks.length
                ? tasks.reduce(
                    (sum, task) =>
                        sum + num(task.plannedMinutes),
                    0
                )
                : num(day.availableMinutes);

            plannedMinutes += dayMinutes;

            if (dayMinutes > 0) {
                plannedDays.add(day.date);
            }

            tasks.forEach(task => {

                totalTasks++;

                if (task.completed === true) {
                    completedTasks++;
                }
            });
        });

        const attendedPlannedDays =
            [...plannedDays].filter(
                date => studiedDays.has(date)
            ).length;

        return {

            actualMinutes,
            plannedMinutes,

            studiedDays: studiedDays.size,
            plannedDays: plannedDays.size,

            completedTasks,
            totalTasks,

            adherence: percentage(
                actualMinutes,
                plannedMinutes
            ),

            consistency: percentage(
                attendedPlannedDays,
                plannedDays.size
            ),

            taskCompletion: percentage(
                completedTasks,
                totalTasks
            ),

            dailyAverage: studiedDays.size
                ? actualMinutes / studiedDays.size
                : 0,

            distribution
        };
    }

    /* ======================================================
       ANÁLISE DAS QUESTÕES
       ====================================================== */

    function analyzeQuestions(range) {

        const records = getQuestions(range);

        let correct = 0;
        let wrong = 0;
        let blank = 0;

        records.forEach(record => {

            correct += num(record.correct);
            wrong += num(record.wrong);
            blank += num(record.blank);
        });

        const answered = correct + wrong;
        const total = answered + blank;

        return {

            sessions: records.length,
            correct,
            wrong,
            blank,
            answered,
            total,

            accuracy: percentage(
                correct,
                answered
            ),

            overallAccuracy: percentage(
                correct,
                total
            )
        };
    }

    /* ======================================================
       CLASSIFICAÇÃO DE DESEMPENHO
       ====================================================== */

    function classify(accuracy, total) {

        if (total < CONFIG.minimumQuestions) {

            return {
                label: "Amostra insuficiente",
                color: "#8294ab",
                priority: 2
            };
        }

        if (accuracy >= CONFIG.excellentAccuracy) {

            return {
                label: "Excelente",
                color: "#36b584",
                priority: 1
            };
        }

        if (accuracy >= CONFIG.goodAccuracy) {

            return {
                label: "Bom desempenho",
                color: "#36b584",
                priority: 2
            };
        }

        if (accuracy >= CONFIG.regularAccuracy) {

            return {
                label: "Atenção",
                color: "#d8b66a",
                priority: 3
            };
        }

        return {
            label: "Prioridade elevada",
            color: "#ef6464",
            priority: 4
        };
    }

    /* ======================================================
       ANÁLISE POR DISCIPLINA
       ====================================================== */

    function analyzeSubjects(range) {

        const subjects = arr(state().subjects);
        const questions = getQuestions(range);
        const logs = getLogs(range);
        const planning = getPlanning(range);

        return subjects.map(subject => {

            const records = questions.filter(
                record => matchesSubject(record, subject)
            );

            const subjectLogs = logs.filter(
                record => matchesSubject(record, subject)
            );

            let correct = 0;
            let wrong = 0;
            let blank = 0;
            let actualMinutes = 0;
            let plannedMinutes = 0;

            records.forEach(record => {

                correct += num(record.correct);
                wrong += num(record.wrong);
                blank += num(record.blank);
            });

            subjectLogs.forEach(log => {

                actualMinutes += num(log.minutes);
            });

            planning.filter(
                day => matchesSubject(day, subject)
            ).forEach(day => {

                plannedMinutes += arr(day.tasks)
                    .reduce(
                        (sum, task) =>
                            sum + num(task.plannedMinutes),
                        0
                    );
            });

            const answered = correct + wrong;

            const accuracy = percentage(
                correct,
                answered
            );

            const classification = classify(
                accuracy,
                answered
            );

            const allStudyDates = arr(state().studyLogs)
                .filter(
                    log =>
                        matchesSubject(log, subject) &&
                        num(log.minutes) > 0
                )
                .map(log => dateValue(recordDate(log)))
                .filter(date => date && date <= today())
                .sort();

            return {

                id: subject.id,
                name: subject.name,
                active: subject.active !== false,

                currentPriority: subject.priority || 2,

                recommendedPriority:
                    classification.priority,

                correct,
                wrong,
                blank,
                answered,

                accuracy,
                actualMinutes,
                plannedMinutes,

                classification,

                lastStudy:
                    allStudyDates.at(-1) || null
            };

        }).sort((a, b) => {

            if (a.active !== b.active) {
                return a.active ? -1 : 1;
            }

            return b.recommendedPriority -
                a.recommendedPriority ||
                (a.accuracy ?? 100) -
                (b.accuracy ?? 100);
        });
    }

    /* ======================================================
       ANÁLISE POR ASSUNTO
       ====================================================== */

    function analyzeTopics(range) {

        const groups = new Map();

        getQuestions(range).forEach(record => {

            const topic = String(
                record.topic ||
                record.subjectTopic ||
                ""
            ).trim();

            if (!topic) return;

            const discipline =
                record.subjectName ||
                record.discipline ||
                subjectName(record.subjectId);

            const key =
                normalize(discipline) +
                "|" +
                normalize(topic);

            if (!groups.has(key)) {

                groups.set(key, {
                    discipline,
                    topic,
                    correct: 0,
                    wrong: 0
                });
            }

            const group = groups.get(key);

            group.correct += num(record.correct);
            group.wrong += num(record.wrong);
        });

        return [...groups.values()]
            .map(group => {

                const total =
                    group.correct + group.wrong;

                return {
                    ...group,
                    total,
                    accuracy: percentage(
                        group.correct,
                        total
                    )
                };
            })
            .filter(group => group.wrong > 0)
            .sort((a, b) =>
                b.wrong - a.wrong ||
                (a.accuracy ?? 100) -
                (b.accuracy ?? 100)
            )
            .slice(0, 10);
    }

    /* ======================================================
       ANÁLISE DOS SIMULADOS
       ====================================================== */

    function analyzeSimulations(range) {

        const records = getSimulations(range)
            .map(record => {

                const correct = num(record.correct);
                const wrong = num(record.wrong);
                const blank = num(record.blank);

                const total =
                    correct + wrong + blank;

                return {

                    name: record.name || "Simulado",

                    date: dateValue(
                        recordDate(record)
                    ),

                    correct,
                    wrong,
                    blank,
                    total,

                    accuracy: percentage(
                        correct,
                        total
                    ),

                    minutes: num(record.minutes)
                };
            })
            .filter(record => record.total > 0)
            .sort((a, b) =>
                a.date.localeCompare(b.date)
            );

        const totalQuestions = records.reduce(
            (sum, record) => sum + record.total,
            0
        );

        const totalCorrect = records.reduce(
            (sum, record) => sum + record.correct,
            0
        );

        const first = records[0] || null;

        const last =
            records[records.length - 1] || null;

        const previous =
            records[records.length - 2] || null;

        const best = records.length
            ? Math.max(
                ...records.map(record => record.accuracy)
            )
            : null;

        return {

            count: records.length,
            records,
            first,
            last,
            previous,
            best,

            average: percentage(
                totalCorrect,
                totalQuestions
            ),

            evolution: first && last && records.length > 1
                ? last.accuracy - first.accuracy
                : null,

            lastEvolution: previous && last
                ? last.accuracy - previous.accuracy
                : null
        };
    }

    /* ======================================================
       ANÁLISE DOS MATERIAIS
       ====================================================== */

    function analyzeMaterials() {

        const activeSubjects = new Set(

            arr(state().subjects)
                .filter(item => item.active !== false)
                .map(item => String(item.id))
        );

        const contents = arr(state().contents)
            .filter(item =>
                activeSubjects.has(String(item.subjectId))
            );

        let completed = 0;
        let pending = 0;
        let totalPages = 0;
        let remainingPages = 0;
        let unknownPages = 0;

        contents.forEach(content => {

            const isCompleted =
                content.completed === true;

            if (isCompleted) {
                completed++;
            } else {
                pending++;
            }

            const start = Number(content.startPage);
            const end = Number(content.endPage);

            if (
                !Number.isInteger(start) ||
                !Number.isInteger(end) ||
                start < 1 ||
                end < start
            ) {

                if (!isCompleted) unknownPages++;

                return;
            }

            const pages = end - start + 1;

            totalPages += pages;

            if (isCompleted) return;

            const last =
                content.lastPage != null &&
                Number.isFinite(Number(content.lastPage))
                    ? Number(content.lastPage)
                    : start - 1;

            const remaining = Math.max(
                0,
                end - Math.max(start - 1, last)
            );

            remainingPages += remaining;
        });

        const readingSpeed = Math.max(
            1,
            num(state().settings?.readingSpeed) ||
                CONFIG.defaultReadingSpeed
        );

        return {

            total: contents.length,
            completed,
            pending,
            totalPages,
            remainingPages,
            unknownPages,
            readingSpeed,

            estimatedHours:
                remainingPages / readingSpeed,

            progress: percentage(
                completed,
                contents.length
            )
        };
    }

    /* ======================================================
       CARGA HORÁRIA SEMANAL
       ====================================================== */

    function analyzeWeeklyAvailability() {

        const settings = state().settings || {};

        const availability =
            settings.availability || {};

        const days = [
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
            "saturday",
            "sunday"
        ];

        let weeklyMinutes = 0;
        let theoryMinutes = 0;
        let studyDays = 0;

        const jurisprudenceMinutes = num(
            settings.jurisprudenceMinutes ?? 60
        );

        const questionsMinutes = num(
            settings.questionsMinutes ?? 60
        );

        const theoryPercentage = Math.min(
            100,
            num(settings.theoryPercentage ?? 67)
        );

        days.forEach(day => {

            const minutes =
                num(availability[day]) * 60;

            weeklyMinutes += minutes;

            if (minutes <= 0) return;

            studyDays++;

            const remaining = Math.max(
                0,
                minutes -
                    jurisprudenceMinutes -
                    questionsMinutes
            );

            theoryMinutes +=
                remaining * theoryPercentage / 100;
        });

        return {

            weeklyMinutes,
            theoryMinutes,
            studyDays
        };
    }

    /* ======================================================
       GERAÇÃO DAS RECOMENDAÇÕES
       ====================================================== */

    function generateRecommendations(analysis) {

        const recommendations = [];

        const {
            time,
            questions,
            subjects,
            topics,
            simulations,
            materials
        } = analysis;

        if (
            time.actualMinutes === 0 &&
            questions.total === 0 &&
            simulations.count === 0
        ) {

            recommendations.push({

                level: "info",

                title: "Construção do histórico",

                text:
                    "Ainda não existem dados suficientes " +
                    "neste período. Registre suas sessões " +
                    "de estudo, questões e simulados."
            });
        }

        if (
            time.adherence !== null &&
            time.adherence < CONFIG.targetConsistency
        ) {

            recommendations.push({

                level: "warning",

                title: "Cumprimento da carga horária",

                text:
                    "Você registrou " +
                    minutesLabel(time.actualMinutes) +
                    " de " +
                    minutesLabel(time.plannedMinutes) +
                    " planejados. Ajuste sua rotina à " +
                    "disponibilidade real, sem acumular " +
                    "metas incompatíveis com seus horários."
            });
        }

        if (
            time.consistency !== null &&
            time.consistency < CONFIG.targetConsistency
        ) {

            recommendations.push({

                level: "warning",

                title: "Melhorar a constância",

                text:
                    "Houve estudo registrado em " +
                    percent(time.consistency) +
                    " dos dias planejados. Priorize a " +
                    "regularidade das sessões."
            });
        }

        const weakSubjects = subjects.filter(
            subject =>
                subject.active &&
                subject.answered >= CONFIG.minimumQuestions &&
                subject.accuracy < CONFIG.regularAccuracy
        );

        weakSubjects.slice(0, 3).forEach(subject => {

            recommendations.push({

                level: "danger",

                title: "Priorizar " + subject.name,

                text:
                    "Aproveitamento de " +
                    percent(subject.accuracy) +
                    " em " +
                    subject.answered +
                    " questões respondidas. Reforce a " +
                    "doutrina, a lei seca e os erros " +
                    "recorrentes dessa disciplina."
            });
        });

        const attentionSubjects = subjects.filter(
            subject =>
                subject.active &&
                subject.answered >= CONFIG.minimumQuestions &&
                subject.accuracy >= CONFIG.regularAccuracy &&
                subject.accuracy < CONFIG.goodAccuracy
        );

        attentionSubjects.slice(0, 2).forEach(subject => {

            recommendations.push({

                level: "warning",

                title: "Reforçar " + subject.name,

                text:
                    "Aproveitamento de " +
                    percent(subject.accuracy) +
                    ". Direcione parte das próximas " +
                    "sessões aos assuntos com maior " +
                    "quantidade de erros."
            });
        });

        const insufficientSubjects = subjects.filter(
            subject =>
                subject.active &&
                subject.answered < CONFIG.minimumQuestions
        );

        if (insufficientSubjects.length) {

            recommendations.push({

                level: "info",

                title: "Ampliar a amostra de questões",

                text:
                    insufficientSubjects.length +
                    " disciplina(s) ainda possuem menos " +
                    "de 20 questões respondidas no período. " +
                    "Evite alterar suas prioridades apenas " +
                    "com base em amostras pequenas."
            });
        }

        if (topics.length) {

            const topic = topics[0];

            recommendations.push({

                level: "warning",

                title: "Assunto com mais erros registrados",

                text:
                    topic.discipline +
                    " — " +
                    topic.topic +
                    ": " +
                    topic.wrong +
                    " erro(s). Consulte o Caderno de erros " +
                    "e revise os fundamentos correspondentes."
            });
        }

        if (
            simulations.lastEvolution !== null &&
            simulations.lastEvolution < 0
        ) {

            recommendations.push({

                level: "warning",

                title: "Queda no último simulado",

                text:
                    "O aproveitamento caiu " +
                    Math.abs(simulations.lastEvolution)
                        .toFixed(1)
                        .replace(".", ",") +
                    " pontos percentuais. Compare a " +
                    "dificuldade, os assuntos e as " +
                    "questões deixadas em branco."
            });
        }

        if (
            simulations.lastEvolution !== null &&
            simulations.lastEvolution > 0
        ) {

            recommendations.push({

                level: "success",

                title: "Evolução nos simulados",

                text:
                    "O último resultado aumentou " +
                    simulations.lastEvolution
                        .toFixed(1)
                        .replace(".", ",") +
                    " pontos percentuais em relação ao " +
                    "simulado anterior."
            });
        }

        if (
            questions.answered >= CONFIG.minimumQuestions &&
            questions.accuracy >= CONFIG.excellentAccuracy
        ) {

            recommendations.push({

                level: "success",

                title: "Excelente aproveitamento geral",

                text:
                    "Você atingiu " +
                    percent(questions.accuracy) +
                    " de acertos nas questões respondidas. " +
                    "Mantenha as revisões e aumente " +
                    "gradualmente a dificuldade."
            });
        }

        if (materials.pending > 0) {

            recommendations.push({

                level: "info",

                title: "Continuidade dos materiais",

                text:
                    "Existem " +
                    materials.pending +
                    " conteúdos pendentes nas disciplinas " +
                    "ativas. Priorize a sequência dos PDFs " +
                    "sem abandonar as revisões."
            });
        }

        if (!recommendations.length) {

            recommendations.push({

                level: "info",

                title: "Manter o planejamento",

                text:
                    "Continue registrando suas atividades. " +
                    "O mentor atualizará o diagnóstico " +
                    "conforme seu histórico evoluir."
            });
        }

        return recommendations;
    }

    /* ======================================================
       MOTOR CENTRAL DE ANÁLISE
       ====================================================== */

    function analyze(days = selectedPeriod) {

        const validDays = [7, 30, 90, 365];

        days = validDays.includes(Number(days))
            ? Number(days)
            : 30;

        const range = periodRange(days);

        const analysis = {

            generatedAt: new Date().toISOString(),

            range,

            time: analyzeTime(range),

            questions: analyzeQuestions(range),

            subjects: analyzeSubjects(range),

            topics: analyzeTopics(range),

            simulations: analyzeSimulations(range),

            materials: analyzeMaterials(),

            weekly: analyzeWeeklyAvailability()
        };

        analysis.recommendations =
            generateRecommendations(analysis);

        analysis.projection = {

            estimatedWeeks:

                analysis.weekly.theoryMinutes > 0

                    ? analysis.materials.estimatedHours /
                        (analysis.weekly.theoryMinutes / 60)

                    : null
        };

        currentAnalysis = analysis;

        return analysis;
    }

    /* ======================================================
       IDENTIDADE VISUAL
       ====================================================== */

    function installStyles() {

        if ($("ds-mentor-styles")) return;

        const style = document.createElement("style");

        style.id = "ds-mentor-styles";

        style.textContent = `
            #ds-mentor-root {
                margin-top: 24px;
            }

            #ds-mentor-root .dm-heading {
                color: #d8b66a;
                margin: 0 0 14px;
                font-size: 21px;
            }

            #ds-mentor-root .dm-muted {
                color: #8294ab;
                font-size: 13px;
                line-height: 1.6;
            }

            #ds-mentor-root .dm-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(180px, 1fr));
                gap: 14px;
                margin: 18px 0;
            }

            #ds-mentor-root .dm-stat {
                background: #101923;
                border: 1px solid #293747;
                border-radius: 12px;
                padding: 20px 14px;
                text-align: center;
            }

            #ds-mentor-root .dm-stat-label {
                color: #9fb0c5;
                font-size: 13px;
            }

            #ds-mentor-root .dm-stat-value {
                color: #d8b66a;
                font-size: 25px;
                font-weight: 700;
                margin: 10px 0;
            }

            #ds-mentor-root .dm-section {
                margin-top: 22px;
                background: #151f2e;
                border: 1px solid #293747;
                border-radius: 14px;
                padding: 22px;
            }

            #ds-mentor-root .dm-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
            }

            #ds-mentor-root .dm-toolbar {
                display: flex;
                align-items: end;
                flex-wrap: wrap;
                gap: 14px;
                margin: 20px 0;
            }

            #ds-mentor-root .dm-toolbar label {
                flex: 1;
                min-width: 180px;
            }

            #ds-mentor-root .dm-bar {
                background: #293747;
                height: 9px;
                border-radius: 10px;
                overflow: hidden;
                margin: 10px 0;
            }

            #ds-mentor-root .dm-fill {
                height: 100%;
                border-radius: 10px;
            }

            #ds-mentor-root .dm-subject {
                padding: 16px 0;
                border-bottom: 1px solid #293747;
            }

            #ds-mentor-root .dm-subject:last-child {
                border-bottom: none;
            }

            #ds-mentor-root .dm-recommendation {
                padding: 16px;
                margin-top: 12px;
                border-radius: 8px;
                border-left: 4px solid #5795e5;
                background: #101923;
                line-height: 1.7;
            }

            #ds-mentor-root .dm-recommendation.warning {
                border-left-color: #d8b66a;
            }

            #ds-mentor-root .dm-recommendation.danger {
                border-left-color: #ef6464;
            }

            #ds-mentor-root .dm-recommendation.success {
                border-left-color: #36b584;
            }

            #ds-mentor-root .dm-recommendation strong {
                display: block;
                margin-bottom: 6px;
            }

            #ds-mentor-root .dm-table {
                overflow-x: auto;
                margin-top: 15px;
            }

            #ds-mentor-root table {
                width: 100%;
                border-collapse: collapse;
                min-width: 550px;
            }

            #ds-mentor-root th,
            #ds-mentor-root td {
                text-align: left;
                padding: 13px 10px;
                border-bottom: 1px solid #293747;
            }

            #ds-mentor-root th {
                color: #d8b66a;
            }

            @media (max-width: 600px) {

                #ds-mentor-root .dm-section {
                    padding: 15px;
                }

                #ds-mentor-root .dm-grid {
                    grid-template-columns: 1fr 1fr;
                }

                #ds-mentor-root .dm-stat-value {
                    font-size: 20px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ======================================================
       COMPONENTES VISUAIS
       ====================================================== */

    function statCard(label, value, detail = "") {

        return `
            <div class="dm-stat">

                <div class="dm-stat-label">
                    ${esc(label)}
                </div>

                <div class="dm-stat-value">
                    ${esc(value)}
                </div>

                <div class="dm-muted">
                    ${esc(detail)}
                </div>

            </div>
        `;
    }

    function progressBar(value, color = "#d8b66a") {

        const width = Math.min(
            100,
            Math.max(0, num(value))
        );

        return `
            <div class="dm-bar">
                <div
                    class="dm-fill"
                    style="
                        width:${width}%;
                        background:${color};
                    "
                ></div>
            </div>
        `;
    }

    /* ======================================================
       PAINEL DE DIAGNÓSTICO
       ====================================================== */

    function renderOverview(analysis) {

        const { time, questions, weekly } = analysis;

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Diagnóstico da preparação
                </h3>

                <p class="dm-muted">
                    ${dateLabel(analysis.range.start)}
                    até
                    ${dateLabel(analysis.range.end)}
                </p>

                <div class="dm-grid">

                    ${statCard(
                        "Horas estudadas",
                        minutesLabel(time.actualMinutes),
                        "Tempo efetivamente registrado"
                    )}

                    ${statCard(
                        "Horas planejadas",
                        minutesLabel(time.plannedMinutes),
                        "Planejamento até a data atual"
                    )}

                    ${statCard(
                        "Cumprimento da meta",
                        percent(time.adherence),
                        "Horas realizadas / planejadas"
                    )}

                    ${statCard(
                        "Constância",
                        percent(time.consistency),
                        "Dias estudados / planejados"
                    )}

                    ${statCard(
                        "Questões respondidas",
                        questions.answered,
                        "Sem questões em branco"
                    )}

                    ${statCard(
                        "Aproveitamento",
                        percent(questions.accuracy),
                        "Acertos sobre respondidas"
                    )}

                    ${statCard(
                        "Tarefas finalizadas",
                        time.completedTasks +
                            "/" +
                            time.totalTasks,
                        "Conclusão manual"
                    )}

                    ${statCard(
                        "Carga semanal",
                        minutesLabel(weekly.weeklyMinutes),
                        "Disponibilidade configurada"
                    )}

                </div>

                <p class="dm-muted">
                    Aproveitamento não utiliza pontos líquidos.
                    Simulados são analisados separadamente.
                </p>

            </div>
        `;
    }

    /* ======================================================
       PAINEL POR DISCIPLINA
       ====================================================== */

    function renderSubjects(analysis) {

        const subjects = analysis.subjects;

        if (!subjects.length) {

            return `
                <div class="dm-section">

                    <h3 class="dm-heading">
                        Desempenho por disciplina
                    </h3>

                    <p class="dm-muted">
                        Nenhuma disciplina cadastrada.
                    </p>

                </div>
            `;
        }

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Desempenho por disciplina
                </h3>

                <p class="dm-muted">
                    Diagnóstico com base nas questões
                    registradas durante o período.
                    Mínimo de 20 questões respondidas
                    para classificação de desempenho.
                </p>

                ${subjects.map(subject => `

                    <div class="dm-subject">

                        <div class="dm-row">

                            <strong>
                                ${esc(subject.name)}
                                ${subject.active
                                    ? ""
                                    : " — Inativa"}
                            </strong>

                            <strong style="
                                color:${subject.classification.color}
                            ">
                                ${percent(subject.accuracy)}
                            </strong>

                        </div>

                        ${progressBar(
                            subject.accuracy,
                            subject.classification.color
                        )}

                        <div class="dm-row dm-muted">

                            <span>
                                ${subject.answered}
                                respondidas
                            </span>

                            <span>
                                ${subject.correct} acertos
                            </span>

                            <span>
                                ${subject.wrong} erros
                            </span>

                            <span>
                                ${minutesLabel(
                                    subject.actualMinutes
                                )}
                            </span>

                        </div>

                        <div class="dm-row dm-muted">

                            <span style="
                                color:${subject.classification.color}
                            ">
                                ${esc(
                                    subject.classification.label
                                )}
                            </span>

                            <span>
                                Último estudo:
                                ${dateLabel(subject.lastStudy)}
                            </span>

                        </div>

                    </div>

                `).join("")}

            </div>
        `;
    }

    /* ======================================================
       PAINEL DE ASSUNTOS
       ====================================================== */

    function renderTopics(analysis) {

        const topics = analysis.topics;

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Assuntos com maior dificuldade
                </h3>

                <p class="dm-muted">
                    Ranking por quantidade de erros
                    registrados no histórico de questões.
                </p>

                ${topics.length ? `

                    <div class="dm-table">

                        <table>

                            <thead>
                                <tr>
                                    <th>Disciplina</th>
                                    <th>Assunto</th>
                                    <th>Erros</th>
                                    <th>Acertos</th>
                                </tr>
                            </thead>

                            <tbody>

                                ${topics.map(topic => `

                                    <tr>

                                        <td>
                                            ${esc(topic.discipline)}
                                        </td>

                                        <td>
                                            ${esc(topic.topic)}
                                        </td>

                                        <td style="color:#ef6464">
                                            ${topic.wrong}
                                        </td>

                                        <td>
                                            ${percent(topic.accuracy)}
                                        </td>

                                    </tr>

                                `).join("")}

                            </tbody>

                        </table>

                    </div>

                ` : `

                    <p class="dm-muted">
                        Nenhum erro com assunto identificado
                        foi encontrado neste período.
                    </p>

                `}

            </div>
        `;
    }

    /* ======================================================
       PAINEL DE SIMULADOS
       ====================================================== */

    function evolutionLabel(value) {

        if (value === null) return "—";

        const signal = value > 0 ? "+" : "";

        return signal +
            value.toFixed(1).replace(".", ",") +
            " p.p.";
    }

    function renderSimulations(analysis) {

        const simulation = analysis.simulations;

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Evolução nos simulados
                </h3>

                <div class="dm-grid">

                    ${statCard(
                        "Simulados realizados",
                        simulation.count
                    )}

                    ${statCard(
                        "Aproveitamento médio",
                        percent(simulation.average),
                        "Acertos sobre o total de itens"
                    )}

                    ${statCard(
                        "Melhor resultado",
                        percent(simulation.best)
                    )}

                    ${statCard(
                        "Último resultado",
                        percent(
                            simulation.last?.accuracy ?? null
                        )
                    )}

                    ${statCard(
                        "Evolução no período",
                        evolutionLabel(simulation.evolution),
                        "Primeiro x último simulado"
                    )}

                    ${statCard(
                        "Última variação",
                        evolutionLabel(
                            simulation.lastEvolution
                        ),
                        "Comparação com o anterior"
                    )}

                </div>

                ${simulation.records.slice(-10).map(record => `

                    <div class="dm-subject">

                        <div class="dm-row">

                            <strong>
                                ${esc(record.name)}
                            </strong>

                            <strong>
                                ${percent(record.accuracy)}
                            </strong>

                        </div>

                        ${progressBar(record.accuracy)}

                        <div class="dm-row dm-muted">

                            <span>
                                ${dateLabel(record.date)}
                            </span>

                            <span>
                                ${record.correct} acertos
                            </span>

                            <span>
                                ${record.wrong} erros
                            </span>

                            <span>
                                ${record.blank} em branco
                            </span>

                        </div>

                    </div>

                `).join("")}

                <p class="dm-muted">
                    A comparação entre simulados deve
                    considerar diferenças de dificuldade,
                    conteúdo e quantidade de questões.
                </p>

            </div>
        `;
    }

    /* ======================================================
       DISTRIBUIÇÃO DO TEMPO
       ====================================================== */

    function renderDistribution(analysis) {

        const total = analysis.time.actualMinutes;

        const distribution =
            analysis.time.distribution;

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Distribuição do tempo estudado
                </h3>

                ${Object.entries(distribution).map(
                    ([type, minutes]) => `

                        <div class="dm-subject">

                            <div class="dm-row">

                                <span>
                                    ${esc(TYPES[type] || type)}
                                </span>

                                <strong>
                                    ${minutesLabel(minutes)}
                                </strong>

                            </div>

                            ${progressBar(
                                percentage(minutes, total)
                            )}

                            <span class="dm-muted">
                                ${percent(
                                    percentage(minutes, total)
                                )}
                                do tempo registrado
                            </span>

                        </div>

                    `
                ).join("")}

            </div>
        `;
    }

    /* ======================================================
       PROJEÇÃO DE CONCLUSÃO
       ====================================================== */

    function renderProjection(analysis) {

        const materials = analysis.materials;
        const weeks = analysis.projection.estimatedWeeks;

        const weekLabel = weeks === null

            ? "—"

            : weeks.toLocaleString("pt-BR", {
                maximumFractionDigits: 1
            }) + " semanas";

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Projeção de conclusão dos materiais
                </h3>

                <div class="dm-grid">

                    ${statCard(
                        "Conteúdos cadastrados",
                        materials.total
                    )}

                    ${statCard(
                        "Conteúdos concluídos",
                        materials.completed
                    )}

                    ${statCard(
                        "Conteúdos pendentes",
                        materials.pending
                    )}

                    ${statCard(
                        "Páginas restantes",
                        materials.remainingPages,
                        "Páginas com intervalo cadastrado"
                    )}

                    ${statCard(
                        "Velocidade de leitura",
                        materials.readingSpeed + " pág/h"
                    )}

                    ${statCard(
                        "Horas restantes de leitura",
                        minutesLabel(
                            materials.estimatedHours * 60
                        )
                    )}

                    ${statCard(
                        "Doutrina por semana",
                        minutesLabel(
                            analysis.weekly.theoryMinutes
                        )
                    )}

                    ${statCard(
                        "Projeção teórica",
                        materials.remainingPages > 0
                            ? weekLabel
                            : "—"
                    )}

                </div>

                <div class="dm-row">

                    <strong>
                        Progresso dos conteúdos
                    </strong>

                    <strong>
                        ${percent(materials.progress)}
                    </strong>

                </div>

                ${progressBar(
                    materials.progress,
                    "#36b584"
                )}

                ${materials.unknownPages > 0 ? `

                    <p class="dm-muted">
                        Atenção:
                        ${materials.unknownPages}
                        conteúdo(s) pendente(s) não possuem
                        intervalos válidos de páginas.
                    </p>

                ` : ""}

                <p class="dm-muted">
                    Estimativa teórica baseada nas páginas
                    restantes, velocidade de leitura e
                    disponibilidade semanal configurada.
                    Não desconta simulados, revisões,
                    imprevistos ou alterações futuras.
                </p>

            </div>
        `;
    }

    /* ======================================================
       RECOMENDAÇÕES PERSONALIZADAS
       ====================================================== */

    function renderRecommendations(analysis) {

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Recomendações do Mentor
                </h3>

                ${analysis.recommendations.map(item => `

                    <div class="
                        dm-recommendation
                        ${esc(item.level)}
                    ">

                        <strong>
                            ${esc(item.title)}
                        </strong>

                        <div>
                            ${esc(item.text)}
                        </div>

                    </div>

                `).join("")}

                <p class="dm-muted" style="margin-top:16px">

                    As recomendações são geradas por
                    regras de análise de desempenho.

                    Nenhuma disciplina ou tarefa é
                    modificada automaticamente.

                </p>

            </div>
        `;
    }

    /* ======================================================
       PRIORIDADES RECOMENDADAS
       ====================================================== */

    function renderPriorities(analysis) {

        const subjects = analysis.subjects.filter(
            subject => subject.active
        );

        const labels = {
            1: "Baixa",
            2: "Normal",
            3: "Alta",
            4: "Muito alta"
        };

        return `
            <div class="dm-section">

                <h3 class="dm-heading">
                    Prioridades sugeridas
                </h3>

                <p class="dm-muted">
                    Sugestões para avaliação.
                    O planejamento atual será preservado.
                </p>

                ${subjects.length ? `

                    <div class="dm-table">

                        <table>

                            <thead>
                                <tr>
                                    <th>Disciplina</th>
                                    <th>Atual</th>
                                    <th>Sugerida</th>
                                </tr>
                            </thead>

                            <tbody>

                                ${subjects.map(subject => `

                                    <tr>

                                        <td>
                                            ${esc(subject.name)}
                                        </td>

                                        <td>
                                            ${esc(
                                                labels[
                                                    subject.currentPriority
                                                ] || "Normal"
                                            )}
                                        </td>

                                        <td style="
                                            color:${subject.classification.color}
                                        ">

                                            ${subject.answered <
                                                CONFIG.minimumQuestions

                                                ? "Manter atual"

                                                : esc(
                                                    labels[
                                                        subject.recommendedPriority
                                                    ]
                                                )
                                            }

                                        </td>

                                    </tr>

                                `).join("")}

                            </tbody>

                        </table>

                    </div>

                ` : `

                    <p class="dm-muted">
                        Nenhuma disciplina ativa.
                    </p>

                `}

            </div>
        `;
    }

    /* ======================================================
       CRIAÇÃO DO PAINEL
       ====================================================== */

    function ensurePanel() {

        let root = $("ds-mentor-root");

        if (root) return root;

        const page = $("mentor");

        if (!page) return null;

        root = document.createElement("div");

        root.id = "ds-mentor-root";

        root.innerHTML = `

            <div class="dm-section">

                <h2 class="dm-heading">
                    Mentor inteligente — Delta Study
                </h2>

                <p class="dm-muted">
                    Análise estratégica da sua preparação
                    para concursos públicos.
                </p>

                <div class="dm-toolbar">

                    <label>

                        Período de análise

                        <select id="ds-mentor-period">

                            <option value="7">
                                Últimos 7 dias
                            </option>

                            <option value="30" selected>
                                Últimos 30 dias
                            </option>

                            <option value="90">
                                Últimos 90 dias
                            </option>

                            <option value="365">
                                Últimos 365 dias
                            </option>

                        </select>

                    </label>

                    <button
                        type="button"
                        class="primary-button"
                        id="ds-mentor-refresh"
                    >
                        Atualizar diagnóstico
                    </button>

                </div>

                <p
                    class="dm-muted"
                    id="ds-mentor-status"
                    role="status"
                    aria-live="polite"
                ></p>

            </div>

            <div id="ds-mentor-results"></div>
        `;

        page.appendChild(root);

        $("ds-mentor-period")
            .addEventListener("change", event => {

                selectedPeriod = Number(
                    event.target.value
                );

                render();
            });

        $("ds-mentor-refresh")
            .addEventListener("click", () => {

                render();

                if (typeof DS.notify === "function") {

                    DS.notify(
                        "Diagnóstico do mentor atualizado."
                    );
                }
            });

        return root;
    }

    /* ======================================================
       RENDERIZAÇÃO CENTRAL
       ====================================================== */

    function render() {

        if (!DS) return null;

        const root = ensurePanel();

        if (!root) return null;

        const results = $("ds-mentor-results");

        if (!results) return null;

        try {

            const analysis = analyze(selectedPeriod);

            results.innerHTML = [

                renderOverview(analysis),

                renderRecommendations(analysis),

                renderSubjects(analysis),

                renderTopics(analysis),

                renderSimulations(analysis),

                renderDistribution(analysis),

                renderPriorities(analysis),

                renderProjection(analysis)

            ].join("");

            const status = $("ds-mentor-status");

            if (status) {

                status.textContent =
                    "Última análise: " +
                    new Date().toLocaleString("pt-BR");
            }

            return analysis;

        } catch (error) {

            console.error(
                "Delta Study — Erro no mentor:",
                error
            );

            results.textContent =
                "Não foi possível gerar o diagnóstico. " +
                "Consulte o console do navegador.";

            return null;
        }
    }

    /* ======================================================
       INTEGRAÇÃO COM OS MÓDULOS EXISTENTES
       ====================================================== */

    function refreshIfVisible() {

        const page = $("mentor");

        if (
            page &&
            page.classList.contains("active")
        ) {
            render();
        }
    }

    function init() {

        if (initialized) return;

        DS = window.DeltaStudy;

        if (
            !DS ||
            typeof DS.getState !== "function"
        ) {
            return;
        }

        initialized = true;

        installStyles();

        ensurePanel();

        document.addEventListener(
            "delta:updated",
            refreshIfVisible
        );

        document.addEventListener(
            "delta:page",
            event => {

                if (event.detail?.page === "mentor") {
                    render();
                }
            }
        );

        window.addEventListener(
            "storage",
            refreshIfVisible
        );

        const legacyButton =
            $("analyze-performance");

        if (legacyButton) {

            legacyButton.addEventListener(
                "click",
                () => render()
            );
        }

        refreshIfVisible();

        console.log(
            "DELTA STUDY — Mentor inteligente 1.0 carregado."
        );
    }

    /* ======================================================
       API PÚBLICA
       Preparação para as próximas missões
       ====================================================== */

    window.DeltaMentor = {

        version: "1.0.0",

        init,

        analyze,

        render,

        getAnalysis: () => currentAnalysis,

        getRecommendations: () =>
            analyze(selectedPeriod).recommendations,

        getSubjectAnalysis: () =>
            analyze(selectedPeriod).subjects,

        getProjection: () =>
            analyze(selectedPeriod).projection,

        getConfig: () => ({ ...CONFIG })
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

/* ==========================================================
   FIM DO MÓDULO MENTOR INTELIGENTE
   DELTA STUDY — MISSÃO 17.1
   ========================================================== */
