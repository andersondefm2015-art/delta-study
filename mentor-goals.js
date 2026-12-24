
/* ==========================================================
   DELTA STUDY
   MISSÃO 17.9.19 — METAS INDIVIDUAIS OPCIONAIS
   PROJEÇÃO DE DESEMPENHO E METAS INTELIGENTES

   Arquivo: mentor-goals.js
   Versão: 1.2.0

   Módulo independente.
   Preserva todos os módulos e o histórico de estudos.
   ========================================================== */

(function () {
    "use strict";

    const VERSION = "1.3.0";
    const ROOT = "mentor-goals-root";
    const STYLE = "mentor-goals-style";

    const DEFAULTS = {
        accuracy: 85,
        dailyQuestions: 20,
        weeklyQuestions: 140,
        monthlyQuestions: 600,
        weeklyHours: 27,
        subjectGoals: {}
    };

    const MIN_QUESTIONS = 20;
    const MIN_MONTHLY_QUESTIONS = 30;
    const MIN_PROJECTION_MONTHS = 3;

    let DS = null;
    let initialized = false;
    let report = null;
    let scenarioHours = null;
    let renderTimer = null;
    let formDirty = false;

    /* ======================================================
       01 — FUNÇÕES AUXILIARES
       ====================================================== */

    function num(value, fallback = 0) {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return fallback;
        }

        const result = Number(value);

        return Number.isFinite(result)
            ? result
            : fallback;
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function arr(value) {
        return Array.isArray(value) ? value : [];
    }

    function state() {
        return DS?.getState?.() || {};
    }

    function settings() {
        return state().settings || {};
    }

    function esc(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function normalize(value) {
        return String(value ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");
    }

    function fmt(value, digits = 0) {
        return num(value).toLocaleString("pt-BR", {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
        });
    }

    function pct(value) {
        return value === null || value === undefined
            ? "—"
            : `${fmt(value, 1)}%`;
    }

    function ratio(value, total) {
        return total > 0
            ? value / total * 100
            : null;
    }

    function minutes(value) {
        const total = Math.max(
            0,
            Math.round(num(value))
        );

        return `${Math.floor(total / 60)}h ${
            String(total % 60).padStart(2, "0")
        }min`;
    }

    function parseDate(value) {
        if (!value) return null;

        if (value instanceof Date) {
            return Number.isNaN(value.getTime())
                ? null
                : new Date(value.getTime());
        }

        const match = String(value).match(
            /^(\d{4})-(\d{2})-(\d{2})/
        );

        if (match) {
            return new Date(
                Number(match[1]),
                Number(match[2]) - 1,
                Number(match[3]),
                12
            );
        }

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? null
            : date;
    }

    function dateKey(value) {
        const date = parseDate(value);

        if (!date) return "";

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function today() {
        return dateKey(
            DS?.today?.() || new Date()
        );
    }

    function addDays(value, days) {
        const date = parseDate(value);

        if (!date) return "";

        date.setDate(date.getDate() + days);

        return dateKey(date);
    }

    function formatDate(value) {
        const date = parseDate(value);

        return date
            ? date.toLocaleDateString("pt-BR")
            : "—";
    }

    function monthKey(value) {
        return dateKey(value).slice(0, 7);
    }

    function monthLabel(value) {
        const date = parseDate(`${value}-01`);

        return date
            ? date.toLocaleDateString("pt-BR", {
                month: "short",
                year: "numeric"
            })
            : value;
    }

    function weekStart(value = today()) {
        const date = parseDate(value);

        return addDays(
            date,
            -((date.getDay() + 6) % 7)
        );
    }

    function monthStart(value = today()) {
        return `${monthKey(value)}-01`;
    }

    function recordDate(record) {
        return dateKey(
            record?.date ||
            record?.studyDate ||
            record?.completedAt ||
            record?.createdAt
        );
    }

    function inPeriod(record, start, end) {
        const date = recordDate(record);

        return Boolean(
            date && date >= start && date <= end
        );
    }

    function notify(message) {
        if (typeof DS?.notify === "function") {
            DS.notify(message);
        } else {
            console.info("[Delta Study — Metas]", message);
        }
    }

    function subjects() {
        if (typeof DS?.activeSubjects === "function") {
            const result = DS.activeSubjects();

            if (Array.isArray(result)) {
                return result;
            }
        }

        return arr(state().subjects).filter(
            item => item.active !== false
        );
    }

    function subjectName(subject) {
        return subject?.name ||
            subject?.title ||
            "Disciplina";
    }

    function belongsTo(record, subject) {
        const expected = [
            subject.id,
            subject.name,
            subject.key,
            subject.slug
        ].filter(Boolean).map(normalize);

        const values = [
            record.subjectId,
            record.disciplineId,
            record.subject,
            record.discipline,
            record.subjectName,
            record.disc
        ];

        return values.some(value => {
            if (value && typeof value === "object") {
                return [
                    value.id,
                    value.name,
                    value.key
                ].filter(Boolean).some(
                    item => expected.includes(
                        normalize(item)
                    )
                );
            }

            return value != null &&
                expected.includes(normalize(value));
        });
    }

    /* ======================================================
       02 — DISPONIBILIDADE SEMANAL
       ====================================================== */

    const DAYS = [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday"
    ];

    function weeklyDistribution() {
        const availability = settings().availability || {};

        const known = DAYS.some(
            day => availability[day] !== undefined
        );

        if (!known) return null;

        return DAYS.map(
            day => Math.max(
                0,
                num(availability[day])
            )
        );
    }

    function configuredWeeklyHours() {
        const distribution = weeklyDistribution();

        return distribution
            ? distribution.reduce((a, b) => a + b, 0)
            : DEFAULTS.weeklyHours;
    }

    /* ======================================================
       03 — METAS CONFIGURÁVEIS
       ====================================================== */

    function getGoals() {
        const saved = settings().mentorGoals || {};

        return {
            accuracy: clamp(
                num(saved.accuracy, DEFAULTS.accuracy),
                1, 100
            ),

            dailyQuestions: clamp(
                Math.round(num(
                    saved.dailyQuestions,
                    DEFAULTS.dailyQuestions
                )),
                1, 10000
            ),

            weeklyQuestions: clamp(
                Math.round(num(
                    saved.weeklyQuestions,
                    DEFAULTS.weeklyQuestions
                )),
                1, 100000
            ),

            monthlyQuestions: clamp(
                Math.round(num(
                    saved.monthlyQuestions,
                    DEFAULTS.monthlyQuestions
                )),
                1, 1000000
            ),

            weeklyHours: clamp(
                num(
                    saved.weeklyHours,
                    configuredWeeklyHours()
                ),
                0, 168
            ),

            subjectGoals: {
                ...(saved.subjectGoals || {})
            }
        };
    }

    // Ausência de meta individual não implica herdar a meta geral.
    // null representa uma disciplina sem meta de aproveitamento.
    function normalizeSubjectGoal(value) {
        if (
            (typeof value !== "number" &&
                typeof value !== "string") ||
            (typeof value === "string" && value.trim() === "")
        ) {
            return null;
        }

        const target = Number(value);
        return Number.isFinite(target) && target >= 1 && target <= 100
            ? target
            : null;
    }

    function getSubjectGoal(subjectId) {
        const goals = getGoals();
        const id = String(subjectId);

        return Object.prototype.hasOwnProperty.call(goals.subjectGoals, id)
            ? normalizeSubjectGoal(goals.subjectGoals[id])
            : null;
    }

    async function saveGoals(values) {
        const current = state();

        if (
            !current.settings ||
            typeof DS?.commit !== "function"
        ) {
            notify("Não foi possível acessar as configurações.");
            return false;
        }

        const previous = current.settings.mentorGoals;

        const subjectGoals = {};

        Object.entries(values.subjectGoals || {})
            .forEach(([id, value]) => {
                const goal = normalizeSubjectGoal(value);
                if (
                    goal !== null &&
                    !["__proto__", "constructor", "prototype"]
                        .includes(id)
                ) {
                    subjectGoals[id] = goal;
                }
            });

        current.settings.mentorGoals = {
            accuracy: clamp(
                num(values.accuracy, 85),
                1, 100
            ),

            dailyQuestions: clamp(
                Math.round(num(values.dailyQuestions, 20)),
                1, 10000
            ),

            weeklyQuestions: clamp(
                Math.round(num(values.weeklyQuestions, 140)),
                1, 100000
            ),

            monthlyQuestions: clamp(
                Math.round(num(values.monthlyQuestions, 600)),
                1, 1000000
            ),

            weeklyHours: clamp(
                num(values.weeklyHours, 27),
                0, 168
            ),

            subjectGoals
        };

        try {
            const result = await DS.commit();

            if (result === false) {
                throw new Error("Falha no salvamento.");
            }

            formDirty = false;

            notify("Metas inteligentes salvas com sucesso.");

            render();

            return true;

        } catch (error) {
            if (previous === undefined) {
                delete current.settings.mentorGoals;
            } else {
                current.settings.mentorGoals = previous;
            }

            console.error(
                "[Delta Study — Metas]",
                error
            );

            notify("Não foi possível salvar as metas.");

            return false;
        }
    }

    /* ======================================================
       04 — ESTATÍSTICAS DE QUESTÕES
       ====================================================== */

    function questionStats(records) {
        let correct = 0;
        let wrong = 0;
        let blank = 0;

        records.forEach(record => {
            correct += Math.max(
                0,
                num(record.correct ?? record.acertos)
            );

            wrong += Math.max(
                0,
                num(record.wrong ?? record.erros)
            );

            blank += Math.max(
                0,
                num(record.blank ?? record.emBranco)
            );
        });

        const answered = correct + wrong;

        return {
            sessions: records.length,
            correct,
            wrong,
            blank,
            answered,
            total: answered + blank,
            accuracy: ratio(correct, answered)
        };
    }

    function questionRecords() {
        return arr(state().questions);
    }

    function questionPeriod(start, end) {
        return questionStats(
            questionRecords().filter(
                record => inPeriod(record, start, end)
            )
        );
    }

    function questionGoals() {
        const goals = getGoals();
        const end = today();

        const daily = questionPeriod(end, end);

        const weekly = questionPeriod(
            weekStart(end),
            end
        );

        const monthly = questionPeriod(
            monthStart(end),
            end
        );

        return {
            daily: {
                ...daily,
                target: goals.dailyQuestions,
                progress: ratio(
                    daily.answered,
                    goals.dailyQuestions
                )
            },

            weekly: {
                ...weekly,
                target: goals.weeklyQuestions,
                progress: ratio(
                    weekly.answered,
                    goals.weeklyQuestions
                )
            },

            monthly: {
                ...monthly,
                target: goals.monthlyQuestions,
                progress: ratio(
                    monthly.answered,
                    goals.monthlyQuestions
                )
            }
        };
    }

    /* ======================================================
       05 — DESEMPENHO POR DISCIPLINA
       ====================================================== */

    function getSubjectPerformance() {
        const start = addDays(today(), -29);
        const end = today();

        const records = questionRecords().filter(
            record => inPeriod(record, start, end)
        );

        return subjects().map(subject => {
            const stats = questionStats(
                records.filter(
                    record => belongsTo(record, subject)
                )
            );

            const target = getSubjectGoal(subject.id);
            const hasGoal = target !== null;

            const sufficient =
                stats.answered >= MIN_QUESTIONS;

            const difference = !hasGoal || stats.accuracy === null
                ? null
                : target - stats.accuracy;

            let status = hasGoal
                ? "Amostra insuficiente"
                : "Sem meta definida";
            let color = "neutral";

            if (hasGoal && sufficient) {
                if (stats.accuracy >= target) {
                    status = "Meta atingida";
                    color = "success";

                } else if (difference <= 10) {
                    status = "Próximo da meta";
                    color = "warning";

                } else {
                    status = "Abaixo da meta";
                    color = "danger";
                }
            }

            return {
                subjectId: subject.id,
                name: subjectName(subject),
                target,
                hasGoal,
                sufficient,
                difference,
                status,
                color,
                ...stats
            };
        });
    }

    /* ======================================================
       06 — HISTÓRICO MENSAL
       ====================================================== */

    function getMonthlyHistory(months = 12) {
        const current = parseDate(today());
        const records = questionRecords().filter(
            record => {
                const date = recordDate(record);

                return date && date <= today();
            }
        );

        const history = [];

        for (let i = months - 1; i >= 0; i--) {
            const date = new Date(
                current.getFullYear(),
                current.getMonth() - i,
                1,
                12
            );

            const key = monthKey(date);

            const stats = questionStats(
                records.filter(
                    record =>
                        monthKey(recordDate(record)) === key
                )
            );

            history.push({
                month: key,
                label: monthLabel(key),
                complete: key !== monthKey(today()),
                ...stats
            });
        }

        return history;
    }

    /* ======================================================
       07 — PROJEÇÃO DE APROVEITAMENTO
       ====================================================== */

    function calculateProjection(history, target) {
        const eligible = history
            .map((item, index) => ({
                ...item,
                index
            }))
            .filter(item =>
                item.complete &&
                item.answered >= MIN_MONTHLY_QUESTIONS &&
                item.accuracy !== null
            )
            .slice(-6);

        if (eligible.length < MIN_PROJECTION_MONTHS) {
            return {
                available: false,
                eligibleMonths: eligible.length,
                reason:
                    "São necessários pelo menos três meses " +
                    "encerrados, com 30 questões respondidas " +
                    "em cada mês, para calcular uma tendência."
            };
        }

        const count = eligible.length;

        const meanX = eligible.reduce(
            (sum, item) => sum + item.index,
            0
        ) / count;

        const meanY = eligible.reduce(
            (sum, item) => sum + item.accuracy,
            0
        ) / count;

        let numerator = 0;
        let denominator = 0;

        eligible.forEach(item => {
            numerator +=
                (item.index - meanX) *
                (item.accuracy - meanY);

            denominator +=
                Math.pow(item.index - meanX, 2);
        });

        if (!denominator) {
            return {
                available: false,
                reason: "Histórico insuficiente para projeção."
            };
        }

        const slope = numerator / denominator;
        const intercept = meanY - slope * meanX;

        const current = parseDate(today());
        const lastIndex = history.length - 1;
        const future = [];

        for (let i = 1; i <= 3; i++) {
            const date = new Date(
                current.getFullYear(),
                current.getMonth() + i,
                1,
                12
            );

            future.push({
                month: monthKey(date),
                label: monthLabel(monthKey(date)),
                accuracy: clamp(
                    intercept + slope * (lastIndex + i),
                    0, 100
                ),
                target
            });
        }

        return {
            available: true,
            slope,
            eligibleMonths: count,

            trend: slope > 0.5
                ? "Crescente"
                : slope < -0.5
                    ? "Decrescente"
                    : "Estável",

            future,
            target
        };
    }

    /* ======================================================
       08 — HORAS DE ESTUDO E CONSTÂNCIA
       ====================================================== */

    function studyLogs() {
        return arr(state().studyLogs);
    }

    function studyMinutes(start, end) {
        return studyLogs()
            .filter(log => inPeriod(log, start, end))
            .reduce(
                (sum, log) =>
                    sum + Math.max(
                        0,
                        num(log.minutes ?? log.actualMinutes)
                    ),
                0
            );
    }

    function getStudyProgress() {
        const end = today();
        const start = addDays(end, -29);

        const daily = studyMinutes(end, end);

        const weekly = studyMinutes(
            weekStart(end),
            end
        );

        const monthly = studyMinutes(
            monthStart(end),
            end
        );

        const target = getGoals().weeklyHours * 60;

        const studiedDates = new Set(
            studyLogs()
                .filter(log =>
                    inPeriod(log, start, end) &&
                    num(log.minutes ?? log.actualMinutes) > 0
                )
                .map(recordDate)
        );

        let availableDays = 0;
        let fulfilledDays = 0;

        let availabilityKnown =
            typeof DS?.getAvailableMinutes === "function";

        const configuredStart = dateKey(
            settings().startDate
        );

        if (availabilityKnown) {
            for (let i = 0; i < 30; i++) {
                const date = addDays(start, i);

                if (
                    configuredStart &&
                    date < configuredStart
                ) {
                    continue;
                }

                try {
                    const available =
                        DS.getAvailableMinutes(date);

                    if (
                        available === null ||
                        available === undefined ||
                        !Number.isFinite(Number(available))
                    ) {
                        availabilityKnown = false;
                        break;
                    }

                    if (Number(available) > 0) {
                        availableDays++;

                        if (studiedDates.has(date)) {
                            fulfilledDays++;
                        }
                    }

                } catch (error) {
                    availabilityKnown = false;
                    break;
                }
            }
        }

        return {
            daily,
            weekly,
            monthly,
            weeklyTarget: target,
            weeklyProgress: ratio(weekly, target),
            studiedDays: studiedDates.size,
            availableDays,
            fulfilledDays,

            consistency: availabilityKnown
                ? ratio(fulfilledDays, availableDays)
                : null
        };
    }

    /* ======================================================
       09 — EVOLUÇÃO NOS SIMULADOS
       ====================================================== */

    function getSimulationHistory() {
        return arr(state().simulations)
            .filter(record => {
                const date = recordDate(record);

                return date && date <= today();
            })
            .map(record => {
                const correct = Math.max(
                    0,
                    num(record.correct ?? record.acertos)
                );

                const wrong = Math.max(
                    0,
                    num(record.wrong ?? record.erros)
                );

                const blank = Math.max(
                    0,
                    num(record.blank ?? record.emBranco)
                );

                const total = Math.max(
                    correct + wrong + blank,
                    num(record.total)
                );

                return {
                    id: record.id,
                    date: recordDate(record),
                    name: record.name || "Simulado",
                    correct,
                    wrong,
                    blank,
                    total,
                    accuracy: ratio(correct, total),
                    answeredAccuracy: ratio(
                        correct,
                        correct + wrong
                    )
                };
            })
            .sort(
                (a, b) => a.date.localeCompare(b.date)
            );
    }

    function getSimulationSummary() {
        const history = getSimulationHistory();

        const valid = history.filter(
            item => item.accuracy !== null
        );

        const latest =
            valid[valid.length - 1] || null;

        const previous =
            valid[valid.length - 2] || null;

        const best = valid.length
            ? valid.reduce(
                (a, b) =>
                    a.accuracy >= b.accuracy ? a : b
            )
            : null;

        return {
            history,
            total: history.length,
            latest,
            previous,
            best,

            evolution: latest && previous
                ? latest.accuracy - previous.accuracy
                : null
        };
    }

    /* ======================================================
       10 — INTEGRAÇÃO COM O DIAGNÓSTICO AVANÇADO
       ====================================================== */

    function getDiagnosticReport() {
        const api = window.DeltaMentorDiagnostics;

        if (!api) return null;

        try {
            const result = api.getReport?.();

            if (
                result &&
                Array.isArray(result.subjects)
            ) {
                return result;
            }

            const analyzed = api.analyze?.();

            return analyzed &&
                Array.isArray(analyzed.subjects)
                ? analyzed
                : null;

        } catch (error) {
            console.warn(
                "[Delta Study — Metas] Diagnóstico indisponível.",
                error
            );

            return null;
        }
    }

    function getContentProgress() {
        const diagnostic = getDiagnosticReport();

        if (!diagnostic?.subjects?.length) {
            return {
                available: false,
                reason:
                    "Aguardando os dados do diagnóstico avançado."
            };
        }

        const rows = diagnostic.subjects.map(
            item => item.contents
        );

        const valid = rows.every(item =>
            item &&
            item.remainingPages !== null &&
            item.remainingPages !== undefined &&
            Number.isFinite(Number(item.remainingPages))
        );

        if (!valid) {
            return {
                available: false,
                reason:
                    "Não foi possível identificar todas " +
                    "as páginas restantes dos materiais."
            };
        }

        const total = rows.reduce(
            (sum, item) =>
                sum + Math.max(0, num(item.total)),
            0
        );

        const completed = rows.reduce(
            (sum, item) =>
                sum + Math.max(0, num(item.completed)),
            0
        );

        const remainingPages = rows.reduce(
            (sum, item) =>
                sum + Math.max(0, num(item.remainingPages)),
            0
        );

        return {
            available: true,
            total,
            completed,
            pending: Math.max(0, total - completed),
            remainingPages,
            progress: ratio(completed, total)
        };
    }

    /* ======================================================
       11 — SIMULADOR DE CARGA HORÁRIA
       ====================================================== */

    function readingSettings() {
        const config = settings();

        return {
            speed: Math.max(
                0,
                num(config.readingSpeed, 10)
            ),

            theoryPercentage: clamp(
                num(config.theoryPercentage, 67),
                0, 100
            ),

            jurisprudenceMinutes: Math.max(
                0,
                num(config.jurisprudenceMinutes, 60)
            ),

            questionsMinutes: Math.max(
                0,
                num(config.questionsMinutes, 60)
            )
        };
    }

    function calculateScenario(hours) {
        const weeklyHours = clamp(
            num(hours),
            0, 168
        );

        const distribution = weeklyDistribution();
        const config = readingSettings();
        const contents = getContentProgress();

        if (!distribution) {
            return {
                available: false,
                weeklyHours,
                reason:
                    "Disponibilidade semanal não identificada."
            };
        }

        const baseHours = distribution.reduce(
            (sum, value) => sum + value,
            0
        );

        if (baseHours <= 0) {
            return {
                available: false,
                weeklyHours,
                reason:
                    "Configure a disponibilidade semanal " +
                    "antes de utilizar o simulador."
            };
        }

        const scaled = distribution.map(
            value => value / baseHours * weeklyHours * 60
        );

        const fixed =
            config.jurisprudenceMinutes +
            config.questionsMinutes;

        let theory = 0;
        let legislation = 0;
        let jurisprudence = 0;
        let questions = 0;
        let studyDays = 0;

        for (const available of scaled) {
            if (available <= 0) continue;

            if (available > 1440) {
                return {
                    available: false,
                    weeklyHours,
                    reason:
                        "O cenário ultrapassa 24 horas " +
                        "de estudo em um único dia."
                };
            }

            if (available < fixed) {
                return {
                    available: false,
                    weeklyHours,
                    reason:
                        "A carga horária não comporta os " +
                        "blocos obrigatórios de jurisprudência " +
                        "e questões em todos os dias de estudo."
                };
            }

            studyDays++;

            jurisprudence +=
                config.jurisprudenceMinutes;

            questions +=
                config.questionsMinutes;

            const remaining = available - fixed;

            theory += remaining *
                config.theoryPercentage / 100;

            legislation += remaining *
                (100 - config.theoryPercentage) / 100;
        }

        const pagesPerWeek =
            theory / 60 * config.speed;

        const remainingPages = contents.available
            ? contents.remainingPages
            : null;

        let weeks = null;
        let completionDate = null;

        if (remainingPages === 0) {
            weeks = 0;
            completionDate = today();

        } else if (
            remainingPages !== null &&
            pagesPerWeek > 0
        ) {
            weeks = remainingPages / pagesPerWeek;

            if (weeks * 7 < 36500) {
                completionDate = addDays(
                    today(),
                    Math.ceil(weeks * 7)
                );
            }
        }

        return {
            available: true,
            weeklyHours,
            studyDays,
            theory,
            legislation,
            jurisprudence,
            questions,
            speed: config.speed,
            pagesPerWeek,
            remainingPages,
            weeks,

            months: weeks === null
                ? null
                : weeks / 4.345,

            completionDate
        };
    }

    /* ======================================================
       12 — INDICADOR DE CUMPRIMENTO DAS METAS
       ====================================================== */

    function calculatePreparation(
        questions,
        study,
        performance,
        contents
    ) {
        const targeted = performance.filter(
            item => item.hasGoal
        );

        const evaluated = targeted.filter(
            item => item.sufficient
        );

        const reached = evaluated.filter(
            item => item.accuracy >= item.target
        );

        const components = [
            {
                name: "Questões semanais",
                weight: 30,
                value: questions.weekly.progress
            },
            {
                name: "Horas semanais",
                weight: 30,
                value: study.weeklyProgress
            },
            {
                name: "Constância nos estudos",
                weight: 20,
                value: study.consistency
            },
            {
                name: "Metas por disciplina",
                weight: 20,

                value:
                    evaluated.length > 0 &&
                    evaluated.length === targeted.length
                        ? ratio(
                            reached.length,
                            evaluated.length
                        )
                        : null
            }
        ];

        const valid = components.filter(
            item => item.value !== null &&
                item.value !== undefined
        );

        const totalWeight = valid.reduce(
            (sum, item) => sum + item.weight,
            0
        );

        const score = totalWeight > 0
            ? valid.reduce(
                (sum, item) =>
                    sum +
                    clamp(item.value, 0, 100) *
                    item.weight,
                0
            ) / totalWeight
            : null;

        return {
            score,
            components,
            evaluatedSubjects: evaluated.length,
            totalSubjects: targeted.length,
            reachedSubjects: reached.length,

            partial:
                valid.length !== components.length,

            coverage: contents.available
                ? contents.progress
                : null
        };
    }

    /* ======================================================
       13 — ALERTAS INTELIGENTES
       ====================================================== */

    function getAlerts(data) {
        const alerts = [];

        const insufficient = data.subjects.filter(
            item => item.hasGoal && !item.sufficient
        );

        if (insufficient.length) {
            alerts.push({
                type: "info",
                title: "Amplie a base de avaliação",

                text:
                    `${insufficient.length} disciplina(s) com meta ` +
                    "ainda possuem menos de 20 questões " +
                    "respondidas nos últimos 30 dias."
            });
        }

        const below = data.subjects
            .filter(item =>
                item.hasGoal &&
                item.sufficient &&
                item.accuracy < item.target
            )
            .sort(
                (a, b) => b.difference - a.difference
            );

        if (below.length) {
            const item = below[0];

            alerts.push({
                type: "warning",
                title: "Disciplina com maior dificuldade",

                text:
                    `${item.name}: aproveitamento de ` +
                    `${pct(item.accuracy)}, diante da meta ` +
                    `de ${pct(item.target)}.`
            });
        }

        if (data.questions.daily.progress >= 100) {
            alerts.push({
                type: "success",
                title: "Meta diária atingida",

                text:
                    "Você alcançou a quantidade de " +
                    "questões estabelecida para hoje."
            });
        }

        if (data.questions.weekly.progress >= 100) {
            alerts.push({
                type: "success",
                title: "Meta semanal atingida",

                text:
                    "Você alcançou a meta semanal de questões."
            });
        }

        if (
            data.study.weeklyTarget > 0 &&
            data.study.weeklyProgress >= 100
        ) {
            alerts.push({
                type: "success",
                title: "Meta de horas atingida",

                text:
                    "A carga horária semanal estabelecida " +
                    "foi cumprida."
            });
        }

        const monthly = data.questions.monthly;

        if (monthly.answered < monthly.target) {
            const date = parseDate(today());

            const lastDay = new Date(
                date.getFullYear(),
                date.getMonth() + 1,
                0
            ).getDate();

            const remainingDays =
                lastDay - date.getDate() + 1;

            const remaining =
                monthly.target - monthly.answered;

            alerts.push({
                type: "info",
                title: "Ritmo para alcançar a meta mensal",

                text:
                    `Faltam ${fmt(remaining)} questões. ` +
                    `Média necessária de ${Math.ceil(
                        remaining / remainingDays
                    )} questões por dia de calendário, ` +
                    "incluindo hoje."
            });
        }

        const latest = data.simulations.latest;

        if (latest && latest.total > 0) {
            const blankRate = ratio(
                latest.blank,
                latest.total
            );

            if (blankRate >= 30) {
                alerts.push({
                    type: "warning",
                    title: "Questões em branco nos simulados",

                    text:
                        `${pct(blankRate)} dos itens do último ` +
                        "simulado ficaram em branco. Avalie " +
                        "o domínio do conteúdo, o tempo de " +
                        "prova e a estratégia da banca."
                });
            }
        }

        if (!data.projection.available) {
            alerts.push({
                type: "info",
                title: "Projeção em fase de coleta de dados",
                text: data.projection.reason
            });

        } else if (
            data.projection.trend === "Decrescente"
        ) {
            alerts.push({
                type: "warning",
                title: "Tendência decrescente",

                text:
                    "Revise a estratégia de estudo e utilize " +
                    "o caderno de erros para identificar " +
                    "as principais dificuldades."
            });
        }

        return alerts;
    }

    /* ======================================================
       14 — RELATÓRIO CONSOLIDADO
       ====================================================== */

    function analyze() {
        const goals = getGoals();

        const general = questionPeriod(
            addDays(today(), -29),
            today()
        );

        const questions = questionGoals();
        const performance = getSubjectPerformance();
        const study = getStudyProgress();
        const history = getMonthlyHistory(12);
        const simulations = getSimulationSummary();
        const contents = getContentProgress();

        const projection = calculateProjection(
            history,
            goals.accuracy
        );

        const scenario = calculateScenario(
            scenarioHours === null
                ? configuredWeeklyHours()
                : scenarioHours
        );

        const preparation = calculatePreparation(
            questions,
            study,
            performance,
            contents
        );

        report = {
            version: VERSION,
            generatedAt: new Date().toISOString(),
            goals,
            general,
            questions,
            subjects: performance,
            study,
            history,
            simulations,
            contents,
            projection,
            scenario,
            preparation
        };

        report.alerts = getAlerts(report);

        return report;
    }

    /* ======================================================
       15 — ESTILOS VISUAIS
       ====================================================== */

    function installStyles() {
        if (document.getElementById(STYLE)) return;

        const style = document.createElement("style");

        style.id = STYLE;

        style.textContent = `
            #${ROOT} {
                --mg-gold: #d8b66a;
                --mg-bg: #151f2e;
                --mg-inner: #101923;
                --mg-border: #293747;
                --mg-text: #e8eef7;
                --mg-muted: #91a6bd;
                --mg-green: #36b584;
                --mg-blue: #5795e5;
                --mg-red: #ef6464;

                display: grid;
                gap: 22px;
                margin: 24px 0;
                color: var(--mg-text);
            }

            #${ROOT} * {
                box-sizing: border-box;
            }

            #${ROOT} .mg-panel {
                background: var(--mg-bg);
                border: 1px solid var(--mg-border);
                border-radius: 16px;
                padding: 22px;
                min-width: 0;
            }

            #${ROOT} h2,
            #${ROOT} h3,
            #${ROOT} h4 {
                color: var(--mg-gold);
                margin: 0 0 14px;
            }

            #${ROOT} h2 {
                font-size: 22px;
            }

            #${ROOT} h3 {
                font-size: 18px;
            }

            #${ROOT} p {
                color: var(--mg-muted);
                font-size: 13px;
                line-height: 1.7;
                margin: 9px 0;
            }

            #${ROOT} .mg-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
            }

            #${ROOT} .mg-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(145px, 1fr));
                gap: 12px;
                margin: 18px 0;
            }

            #${ROOT} .mg-card {
                background: var(--mg-inner);
                border: 1px solid var(--mg-border);
                border-radius: 12px;
                padding: 18px 12px;
                text-align: center;
                min-width: 0;
            }

            #${ROOT} .mg-label,
            #${ROOT} .mg-small {
                color: var(--mg-muted);
                font-size: 12px;
                line-height: 1.6;
            }

            #${ROOT} .mg-value {
                color: var(--mg-gold);
                font-size: 25px;
                font-weight: 700;
                margin: 10px 0;
                overflow-wrap: anywhere;
            }

            #${ROOT} .mg-progress {
                height: 9px;
                width: 100%;
                background: var(--mg-border);
                border-radius: 20px;
                overflow: hidden;
                margin: 11px 0;
            }

            #${ROOT} .mg-progress span {
                display: block;
                height: 100%;
                border-radius: inherit;
                background: var(--mg-gold);
            }

            #${ROOT} .mg-progress.success span {
                background: var(--mg-green);
            }

            #${ROOT} .mg-progress.danger span {
                background: var(--mg-red);
            }

            #${ROOT} .mg-progress.neutral span {
                background: var(--mg-muted);
            }

            #${ROOT} .mg-success {
                color: var(--mg-green);
            }

            #${ROOT} .mg-warning {
                color: var(--mg-gold);
            }

            #${ROOT} .mg-danger {
                color: var(--mg-red);
            }

            #${ROOT} .mg-neutral {
                color: var(--mg-muted);
            }

            #${ROOT} .mg-item {
                padding: 15px 0;
                border-bottom: 1px solid var(--mg-border);
            }

            #${ROOT} .mg-item:last-child {
                border-bottom: 0;
            }

            #${ROOT} .mg-button {
                border: 1px solid var(--mg-gold);
                border-radius: 9px;
                padding: 12px 16px;
                background: transparent;
                color: var(--mg-gold);
                font-size: 13px;
                font-weight: 600;
                cursor: pointer;
                font-family: inherit;
            }

            #${ROOT} .mg-button:hover {
                filter: brightness(1.12);
            }

            #${ROOT} .mg-button:disabled {
                opacity: .55;
                cursor: wait;
            }

            #${ROOT} .mg-primary {
                background: var(--mg-gold);
                color: #101923;
            }

            #${ROOT} .mg-form-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(190px, 1fr));
                gap: 15px;
                margin: 18px 0;
            }

            #${ROOT} label {
                display: block;
                color: var(--mg-muted);
                font-size: 13px;
            }

            #${ROOT} input[type="number"] {
                width: 100%;
                min-width: 0;
                display: block;
                padding: 12px;
                margin-top: 8px;
                border: 1px solid var(--mg-border);
                border-radius: 8px;
                background: #0d1420;
                color: var(--mg-text);
                font-family: inherit;
            }

            #${ROOT} input[type="range"] {
                width: 100%;
                accent-color: var(--mg-gold);
                margin: 16px 0;
            }

            #${ROOT} .mg-table {
                overflow-x: auto;
                margin: 16px 0;
            }

            #${ROOT} table {
                width: 100%;
                min-width: 570px;
                border-collapse: collapse;
                font-size: 13px;
            }

            #${ROOT} th {
                background: #1b2939;
                color: var(--mg-gold);
                text-align: left;
                padding: 13px;
            }

            #${ROOT} td {
                color: var(--mg-muted);
                padding: 13px;
                border-bottom: 1px solid var(--mg-border);
            }

            #${ROOT} .mg-alert {
                background: var(--mg-inner);
                border-left: 4px solid var(--mg-blue);
                border-radius: 7px;
                padding: 14px;
                margin: 12px 0;
            }

            #${ROOT} .mg-alert.warning {
                border-left-color: var(--mg-gold);
            }

            #${ROOT} .mg-alert.success {
                border-left-color: var(--mg-green);
            }

            #${ROOT} .mg-chart {
                overflow-x: auto;
                margin: 18px 0;
            }

            #${ROOT} .mg-chart svg {
                display: block;
                width: 100%;
                min-width: 520px;
                height: auto;
            }

            #${ROOT} summary {
                color: var(--mg-gold);
                cursor: pointer;
                padding: 10px 0;
                font-size: 13px;
            }

            #${ROOT} hr {
                border: 0;
                border-top: 1px solid var(--mg-border);
                margin: 22px 0;
            }

            @media (max-width: 600px) {
                #${ROOT} .mg-panel {
                    padding: 15px;
                }

                #${ROOT} .mg-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                #${ROOT} .mg-value {
                    font-size: 20px;
                }

                #${ROOT} .mg-form-grid {
                    grid-template-columns: 1fr;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ======================================================
       16 — COMPONENTES VISUAIS
       ====================================================== */

    function panel(title, content) {
        return `
            <section class="mg-panel">
                <h3>${esc(title)}</h3>
                ${content}
            </section>
        `;
    }

    function card(label, value, description = "") {
        return `
            <div class="mg-card">
                <div class="mg-label">
                    ${esc(label)}
                </div>

                <div class="mg-value">
                    ${esc(value)}
                </div>

                <div class="mg-small">
                    ${esc(description)}
                </div>
            </div>
        `;
    }

    function grid(cards) {
        return `
            <div class="mg-grid">
                ${cards.join("")}
            </div>
        `;
    }

    function progress(value, color = "") {
        if (value === null || value === undefined) {
            return `
                <div class="mg-small">
                    Dados insuficientes
                </div>
            `;
        }

        const width = clamp(num(value), 0, 100);

        return `
            <div
                class="mg-progress ${esc(color)}"
                role="progressbar"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow="${width}"
            >
                <span style="width:${width}%"></span>
            </div>
        `;
    }

    function goalRow(label, value, target, percent) {
        const reached =
            percent !== null && percent >= 100;

        return `
            <div class="mg-item">

                <div class="mg-row">
                    <strong>${esc(label)}</strong>

                    <span class="${
                        reached
                            ? "mg-success"
                            : "mg-warning"
                    }">
                        ${esc(value)} / ${esc(target)}
                    </span>
                </div>

                ${progress(
                    percent,
                    reached ? "success" : ""
                )}

                <div class="mg-small">
                    ${percent === null
                        ? "Meta não configurada"
                        : `${pct(percent)} da meta`}
                </div>

            </div>
        `;
    }

    function alertHTML(alert) {
        return `
            <div class="mg-alert ${esc(alert.type)}">
                <strong>${esc(alert.title)}</strong>
                <p>${esc(alert.text)}</p>
            </div>
        `;
    }

    function table(headers, rows) {
        return `
            <div class="mg-table">
                <table>
                    <thead>
                        <tr>
                            ${headers.map(
                                item => `<th>${esc(item)}</th>`
                            ).join("")}
                        </tr>
                    </thead>

                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                ${row.map(
                                    item => `<td>${esc(item)}</td>`
                                ).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        `;
    }

    function inputField(
        label,
        name,
        value,
        min,
        max,
        step = 1
    ) {
        return `
            <label>
                ${esc(label)}

                <input
                    type="number"
                    name="${esc(name)}"
                    value="${esc(value)}"
                    min="${min}"
                    max="${max}"
                    step="${step}"
                    required
                >
            </label>
        `;
    }

    /* ======================================================
       17 — GRÁFICO DE EVOLUÇÃO
       ====================================================== */

    function renderChart(data) {
        const first = data.history.find(
            item => item.accuracy !== null
        );

        if (!first) {
            return `
                <p>
                    Registre questões para iniciar
                    o histórico de evolução.
                </p>
            `;
        }

        const points = [
            ...data.history
                .filter(item => item.month >= first.month)
                .map(item => ({
                    ...item,
                    projected: false
                })),

            ...(data.projection.available
                ? data.projection.future.map(item => ({
                    ...item,
                    projected: true
                }))
                : [])
        ];

        const width = 800;
        const height = 260;
        const left = 50;
        const right = 25;
        const top = 20;
        const bottom = 45;

        const plotWidth = width - left - right;
        const plotHeight = height - top - bottom;

        const x = index => points.length === 1
            ? left + plotWidth / 2
            : left +
                index / (points.length - 1) * plotWidth;

        const y = value => top +
            (100 - clamp(num(value), 0, 100)) /
            100 * plotHeight;

        const lines = [0, 25, 50, 75, 100]
            .map(value => `
                <line
                    x1="${left}"
                    y1="${y(value)}"
                    x2="${width - right}"
                    y2="${y(value)}"
                    stroke="#293747"
                />

                <text
                    x="${left - 8}"
                    y="${y(value) + 4}"
                    text-anchor="end"
                    font-size="11"
                    fill="#91a6bd"
                >
                    ${value}%
                </text>
            `).join("");

        let historicalPath = "";
        let projectedPath = "";

        let lastHistorical = false;
        let lastProjected = false;

        points.forEach((point, index) => {
            if (
                point.accuracy === null ||
                point.accuracy === undefined
            ) {
                lastHistorical = false;
                lastProjected = false;
                return;
            }

            const position =
                `${x(index)} ${y(point.accuracy)}`;

            if (point.projected) {
                projectedPath +=
                    `${lastProjected ? "L" : "M"} ` +
                    `${position} `;

                lastProjected = true;

            } else {
                historicalPath +=
                    `${lastHistorical ? "L" : "M"} ` +
                    `${position} `;

                lastHistorical = true;
            }
        });

        const dots = points.map((point, index) => {
            if (point.accuracy == null) return "";

            return `
                <circle
                    cx="${x(index)}"
                    cy="${y(point.accuracy)}"
                    r="4"
                    fill="${
                        point.projected
                            ? "#d8b66a"
                            : "#5795e5"
                    }"
                >
                    <title>
                        ${esc(point.label)}:
                        ${pct(point.accuracy)}
                    </title>
                </circle>
            `;
        }).join("");

        const labels = points.map((point, index) => {
            if (
                points.length > 9 &&
                index % 2 !== 0 &&
                index !== points.length - 1
            ) {
                return "";
            }

            return `
                <text
                    x="${x(index)}"
                    y="${height - 15}"
                    font-size="10"
                    text-anchor="middle"
                    fill="#91a6bd"
                >
                    ${esc(point.label)}
                </text>
            `;
        }).join("");

        return `
            <div class="mg-chart">

                <svg
                    viewBox="0 0 ${width} ${height}"
                    role="img"
                    aria-label="Evolução do aproveitamento"
                >
                    ${lines}

                    <line
                        x1="${left}"
                        y1="${y(data.goals.accuracy)}"
                        x2="${width - right}"
                        y2="${y(data.goals.accuracy)}"
                        stroke="#36b584"
                        stroke-width="2"
                        stroke-dasharray="5 5"
                    />

                    <path
                        d="${historicalPath}"
                        fill="none"
                        stroke="#5795e5"
                        stroke-width="3"
                    />

                    <path
                        d="${projectedPath}"
                        fill="none"
                        stroke="#d8b66a"
                        stroke-width="3"
                        stroke-dasharray="7 5"
                    />

                    ${dots}
                    ${labels}

                </svg>

            </div>

            <div class="mg-row mg-small">
                <span style="color:#5795e5">
                    ● Histórico registrado
                </span>

                <span style="color:#d8b66a">
                    ● Projeção estimada
                </span>

                <span style="color:#36b584">
                    ● Meta configurada
                </span>
            </div>
        `;
    }

    /* ======================================================
       18 — PAINEL PRINCIPAL
       ====================================================== */

    function renderOverview(data) {
        return `
            <section class="mg-panel">

                <div class="mg-row">

                    <h2>
                        ✦ Projeção de desempenho
                        e metas inteligentes
                    </h2>

                    <button
                        type="button"
                        class="mg-button"
                        data-mg-action="refresh"
                    >
                        Atualizar análise
                    </button>

                </div>

                <p>
                    Acompanhamento estratégico da preparação
                    para concursos públicos.
                </p>

                ${grid([
                    card(
                        "Aproveitamento atual",
                        pct(data.general.accuracy),
                        "Últimos 30 dias"
                    ),

                    card(
                        "Meta de aproveitamento",
                        pct(data.goals.accuracy),
                        "Objetivo configurável"
                    ),

                    card(
                        "Questões no mês",
                        `${fmt(data.questions.monthly.answered)} / ` +
                        `${fmt(data.goals.monthlyQuestions)}`
                    ),

                    card(
                        "Horas nesta semana",
                        minutes(data.study.weekly)
                    ),

                    card(
                        "Cumprimento das metas",
                        pct(data.preparation.score),

                        data.preparation.partial
                            ? "Indicador parcial"
                            : "Indicador composto"
                    ),

                    card(
                        "Conteúdos concluídos",
                        pct(data.preparation.coverage)
                    )
                ])}

                <p>
                    Última atualização:
                    ${esc(
                        new Date(
                            data.generatedAt
                        ).toLocaleString("pt-BR")
                    )}
                </p>

                <p>
                    O indicador de cumprimento das metas
                    não representa uma probabilidade
                    de aprovação em concurso.
                </p>

            </section>
        `;
    }

    /* ======================================================
       19 — METAS DE ESTUDO E QUESTÕES
       ====================================================== */

    function renderGoals(data) {
        const q = data.questions;
        const s = data.study;

        return panel(
            "Metas de estudo e questões",
            `
                <p>
                    Acompanhe os objetivos estabelecidos
                    para cada período.
                </p>

                ${goalRow(
                    "Questões de hoje",
                    fmt(q.daily.answered),
                    fmt(q.daily.target),
                    q.daily.progress
                )}

                ${goalRow(
                    "Questões nesta semana",
                    fmt(q.weekly.answered),
                    fmt(q.weekly.target),
                    q.weekly.progress
                )}

                ${goalRow(
                    "Questões neste mês",
                    fmt(q.monthly.answered),
                    fmt(q.monthly.target),
                    q.monthly.progress
                )}

                ${goalRow(
                    "Horas de estudo nesta semana",
                    minutes(s.weekly),
                    minutes(s.weeklyTarget),
                    s.weeklyProgress
                )}

                ${grid([
                    card(
                        "Estudo de hoje",
                        minutes(s.daily)
                    ),

                    card(
                        "Estudo no mês",
                        minutes(s.monthly)
                    ),

                    card(
                        "Dias estudados",
                        fmt(s.studiedDays),
                        "Últimos 30 dias"
                    ),

                    card(
                        "Constância",
                        pct(s.consistency),
                        "Dias com estudo registrado"
                    )
                ])}

                <p>
                    A semana começa na segunda-feira.
                    Os simulados são apresentados separadamente.
                    A constância utiliza a disponibilidade
                    atualmente configurada como referência.
                </p>
            `
        );
    }

    /* ======================================================
       20 — EVOLUÇÃO E PROJEÇÃO
       ====================================================== */

    function renderEvolution(data) {
        const projection = data.projection;

        return panel(
            "Evolução do aproveitamento",
            `
                <p>
                    Aproveitamento calculado sobre questões
                    respondidas, sem pontos líquidos.
                </p>

                ${renderChart(data)}

                ${projection.available ? `
                    ${grid([
                        card(
                            "Tendência",
                            projection.trend
                        ),

                        card(
                            "Variação mensal estimada",
                            `${
                                projection.slope >= 0 ? "+" : ""
                            }${fmt(projection.slope, 1)} p.p.`
                        ),

                        card(
                            "Meses analisados",
                            fmt(projection.eligibleMonths)
                        )
                    ])}

                    <h4>
                        Projeção para os próximos três meses
                    </h4>

                    ${table(
                        [
                            "Mês",
                            "Aproveitamento estimado",
                            "Meta"
                        ],

                        projection.future.map(item => [
                            item.label,
                            pct(item.accuracy),
                            pct(item.target)
                        ])
                    )}

                    <p>
                        Estimativa por tendência linear.
                        Alterações na dificuldade das questões,
                        na banca ou na rotina podem modificar
                        significativamente os resultados.
                    </p>

                ` : alertHTML({
                    type: "info",
                    title: "Aguardando histórico suficiente",
                    text: projection.reason
                })}

                <details>
                    <summary>
                        Visualizar histórico mensal completo
                    </summary>

                    ${table(
                        [
                            "Mês",
                            "Respondidas",
                            "Acertos",
                            "Erros",
                            "Aproveitamento"
                        ],

                        data.history.map(item => [
                            item.label,
                            item.answered,
                            item.correct,
                            item.wrong,
                            pct(item.accuracy)
                        ])
                    )}
                </details>
            `
        );
    }

    /* ======================================================
       21 — METAS POR DISCIPLINA
       ====================================================== */

    function renderSubjects(data) {
        return panel(
            "Metas de aproveitamento por disciplina",
            `
                <p>
                    Resultados dos últimos 30 dias.
                    Apenas disciplinas com meta definida são classificadas,
                    com pelo menos 20 questões respondidas por disciplina.
                    O histórico das disciplinas sem meta continua visível.
                </p>

                ${data.subjects.length
                    ? data.subjects.map(item => `
                        <div class="mg-item">

                            <div class="mg-row">

                                <strong>
                                    ${esc(item.name)}
                                </strong>

                                <span class="mg-${item.color}">
                                    ${pct(item.accuracy)}
                                    ${item.hasGoal
                                        ? " / " + pct(item.target)
                                        : ""}
                                </span>

                            </div>

                            ${progress(
                                item.accuracy,
                                item.color
                            )}

                            <div class="mg-row mg-small">

                                <span>
                                    ${item.answered} respondidas ·
                                    ${item.correct} acertos ·
                                    ${item.wrong} erros
                                </span>

                                <span class="mg-${item.color}">
                                    ${esc(item.status)}
                                </span>

                            </div>

                            ${
                                item.hasGoal &&
                                item.sufficient &&
                                item.difference > 0
                                    ? `
                                        <p>
                                            Faltam
                                            ${fmt(
                                                item.difference,
                                                1
                                            )}
                                            pontos percentuais
                                            para alcançar a meta.
                                        </p>
                                    `
                                    : ""
                            }

                        </div>
                    `).join("")
                    : "<p>Nenhuma disciplina ativa cadastrada.</p>"
                }
            `
        );
    }

    /* ======================================================
       22 — EVOLUÇÃO NOS SIMULADOS
       ====================================================== */

    function renderSimulations(data) {
        const s = data.simulations;

        const evolution = s.evolution === null
            ? "—"
            : `${s.evolution >= 0 ? "+" : ""}${
                fmt(s.evolution, 1)
            } p.p.`;

        return panel(
            "Evolução nos simulados",
            `
                <p>
                    Aproveitamento calculado sobre o total
                    de itens, incluindo questões em branco.
                </p>

                ${grid([
                    card(
                        "Simulados realizados",
                        fmt(s.total)
                    ),

                    card(
                        "Último resultado",
                        pct(s.latest?.accuracy)
                    ),

                    card(
                        "Melhor resultado",
                        pct(s.best?.accuracy)
                    ),

                    card(
                        "Variação entre os dois últimos",
                        evolution
                    )
                ])}

                ${s.history.length
                    ? table(
                        [
                            "Data",
                            "Simulado",
                            "Itens",
                            "Acertos",
                            "Erros",
                            "Em branco",
                            "Aproveitamento"
                        ],

                        s.history.map(item => [
                            formatDate(item.date),
                            item.name,
                            item.total,
                            item.correct,
                            item.wrong,
                            item.blank,
                            pct(item.accuracy)
                        ])
                    )
                    : "<p>Nenhum simulado registrado.</p>"
                }

                <p>
                    A comparação não ajusta diferenças
                    de dificuldade ou critérios específicos
                    de cada banca.
                </p>
            `
        );
    }

    /* ======================================================
       23 — PROJEÇÃO DOS MATERIAIS
       ====================================================== */

    function renderScenarioResult(scenario) {
        if (!scenario.available) {
            return alertHTML({
                type: "warning",
                title: "Cenário indisponível",
                text: scenario.reason
            });
        }

        return grid([
            card(
                "Doutrina semanal",
                minutes(scenario.theory)
            ),

            card(
                "Lei seca semanal",
                minutes(scenario.legislation)
            ),

            card(
                "Jurisprudência semanal",
                minutes(scenario.jurisprudence)
            ),

            card(
                "Questões semanais",
                minutes(scenario.questions)
            ),

            card(
                "Páginas por semana",
                fmt(scenario.pagesPerWeek, 1)
            ),

            card(
                "Tempo estimado",
                scenario.months === null
                    ? "—"
                    : `${fmt(scenario.months, 1)} meses`
            ),

            card(
                "Conclusão estimada",
                formatDate(scenario.completionDate)
            )
        ]);
    }

    function renderMaterials(data) {
        const contents = data.contents;

        const hours = scenarioHours === null
            ? configuredWeeklyHours()
            : scenarioHours;

        const maxHours = Math.min(
            168,
            Math.max(56, Math.ceil(hours))
        );

        return panel(
            "Projeção de conclusão dos materiais",
            `
                ${contents.available ? `
                    ${grid([
                        card(
                            "Conteúdos cadastrados",
                            fmt(contents.total)
                        ),

                        card(
                            "Conteúdos concluídos",
                            fmt(contents.completed)
                        ),

                        card(
                            "Conteúdos pendentes",
                            fmt(contents.pending)
                        ),

                        card(
                            "Páginas restantes",
                            fmt(contents.remainingPages)
                        ),

                        card(
                            "Velocidade de leitura",
                            `${fmt(
                                readingSettings().speed,
                                1
                            )} pág/h`
                        )
                    ])}

                    <p>Progresso dos conteúdos</p>

                    ${progress(contents.progress)}

                    <div class="mg-small">
                        ${pct(contents.progress)}
                        dos conteúdos concluídos
                    </div>

                ` : alertHTML({
                    type: "info",
                    title: "Dados dos materiais indisponíveis",
                    text: contents.reason
                })}

                <hr>

                <h3>Simulador de carga horária</h3>

                <p>
                    Simule diferentes disponibilidades
                    semanais sem alterar o planejamento oficial.
                </p>

                <label for="mg-scenario-hours">
                    Carga horária semanal simulada
                </label>

                <div
                    class="mg-value"
                    id="mg-scenario-label"
                >
                    ${fmt(hours, 1)} horas
                </div>

                <input
                    type="range"
                    id="mg-scenario-hours"
                    min="0"
                    max="${maxHours}"
                    step="0.5"
                    value="${clamp(hours, 0, maxHours)}"
                >

                <div class="mg-row mg-small">
                    <span>0h</span>
                    <span>${maxHours}h</span>
                </div>

                <div id="mg-scenario-result">
                    ${renderScenarioResult(data.scenario)}
                </div>

                <p>
                    O cenário preserva a distribuição
                    proporcional dos dias disponíveis,
                    os blocos de jurisprudência e questões
                    e a divisão entre doutrina e lei seca.
                </p>

                <p>
                    A estimativa não desconta simulados,
                    revisões adicionais, feriados, pausas
                    ou imprevistos. Trata-se de um cenário
                    teórico de conclusão dos materiais.
                </p>

                <button
                    type="button"
                    class="mg-button"
                    data-mg-action="reset-scenario"
                >
                    Restaurar carga horária atual
                </button>
            `
        );
    }

    /* ======================================================
       24 — INDICADOR GERAL
       ====================================================== */

    function renderPreparation(data) {
        const p = data.preparation;

        return panel(
            "Indicador de cumprimento das metas",
            `
                ${grid([
                    card(
                        "Indicador geral",
                        pct(p.score),

                        p.partial
                            ? "Avaliação parcial"
                            : "Avaliação composta"
                    ),

                    card(
                        "Disciplinas com meta avaliadas",
                        p.totalSubjects > 0
                            ? `${p.evaluatedSubjects} / ${p.totalSubjects}`
                            : "Sem metas individuais"
                    ),

                    card(
                        "Disciplinas na meta",
                        fmt(p.reachedSubjects)
                    )
                ])}

                ${p.components.map(item => `
                    <div class="mg-item">

                        <div class="mg-row">

                            <strong>
                                ${esc(item.name)}
                            </strong>

                            <span>
                                ${pct(item.value)}
                            </span>

                        </div>

                        ${progress(item.value)}

                        <div class="mg-small">
                            Peso original: ${item.weight}%
                        </div>

                    </div>
                `).join("")}

                <details>

                    <summary>
                        Como o indicador é calculado?
                    </summary>

                    <p>
                        Questões semanais: 30%.
                        Horas semanais: 30%.
                        Constância: 20%.
                        Metas por disciplina: 20%.
                    </p>

                    <p>
                        Componentes indisponíveis são excluídos
                        e os pesos restantes são redistribuídos
                        proporcionalmente. Cada componente
                        é limitado a 100%.
                    </p>

                    <p>
                        As metas por disciplina somente
                        integram o indicador quando todas
                        as disciplinas ativas com meta definida possuem
                        amostra suficiente. Sem metas individuais,
                        esse componente não entra no cálculo.
                    </p>

                    <p>
                        Este indicador não estima classificação,
                        nota de corte ou probabilidade
                        de aprovação.
                    </p>

                </details>
            `
        );
    }

    /* ======================================================
       25 — CONFIGURAÇÃO DAS METAS
       ====================================================== */

    function renderSettings(data) {
        const g = data.goals;

        return panel(
            "Configurar metas inteligentes",
            `
                <p>
                    Personalize seus objetivos e selecione as disciplinas do seu concurso.
                </p>

                <form id="mg-goals-form">

                    <div class="mg-form-grid">

                        ${inputField(
                            "Aproveitamento geral (%)",
                            "accuracy",
                            g.accuracy,
                            1, 100
                        )}

                        ${inputField(
                            "Questões por dia",
                            "dailyQuestions",
                            g.dailyQuestions,
                            1, 10000
                        )}

                        ${inputField(
                            "Questões por semana",
                            "weeklyQuestions",
                            g.weeklyQuestions,
                            1, 100000
                        )}

                        ${inputField(
                            "Questões por mês",
                            "monthlyQuestions",
                            g.monthlyQuestions,
                            1, 1000000
                        )}

                        ${inputField(
                            "Horas semanais",
                            "weeklyHours",
                            g.weeklyHours,
                            0, 168, 0.5
                        )}

                    </div>

                    <hr>

                    <h4>Metas individuais por disciplina — aproveitamento (%)</h4>

                    <p>
                        Deixe em branco as disciplinas que não caem no concurso.
                        Elas ficam fora da Missão do Dia, das pendências e de novos planejamentos.
                        O histórico e os materiais cadastrados são preservados.
                    </p>

                    <div class="mg-form-grid">

                        ${subjects().map(subject => `
                            <label>

                                ${esc(subjectName(subject))}

                                <input
                                    type="number"
                                    data-mg-subject="${esc(
                                        subject.id
                                    )}"
                                    min="1"
                                    max="100"
                                    step="1"
                                    placeholder="Sem meta"
                                    value="${esc(
                                        getSubjectGoal(subject.id) ?? ""
                                    )}"
                                >

                            </label>
                        `).join("")}

                    </div>

                    <div class="mg-row">

                        <button
                            type="submit"
                            class="mg-button mg-primary"
                        >
                            Salvar metas inteligentes
                        </button>

                        <button
                            type="button"
                            class="mg-button"
                            data-mg-action="reset-goals"
                        >
                            Restaurar metas padrão
                        </button>

                    </div>

                </form>

                <p>
                    As metas não alteram a disponibilidade semanal. Após salvar, use
                    “Reprogramar a partir de hoje” em Meu planejamento para redistribuir os blocos.
                </p>
            `
        );
    }

    /* ======================================================
       26 — ALERTAS E RECOMENDAÇÕES
       ====================================================== */

    function renderAlerts(data) {
        return panel(
            "Alertas inteligentes e recomendações",
            `
                ${data.alerts.length
                    ? data.alerts.map(alertHTML).join("")
                    : "<p>Nenhum alerta identificado.</p>"
                }

                <p>
                    Recomendações geradas por regras de análise.
                    Nenhuma tarefa ou prioridade é alterada
                    automaticamente.
                </p>
            `
        );
    }

    /* ======================================================
       27 — MONTAGEM DO MÓDULO
       ====================================================== */

    function mount() {
        let root = document.getElementById(ROOT);

        if (root) return root;

        const mentor = document.getElementById("mentor");

        if (!mentor) return null;

        root = document.createElement("div");

        root.id = ROOT;

        mentor.appendChild(root);

        bindEvents(root);

        return root;
    }

    function render() {
        if (!DS || !state().settings) {
            return null;
        }

        const root = mount();

        if (!root) return null;

        try {
            const data = analyze();

            root.innerHTML = [
                renderOverview(data),
                renderGoals(data),
                renderEvolution(data),
                renderSubjects(data),
                renderSimulations(data),
                renderMaterials(data),
                renderPreparation(data),
                renderAlerts(data),
                renderSettings(data)
            ].join("");

            formDirty = false;

            return data;

        } catch (error) {
            console.error(
                "[Delta Study — Metas]",
                error
            );

            root.innerHTML = panel(
                "Projeção de desempenho e metas inteligentes",
                `
                    <p>
                        Não foi possível atualizar os
                        indicadores neste momento.
                        Nenhum registro de estudo foi
                        modificado por esta análise.
                    </p>

                    <button
                        type="button"
                        class="mg-button"
                        data-mg-action="refresh"
                    >
                        Tentar novamente
                    </button>
                `
            );

            return null;
        }
    }

    /* ======================================================
       28 — EVENTOS E INTERAÇÕES
       ====================================================== */

    function allowDiscard() {
        return !formDirty || window.confirm(
            "Existem alterações de metas não salvas. " +
            "Deseja descartá-las?"
        );
    }

    function bindEvents(root) {
        root.addEventListener("click", async event => {
            const button = event.target.closest(
                "[data-mg-action]"
            );

            if (!button) return;

            const action = button.dataset.mgAction;

            if (action === "refresh") {
                if (!allowDiscard()) return;

                if (render()) {
                    notify("Projeção e metas atualizadas.");
                }
            }

            if (action === "reset-scenario") {
                scenarioHours = null;

                const hours = configuredWeeklyHours();

                const slider = root.querySelector(
                    "#mg-scenario-hours"
                );

                const label = root.querySelector(
                    "#mg-scenario-label"
                );

                const result = root.querySelector(
                    "#mg-scenario-result"
                );

                if (slider) {
                    slider.value = hours;
                }

                if (label) {
                    label.textContent =
                        `${fmt(hours, 1)} horas`;
                }

                const scenario = calculateScenario(hours);

                if (result) {
                    result.innerHTML =
                        renderScenarioResult(scenario);
                }

                if (report) {
                    report.scenario = scenario;
                }

                notify("Carga horária atual restaurada.");
            }

            if (action === "reset-goals") {
                const confirmed = window.confirm(
                    "Restaurar as metas padrão? " +
                    "As metas individuais e a seleção de disciplinas serão mantidas. " +
                    "O histórico de estudos será preservado."
                );

                if (!confirmed) return;

                button.disabled = true;

                try {
                    await saveGoals({
                        ...DEFAULTS,
                        weeklyHours: configuredWeeklyHours(),
                        subjectGoals: {...getGoals().subjectGoals}
                    });

                } finally {
                    button.disabled = false;
                }
            }
        });

        root.addEventListener("input", event => {
            if (
                event.target.closest("#mg-goals-form")
            ) {
                formDirty = true;
            }

            if (
                event.target.id !== "mg-scenario-hours"
            ) {
                return;
            }

            scenarioHours = clamp(
                num(event.target.value),
                0, 168
            );

            const label = root.querySelector(
                "#mg-scenario-label"
            );

            const result = root.querySelector(
                "#mg-scenario-result"
            );

            if (label) {
                label.textContent =
                    `${fmt(scenarioHours, 1)} horas`;
            }

            const scenario = calculateScenario(
                scenarioHours
            );

            if (result) {
                result.innerHTML =
                    renderScenarioResult(scenario);
            }

            if (report) {
                report.scenario = scenario;
            }
        });

        root.addEventListener("submit", async event => {
            if (event.target.id !== "mg-goals-form") {
                return;
            }

            event.preventDefault();

            const form = event.target;

            if (!form.reportValidity()) return;

            const formData = new FormData(form);

            const subjectGoals = {
                ...getGoals().subjectGoals
            };

            form.querySelectorAll(
                "[data-mg-subject]"
            ).forEach(input => {
                const id = input.dataset.mgSubject;

                if (
                    ["__proto__", "constructor", "prototype"]
                        .includes(id)
                ) {
                    return;
                }

                if (input.value.trim() === "") {
                    delete subjectGoals[id];

                } else {
                    subjectGoals[id] = clamp(
                        num(input.value),
                        1, 100
                    );
                }
            });

            const button = form.querySelector(
                'button[type="submit"]'
            );

            if (button) button.disabled = true;

            try {
                await saveGoals({
                    accuracy: formData.get("accuracy"),

                    dailyQuestions:
                        formData.get("dailyQuestions"),

                    weeklyQuestions:
                        formData.get("weeklyQuestions"),

                    monthlyQuestions:
                        formData.get("monthlyQuestions"),

                    weeklyHours:
                        formData.get("weeklyHours"),

                    subjectGoals
                });

            } finally {
                if (button) button.disabled = false;
            }
        });
    }

    function queueRender() {
        clearTimeout(renderTimer);

        renderTimer = window.setTimeout(() => {
            if (formDirty) return;

            const root = document.getElementById(ROOT);

            if (
                root &&
                root.contains(document.activeElement) &&
                document.activeElement?.matches(
                    "input, select, textarea"
                )
            ) {
                return;
            }

            render();

        }, 150);
    }

    /* ======================================================
       29 — INICIALIZAÇÃO SEGURA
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

        if (!DS.getState()?.settings) {
            return;
        }

        installStyles();

        if (!mount()) return;

        initialized = true;

        document.addEventListener(
            "delta:updated",
            queueRender
        );

        document.addEventListener(
            "delta:page",
            event => {
                if (event.detail?.page === "mentor") {
                    queueRender();
                }
            }
        );

        render();

        console.info(
            `Delta Study — Metas inteligentes v${VERSION}`
        );
    }

    /* ======================================================
       30 — INTERFACE PÚBLICA
       ====================================================== */

    window.DeltaMentorGoals = {
        version: VERSION,

        init,

        render,

        refresh: render,

        analyze,

        getReport: () => report,

        getGoals,

        getSubjectGoal,

        getMonthlyHistory,

        getSubjectPerformance,

        getSimulationHistory,

        getContentProgress,

        calculateScenario,

        calculateProjection
    };

    /* ======================================================
       31 — CARREGAMENTO DO MÓDULO
       ====================================================== */

    document.addEventListener(
        "delta:ready",
        init
    );

    document.addEventListener(
        "delta:updated",
        init
    );

    document.addEventListener(
        "delta:page",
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

    window.addEventListener(
        "load",
        init
    );

})();
