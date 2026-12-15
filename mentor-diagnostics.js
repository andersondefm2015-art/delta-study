
/* ==========================================================
   DELTA STUDY
   MISSAO 17.2 - DIAGNOSTICO AVANCADO
   Arquivo: mentor-diagnostics.js
   Versao: 1.0
   ========================================================== */

(() => {
    "use strict";

    let DS;
    let initialized = false;
    let currentReport = null;
    let refreshTimer = null;

    const ROOT_ID = "mentor-diagnostics-root";

    const CONFIG = Object.freeze({
        minimumQuestions: 20,
        weakAccuracy: 60,
        regularAccuracy: 75,
        strongAccuracy: 85,
        neglectedDays: 14,
        criticalNeglectedDays: 30,
        defaultPeriod: 30,
        upcomingDays: 7
    });

    const WEIGHTS = Object.freeze({
        accuracy: 0.60,
        mastery: 0.25,
        contents: 0.15
    });

    const filters = {
        period: 30,
        subject: "all",
        search: ""
    };

    const $ = id => document.getElementById(id);

    const arr = value =>
        Array.isArray(value) ? value : [];

    const num = value => {
        const n = Number(value);
        return Number.isFinite(n) ? Math.max(0, n) : 0;
    };

    const clamp = (value, min = 0, max = 100) =>
        Math.min(max, Math.max(min, value));

    const sum = (items, getter) =>
        arr(items).reduce((total, item) => {
            return total + num(getter(item));
        }, 0);

    const esc = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    const normalize = value =>
        String(value ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();

    const pct = (part, total) =>
        total > 0 ? part / total * 100 : null;

    const formatPct = value =>
        value === null || !Number.isFinite(value)
            ? "—"
            : value.toLocaleString("pt-BR", {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1
            }) + "%";

    const formatNumber = value =>
        num(value).toLocaleString("pt-BR");

    const state = () => DS.getState();

    /* ======================================================
       01 - DATAS
       ====================================================== */

    function today() {
        return DS.today();
    }

    function dateOnly(value) {
        const text = String(value || "");
        return /^\d{4}-\d{2}-\d{2}/.test(text)
            ? text.slice(0, 10)
            : "";
    }

    function addDays(date, amount) {
        const d = new Date(date + "T12:00:00");
        d.setDate(d.getDate() + amount);

        const year = d.getFullYear();
        const month = String(d.getMonth() + 1)
            .padStart(2, "0");
        const day = String(d.getDate())
            .padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function daysBetween(start, end) {
        if (!start || !end) return null;

        const a = Date.parse(start + "T00:00:00Z");
        const b = Date.parse(end + "T00:00:00Z");

        if (!Number.isFinite(a) || !Number.isFinite(b)) {
            return null;
        }

        return Math.max(
            0,
            Math.round((b - a) / 86400000)
        );
    }

    function formatDate(value) {
        const date = dateOnly(value);

        if (!date) return "—";

        const [year, month, day] = date.split("-");
        return `${day}/${month}/${year}`;
    }

    function formatMinutes(minutes) {
        const value = Math.round(num(minutes));
        const hours = Math.floor(value / 60);
        const rest = value % 60;

        return `${hours}h ${String(rest).padStart(2, "0")}min`;
    }

    function getPeriod() {
        const end = today();

        if (filters.period === 0) {
            return {
                start: "1900-01-01",
                end,
                label: "Todo o historico"
            };
        }

        return {
            start: addDays(end, -(filters.period - 1)),
            end,
            label: `Ultimos ${filters.period} dias`
        };
    }

    function inPeriod(value, period) {
        const date = dateOnly(value);

        return Boolean(
            date &&
            date >= period.start &&
            date <= period.end
        );
    }

    /* ======================================================
       02 - DISCIPLINAS
       ====================================================== */

    function getSubjects() {
        return arr(state().subjects).filter(subject =>
            subject &&
            subject.id &&
            subject.active !== false
        );
    }

    function getSubjectName(subjectId) {
        const subject = arr(state().subjects).find(item =>
            String(item.id) === String(subjectId)
        );

        return subject?.name || "Disciplina nao identificada";
    }

    function resolveSubjectId(value) {
        if (value === null || value === undefined) {
            return null;
        }

        if (typeof value === "object") {
            return resolveSubjectId(
                value.id ||
                value.subjectId ||
                value.name ||
                value.discipline
            );
        }

        const subjects = arr(state().subjects);

        const exact = subjects.find(subject =>
            String(subject.id) === String(value)
        );

        if (exact) return exact.id;

        const name = normalize(value);

        if (!name) return null;

        const byName = subjects.find(subject =>
            normalize(subject.name) === name
        );

        if (byName) return byName.id;

        const aliases = {
            "penal": "direito penal",
            "processo-penal": "direito processual penal",
            "processo penal": "direito processual penal",
            "constitucional": "direito constitucional",
            "administrativo": "direito administrativo",
            "civil": "direito civil",
            "processo-civil": "direito processual civil",
            "ambiental": "direito ambiental",
            "legislacao-especial": "legislacao penal especial",
            "direitos-humanos": "direitos humanos",
            "medicina-legal": "medicina legal"
        };

        const alias = aliases[name];

        if (!alias) return null;

        const found = subjects.find(subject =>
            normalize(subject.name) === alias
        );

        return found?.id || null;
    }

    function belongsTo(item, subjectId) {

    if (!item || subjectId == null) return false;

    const values = [
        item.subjectId,
        item.disciplineId,
        item.subject,
        item.discipline,
        item.disc,
        item.subjectName,
        item.name,
        item.key
    ];

    return values.some(value => {

        if (value == null) return false;

        const resolved = resolveSubjectId(value);

        return resolved != null &&
            String(resolved) === String(subjectId);

    });
}

           // MISSÃO 17.3 — Compatibilidade com simulados inteligentes

        if (item && typeof item === "object") {

            const simulationFields = [
                item.name,
                item.key
            ];

            const matched = simulationFields.some(value => {

                if (!value) return false;

                const resolved = resolveSubjectId(value);

                return resolved !== null &&
                    String(resolved) === String(subjectId);

            });

            if (matched) return true;
        }

        const values = [
            item.subjectId,
            item.disciplineId,
            item.subject,
            item.discipline,
            item.disc,
            item.subjectName
        ];

        return values.some(value =>
            String(resolveSubjectId(value)) ===
            String(subjectId)
        );
    }

    /* ======================================================
       03 - INTEGRACAO COM O CADERNO DE ERROS
       ====================================================== */

    function getErrorEntries() {
        try {
            const api = window.DeltaErrorBook;

            if (typeof api?.getEntries === "function") {
                const entries = api.getEntries();

                if (Array.isArray(entries)) {
                    return {
                        available: true,
                        entries
                    };
                }
            }
        } catch (error) {
            console.warn(
                "Mentor Diagnostics: caderno de erros",
                error
            );
        }

        const notebook = state().errorNotebook;

        if (Array.isArray(notebook)) {
            return {
                available: true,
                entries: notebook
            };
        }

        if (Array.isArray(notebook?.entries)) {
            return {
                available: true,
                entries: notebook.entries
            };
        }

        return {
            available: false,
            entries: []
        };
    }

    function isMastered(entry) {
        return entry.mastered === true ||
            entry.status === "mastered" ||
            entry.status === "dominada";
    }

    function errorStatistics(subjectId, entries) {
        const items = entries.filter(entry =>
            belongsTo(entry, subjectId)
        );

        const mastered = items.filter(isMastered).length;

        return {
            total: items.length,
            pending: items.length - mastered,
            mastered,
            occurrences: sum(items, entry =>
                entry.errorCount
            ),
            attempts: sum(items, entry =>
                entry.reviewAttempts
            ),
            correct: sum(items, entry =>
                entry.reviewCorrect
            ),
            wrong: sum(items, entry =>
                entry.reviewWrong
            ),
            masteryRate: pct(mastered, items.length)
        };
    }

    /* ======================================================
       04 - REVISOES INTELIGENTES DE QUESTOES
       ====================================================== */

    function getReviewEntries() {
        try {
            const api = window.DeltaSmartReviews;

            if (typeof api?.getEntries === "function") {
                const entries = api.getEntries();

                if (Array.isArray(entries)) {
                    return {
                        available: true,
                        entries
                    };
                }
            }
        } catch (error) {
            console.warn(
                "Mentor Diagnostics: revisoes",
                error
            );
        }

        const reviews = state().smartQuestionReviews;

        if (Array.isArray(reviews?.entries)) {
            return {
                available: true,
                entries: reviews.entries
            };
        }

        if (Array.isArray(reviews)) {
            return {
                available: true,
                entries: reviews
            };
        }

        return {
            available: false,
            entries: []
        };
    }

    function getReviewIntervals() {
        try {
            const values =
                window.DeltaSmartReviews?.getIntervals?.();

            if (Array.isArray(values) && values.length) {
                return values.map(num);
            }
        } catch (error) {
            console.warn(error);
        }

        return null;
    }

    function reviewStatistics(subjectId, entries) {
        const now = today();
        const limit = addDays(now, CONFIG.upcomingDays);

        const items = entries.filter(entry =>
            belongsTo(entry, subjectId)
        );

        const result = {
            total: items.length,
            late: 0,
            today: 0,
            upcoming: 0,
            scheduled: 0,
            mastered: 0,
            withoutDate: 0,
            attempts: 0,
            correct: 0,
            wrong: 0
        };

        items.forEach(entry => {
            result.attempts += num(entry.attempts);
            result.correct += num(entry.correct);
            result.wrong += num(entry.wrong);

            if (isMastered(entry)) {
                result.mastered++;
                return;
            }

            const due = dateOnly(
                entry.nextReview ||
                entry.nextReviewDate ||
                entry.dueDate ||
                entry.due
            );

            if (!due) {
                result.withoutDate++;
            } else if (due < now) {
                result.late++;
            } else if (due === now) {
                result.today++;
            } else if (due <= limit) {
                result.upcoming++;
            } else {
                result.scheduled++;
            }
        });

        return result;
    }

    /* ======================================================
       05 - HISTORICO DE QUESTOES
       ====================================================== */

    function questionStatistics(subjectId, period) {
        const records = arr(state().questions).filter(item =>
            belongsTo(item, subjectId) &&
            inPeriod(item.date, period)
        );

        const correct = sum(records, item => item.correct);
        const wrong = sum(records, item => item.wrong);
        const blank = sum(records, item => item.blank);

        const answered = correct + wrong;

        return {
            sessions: records.length,
            correct,
            wrong,
            blank,
            answered,
            total: answered + blank,
            accuracy: pct(correct, answered),
            sufficient: answered >= CONFIG.minimumQuestions
        };
    }

    /* ======================================================
       06 - SIMULADOS POR DISCIPLINA
       ====================================================== */

    function getSimulationBreakdown(simulation) {
        const candidates = [
            simulation.bySubject,
            simulation.subjectResults,
            simulation.subjectBreakdown,
            simulation.byDiscipline,
            simulation.disciplineResults,
            simulation.disciplineBreakdown,
            simulation.porDisciplina,
            simulation.breakdown?.subjects,
            simulation.breakdown?.disciplines
        ];

        for (const candidate of candidates) {
            if (Array.isArray(candidate) && candidate.length) {
                return candidate;
            }

            if (
                candidate &&
                typeof candidate === "object" &&
                !Array.isArray(candidate)
            ) {
                const entries = Object.entries(candidate)
                    .filter(([, value]) =>
                        value &&
                        typeof value === "object" &&
                        !Array.isArray(value)
                    )
                    .map(([name, value]) => ({
                        subject: name,
                        ...value
                    }));

                if (entries.length) return entries;
            }
        }

        return [];
    }

    function simulationStatistics(subjectId, period) {
        const simulations = arr(state().simulations)
            .filter(item => inPeriod(item.date, period));

        let correct = 0;
        let wrong = 0;
        let blank = 0;
        let total = 0;
        let sessions = 0;

        simulations.forEach(simulation => {
            const rows = getSimulationBreakdown(simulation)
                .filter(item => belongsTo(item, subjectId));

            let counted = false;

            rows.forEach(item => {
                const hasCounts =
                    item.correct !== undefined ||
                    item.acertos !== undefined ||
                    item.wrong !== undefined ||
                    item.erros !== undefined;

                if (!hasCounts) return;

                const c = num(item.correct ?? item.acertos);
                const w = num(item.wrong ?? item.erros);
                const b = num(item.blank ?? item.emBranco);

                const t = Math.max(
                    c + w + b,
                    num(item.total)
                );

                if (t === 0) return;

                correct += c;
                wrong += w;
                blank += b;
                total += t;
                counted = true;
            });

            if (counted) sessions++;
        });

        return {
            sessions,
            correct,
            wrong,
            blank,
            total,
            accuracy: pct(correct, total),
            available: sessions > 0
        };
    }

    /* ======================================================
       07 - CONTEUDOS E TEMPO DE ESTUDO
       ====================================================== */

    function contentStatistics(subjectId) {
        const contents = arr(state().contents)
            .filter(item => belongsTo(item, subjectId));

        const completed = contents.filter(item =>
            item.completed === true
        ).length;

        let remainingPages = 0;

        contents.forEach(item => {
            if (item.completed === true) return;

            const start = Number(item.startPage);
            const end = Number(item.endPage);

            if (
                !Number.isFinite(start) ||
                !Number.isFinite(end) ||
                start < 1 ||
                end < start
            ) return;

            const last = Number(item.lastPage);

            const current =
                item.lastPage !== null &&
                item.lastPage !== undefined &&
                Number.isFinite(last)
                    ? Math.max(start - 1, last)
                    : start - 1;

            remainingPages += Math.max(0, end - current);
        });

        return {
            total: contents.length,
            completed,
            pending: contents.length - completed,
            remainingPages,
            progress: pct(completed, contents.length)
        };
    }

    function studyStatistics(subjectId, period) {
        const allLogs = arr(state().studyLogs)
            .filter(item =>
                belongsTo(item, subjectId) &&
                num(item.minutes) > 0 &&
                dateOnly(item.date) &&
                dateOnly(item.date) <= today()
            );

        const logs = allLogs.filter(item =>
            inPeriod(item.date, period)
        );

        const dates = allLogs
            .map(item => dateOnly(item.date))
            .sort();

        const lastDate = dates.at(-1) || null;

        const days = new Set(
            logs.map(item => dateOnly(item.date))
        ).size;

        return {
            minutes: sum(logs, item => item.minutes),
            days,
            lastDate,
            daysWithoutStudy: lastDate
                ? daysBetween(lastDate, today())
                : null,
            neverStudied: !lastDate
        };
    }

    /* ======================================================
       08 - INDICE DE DOMINIO
       ====================================================== */

    function calculateMastery(questions, errors, contents) {
        /*
         * Nao gera indice definitivo com amostra
         * inferior a 20 questoes respondidas.
         */

        if (!questions.sufficient) {
            return {
                score: null,
                classification: "Amostra insuficiente",
                color: "#91a2b6"
            };
        }

        const components = [
            {
                value: questions.accuracy,
                weight: WEIGHTS.accuracy
            },
            {
                value: errors.masteryRate,
                weight: WEIGHTS.mastery
            },
            {
                value: contents.progress,
                weight: WEIGHTS.contents
            }
        ].filter(item =>
            item.value !== null &&
            Number.isFinite(item.value)
        );

        const weight = components.reduce(
            (total, item) => total + item.weight,
            0
        );

        if (!weight) {
            return {
                score: null,
                classification: "Sem dados",
                color: "#91a2b6"
            };
        }

        const score = clamp(
            components.reduce((total, item) =>
                total + item.value * item.weight,
                0
            ) / weight
        );

        let classification;
        let color;

        if (score < 40) {
            classification = "Critico";
            color = "#ef6464";
        } else if (score < 60) {
            classification = "Baixo";
            color = "#e69a55";
        } else if (score < 75) {
            classification = "Em desenvolvimento";
            color = "#d8b66a";
        } else if (score < 90) {
            classification = "Bom";
            color = "#5795e5";
        } else {
            classification = "Avancado";
            color = "#36b584";
        }

        return {
            score,
            classification,
            color
        };
    }

    /* ======================================================
       09 - PRIORIDADE ESTRATEGICA
       ====================================================== */

    function calculatePriority(data) {
        let score = 0;
        const reasons = [];

        const priority = Math.min(
            4,
            Math.max(1, num(data.subject.priority) || 2)
        );

        score += priority * 5;

        if (data.questions.sufficient) {
            const weakness =
                100 - data.questions.accuracy;

            score += weakness * 0.35;

            if (
                data.questions.accuracy <
                CONFIG.weakAccuracy
            ) {
                reasons.push("Baixo aproveitamento");
            }
        } else {
            score += 10;
            reasons.push("Ampliar amostra de questoes");
        }

        score += Math.min(
            15,
            data.errors.pending * 1.5
        );

        if (data.errors.pending > 0) {
            reasons.push(
                `${data.errors.pending} erro(s) pendente(s)`
            );
        }

        score += Math.min(
            15,
            data.reviews.late * 3 +
            data.reviews.today * 2
        );

        if (data.reviews.late > 0) {
            reasons.push(
                `${data.reviews.late} revisao(oes) vencida(s)`
            );
        }

        if (data.reviews.today > 0) {
            reasons.push(
                `${data.reviews.today} revisao(oes) para hoje`
            );
        }

        if (data.study.neverStudied) {
            score += 10;
            reasons.push("Sem estudo registrado");
        } else {
            score += Math.min(
                15,
                data.study.daysWithoutStudy * 0.5
            );

            if (
                data.study.daysWithoutStudy >=
                CONFIG.neglectedDays
            ) {
                reasons.push(
                    `${data.study.daysWithoutStudy} dias sem estudo`
                );
            }
        }

        score = Math.round(clamp(score));

        let level;
        let color;

        if (score >= 75) {
            level = "Urgente";
            color = "#ef6464";
        } else if (score >= 55) {
            level = "Alta";
            color = "#e6ac48";
        } else if (score >= 35) {
            level = "Moderada";
            color = "#d8b66a";
        } else {
            level = "Regular";
            color = "#36b584";
        }

        return {
            score,
            level,
            color,
            reasons
        };
    }

    /* ======================================================
       10 - DIAGNOSTICO INDIVIDUAL
       ====================================================== */

    function analyzeSubject(
        subject,
        period,
        errorEntries,
        reviewEntries
    ) {
        const questions = questionStatistics(
            subject.id,
            period
        );

        const errors = errorStatistics(
            subject.id,
            errorEntries
        );

        const reviews = reviewStatistics(
            subject.id,
            reviewEntries
        );

        const simulations = simulationStatistics(
            subject.id,
            period
        );

        const contents = contentStatistics(subject.id);

        const study = studyStatistics(
            subject.id,
            period
        );

        const mastery = calculateMastery(
            questions,
            errors,
            contents
        );

        const data = {
            subject,
            questions,
            errors,
            reviews,
            simulations,
            contents,
            study,
            mastery
        };

        data.priority = calculatePriority(data);

        return data;
    }

    /* ======================================================
       11 - MAPA DE DIFICULDADES POR ASSUNTO
       ====================================================== */

    function getTopicRanking(period, errorEntries) {
        const map = new Map();

        function obtain(subjectId, topic) {
            const title =
                String(topic || "").trim() ||
                "Assuntos variados";

            const key =
                String(subjectId) + "|" + normalize(title);

            if (!map.has(key)) {
                map.set(key, {
                    subjectId,
                    discipline: getSubjectName(subjectId),
                    topic: title,
                    correct: 0,
                    wrong: 0,
                    individualErrors: 0,
                    pending: 0,
                    mastered: 0
                });
            }

            return map.get(key);
        }

        arr(state().questions).forEach(record => {
            if (!inPeriod(record.date, period)) return;

            const subjectId = resolveSubjectId(
                record.subjectId ||
                record.discipline ||
                record.disc
            );

            if (!subjectId) return;

            const topic = obtain(
                subjectId,
                record.topic || record.title
            );

            topic.correct += num(record.correct);
            topic.wrong += num(record.wrong);
        });

        errorEntries.forEach(entry => {
            const subjectId = resolveSubjectId(
                entry.subjectId ||
                entry.discipline ||
                entry.subject ||
                entry.disc
            );

            if (!subjectId) return;

            const topic = obtain(
                subjectId,
                entry.topic ||
                entry.question?.topic ||
                entry.question?.title
            );

            /*
             * Os erros individuais sao apresentados
             * separadamente dos registros agregados.
             * Isso evita contabilizar o mesmo erro duas vezes.
             */

            topic.individualErrors += num(entry.errorCount);

            if (isMastered(entry)) {
                topic.mastered++;
            } else {
                topic.pending++;
            }
        });

        return Array.from(map.values())
            .map(item => ({
                ...item,
                answered: item.correct + item.wrong,
                accuracy: pct(
                    item.correct,
                    item.correct + item.wrong
                )
            }))
            .filter(item =>
                item.wrong > 0 ||
                item.individualErrors > 0 ||
                item.pending > 0
            )
            .sort((a, b) =>
                b.pending - a.pending ||
                b.individualErrors - a.individualErrors ||
                b.wrong - a.wrong
            );
    }

    /* ======================================================
       12 - RECOMENDACOES INTELIGENTES
       ====================================================== */

    function buildRecommendations(report) {
        const recommendations = [];

        const push = (title, description, type = "info") =>
            recommendations.push({
                title,
                description,
                type
            });

        if (report.totals.lateReviews > 0) {
            push(
                "Regularizar revisoes vencidas",
                `Existem ${report.totals.lateReviews} ` +
                "revisoes vencidas. Priorize a recuperacao " +
                "gradual, respeitando a carga horaria disponivel.",
                "danger"
            );
        }

        if (report.totals.todayReviews > 0) {
            push(
                "Revisoes programadas para hoje",
                `Voce possui ${report.totals.todayReviews} ` +
                "revisoes previstas para hoje. Consulte a aba Revisoes.",
                "warning"
            );
        }

        const weak = report.subjects.filter(item =>
            item.questions.sufficient &&
            item.questions.accuracy < CONFIG.weakAccuracy
        );

        weak.slice(0, 3).forEach(item => {
            push(
                `Reforcar ${item.subject.name}`,
                `Aproveitamento de ${formatPct(
                    item.questions.accuracy
                )} em ${item.questions.answered} questoes. ` +
                "Revise os fundamentos e resolva novas questoes.",
                "danger"
            );
        });

        const insufficient = report.subjects.filter(item =>
            !item.questions.sufficient
        );

        if (insufficient.length) {
            push(
                "Aumentar a base de avaliacao",
                `${insufficient.length} disciplina(s) possuem ` +
                `menos de ${CONFIG.minimumQuestions} questoes ` +
                "respondidas no periodo. Evite conclusoes " +
                "definitivas com amostras pequenas."
            );
        }

        const neglected = report.subjects.filter(item =>
            !item.study.neverStudied &&
            item.study.daysWithoutStudy >=
                CONFIG.neglectedDays
        );

        neglected.slice(0, 3).forEach(item => {
            push(
                `Retomar ${item.subject.name}`,
                `Ultimo estudo registrado ha ` +
                `${item.study.daysWithoutStudy} dias. ` +
                "Considere incluir a disciplina em um " +
                "dos proximos dias disponiveis.",
                "warning"
            );
        });

        const never = report.subjects.filter(item =>
            item.study.neverStudied
        );

        if (never.length) {
            push(
                "Disciplinas sem historico de estudo",
                `${never.length} disciplina(s) ativa(s) ainda ` +
                "nao possuem tempo de estudo registrado. " +
                "Verifique a distribuicao do planejamento."
            );
        }

        const topTopic = report.topics.find(item =>
            item.pending > 0
        );

        if (topTopic) {
            push(
                "Assunto prioritario para revisao",
                `${topTopic.discipline} — ${topTopic.topic}. ` +
                `${topTopic.pending} questao(oes) pendente(s) ` +
                "no caderno de erros.",
                "warning"
            );
        }

        const strong = report.subjects.filter(item =>
            item.questions.sufficient &&
            item.questions.accuracy >= CONFIG.strongAccuracy
        );

        strong.slice(0, 2).forEach(item => {
            push(
                `Manter ${item.subject.name}`,
                `Aproveitamento de ${formatPct(
                    item.questions.accuracy
                )}. Mantenha a regularidade e as revisoes.`,
                "success"
            );
        });

        if (!recommendations.length) {
            push(
                "Construir historico de desempenho",
                "Registre suas sessoes de estudo e questoes " +
                "para gerar recomendacoes mais precisas."
            );
        }

        return recommendations;
    }

    /* ======================================================
       13 - RELATORIO CONSOLIDADO
       ====================================================== */

    function analyze() {
        const period = getPeriod();
        const errors = getErrorEntries();
        const reviews = getReviewEntries();

        const subjects = getSubjects()
            .map(subject =>
                analyzeSubject(
                    subject,
                    period,
                    errors.entries,
                    reviews.entries
                )
            )
            .sort((a, b) =>
                b.priority.score - a.priority.score
            );

        const activeIds = new Set(
            subjects.map(item => String(item.subject.id))
        );

        const topics = getTopicRanking(
            period,
            errors.entries
        ).filter(item =>
            activeIds.has(String(item.subjectId))
        );

        const validMastery = subjects.filter(item =>
            item.mastery.score !== null
        );

        const totals = {
            subjects: subjects.length,

            evaluated: validMastery.length,

            mastery: validMastery.length
                ? sum(validMastery, item =>
                    item.mastery.score
                ) / validMastery.length
                : null,

            pendingErrors: sum(subjects, item =>
                item.errors.pending
            ),

            masteredErrors: sum(subjects, item =>
                item.errors.mastered
            ),

            lateReviews: sum(subjects, item =>
                item.reviews.late
            ),

            todayReviews: sum(subjects, item =>
                item.reviews.today
            ),

            upcomingReviews: sum(subjects, item =>
                item.reviews.upcoming
            ),

            neglected: subjects.filter(item =>
                !item.study.neverStudied &&
                item.study.daysWithoutStudy >=
                    CONFIG.neglectedDays
            ).length,

            neverStudied: subjects.filter(item =>
                item.study.neverStudied
            ).length,

            answered: sum(subjects, item =>
                item.questions.answered
            ),

            correct: sum(subjects, item =>
                item.questions.correct
            ),

            simulationSubjects: subjects.filter(item =>
                item.simulations.available
            ).length
        };

        totals.accuracy = pct(
            totals.correct,
            totals.answered
        );

        const warnings = [];

        if (!errors.available) {
            warnings.push(
                "Caderno de erros indisponivel para leitura."
            );
        }

        if (!reviews.available) {
            warnings.push(
                "Modulo de revisoes inteligentes indisponivel."
            );
        }

        const simulationsInPeriod =
            arr(state().simulations).filter(item =>
                inPeriod(item.date, period)
            ).length;

        if (
            simulationsInPeriod > 0 &&
            totals.simulationSubjects === 0
        ) {
            warnings.push(
                "Existem simulados registrados, mas os dados " +
                "por disciplina nao foram reconhecidos. " +
                "Nenhum resultado individual foi estimado."
            );
        }

        const unmappedErrors = errors.entries.filter(entry =>
            !subjects.some(item =>
                belongsTo(entry, item.subject.id)
            )
        ).length;

        if (unmappedErrors > 0) {
            warnings.push(
                `${unmappedErrors} registro(s) de erro ` +
                "sem vinculo com disciplinas ativas."
            );
        }

        const report = {
            period,
            subjects,
            topics,
            totals,
            warnings,
            intervals: getReviewIntervals(),
            generatedAt: new Date().toISOString()
        };

        report.recommendations =
            buildRecommendations(report);

        return report;
    }

    /* ======================================================
       14 - IDENTIDADE VISUAL
       ====================================================== */

    function installStyles() {
        if ($("mentor-diagnostics-style")) return;

        const style = document.createElement("style");

        style.id = "mentor-diagnostics-style";

        style.textContent = `
            #${ROOT_ID} {
                margin-top: 28px;
                color: #dce5f1;
            }

            #${ROOT_ID} .md-panel {
                background: #151f2e;
                border: 1px solid #2b394b;
                border-radius: 15px;
                padding: 22px;
                margin-bottom: 22px;
            }

            #${ROOT_ID} h2,
            #${ROOT_ID} h3 {
                color: #d8b66a;
                margin-bottom: 12px;
            }

            #${ROOT_ID} .md-muted {
                color: #91a2b6;
                font-size: 13px;
                line-height: 1.7;
            }

            #${ROOT_ID} .md-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(160px, 1fr));
                gap: 14px;
                margin-top: 18px;
            }

            #${ROOT_ID} .md-stat {
                background: #101923;
                border: 1px solid #293849;
                border-radius: 12px;
                padding: 20px 12px;
                text-align: center;
            }

            #${ROOT_ID} .md-stat span {
                display: block;
                color: #a6b7ca;
                font-size: 12px;
                margin-bottom: 12px;
            }

            #${ROOT_ID} .md-stat strong {
                color: #d8b66a;
                font-size: 25px;
            }

            #${ROOT_ID} .md-filters {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(160px, 1fr));
                gap: 12px;
                margin: 18px 0;
            }

            #${ROOT_ID} .md-filters label {
                display: block;
                color: #a6b7ca;
                font-size: 13px;
                margin-bottom: 6px;
            }

            #${ROOT_ID} select,
            #${ROOT_ID} input {
                width: 100%;
                padding: 12px;
                border: 1px solid #304052;
                border-radius: 8px;
                background: #0e1520;
                color: #f1f5f9;
            }

            #${ROOT_ID} .md-track {
                height: 9px;
                background: #293849;
                border-radius: 20px;
                overflow: hidden;
                margin: 10px 0;
            }

            #${ROOT_ID} .md-fill {
                height: 100%;
                border-radius: 20px;
            }

            #${ROOT_ID} .md-subject {
                padding: 18px 0;
                border-bottom: 1px solid #293849;
            }

            #${ROOT_ID} .md-subject:last-child {
                border-bottom: 0;
            }

            #${ROOT_ID} .md-between {
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                gap: 10px;
            }

            #${ROOT_ID} .md-metrics {
                display: flex;
                flex-wrap: wrap;
                gap: 10px 24px;
                color: #9fb0c5;
                font-size: 12px;
                margin: 10px 0;
            }

            #${ROOT_ID} .md-table-wrap {
                overflow-x: auto;
            }

            #${ROOT_ID} table {
                width: 100%;
                border-collapse: collapse;
                min-width: 650px;
                font-size: 13px;
            }

            #${ROOT_ID} th,
            #${ROOT_ID} td {
                text-align: left;
                padding: 13px;
                border-bottom: 1px solid #293849;
            }

            #${ROOT_ID} th {
                color: #d8b66a;
                background: #1b2839;
            }

            #${ROOT_ID} .md-rec {
                background: #101923;
                border-left: 4px solid #5795e5;
                border-radius: 8px;
                padding: 16px;
                margin-bottom: 12px;
                line-height: 1.7;
            }

            #${ROOT_ID} .md-rec-danger {
                border-left-color: #ef6464;
            }

            #${ROOT_ID} .md-rec-warning {
                border-left-color: #d8b66a;
            }

            #${ROOT_ID} .md-rec-success {
                border-left-color: #36b584;
            }

            #${ROOT_ID} .md-rec p {
                margin: 6px 0 0;
            }

            #${ROOT_ID} .md-empty {
                padding: 25px;
                text-align: center;
                color: #91a2b6;
            }

            #${ROOT_ID} details {
                margin-top: 14px;
            }

            #${ROOT_ID} summary {
                cursor: pointer;
                color: #d8b66a;
            }

            #${ROOT_ID} .md-warnings {
                color: #e6ac48;
                line-height: 1.8;
                padding: 10px 0;
            }

            @media(max-width: 600px) {
                #${ROOT_ID} .md-panel {
                    padding: 15px;
                }

                #${ROOT_ID} .md-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                #${ROOT_ID} .md-stat strong {
                    font-size: 20px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ======================================================
       15 - COMPONENTES VISUAIS
       ====================================================== */

    function stat(label, value, color = "#d8b66a") {
        return `
            <div class="md-stat">
                <span>${esc(label)}</span>
                <strong style="color:${color}">
                    ${esc(value)}
                </strong>
            </div>
        `;
    }

    function bar(value, color = "#d8b66a") {
        const width = clamp(num(value));

        return `
            <div class="md-track"
                 role="progressbar"
                 aria-valuemin="0"
                 aria-valuemax="100"
                 aria-valuenow="${Math.round(width)}">
                <div class="md-fill"
                     style="width:${width}%;
                            background:${color}">
                </div>
            </div>
        `;
    }

    function empty(message) {
        return `
            <div class="md-empty">
                ${esc(message)}
            </div>
        `;
    }

    function accuracyColor(value, sufficient = true) {
        if (value === null || !sufficient) {
            return "#91a2b6";
        }

        if (value < 60) return "#ef6464";
        if (value < 75) return "#e6ac48";
        if (value < 85) return "#5795e5";

        return "#36b584";
    }

    function panel(title, content, description = "") {
        return `
            <section class="md-panel">
                <h3>${esc(title)}</h3>
                ${description
                    ? `<p class="md-muted">
                        ${esc(description)}
                       </p>`
                    : ""}
                ${content}
            </section>
        `;
    }

    /* ======================================================
       16 - PAINEL PRINCIPAL
       ====================================================== */

    function renderOverview(report) {
        const totals = report.totals;

        return `
            <section class="md-panel">
                <h2>Diagnostico avancado do Mentor</h2>

                <p class="md-muted">
                    Analise integrada de desempenho,
                    dificuldades, dominio e prioridades.
                    Nenhuma tarefa sera alterada automaticamente.
                </p>

                <div class="md-filters">

                    <div>
                        <label for="md-period">Periodo</label>

                        <select id="md-period">
                            ${[7, 15, 30, 60, 90, 180, 365, 0]
                                .map(value => `
                                    <option value="${value}"
                                        ${filters.period === value
                                            ? "selected"
                                            : ""}>
                                        ${value === 0
                                            ? "Todo o historico"
                                            : `Ultimos ${value} dias`}
                                    </option>
                                `).join("")}
                        </select>
                    </div>

                    <div>
                        <label for="md-subject">
                            Disciplina
                        </label>

                        <select id="md-subject">
                            <option value="all">
                                Todas as disciplinas
                            </option>

                            ${getSubjects().map(subject => `
                                <option
                                    value="${esc(subject.id)}"
                                    ${String(filters.subject) ===
                                      String(subject.id)
                                        ? "selected"
                                        : ""}>
                                    ${esc(subject.name)}
                                </option>
                            `).join("")}
                        </select>
                    </div>

                    <div>
                        <label for="md-search">
                            Buscar assunto
                        </label>

                        <input
                            id="md-search"
                            type="search"
                            value="${esc(filters.search)}"
                            placeholder="Ex.: Inquerito policial">
                    </div>

                </div>

                <button
                    id="md-refresh"
                    class="primary-button"
                    type="button">
                    Atualizar diagnostico
                </button>

                <p class="md-muted" style="margin-top:12px">
                    Periodo: ${formatDate(report.period.start)}
                    ate ${formatDate(report.period.end)}.
                    Caderno de erros, revisoes e progresso
                    dos PDFs refletem a situacao atual.
                </p>

                <div class="md-grid">

                    ${stat(
                        "Disciplinas ativas",
                        totals.subjects
                    )}

                    ${stat(
                        "Disciplinas avaliadas",
                        totals.evaluated
                    )}

                    ${stat(
                        "Indice medio de dominio",
                        totals.mastery === null
                            ? "—"
                            : Math.round(totals.mastery) + "/100"
                    )}

                    ${stat(
                        "Aproveitamento",
                        formatPct(totals.accuracy)
                    )}

                    ${stat(
                        "Erros pendentes",
                        totals.pendingErrors
                    )}

                    ${stat(
                        "Erros dominados",
                        totals.masteredErrors,
                        "#36b584"
                    )}

                    ${stat(
                        "Revisoes vencidas",
                        totals.lateReviews,
                        totals.lateReviews > 0
                            ? "#ef6464"
                            : "#36b584"
                    )}

                    ${stat(
                        "Revisoes para hoje",
                        totals.todayReviews
                    )}

                    ${stat(
                        "Revisoes nos proximos 7 dias",
                        totals.upcomingReviews
                    )}

                    ${stat(
                        "Disciplinas sem estudo ha 14 dias",
                        totals.neglected
                    )}

                    ${stat(
                        "Disciplinas sem historico",
                        totals.neverStudied
                    )}

                    ${stat(
                        "Questoes respondidas",
                        totals.answered
                    )}

                </div>

                ${report.warnings.length ? `
                    <details>
                        <summary>
                            Avisos de integracao
                            (${report.warnings.length})
                        </summary>

                        <div class="md-warnings">
                            ${report.warnings.map(item =>
                                `<p>${esc(item)}</p>`
                            ).join("")}
                        </div>
                    </details>
                ` : ""}

            </section>
        `;
    }

    /* ======================================================
       17 - MAPA DE DESEMPENHO
       ====================================================== */

    function renderPerformance(subjects) {
        const content = subjects.map(item => {
            const q = item.questions;

            return `
                <div class="md-subject">

                    <div class="md-between">

                        <strong>
                            ${esc(item.subject.name)}
                        </strong>

                        <strong style="color:${
                            accuracyColor(
                                q.accuracy,
                                q.sufficient
                            )
                        }">
                            ${formatPct(q.accuracy)}
                        </strong>

                    </div>

                    ${bar(
                        q.accuracy,
                        accuracyColor(
                            q.accuracy,
                            q.sufficient
                        )
                    )}

                    <div class="md-metrics">
                        <span>
                            ${q.answered} respondidas
                        </span>

                        <span>
                            ${q.correct} acertos
                        </span>

                        <span>
                            ${q.wrong} erros
                        </span>

                        <span>
                            ${formatMinutes(item.study.minutes)}
                        </span>
                    </div>

                    <p class="md-muted">
                        ${q.sufficient
                            ? "Amostra minima atingida"
                            : "Amostra insuficiente"}
                        · Ultimo estudo:
                        ${formatDate(item.study.lastDate)}
                    </p>

                </div>
            `;
        }).join("");

        return panel(
            "Mapa de desempenho por disciplina",
            content || empty("Nenhuma disciplina encontrada."),
            "Aproveitamento calculado sobre questoes respondidas, sem pontos liquidos."
        );
    }

    /* ======================================================
       18 - INDICE DE DOMINIO VISUAL
       ====================================================== */

    function renderMastery(subjects) {
        const content = subjects.map(item => `
            <div class="md-subject">

                <div class="md-between">

                    <strong>
                        ${esc(item.subject.name)}
                    </strong>

                    <strong style="color:${item.mastery.color}">
                        ${item.mastery.score === null
                            ? "—"
                            : Math.round(item.mastery.score) +
                              "/100"}
                    </strong>

                </div>

                ${bar(
                    item.mastery.score,
                    item.mastery.color
                )}

                <div class="md-metrics">

                    <span>
                        ${esc(item.mastery.classification)}
                    </span>

                    <span>
                        Dominio dos erros:
                        ${formatPct(item.errors.masteryRate)}
                    </span>

                    <span>
                        Progresso dos PDFs:
                        ${formatPct(item.contents.progress)}
                    </span>

                </div>

            </div>
        `).join("");

        return panel(
            "Indice de dominio por disciplina",
            (content || empty("Sem disciplinas cadastradas.")) +
            `
                <details>
                    <summary>Como o indice e calculado?</summary>

                    <p class="md-muted">
                        60%: aproveitamento nas questoes.
                        25%: proporcao de erros dominados.
                        15%: conclusao dos conteudos cadastrados.
                    </p>

                    <p class="md-muted">
                        Componentes sem dados sao excluidos
                        e os pesos restantes sao redistribuidos.
                        O indice exige pelo menos 20 questoes
                        respondidas no periodo.
                    </p>

                    <p class="md-muted">
                        Trata-se de um indicador auxiliar,
                        nao de uma previsao de aprovacao.
                    </p>
                </details>
            `,
            "Indicador composto de 0 a 100."
        );
    }

    /* ======================================================
       19 - DIFICULDADES POR ASSUNTO
       ====================================================== */

    function renderTopics(topics) {
        if (!topics.length) {
            return panel(
                "Assuntos com maior dificuldade",
                empty("Nenhum erro encontrado para os filtros.")
            );
        }

        const rows = topics.map(item => `
            <tr>
                <td>${esc(item.discipline)}</td>
                <td>${esc(item.topic)}</td>

                <td style="color:#ef6464">
                    ${item.wrong}
                </td>

                <td>${item.individualErrors}</td>

                <td style="color:#e6ac48">
                    ${item.pending}
                </td>

                <td style="color:#36b584">
                    ${item.mastered}
                </td>

                <td>${formatPct(item.accuracy)}</td>
            </tr>
        `).join("");

        return panel(
            "Assuntos com maior dificuldade",
            `
                <div class="md-table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Disciplina</th>
                                <th>Assunto</th>
                                <th>Erros no periodo</th>
                                <th>Erros individuais</th>
                                <th>Pendentes</th>
                                <th>Dominadas</th>
                                <th>Acertos</th>
                            </tr>
                        </thead>

                        <tbody>${rows}</tbody>
                    </table>
                </div>

                <p class="md-muted">
                    Erros individuais representam o historico
                    do caderno de erros. As duas colunas de erros
                    nao devem ser somadas.
                </p>
            `,
            "Ranking ordenado por pendencias no caderno e ocorrencias de erros."
        );
    }

    /* ======================================================
       20 - REVISOES POR DISCIPLINA
       ====================================================== */

    function renderReviews(subjects, report) {
        const rows = subjects.map(item => `
            <tr>
                <td>${esc(item.subject.name)}</td>

                <td style="color:${
                    item.reviews.late > 0
                        ? "#ef6464"
                        : "#91a2b6"
                }">
                    ${item.reviews.late}
                </td>

                <td>${item.reviews.today}</td>
                <td>${item.reviews.upcoming}</td>
                <td>${item.reviews.scheduled}</td>
                <td>${item.reviews.mastered}</td>
                <td>${item.reviews.withoutDate}</td>
            </tr>
        `).join("");

        return panel(
            "Diagnostico das revisoes inteligentes",
            `
                <p class="md-muted">
                    ${report.intervals
                        ? "Ciclo configurado: " +
                          esc(report.intervals.join(" / ")) +
                          " dias."
                        : "Consulte os intervalos na aba Revisoes."}
                </p>

                <div class="md-table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Disciplina</th>
                                <th>Vencidas</th>
                                <th>Hoje</th>
                                <th>Proximos 7 dias</th>
                                <th>Futuras</th>
                                <th>Dominadas</th>
                                <th>Sem data</th>
                            </tr>
                        </thead>

                        <tbody>${rows}</tbody>
                    </table>
                </div>

                <button
                    type="button"
                    class="secondary-button"
                    data-md-page="reviews"
                    style="margin-top:16px">
                    Abrir revisoes
                </button>
            `,
            "O diagnostico consulta as datas existentes sem alterar os agendamentos."
        );
    }

    /* ======================================================
       21 - SIMULADOS POR DISCIPLINA
       ====================================================== */

    function renderSimulations(subjects) {
        const available = subjects.filter(item =>
            item.simulations.available
        );

        if (!available.length) {
            return panel(
                "Desempenho por disciplina nos simulados",
                empty(
                    "Nenhum detalhamento por disciplina " +
                    "reconhecido no periodo selecionado."
                )
            );
        }

        const rows = available.map(item => `
            <tr>
                <td>${esc(item.subject.name)}</td>
                <td>${item.simulations.sessions}</td>
                <td>${item.simulations.total}</td>

                <td style="color:#36b584">
                    ${item.simulations.correct}
                </td>

                <td style="color:#ef6464">
                    ${item.simulations.wrong}
                </td>

                <td>${item.simulations.blank}</td>

                <td>
                    ${formatPct(item.simulations.accuracy)}
                </td>
            </tr>
        `).join("");

        return panel(
            "Desempenho por disciplina nos simulados",
            `
                <div class="md-table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Disciplina</th>
                                <th>Simulados</th>
                                <th>Itens</th>
                                <th>Acertos</th>
                                <th>Erros</th>
                                <th>Em branco</th>
                                <th>Aproveitamento</th>
                            </tr>
                        </thead>

                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `,
            "Acertos sobre o total de itens, incluindo questoes em branco. Sem pontos liquidos."
        );
    }

    /* ======================================================
       22 - DISCIPLINAS NEGLIGENCIADAS
       ====================================================== */

    function renderNeglected(subjects) {
        const items = subjects.filter(item =>
            item.study.neverStudied ||
            item.study.daysWithoutStudy >=
                CONFIG.neglectedDays
        );

        if (!items.length) {
            return panel(
                "Regularidade das disciplinas",
                empty(
                    "Nenhuma disciplina selecionada " +
                    "apresenta ausencia prolongada de estudo."
                )
            );
        }

        items.sort((a, b) => {
            if (a.study.neverStudied !== b.study.neverStudied) {
                return a.study.neverStudied ? 1 : -1;
            }

            return num(b.study.daysWithoutStudy) -
                   num(a.study.daysWithoutStudy);
        });

        const rows = items.map(item => {
            const days = item.study.daysWithoutStudy;

            const status = item.study.neverStudied
                ? "Sem historico"
                : days >= CONFIG.criticalNeglectedDays
                    ? "Ausencia prolongada"
                    : "Atencao";

            return `
                <tr>
                    <td>${esc(item.subject.name)}</td>

                    <td>
                        ${formatDate(item.study.lastDate)}
                    </td>

                    <td>
                        ${days === null ? "—" : days}
                    </td>

                    <td>
                        ${item.contents.pending}
                    </td>

                    <td style="color:${
                        days !== null &&
                        days >= CONFIG.criticalNeglectedDays
                            ? "#ef6464"
                            : "#d8b66a"
                    }">
                        ${esc(status)}
                    </td>
                </tr>
            `;
        }).join("");

        return panel(
            "Regularidade das disciplinas",
            `
                <div class="md-table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Disciplina</th>
                                <th>Ultimo estudo</th>
                                <th>Dias sem estudo</th>
                                <th>Conteudos pendentes</th>
                                <th>Situacao</th>
                            </tr>
                        </thead>

                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `,
            "Alerta a partir de 14 dias sem registro de estudo. Disciplinas novas sao identificadas separadamente."
        );
    }

    /* ======================================================
       23 - RANKING ESTRATEGICO
       ====================================================== */

    function renderPriorities(subjects) {
        const content = subjects.map((item, index) => `
            <div class="md-subject">

                <div class="md-between">

                    <strong>
                        ${index + 1}º —
                        ${esc(item.subject.name)}
                    </strong>

                    <strong style="color:${item.priority.color}">
                        ${item.priority.score}/100
                        · ${esc(item.priority.level)}
                    </strong>

                </div>

                ${bar(
                    item.priority.score,
                    item.priority.color
                )}

                <div class="md-metrics">
                    ${item.priority.reasons.length
                        ? item.priority.reasons.map(reason =>
                            `<span>${esc(reason)}</span>`
                        ).join("")
                        : "<span>Manter acompanhamento</span>"}
                </div>

            </div>
        `).join("");

        return panel(
            "Ranking de prioridades estrategicas",
            (content || empty("Sem disciplinas ativas.")) +
            `
                <p class="md-muted">
                    A pontuacao considera prioridade cadastrada,
                    aproveitamento, erros pendentes, revisoes
                    vencidas e tempo sem estudo.
                    Nao altera automaticamente o planejamento.
                </p>
            `,
            "Quanto maior a pontuacao, maior a necessidade sugerida de atencao."
        );
    }

    /* ======================================================
       24 - RECOMENDACOES VISUAIS
       ====================================================== */

    function renderRecommendations(report) {
        const content = report.recommendations
            .map(item => `
                <div class="md-rec md-rec-${item.type}">

                    <strong>${esc(item.title)}</strong>

                    <p>${esc(item.description)}</p>

                </div>
            `).join("");

        return panel(
            "Plano de acao recomendado",
            content +
            `
                <p class="md-muted">
                    Recomendacoes geradas por regras de analise.
                    Nenhuma disciplina, prioridade, revisao ou
                    tarefa foi modificada.
                </p>
            `
        );
    }

    /* ======================================================
       25 - INTEGRACAO COM A PAGINA DO MENTOR
       ====================================================== */

    function ensureRoot() {
        let root = $(ROOT_ID);

        if (root) return root;

        const mentorPage = $("mentor");

        if (!mentorPage) return null;

        root = document.createElement("div");
        root.id = ROOT_ID;

        /*
         * O painel e inserido como elemento independente.
         * Nao substitui mentor-analysis nem mentor.js.
         */

        mentorPage.appendChild(root);

        return root;
    }

    function bindEvents(root) {
        const period = root.querySelector("#md-period");
        const subject = root.querySelector("#md-subject");
        const search = root.querySelector("#md-search");
        const refresh = root.querySelector("#md-refresh");

        period?.addEventListener("change", event => {
            filters.period = num(event.target.value);
            render();
        });

        subject?.addEventListener("change", event => {
            filters.subject = event.target.value;
            render();
        });

        search?.addEventListener("input", event => {
            filters.search = event.target.value;

            /*
             * Atualiza somente os resultados para nao
             * interromper a digitacao do usuario.
             */

            if (currentReport) {
                renderResults(currentReport);
            }
        });

        refresh?.addEventListener("click", () => {
            render();

            DS.notify?.(
                "Diagnostico avancado atualizado."
            );
        });
    }

    function renderResults(report) {
        const results = $("md-results");

        if (!results) return;

        const subjects = report.subjects.filter(item =>
            filters.subject === "all" ||
            String(item.subject.id) ===
                String(filters.subject)
        );

        const search = normalize(filters.search);

        const topics = report.topics.filter(item => {
            const matchesSubject =
                filters.subject === "all" ||
                String(item.subjectId) ===
                    String(filters.subject);

            const matchesSearch =
                !search ||
                normalize(
                    item.topic + " " + item.discipline
                ).includes(search);

            return matchesSubject && matchesSearch;
        });

        results.innerHTML = `
            ${renderPriorities(subjects)}
            ${renderPerformance(subjects)}
            ${renderMastery(subjects)}
            ${renderTopics(topics)}
            ${renderReviews(subjects, report)}
            ${renderSimulations(subjects)}
            ${renderNeglected(subjects)}
            ${renderRecommendations(report)}
        `;

        results.querySelectorAll("[data-md-page]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    DS.navigate?.(
                        button.dataset.mdPage
                    );
                });
            });
    }

    function render() {
        if (!initialized || !DS) return;

        const root = ensureRoot();

        if (!root) return;

        try {
            const subjects = getSubjects();

            if (
                filters.subject !== "all" &&
                !subjects.some(item =>
                    String(item.id) ===
                    String(filters.subject)
                )
            ) {
                filters.subject = "all";
            }

            currentReport = analyze();

            root.innerHTML = `
                ${renderOverview(currentReport)}
                <div id="md-results"></div>
            `;

            bindEvents(root);
            renderResults(currentReport);

        } catch (error) {
            console.error(
                "DELTA STUDY - Mentor Diagnostics:",
                error
            );

            root.innerHTML = `
                <section class="md-panel">
                    <h3>Diagnostico avancado</h3>

                    <p class="md-muted">
                        Nao foi possivel gerar o diagnostico.
                        Consulte o console do navegador.
                        Os dados existentes nao foram alterados.
                    </p>

                    <button
                        id="md-retry"
                        class="secondary-button"
                        type="button">
                        Tentar novamente
                    </button>
                </section>
            `;

            $("md-retry")?.addEventListener(
                "click",
                render
            );
        }
    }

    /* ======================================================
       26 - ATUALIZACAO AUTOMATICA
       ====================================================== */

    function isMentorVisible() {
        return $("mentor")?.classList.contains("active");
    }

    function refresh() {
        if (!initialized || !isMentorVisible()) {
            return;
        }

        clearTimeout(refreshTimer);

        refreshTimer = setTimeout(() => {
            if (isMentorVisible()) render();
        }, 100);
    }

    /* ======================================================
       27 - INICIALIZACAO
       ====================================================== */

    function init() {
        if (initialized) return;

        DS = window.DeltaStudy;

        if (
            !DS ||
            typeof DS.getState !== "function"
        ) {
            return;
        }

        if (!DS.getState()) return;

        initialized = true;

        installStyles();

        document.addEventListener(
            "delta:updated",
            refresh
        );

        document.addEventListener(
            "delta:page",
            event => {
                const page = event.detail?.page;

                if (page === "mentor") {
                    render();
                }
            }
        );

        if (isMentorVisible()) {
            render();
        }

        console.info(
            "DELTA STUDY - Mentor Diagnostics 1.0 carregado."
        );
    }

    /* ======================================================
       28 - API PUBLICA
       ====================================================== */

    window.DeltaMentorDiagnostics = Object.freeze({

        version: "1.0.0",

        init,

        render,

        refresh,

        analyze: () =>
            initialized ? analyze() : null,

        getReport: () =>
            initialized ? analyze() : null,

        getPriorities: () =>
            initialized
                ? analyze().subjects.map(item => ({
                    subjectId: item.subject.id,
                    subject: item.subject.name,
                    score: item.priority.score,
                    level: item.priority.level,
                    reasons: [...item.priority.reasons]
                }))
                : [],

        getSubjectDiagnostics: subjectId =>
            initialized
                ? analyze().subjects.find(item =>
                    String(item.subject.id) ===
                    String(subjectId)
                ) || null
                : null,

        getTopicRanking: () =>
            initialized ? analyze().topics : [],

        config: CONFIG,

        weights: WEIGHTS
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
