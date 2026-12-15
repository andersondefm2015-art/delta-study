/* ============================================================
   DELTA STUDY
   MISSAO 17.3.3 - PLANEJAMENTO ADAPTATIVO INTELIGENTE
   Versao 1.0.0

   Integracao:
   - DeltaStudy
   - DeltaPlanner
   - DeltaMentorDiagnostics

   Gera propostas sem alterar o planejamento original.
   ============================================================ */

(() => {
    "use strict";

    const VERSION = "1.0.0";

    const ROOT_ID = "mentor-adaptive-root";
    const STYLE_ID = "mentor-adaptive-style";

    const CONFIG = Object.freeze({
        horizon: 30,
        minimumQuestions: 20,
        minimumSimulationAnswers: 10,
        neglectDays: 14,
        criticalNeglectDays: 30
    });

    const WEIGHTS = Object.freeze({
        questions: 20,
        simulations: 15,
        frequency: 15,
        errors: 15,
        reviews: 10,
        priority: 10,
        contents: 10,
        pending: 5
    });

    let DS = null;
    let initialized = false;
    let proposal = null;
    let approvedProposal = null;
    let lastAnalysis = null;

    /* ========================================================
       01 - UTILITARIOS
       ======================================================== */

    function number(value, fallback = 0) {
        if (value == null || value === "") return fallback;

        const result = Number(value);

        return Number.isFinite(result)
            ? result
            : fallback;
    }

    function clamp(value, min = 0, max = 100) {
        return Math.min(max, Math.max(min, number(value)));
    }

    function array(value) {
        return Array.isArray(value) ? value : [];
    }

    function sameId(a, b) {
        return a != null &&
            b != null &&
            String(a) === String(b);
    }

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function escape(value) {
        return String(value ?? "").replace(
            /[&<>"']/g,
            char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]
        );
    }

    function state() {
        return DS?.getState?.() || null;
    }

    function today() {
        return DS.today();
    }

    function addDays(date, amount) {
        return DS.addDays(date, amount);
    }

    function dateLabel(date) {
        if (!date) return "-";

        const parts = String(date).split("-");

        return parts.length === 3
            ? `${parts[2]}/${parts[1]}/${parts[0]}`
            : String(date);
    }

    function minutesLabel(minutes) {
        const value = Math.max(
            0,
            Math.round(number(minutes))
        );

        const hours = Math.floor(value / 60);
        const rest = value % 60;

        return `${hours}h ${String(rest).padStart(2, "0")}min`;
    }

    function percentage(value) {
        return `${number(value).toFixed(1).replace(".", ",")}%`;
    }

    function notify(message) {
        if (typeof DS?.notify === "function") {
            DS.notify(message);
        } else {
            console.info(message);
        }
    }

    function activeSubjects() {
        return array(state()?.subjects)
            .filter(subject => subject.active !== false);
    }

    function diagnostics() {
        const api = window.DeltaMentorDiagnostics;

        if (!api) return null;

        return api.getReport?.() ||
            api.analyze?.() ||
            null;
    }

    /* ========================================================
       02 - PROTECAO DO HISTORICO
       ======================================================== */

    function taskHasActivity(task) {
        if (!task) return false;

        return (
            task.completed === true ||
            Boolean(task.completedAt) ||
            number(task.actualMinutes) > 0 ||
            [
                "completed",
                "partial",
                "in-progress",
                "in_progress"
            ].includes(task.status) ||
            Boolean(String(task.notes || "").trim())
        );
    }

    function dayHasActivity(day) {
        if (!day) return false;

        if (array(day.tasks).some(taskHasActivity)) {
            return true;
        }

        return array(state()?.studyLogs).some(log =>
            log.date === day.date &&
            number(log.minutes) > 0
        );
    }

    function protectedDay(day) {
        if (!day) return true;

        return (
            day.date <= today() ||
            day.type !== "study" ||
            dayHasActivity(day)
        );
    }

    function planningDays() {
        return array(state()?.planning)
            .filter(day => day && day.date)
            .slice()
            .sort((a, b) =>
                String(a.date).localeCompare(String(b.date))
            );
    }

    /* ========================================================
       03 - INDICADORES POR DISCIPLINA
       ======================================================== */

    function getDiagnostic(subject, report) {
        return array(report?.subjects).find(item => {
            const id = item.subject?.id ??
                item.subjectId ??
                item.id;

            return sameId(id, subject.id);
        }) || null;
    }

    function pendingTasks(subjectId) {
        let total = 0;

        planningDays().forEach(day => {
            if (day.date >= today()) return;

            if (!sameId(day.subjectId, subjectId)) return;

            array(day.tasks).forEach(task => {
                if (
                    task.completed !== true &&
                    task.status !== "completed" &&
                    task.status !== "cancelled"
                ) {
                    total++;
                }
            });
        });

        return total;
    }

    function questionIndicator(data) {
        const correct = number(data?.correct);
        const wrong = number(data?.wrong);

        const answered = correct + wrong;

        if (answered < CONFIG.minimumQuestions) {
            return {
                available: false,
                score: null,
                answered,
                accuracy: answered > 0
                    ? correct / answered * 100
                    : null
            };
        }

        const accuracy = correct / answered * 100;

        return {
            available: true,
            score: clamp(100 - accuracy),
            answered,
            accuracy
        };
    }

    function simulationIndicator(data) {
        const correct = number(data?.correct);
        const wrong = number(data?.wrong);
        const blank = number(data?.blank);

        const answered = correct + wrong;

        const total = number(
            data?.total,
            answered + blank
        );

        const available =
            data?.available !== false &&
            answered >= CONFIG.minimumSimulationAnswers;

        const accuracy = answered > 0
            ? correct / answered * 100
            : null;

        return {
            available,
            score: available
                ? clamp(100 - accuracy)
                : null,
            correct,
            wrong,
            blank,
            answered,
            total,
            accuracy,
            overallAccuracy: total > 0
                ? correct / total * 100
                : null
        };
    }

    function frequencyIndicator(data) {
        if (!data) return null;

        if (data.neverStudied === true) {
            return 50;
        }

        if (data.daysWithoutStudy == null) {
            return null;
        }

        return clamp(
            number(data.daysWithoutStudy) /
            CONFIG.criticalNeglectDays * 100
        );
    }

    function errorsIndicator(data) {
        if (!data) return null;

        return clamp(number(data.pending) * 10);
    }

    function reviewsIndicator(data) {
        if (!data) return null;

        return clamp(
            number(data.late) * 25 +
            number(data.today) * 15 +
            number(data.upcoming) * 3
        );
    }

    function contentsIndicator(data) {
        if (!data || number(data.total) <= 0) {
            return null;
        }

        return clamp(
            number(data.pending) /
            number(data.total) * 100
        );
    }

    function weightedScore(indicators) {
        let total = 0;
        let usedWeight = 0;

        Object.entries(WEIGHTS).forEach(([key, weight]) => {
            const value = indicators[key];

            if (value == null) return;

            total += clamp(value) * weight;
            usedWeight += weight;
        });

        return {
            score: usedWeight > 0
                ? Math.round(total / usedWeight)
                : 0,
            coverage: usedWeight
        };
    }

    function priorityLevel(score) {
        if (score >= 75) {
            return {
                label: "Urgente",
                color: "#ef6464"
            };
        }

        if (score >= 55) {
            return {
                label: "Alta",
                color: "#e9a45b"
            };
        }

        if (score >= 35) {
            return {
                label: "Moderada",
                color: "#d8b66a"
            };
        }

        return {
            label: "Manutencao",
            color: "#36b584"
        };
    }

    /* ========================================================
       04 - RECOMENDACOES ESTRATEGICAS
       ======================================================== */

    function buildReasons(data) {
        const reasons = [];

        if (!data.questions.available) {
            reasons.push(
                "Ampliar amostra de questoes"
            );
        } else if (data.questions.accuracy < 60) {
            reasons.push(
                "Reforcar desempenho nas questoes"
            );
        }

        if (
            data.simulations.available &&
            data.simulations.accuracy < 60
        ) {
            reasons.push(
                "Reforcar desempenho nos simulados"
            );
        }

        if (
            data.simulations.total > 0 &&
            data.simulations.blank /
                data.simulations.total >= 0.4
        ) {
            reasons.push(
                "Avaliar estrategia de respostas em branco"
            );
        }

        if (data.errors.pending > 0) {
            reasons.push(
                `${data.errors.pending} erro(s) pendente(s)`
            );
        }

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
            reasons.push("Sem estudo registrado");
        } else if (
            data.study.daysWithoutStudy >=
            CONFIG.neglectDays
        ) {
            reasons.push(
                "Disciplina necessita retomada"
            );
        }

        if (data.contents.remainingPages > 0) {
            reasons.push(
                `${data.contents.remainingPages} pagina(s) restante(s)`
            );
        }

        if (data.pending > 0) {
            reasons.push(
                `${data.pending} tarefa(s) anterior(es) pendente(s)`
            );
        }

        if (!reasons.length) {
            reasons.push(
                "Manter continuidade dos estudos"
            );
        }

        return reasons;
    }

    function analyzeSubject(subject, report) {
        const diagnostic = getDiagnostic(subject, report);

        const questions = questionIndicator(
            diagnostic?.questions
        );

        const simulations = simulationIndicator(
            diagnostic?.simulations
        );

        const errors = {
            pending: number(diagnostic?.errors?.pending),
            mastered: number(diagnostic?.errors?.mastered)
        };

        const reviews = {
            late: number(diagnostic?.reviews?.late),
            today: number(diagnostic?.reviews?.today),
            upcoming: number(diagnostic?.reviews?.upcoming)
        };

        const study = {
            neverStudied:
                diagnostic?.study?.neverStudied === true,

            daysWithoutStudy:
                diagnostic?.study?.daysWithoutStudy == null
                    ? null
                    : number(
                        diagnostic.study.daysWithoutStudy
                    ),

            minutes: number(diagnostic?.study?.minutes)
        };

        const contents = {
            total: number(diagnostic?.contents?.total),
            pending: number(diagnostic?.contents?.pending),
            remainingPages: number(
                diagnostic?.contents?.remainingPages
            )
        };

        const pending = pendingTasks(subject.id);

        const indicators = {
            questions: questions.score,
            simulations: simulations.score,
            frequency: frequencyIndicator(diagnostic?.study),
            errors: errorsIndicator(diagnostic?.errors),
            reviews: reviewsIndicator(diagnostic?.reviews),
            priority: clamp(
                number(subject.priority, 2) / 4 * 100
            ),
            contents: contentsIndicator(diagnostic?.contents),
            pending: clamp(pending * 10)
        };

        const weighted = weightedScore(indicators);

        const result = {
            subjectId: subject.id,
            name: subject.name,
            configuredPriority: number(subject.priority, 2),
            targetMinutes: subject.targetMinutes ?? null,
            score: weighted.score,
            coverage: weighted.coverage,
            level: priorityLevel(weighted.score),
            indicators,
            questions,
            simulations,
            errors,
            reviews,
            study,
            contents,
            pending
        };

        result.reasons = buildReasons(result);

        return result;
    }

    function analyze() {
        const report = diagnostics();

        if (!report || !Array.isArray(report.subjects)) {
            lastAnalysis = null;
            return null;
        }

        const ranking = activeSubjects()
            .map(subject => analyzeSubject(subject, report))
            .sort((a, b) =>
                b.score - a.score ||
                a.name.localeCompare(b.name, "pt-BR")
            );

        lastAnalysis = {
            generatedAt: new Date().toISOString(),
            period: report.period || null,
            ranking,
            warnings: array(report.warnings),
            topics: array(report.topics).slice(0, 10)
        };

        return lastAnalysis;
    }

    /* ========================================================
       05 - DISTRIBUICAO DA CARGA HORARIA
       ======================================================== */

    function emptyDistribution(ranking) {
        return ranking.map(item => ({
            subjectId: item.subjectId,
            name: item.name,
            days: 0,
            minutes: 0
        }));
    }

    function addDistribution(distribution, subjectId, minutes) {
        const item = distribution.find(entry =>
            sameId(entry.subjectId, subjectId)
        );

        if (!item) return;

        item.days++;
        item.minutes += Math.max(0, number(minutes));
    }

    function availableMinutes(day) {
        if (
            typeof DS.getAvailableMinutes === "function"
        ) {
            return Math.max(
                0,
                number(DS.getAvailableMinutes(day.date))
            );
        }

        return Math.max(
            0,
            number(day.availableMinutes)
        );
    }

    function distributionFor(days, ranking) {
        const distribution = emptyDistribution(ranking);

        days.forEach(day => {
            if (day.type !== "study") return;

            addDistribution(
                distribution,
                day.subjectId,
                availableMinutes(day)
            );
        });

        return distribution;
    }

    function chooseAdaptiveSubject(
        ranking,
        distribution,
        lastSubjectId
    ) {
        if (!ranking.length) return null;

        const totalMinutes = distribution.reduce(
            (sum, item) => sum + item.minutes,
            0
        );

        const totalWeight = ranking.reduce(
            (sum, item) => sum + 25 + item.score,
            0
        );

        const unvisited = ranking.filter(item => {
            const allocated = distribution.find(entry =>
                sameId(entry.subjectId, item.subjectId)
            );

            return number(allocated?.days) === 0;
        });

        let candidates = unvisited.length
            ? unvisited
            : ranking;

        if (candidates.length > 1) {
            const alternatives = candidates.filter(item =>
                !sameId(item.subjectId, lastSubjectId)
            );

            if (alternatives.length) {
                candidates = alternatives;
            }
        }

        const scored = candidates.map(item => {
            const allocated = distribution.find(entry =>
                sameId(entry.subjectId, item.subjectId)
            );

            const expectedShare =
                (25 + item.score) / totalWeight;

            const actualShare = totalMinutes > 0
                ? number(allocated?.minutes) / totalMinutes
                : 0;

            const deficit =
                (expectedShare - actualShare) * 100;

            return {
                item,
                selectionScore:
                    item.score * 0.35 + deficit * 2
            };
        });

        scored.sort((a, b) =>
            b.selectionScore - a.selectionScore
        );

        return scored[0]?.item || null;
    }

    /* ========================================================
       06 - CONTROLE DE ALTERACOES
       ======================================================== */

    function fingerprint() {
        const current = state();

        if (!current) return "";

        return JSON.stringify({
            settings: current.settings,
            subjects: current.subjects,
            planning: current.planning,
            studyLogs: current.studyLogs,
            questions: current.questions,
            simulations: current.simulations,
            contents: current.contents,
            materials: current.materials,
            legislation: current.legislation,
            reviews: current.reviews,
            errorNotebook: current.errorNotebook,
            smartQuestionReviews: current.smartQuestionReviews
        });
    }

    function proposalIsCurrent() {
        return Boolean(
            proposal &&
            proposal.fingerprint === fingerprint()
        );
    }

    /* ========================================================
       07 - GERACAO DA PROPOSTA DE 30 DIAS
       ======================================================== */

    function generateProposal() {
        const analysis = analyze();

        if (!analysis || !analysis.ranking.length) {
            notify(
                "Diagnostico ou disciplinas indisponiveis."
            );
            return null;
        }

        const start = addDays(today(), 1);

        const end = addDays(
            start,
            CONFIG.horizon - 1
        );

        const days = planningDays().filter(day =>
            day.date >= start &&
            day.date <= end
        );

        if (!days.length) {
            notify(
                "Gere primeiro o planejamento original."
            );
            return null;
        }

        const ranking = analysis.ranking;

        const currentDistribution =
            distributionFor(days, ranking);

        const suggestedDistribution =
            emptyDistribution(ranking);

        const rows = [];

        let lastSubjectId = planningDays()
            .filter(day =>
                day.date < start &&
                day.type === "study"
            )
            .at(-1)?.subjectId ?? null;

        const settings = state().settings || {};

        const reservedMinutes =
            number(settings.jurisprudenceMinutes, 60) +
            number(settings.questionsMinutes, 60);

        const lockedDates = new Set(
            days.filter(day =>
                protectedDay(day) ||
                availableMinutes(day) <= reservedMinutes
            ).map(day => day.date)
        );

        // Considera dias protegidos na distribuicao.
        days.forEach(day => {
            if (
                lockedDates.has(day.date) &&
                day.type === "study"
            ) {
                addDistribution(
                    suggestedDistribution,
                    day.subjectId,
                    availableMinutes(day)
                );
            }
        });

        days.forEach(day => {
            const minutes = availableMinutes(day);

            const locked = lockedDates.has(day.date);

            const currentSubject = ranking.find(item =>
                sameId(item.subjectId, day.subjectId)
            );

            const originalName =
                currentSubject?.name ||
                day.subjectName ||
                (
                    day.type === "simulation"
                        ? "Simulado"
                        : day.type === "rest"
                            ? "Descanso"
                            : "-"
                );

            if (locked) {
                rows.push({
                    date: day.date,
                    type: day.type,
                    originalSubjectId: day.subjectId ?? null,
                    originalName,
                    suggestedSubjectId: day.subjectId ?? null,
                    suggestedName: originalName,
                    minutes,
                    protected: true,
                    changed: false
                });

                if (day.type === "study") {
                    lastSubjectId = day.subjectId;
                }

                return;
            }

            const selected = chooseAdaptiveSubject(
                ranking,
                suggestedDistribution,
                lastSubjectId
            );

            if (!selected) return;

            addDistribution(
                suggestedDistribution,
                selected.subjectId,
                minutes
            );

            rows.push({
                date: day.date,
                type: day.type,
                originalSubjectId: day.subjectId ?? null,
                originalName,
                suggestedSubjectId: selected.subjectId,
                suggestedName: selected.name,
                minutes,
                protected: false,
                changed: !sameId(
                    day.subjectId,
                    selected.subjectId
                )
            });

            lastSubjectId = selected.subjectId;
        });

        const comparison = ranking.map(item => {
            const current = currentDistribution.find(entry =>
                sameId(entry.subjectId, item.subjectId)
            );

            const suggested = suggestedDistribution.find(entry =>
                sameId(entry.subjectId, item.subjectId)
            );

            const currentMinutes = number(current?.minutes);

            const suggestedMinutes = number(suggested?.minutes);

            const difference =
                suggestedMinutes - currentMinutes;

            return {
                subjectId: item.subjectId,
                name: item.name,
                score: item.score,
                currentDays: number(current?.days),
                suggestedDays: number(suggested?.days),
                currentMinutes,
                suggestedMinutes,
                difference
            };
        });

        proposal = {
            version: VERSION,
            generatedAt: new Date().toISOString(),
            start,
            end,
            rows,
            comparison,
            totalDays: rows.length,
            changedDays: rows.filter(row =>
                row.changed
            ).length,
            protectedDays: rows.filter(row =>
                row.protected
            ).length,
            totalMinutes: rows.reduce(
                (sum, row) => sum + row.minutes,
                0
            ),
            fingerprint: fingerprint()
        };

        approvedProposal = null;

        render();

        notify(
            "Proposta adaptativa gerada. Nenhum dado alterado."
        );

        return clone(proposal);
    }

    /* ========================================================
       08 - APROVACAO MANUAL
       ======================================================== */

    function approveProposal() {
        if (!proposal) {
            notify("Gere primeiro uma proposta.");
            return false;
        }

        if (!proposalIsCurrent()) {
            notify(
                "Os dados mudaram. Gere uma nova proposta."
            );
            render();
            return false;
        }

        if (!proposal.changedDays) {
            notify(
                "Nao existem alteracoes para aprovar."
            );
            return false;
        }

        const confirmed = window.confirm(
            "Aprovar a proposta adaptativa?\n\n" +
            "Dias com alteracao: " +
            proposal.changedDays +
            "\n\nNesta etapa, a aprovacao nao modifica " +
            "o cronograma. A aplicacao depende da " +
            "integracao com o planejador."
        );

        if (!confirmed) return false;

        approvedProposal = clone(proposal);

        approvedProposal.approvedAt =
            new Date().toISOString();

        render();

        notify(
            "Proposta aprovada para integracao."
        );

        return true;
    }

    function discardProposal() {
        proposal = null;
        approvedProposal = null;

        render();

        notify("Proposta descartada.");
    }

    /* ========================================================
       09 - ESTILO VISUAL
       ======================================================== */

    function installStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement("style");

        style.id = STYLE_ID;

        style.textContent = `
            #${ROOT_ID} {
                --ma-gold: #d8b66a;
                --ma-green: #36b584;
                --ma-red: #ef6464;
                --ma-blue: #5795e5;
                --ma-muted: #94a3b8;
                --ma-panel: #151f2e;
                --ma-dark: #101923;
                --ma-border: #293747;

                margin-top: 24px;
                color: #e8eef7;
            }

            #${ROOT_ID} .ma-panel {
                background: var(--ma-panel);
                border: 1px solid var(--ma-border);
                border-radius: 16px;
                padding: 22px;
                margin-bottom: 20px;
            }

            #${ROOT_ID} h2,
            #${ROOT_ID} h3 {
                color: var(--ma-gold);
                margin: 0 0 12px;
            }

            #${ROOT_ID} .ma-muted {
                color: var(--ma-muted);
                font-size: 13px;
                line-height: 1.6;
            }

            #${ROOT_ID} .ma-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(150px, 1fr));
                gap: 14px;
                margin: 18px 0;
            }

            #${ROOT_ID} .ma-card {
                background: var(--ma-dark);
                border: 1px solid var(--ma-border);
                border-radius: 12px;
                padding: 18px;
                text-align: center;
            }

            #${ROOT_ID} .ma-value {
                color: var(--ma-gold);
                font-size: 26px;
                font-weight: 700;
                margin-top: 10px;
            }

            #${ROOT_ID} .ma-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 10px;
                margin-top: 18px;
            }

            #${ROOT_ID} button {
                border: 1px solid var(--ma-gold);
                background: transparent;
                color: var(--ma-gold);
                padding: 12px 18px;
                border-radius: 9px;
                font-weight: 700;
                cursor: pointer;
            }

            #${ROOT_ID} button.ma-primary {
                background: var(--ma-gold);
                color: #101923;
            }

            #${ROOT_ID} button:disabled {
                opacity: 0.45;
                cursor: not-allowed;
            }

            #${ROOT_ID} .ma-rank {
                padding: 15px 0;
                border-bottom: 1px solid var(--ma-border);
            }

            #${ROOT_ID} .ma-rank:last-child {
                border-bottom: 0;
            }

            #${ROOT_ID} .ma-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
            }

            #${ROOT_ID} .ma-bar {
                height: 8px;
                background: var(--ma-border);
                border-radius: 10px;
                overflow: hidden;
                margin: 10px 0;
            }

            #${ROOT_ID} .ma-bar span {
                display: block;
                height: 100%;
                border-radius: 10px;
            }

            #${ROOT_ID} .ma-tag {
                display: inline-block;
                padding: 5px 9px;
                margin: 3px 4px 3px 0;
                border: 1px solid var(--ma-border);
                border-radius: 6px;
                color: var(--ma-muted);
                font-size: 12px;
            }

            #${ROOT_ID} .ma-table-wrap {
                overflow-x: auto;
            }

            #${ROOT_ID} table {
                width: 100%;
                border-collapse: collapse;
                font-size: 13px;
            }

            #${ROOT_ID} th,
            #${ROOT_ID} td {
                padding: 12px 9px;
                border-bottom: 1px solid var(--ma-border);
                text-align: left;
            }

            #${ROOT_ID} th {
                color: var(--ma-gold);
                white-space: nowrap;
            }

            #${ROOT_ID} .ma-positive {
                color: var(--ma-green);
            }

            #${ROOT_ID} .ma-negative {
                color: var(--ma-red);
            }

            #${ROOT_ID} .ma-warning {
                padding: 14px;
                border-left: 3px solid var(--ma-gold);
                background: rgba(216, 182, 106, 0.07);
                margin: 14px 0;
                line-height: 1.6;
                font-size: 13px;
            }

            #${ROOT_ID} details {
                margin-top: 12px;
            }

            #${ROOT_ID} summary {
                cursor: pointer;
                color: var(--ma-gold);
                font-size: 13px;
            }

            @media (max-width: 600px) {
                #${ROOT_ID} .ma-panel {
                    padding: 15px;
                }

                #${ROOT_ID} .ma-grid {
                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }

                #${ROOT_ID} .ma-actions button {
                    width: 100%;
                }

                #${ROOT_ID} .ma-value {
                    font-size: 21px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ========================================================
       10 - MONTAGEM DO PAINEL
       ======================================================== */

    function mount() {
        const page = document.getElementById("mentor");

        if (!page) return false;

        if (document.getElementById(ROOT_ID)) {
            return true;
        }

        const root = document.createElement("section");

        root.id = ROOT_ID;

        root.addEventListener("click", event => {
            const button = event.target.closest(
                "[data-ma-action]"
            );

            if (!button || button.disabled) return;

            switch (button.dataset.maAction) {
                case "refresh":
                    render();
                    break;

                case "generate":
                    generateProposal();
                    break;

                case "approve":
                    approveProposal();
                    break;

                case "discard":
                    discardProposal();
                    break;
            }
        });

        page.appendChild(root);

        return true;
    }

    /* ========================================================
       11 - COMPONENTES VISUAIS
       ======================================================== */

    function card(label, value) {
        return `
            <div class="ma-card">
                <div class="ma-muted">
                    ${escape(label)}
                </div>
                <div class="ma-value">
                    ${escape(value)}
                </div>
            </div>
        `;
    }

    function renderRanking(ranking) {
        if (!ranking.length) {
            return `
                <p class="ma-muted">
                    Nenhuma disciplina ativa encontrada.
                </p>
            `;
        }

        return ranking.map((item, index) => `
            <div class="ma-rank">

                <div class="ma-row">
                    <strong>
                        ${index + 1} - ${escape(item.name)}
                    </strong>

                    <strong style="color:${item.level.color}">
                        ${item.score}/100 -
                        ${escape(item.level.label)}
                    </strong>
                </div>

                <div class="ma-bar">
                    <span style="
                        width:${clamp(item.score)}%;
                        background:${item.level.color};
                    "></span>
                </div>

                <div>
                    ${item.reasons.map(reason => `
                        <span class="ma-tag">
                            ${escape(reason)}
                        </span>
                    `).join("")}
                </div>

                <details>
                    <summary>
                        Indicadores utilizados
                    </summary>

                    <p class="ma-muted">
                        Questoes:
                        ${item.questions.answered} respondidas.
                        Aproveitamento:
                        ${item.questions.accuracy == null
                            ? "Sem dados"
                            : percentage(item.questions.accuracy)}
                        <br>

                        Simulados:
                        ${item.simulations.answered} respondidas.
                        ${item.simulations.blank} em branco.
                        <br>

                        Acertos sobre o total do simulado:
                        ${item.simulations.overallAccuracy == null
                            ? "Sem dados"
                            : percentage(
                                item.simulations.overallAccuracy
                            )}
                        <br>

                        Erros pendentes:
                        ${item.errors.pending}
                        <br>

                        Revisoes vencidas:
                        ${item.reviews.late}
                        <br>

                        Paginas restantes:
                        ${item.contents.remainingPages}
                        <br>

                        Cobertura dos indicadores:
                        ${item.coverage}%
                    </p>
                </details>

            </div>
        `).join("");
    }

    function renderComparison(data) {
        return `
            <div class="ma-table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Disciplina</th>
                            <th>Atual</th>
                            <th>Sugerido</th>
                            <th>Diferenca</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${data.comparison.map(item => {
                            const difference = item.difference;

                            const css = difference > 0
                                ? "ma-positive"
                                : difference < 0
                                    ? "ma-negative"
                                    : "";

                            const sign = difference > 0
                                ? "+"
                                : difference < 0
                                    ? "-"
                                    : "";

                            return `
                                <tr>
                                    <td>${escape(item.name)}</td>

                                    <td>
                                        ${minutesLabel(item.currentMinutes)}
                                        <br>
                                        <span class="ma-muted">
                                            ${item.currentDays} dia(s)
                                        </span>
                                    </td>

                                    <td>
                                        ${minutesLabel(item.suggestedMinutes)}
                                        <br>
                                        <span class="ma-muted">
                                            ${item.suggestedDays} dia(s)
                                        </span>
                                    </td>

                                    <td class="${css}">
                                        ${sign}${minutesLabel(
                                            Math.abs(difference)
                                        )}
                                    </td>
                                </tr>
                            `;
                        }).join("")}
                    </tbody>
                </table>
            </div>
        `;
    }

    function renderCalendar(data) {
        return `
            <div class="ma-table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Atual</th>
                            <th>Proposta</th>
                            <th>Carga</th>
                            <th>Situacao</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${data.rows.map(row => `
                            <tr>
                                <td>
                                    ${dateLabel(row.date)}
                                </td>

                                <td>
                                    ${escape(row.originalName)}
                                </td>

                                <td>
                                    ${escape(row.suggestedName)}
                                </td>

                                <td>
                                    ${minutesLabel(row.minutes)}
                                </td>

                                <td class="${
                                    row.changed
                                        ? "ma-positive"
                                        : ""
                                }">
                                    ${row.protected
                                        ? "Protegido"
                                        : row.changed
                                            ? "Alteracao sugerida"
                                            : "Mantido"}
                                </td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        `;
    }

    function renderProposal() {
        if (!proposal) return "";

        const current = proposalIsCurrent();

        const approved = Boolean(
            approvedProposal && current
        );

        return `
            <div class="ma-panel">

                <h3>Proposta adaptativa de planejamento</h3>

                <p class="ma-muted">
                    ${dateLabel(proposal.start)} ate
                    ${dateLabel(proposal.end)}
                </p>

                <div class="ma-grid">
                    ${card(
                        "Dias analisados",
                        proposal.totalDays
                    )}

                    ${card(
                        "Alteracoes sugeridas",
                        proposal.changedDays
                    )}

                    ${card(
                        "Dias protegidos",
                        proposal.protectedDays
                    )}

                    ${card(
                        "Carga total",
                        minutesLabel(proposal.totalMinutes)
                    )}
                </div>

                ${!current ? `
                    <div class="ma-warning">
                        Os dados da plataforma mudaram.
                        Gere uma nova proposta antes de aprovar.
                    </div>
                ` : ""}

                ${approved ? `
                    <div class="ma-warning">
                        Proposta aprovada manualmente.
                        O cronograma original permanece intacto.
                        Aplicacao pendente da integracao
                        com o DeltaPlanner.
                    </div>
                ` : ""}

                <h3>Comparativo de carga horaria</h3>

                ${renderComparison(proposal)}

                <details>
                    <summary>
                        Visualizar calendario completo
                    </summary>

                    ${renderCalendar(proposal)}
                </details>

                <div class="ma-actions">

                    <button
                        class="ma-primary"
                        data-ma-action="approve"
                        ${
                            !current ||
                            approved ||
                            !proposal.changedDays
                                ? "disabled"
                                : ""
                        }
                    >
                        Aprovar proposta
                    </button>

                    <button data-ma-action="discard">
                        Descartar proposta
                    </button>

                </div>

                <p class="ma-muted">
                    A aprovacao nesta versao nao altera
                    tarefas, PDFs, revisoes ou registros.
                </p>

            </div>
        `;
    }

    /* ========================================================
       12 - RENDERIZACAO PRINCIPAL
       ======================================================== */

    function render() {
        const root = document.getElementById(ROOT_ID);

        if (!root || !state()) return;

        const analysis = analyze();

        if (!analysis) {
            root.innerHTML = `
                <div class="ma-panel">
                    <h2>Planejamento adaptativo inteligente</h2>

                    <p class="ma-muted">
                        Aguardando o diagnostico avancado
                        do Mentor.
                    </p>

                    <button data-ma-action="refresh">
                        Atualizar analise
                    </button>
                </div>
            `;

            return;
        }

        const ranking = analysis.ranking;

        const weeklyMinutes = Object.values(
            state().settings?.availability || {}
        ).reduce(
            (sum, value) => sum + number(value) * 60,
            0
        );

        const urgent = ranking.filter(item =>
            item.score >= 75
        ).length;

        const lateReviews = ranking.reduce(
            (sum, item) => sum + item.reviews.late,
            0
        );

        const pendingErrors = ranking.reduce(
            (sum, item) => sum + item.errors.pending,
            0
        );

        root.innerHTML = `
            <div class="ma-panel">

                <h2>Planejamento adaptativo inteligente</h2>

                <p class="ma-muted">
                    Distribuicao estrategica das disciplinas
                    conforme desempenho, frequencia,
                    erros, revisoes e conteudos restantes.
                </p>

                <div class="ma-grid">

                    ${card(
                        "Disciplinas ativas",
                        ranking.length
                    )}

                    ${card(
                        "Carga semanal base",
                        minutesLabel(weeklyMinutes)
                    )}

                    ${card(
                        "Horizonte",
                        CONFIG.horizon + " dias"
                    )}

                    ${card(
                        "Prioridade urgente",
                        urgent
                    )}

                    ${card(
                        "Erros pendentes",
                        pendingErrors
                    )}

                    ${card(
                        "Revisoes vencidas",
                        lateReviews
                    )}

                </div>

                <div class="ma-warning">
                    O Mentor gera uma proposta independente.
                    Nenhuma alteracao sera aplicada
                    automaticamente ao planejamento.
                </div>

                <div class="ma-actions">

                    <button
                        class="ma-primary"
                        data-ma-action="generate"
                    >
                        Gerar planejamento adaptativo
                    </button>

                    <button data-ma-action="refresh">
                        Atualizar analise
                    </button>

                </div>

                ${analysis.warnings.length ? `
                    <details>
                        <summary>
                            Avisos do diagnostico
                            (${analysis.warnings.length})
                        </summary>

                        ${analysis.warnings.map(warning => `
                            <p class="ma-muted">
                                ${escape(warning)}
                            </p>
                        `).join("")}
                    </details>
                ` : ""}

            </div>

            <div class="ma-panel">

                <h3>Ranking adaptativo das disciplinas</h3>

                <p class="ma-muted">
                    Quanto maior a pontuacao,
                    maior a necessidade sugerida de atencao.
                    Indicadores sem amostra suficiente
                    nao recebem penalidade automatica.
                </p>

                ${renderRanking(ranking)}

            </div>

            ${renderProposal()}
        `;
    }

    /* ========================================================
       13 - API PUBLICA
       ======================================================== */

    function getApprovedProposal() {
        if (
            !approvedProposal ||
            approvedProposal.fingerprint !== fingerprint()
        ) {
            return null;
        }

        return clone(approvedProposal);
    }

    window.DeltaMentorAdaptive = {
        version: VERSION,
        config: CONFIG,
        weights: WEIGHTS,

        init,
        render,
        analyze,
        generateProposal,
        approveProposal,
        discardProposal,

        getAnalysis: () =>
            lastAnalysis ? clone(lastAnalysis) : null,

        getProposal: () =>
            proposal ? clone(proposal) : null,

        getApprovedProposal,

        getPriorities: () =>
            clone(analyze()?.ranking || []),

        isProposalCurrent: proposalIsCurrent
    };

    /* ========================================================
       14 - INICIALIZACAO SEGURA
       ======================================================== */

    function init() {
        if (initialized) return;

        DS = window.DeltaStudy;

        if (
            !DS ||
            typeof DS.getState !== "function" ||
            typeof DS.today !== "function" ||
            typeof DS.addDays !== "function"
        ) {
            return;
        }

        const current = DS.getState();

        if (!current || !current.settings) return;

        installStyles();

        if (!mount()) return;

        initialized = true;

        document.addEventListener(
            "delta:updated",
            render
        );

        document.addEventListener(
            "delta:page",
            event => {
                if (event.detail?.page === "mentor") {
                    render();
                }
            }
        );

        render();

        console.info(
            "DELTA STUDY - Mentor Adaptive " +
            VERSION +
            " carregado."
        );
    }

    document.addEventListener(
        "delta:ready",
        init
    );

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );
    } else {
        init();
    }

    window.addEventListener(
        "load",
        init,
        { once: true }
    );

})();

/* ============================================================
   FIM - MENTOR ADAPTIVE 1.0.0
   ============================================================ */
