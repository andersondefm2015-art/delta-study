
/* ==========================================================
   DELTA STUDY
   MISSÃO 17.9.9.6 — MENTOR DIÁRIO E LEI SECA

   Arquivo: mentor-daily.js
   Versão: 1.2.0

   Integrações:
   - DeltaStudy
   - DeltaPlanner
   - DeltaMentorDiagnostics
   - DeltaMentorAdaptive
   - Caderno de erros
   - Revisões inteligentes

   Módulo independente e somente de leitura.
   Não modifica o planejamento ou o histórico.
   ========================================================== */

(function () {

    "use strict";

    const VERSION = "1.3.0";
    const ROOT_ID = "mentor-daily-root";
    const STYLE_ID = "mentor-daily-styles";

    let initialized = false;
    let scheduled = false;
    let currentReport = null;
    let lastError = null;

    /* ======================================================
       01 — CONFIGURAÇÕES
       ====================================================== */

    const CONFIG = Object.freeze({

        minimumQuestions: 20,

        lowAccuracy: 60,

        targetAccuracy: 80,

        maximumTopics: 5,

        minutesPerQuestion: 3,

        minutesPerReviewQuestion: 4,

        maximumQuestionTarget: 40,

        motivationalMessages: [

            "A obsessão vence o talento.",

            "Um vencedor é apenas um perdedor que tentou mais uma vez.",

            "A vida vai te cobrar e você tem que estar preparado para pagar o preço.",

            "Disciplina é continuar mesmo quando a motivação diminui.",

            "Cada questão corrigida representa uma oportunidade de evolução.",

            "A constância de hoje constrói a aprovação de amanhã.",

            "Não basta estudar muito. É necessário estudar com estratégia.",

            "O conhecimento acumulado diariamente transforma objetivos em resultados."

        ]

    });

    /* ======================================================
       02 — FUNÇÕES AUXILIARES
       ====================================================== */

    function getDS() {

        return window.DeltaStudy || null;

    }

    function getState() {

        try {

            return getDS()?.getState?.() || null;

        } catch (error) {

            return null;

        }

    }

    function number(value, fallback = 0) {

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

    function optionalNumber(value) {

        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {

            return null;

        }

        const result = Number(value);

        return Number.isFinite(result)
            ? result
            : null;

    }

    function array(value) {

        return Array.isArray(value) ? value : [];

    }

    function normalize(value) {

        return String(value ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim();

    }

    function escapeHTML(value) {

        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

    }

    function clamp(value, min, max) {

        return Math.min(max, Math.max(min, value));

    }

    function today() {

        const ds = getDS();

        if (typeof ds?.today === "function") {

            return ds.today();

        }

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

    function formatDate(value) {

        if (!value) return "—";

        const parts = String(value)
            .slice(0, 10)
            .split("-");

        if (parts.length !== 3) {

            return String(value);

        }

        return `${parts[2]}/${parts[1]}/${parts[0]}`;

    }

    function formatMinutes(value) {

        const minutes = Math.max(
            0,
            Math.round(number(value))
        );

        const hours = Math.floor(minutes / 60);

        const remaining = minutes % 60;

        return `${hours}h ${String(remaining).padStart(2, "0")}min`;

    }

    function formatPercent(value) {

        const result = optionalNumber(value);

        if (result === null) return "—";

        return result.toLocaleString("pt-BR", {

            minimumFractionDigits: 1,

            maximumFractionDigits: 1

        }) + "%";

    }

    function notify(message) {

        const ds = getDS();

        if (typeof ds?.notify === "function") {

            ds.notify(message);

        }

    }

    /* ======================================================
       03 — IDENTIFICAÇÃO DA MISSÃO DO DIA
       ====================================================== */

    function getDay(date = today()) {

        try {

            const planner = window.DeltaPlanner;

            if (typeof planner?.getDay === "function") {

                const day = planner.getDay(date);

                if (day && day.date === date) {

                    return planner.viewDay?.(day) ?? day;

                }

            }

        } catch (error) {

            console.warn(
                "Delta Study — Consulta ao planejador:",
                error
            );

        }

        const state = getState();

        return array(state?.planning).find(
            item => item?.date === date
        ) || null;

    }

    function getSubject(subjectId, subjectName) {

        const state = getState();

        const subjects = array(state?.subjects);

        return subjects.find(subject => {

            if (!subject) return false;

            if (
                subjectId != null &&
                subject.id != null &&
                String(subject.id) === String(subjectId)
            ) {

                return true;

            }

            return Boolean(
                subjectName &&
                normalize(subject.name) ===
                normalize(subjectName)
            );

        }) || null;

    }

    function getDayType(day) {

        if (!day) return "unplanned";

        const type = normalize(day.type);

        if (
            type === "simulation" ||
            type === "simulado"
        ) {

            return "simulation";

        }

        if (
            type === "rest" ||
            type === "descanso" ||
            type === "folga"
        ) {

            return "rest";

        }

        return "study";

    }

    function getAvailableMinutes(day) {

        const planned = optionalNumber(
            day?.availableMinutes
        );

        if (planned !== null && planned >= 0) {

            return planned;

        }

        try {

            const ds = getDS();

            if (
                typeof ds?.getAvailableMinutes ===
                "function"
            ) {

                return Math.max(
                    0,
                    number(
                        ds.getAvailableMinutes(
                            day?.date || today()
                        )
                    )
                );

            }

        } catch (error) {

            console.warn(error);

        }

        return 0;

    }

    /* ======================================================
       04 — INTEGRAÇÃO COM O DIAGNÓSTICO
       ====================================================== */

    function getDiagnosticReport() {

        const api = window.DeltaMentorDiagnostics;

        if (!api) return null;

        try {

            if (typeof api.getReport === "function") {

                const report = api.getReport();

                if (Array.isArray(report?.subjects)) {

                    return report;

                }

            }

            if (typeof api.analyze === "function") {

                const report = api.analyze();

                if (Array.isArray(report?.subjects)) {

                    return report;

                }

            }

        } catch (error) {

            console.warn(
                "Delta Study — Diagnóstico indisponível:",
                error
            );

        }

        return null;

    }

    function matchesSubject(item, subject) {

        if (!item || !subject) return false;

        const values = [

            item.subjectId,
            item.disciplineId,
            item.subjectName,
            item.disciplineName,
            item.name,
            item.key,
            item.subject?.id,
            item.subject?.name,
            item.discipline?.id,
            item.discipline?.name,

            typeof item.subject === "string"
                ? item.subject
                : null,

            typeof item.discipline === "string"
                ? item.discipline
                : null

        ];

        return values.some(value => {

            if (value == null) return false;

            return (

                (
                    subject.id != null &&
                    String(value) === String(subject.id)
                ) ||

                (
                    normalize(subject.name) !== "" &&
                    normalize(value) ===
                    normalize(subject.name)
                )

            );

        });

    }

    function getSubjectDiagnostic(subject, report) {

        if (!subject || !report) return null;

        const api = window.DeltaMentorDiagnostics;

        try {

            if (
                typeof api?.getSubjectDiagnostics ===
                "function"
            ) {

                const result =
                    api.getSubjectDiagnostics(subject.id);

                if (
                    result &&
                    typeof result === "object" &&
                    !Array.isArray(result) &&
                    (
                        result.questions ||
                        result.priority ||
                        result.mastery
                    )
                ) {

                    return result;

                }

            }

        } catch (error) {

            console.warn(error);

        }

        return array(report.subjects).find(
            item => matchesSubject(item, subject)
        ) || null;

    }

    /* ======================================================
       05 — DESEMPENHO EM QUESTÕES
       ====================================================== */

    function getQuestionMetrics(diagnostic) {

        const data = diagnostic?.questions;

        if (!data) {

            return {

                available: false,
                answered: 0,
                correct: 0,
                wrong: 0,
                accuracy: null,
                sufficient: false

            };

        }

        const correct = Math.max(
            0,
            number(data.correct)
        );

        const wrong = Math.max(
            0,
            number(data.wrong)
        );

        const answered = correct + wrong;

        const accuracy = answered > 0

            ? correct / answered * 100

            : null;

        return {

            available: true,

            answered,

            correct,

            wrong,

            accuracy,

            sufficient:
                answered >= CONFIG.minimumQuestions

        };

    }

    /* ======================================================
       06 — CADERNO DE ERROS
       ====================================================== */

    function getErrorMetrics(diagnostic) {

        const data = diagnostic?.errors;

        return {

            available: Boolean(data),

            total: Math.max(
                0,
                number(data?.total)
            ),

            pending: Math.max(
                0,
                number(data?.pending)
            ),

            mastered: Math.max(
                0,
                number(data?.mastered)
            ),

            masteryRate: optionalNumber(
                data?.masteryRate
            )

        };

    }

    /* ======================================================
       07 — REVISÕES INTELIGENTES
       ====================================================== */

    function getReviewMetrics(diagnostic) {

        const data = diagnostic?.reviews;

        const late = Math.max(
            0,
            number(data?.late)
        );

        const dueToday = Math.max(
            0,
            number(data?.today)
        );

        return {

            available: Boolean(data),

            late,

            today: dueToday,

            urgent: late + dueToday,

            upcoming: Math.max(
                0,
                number(data?.upcoming)
            ),

            mastered: Math.max(
                0,
                number(data?.mastered)
            ),

            withoutDate: Math.max(
                0,
                number(data?.withoutDate)
            )

        };

    }

    /* ======================================================
       08 — DESEMPENHO NOS SIMULADOS
       ====================================================== */

    function getSimulationMetrics(diagnostic) {

        const data = diagnostic?.simulations;

        const total = Math.max(
            0,
            number(data?.total)
        );

        const correct = Math.max(
            0,
            number(data?.correct)
        );

        const wrong = Math.max(
            0,
            number(data?.wrong)
        );

        const blank = Math.max(
            0,
            number(data?.blank)
        );

        return {

            available:
                Boolean(data) && total > 0,

            sessions: number(data?.sessions),

            total,

            correct,

            wrong,

            blank,

            accuracy: total > 0

                ? correct / total * 100

                : null,

            blankRate: total > 0

                ? blank / total * 100

                : null

        };

    }

    /* ======================================================
       09 — ÍNDICE DE DOMÍNIO E PRIORIDADE
       ====================================================== */

    function getMastery(diagnostic) {

        const data = diagnostic?.mastery;

        return {

            score: optionalNumber(data?.score),

            classification:

                data?.classification ||

                "Amostra insuficiente"

        };

    }

    function getPriority(diagnostic, subject, providedRanking = null) {

        const data = diagnostic?.priority;

        const score = optionalNumber(data?.score);

        let adaptiveScore = null;

        let adaptiveLevel = null;

        try {

            const adaptive = window.DeltaMentorAdaptive;

            if (Array.isArray(providedRanking) ||
                typeof adaptive?.getRanking === "function" ||
                typeof adaptive?.getPriorities === "function") {

                const ranking = providedRanking ??
                    (adaptive.getRanking?.() || adaptive.getPriorities?.() || []);

                const match = array(ranking).find(
                    item => matchesSubject(item, subject)
                );

                if (match) {

                    adaptiveScore = optionalNumber(
                        match.score ??
                        match.priorityScore
                    );

                    adaptiveLevel =
                        match.level?.label ||
                        (typeof match.level === "string" ? match.level : null) ||
                        match.classification ||
                        null;

                }

            }

        } catch (error) {

            console.warn(
                "Delta Study — Ranking adaptativo:",
                error
            );

        }

        return {

            score: adaptiveScore ?? score,

            level:

                adaptiveLevel ||

                data?.level?.label ||
                (typeof data?.level === "string" ? data.level : null) ||

                "Não avaliada",

            source: adaptiveScore !== null

                ? "Planejamento adaptativo"

                : "Diagnóstico avançado",

            reasons: array(data?.reasons)

        };

    }

    function priorityColor(priority) {

        const score = optionalNumber(
            priority?.score
        );

        if (score === null) return "neutral";

        if (score >= 75) return "danger";

        if (score >= 55) return "warning";

        if (score >= 35) return "gold";

        return "success";

    }

    /* ======================================================
       10 — ASSUNTOS COM MAIOR DIFICULDADE
       ====================================================== */

    function getPriorityTopics(subject, report) {

        if (!subject || !report) return [];

        let source = array(report.topics);

        try {

            const api = window.DeltaMentorDiagnostics;

            if (
                !source.length &&
                typeof api?.getTopicRanking === "function"
            ) {

                source = array(api.getTopicRanking());

            }

        } catch (error) {

            console.warn(error);

        }

        return source

            .filter(item =>
                matchesSubject(item, subject)
            )

            .map(item => {

                const topic =

                    item.topic?.name ||

                    (
                        typeof item.topic === "string"
                            ? item.topic
                            : null
                    ) ||

                    item.topicName ||

                    item.assunto ||

                    item.title ||

                    "Assunto não identificado";

                const pending = Math.max(

                    0,

                    number(

                        item.pending ??

                        item.pendingErrors ??

                        item.errors?.pending

                    )

                );

                const wrong = Math.max(

                    0,

                    number(

                        item.wrong ??

                        item.periodErrors ??

                        item.questionErrors ??

                        item.errors?.wrong

                    )

                );

                return {

                    topic,

                    pending,

                    wrong,

                    accuracy: optionalNumber(

                        item.accuracy ??

                        item.questions?.accuracy

                    )

                };

            })

            .filter(item =>

                item.pending > 0 ||

                item.wrong > 0

            )

            .sort((a, b) =>

                b.pending - a.pending ||

                b.wrong - a.wrong

            )

            .slice(0, CONFIG.maximumTopics);

    }

    /* ======================================================
       11 — DISTRIBUIÇÃO REAL DO TEMPO
       ====================================================== */

    function taskCategory(task) {

        const type = normalize(task?.type);
        const exact = {
            theory: "theory", law: "legislation", legislation: "legislation",
            jurisprudence: "jurisprudence", questions: "questions",
            review: "review", simulation: "simulation"
        };
        // O nome da disciplina no título não pode alterar a categoria da tarefa.
        if (exact[type]) return exact[type];

        const title = normalize(task?.title);

        const value = `${type} ${title}`;

        if (

            /jurisprud|delta juris/.test(value)

        ) {

            return "jurisprudence";

        }

        if (

            /quest|exercic|question|quiz/.test(value)

        ) {

            return "questions";

        }

        if (

            /lei seca|legisl|artigos/.test(value)

        ) {

            return "legislation";

        }

        if (

            /revis|review/.test(value)

        ) {

            return "review";

        }

        if (

            /simulad|simulation/.test(value)

        ) {

            return "simulation";

        }

        if (

            /teoria|theory|doutrina|leitura|pdf|conteudo/.test(value)

        ) {

            return "theory";

        }

        return "other";

    }

    function getTimeDistribution(day) {

        const tasks = array(day?.tasks);

        const distribution = {

            theory: 0,

            legislation: 0,

            jurisprudence: 0,

            questions: 0,

            review: 0,

            simulation: 0,

            other: 0

        };

        let completed = 0;

        let actualMinutes = 0;

        tasks.forEach(task => {

            const category = taskCategory(task);

            const planned = Math.max(

                0,

                number(

                    task.plannedMinutes ??

                    task.minutes

                )

            );

            distribution[category] += planned;

            actualMinutes += Math.max(

                0,

                number(task.actualMinutes)

            );

            if (

                task.completed === true ||

                normalize(task.status) === "completed"

            ) {

                completed++;

            }

        });

        const total = Object.values(
            distribution
        ).reduce((sum, value) => sum + value, 0);

        return {

            ...distribution,

            total,

            actualMinutes,

            taskCount: tasks.length,

            completedTasks: completed,

            availableMinutes:
                getAvailableMinutes(day),

            source: tasks.length

                ? "Planejamento existente"

                : "Sem tarefas cadastradas"

        };

    }

    /* ======================================================
       12 — META SUGERIDA DE QUESTÕES
       ====================================================== */

    function getQuestionTarget(time, questions, reviews) {

        const minutes = Math.max(

            0,

            number(time.questions)

        );

        const minutesPerQuestion =

            (
                questions.accuracy !== null &&

                questions.accuracy < CONFIG.lowAccuracy

            )

                ? CONFIG.minutesPerReviewQuestion

                : CONFIG.minutesPerQuestion;

        /*
           Reserva parte do bloco de questões para
           revisões vencidas ou previstas para hoje.

           Não altera a duração das tarefas.
        */

        const reviewMinutes = Math.min(

            Math.floor(minutes / 2),

            reviews.urgent *
            CONFIG.minutesPerReviewQuestion

        );

        const newQuestionMinutes = Math.max(

            0,

            minutes - reviewMinutes

        );

        const target = clamp(

            Math.floor(

                newQuestionMinutes /
                minutesPerQuestion

            ),

            0,

            CONFIG.maximumQuestionTarget

        );

        return {

            target,

            reviewMinutes,

            newQuestionMinutes,

            minutesPerQuestion,

            totalMinutes: minutes

        };

    }

    /* ======================================================
       13 — RECOMENDAÇÕES PERSONALIZADAS
       ====================================================== */

    // Apenas leitura do plano existente. Os números são os previstos para
    // a data escolhida; o catálogo reflete o progresso atual.
    function getLawPlanMetrics(tasks) {
        const blocks=array(tasks).filter(task=>task &&
            taskCategory(task)==="legislation" && !["cancelled","rescheduled"].includes(task.status));
        const result={blocks:blocks.length,completedBlocks:0,minutes:0,
            numeric:0,manual:0,reviewNumeric:0,reviewManual:0,
            complementary:0,emptyBlocks:0};
        for (const task of blocks) {
            if (task.completed===true || task.status==="completed") result.completedBlocks++;
            result.minutes+=Math.max(0,number(task.plannedMinutes??task.minutes));
            const rows=array(task.articles);
            if (!rows.length) result.emptyBlocks++;
            for (const row of rows) {
                const numeric=Number.isInteger(row.rangeStart) && Number.isInteger(row.rangeEnd) &&
                    row.rangeStart>0 && row.rangeEnd>=row.rangeStart && row.manual!==true;
                const count=numeric ? row.rangeEnd-row.rangeStart+1 : 0;
                if (row.lawPurpose==="review") {
                    if (numeric) result.reviewNumeric+=count;
                    else result.reviewManual++;
                } else {
                    if (numeric) result.numeric+=count;
                    else result.manual++;
                    if (["advance","carryover"].includes(row.lawPurpose)) result.complementary++;
                }
            }
        }
        return result;
    }

    function getLawCatalogMetrics(subject, ranking) {
        const match=array(ranking).find(item=>item?.subjectId!=null &&
            String(item.subjectId)===String(subject.id));
        if (match?.law) return match.law;
        try {
            return window.DeltaMentorAdaptive?.getLawMetrics?.(subject.id) || null;
        } catch (error) {
            console.warn("Delta Study — Indicadores de lei seca indisponíveis:",error);
            return null;
        }
    }

    function lawRecommendation(report) {
        const p=report.lawPlan;
        const law=report.law;
        if (!p?.blocks) return law?.available && law.pendingAssociations ?
            {type:"info",title:"Lei seca pendente",description:"Existem "+law.pendingAssociations+
                " vínculos pendentes na disciplina, mas esta data não possui bloco de lei seca. Consulte o planejamento, sem aumentar automaticamente a carga horária."} : null;
        if (p.completedBlocks===p.blocks) return {type:"success",title:"Bloco de lei seca finalizado",
            description:"As tarefas de lei seca desta data estão finalizadas. Confira as leituras efetivamente registradas no catálogo se necessário; a conclusão da tarefa não registra os artigos."};
        const parts=[];
        if(p.numeric) parts.push(p.numeric+" números de artigos de leitura");
        if(p.manual) parts.push(p.manual+" referência(s) sem extensão dimensionada");
        if(p.reviewNumeric) parts.push(p.reviewNumeric+" números de artigos de revisão");
        if(p.reviewManual) parts.push(p.reviewManual+" revisão(ões) manual(is)");
        if(!parts.length) return {type:"info",title:"Bloco sem artigos definidos",
            description:"O plano não apresenta trechos dimensionados nesta data. Consulte Lei seca e, se o dia não possuir registros, redistribua em Configurações. Não é necessário inventar uma leitura."};
        const extra=p.complementary ? " Há leitura complementar da própria disciplina." : "";
        const manual=(p.manual||p.reviewManual) ? " Referências não dimensionadas exigem controle manual." : "";
        const revision=(p.reviewNumeric||p.reviewManual) ? " Revisões não reabrem leituras concluídas." : "";
        return {type:"gold",title:"Cumprir a lei seca programada",
            description:"Use os "+formatMinutes(p.minutes)+" reservados para "+parts.join("; ")+
                "."+extra+manual+revision+" Registre apenas o que efetivamente estudou."};
    }

    function renderLawOverview(report) {
        const law=report.law, p=report.lawPlan;
        if(!law?.available && !p?.blocks) return "";
        const schedule=p?.blocks ?
            `<p class="md-muted">Planejamento da data: ${formatMinutes(p.minutes)} ·
                ${p.completedBlocks}/${p.blocks} bloco(s) finalizado(s).
                ${p.numeric} números de artigos de leitura · ${p.manual} referência(s) não dimensionada(s).
                ${p.reviewNumeric||p.reviewManual ? "Revisão: "+p.reviewNumeric+" números de artigos e "+p.reviewManual+" referência(s) manual(is)." : ""}
                ${p.emptyBlocks ? p.emptyBlocks+" bloco(s) sem trechos definidos." : ""}</p>` :
            '<p class="md-muted">Sem bloco de lei seca na data selecionada.</p>';
        return `<div class="md-panel">
            <h3>Lei seca — diagnóstico e orientação</h3>
            ${schedule}
            ${law?.available ? `<div class="md-grid">
                ${metricCard("Artigos registrados",law.articleCompletion==null?"—":formatPercent(law.articleCompletion),
                    law.knownArticleRead+"/"+law.knownArticleTotal+" números por associação")}
                ${metricCard("Vínculos pendentes",law.pendingAssociations,
                    law.completedAssociations+"/"+law.totalAssociations+" concluídos")}
                ${metricCard("Leituras anteriores pendentes",law.overdueAssociations,
                    "Vínculos identificados no planejamento passado",law.overdueAssociations?"warning":"neutral")}
                ${metricCard("Tempo estimado restante",law.estimatedMinutes==null?"—":formatMinutes(law.estimatedMinutes),
                    law.rate+" artigos/hora · "+law.manualPending+" vínculo(s) manual(is) fora da estimativa")}
            </div>
            <p class="md-muted">Indicadores do catálogo atual, não uma reconstrução da data selecionada.
                Contagem por associação; intervalos sobrepostos podem se repetir.</p>` :
            '<p class="md-muted">Indicadores do catálogo indisponíveis ou sem vínculos cadastrados para esta disciplina.</p>'}
        </div>`;
    }

    function buildRecommendations(data) {

        const recommendations = [];

        const {

            questions,

            errors,

            reviews,

            simulations,

            topics,

            time,

            target,

            priority

        } = data;

        if (!data.diagnosticAvailable) {

            recommendations.push({

                type: "info",

                title: "Diagnóstico ainda indisponível",

                description:

                    "Atualize o diagnóstico avançado do Mentor para receber orientações baseadas no seu desempenho."

            });

        }

        if (reviews.available && reviews.urgent > 0) {

            recommendations.push({

                type: "danger",

                title: "Priorizar revisões pendentes",

                description:

                    `Existem ${reviews.late} revisão(ões) vencida(s) e ${reviews.today} prevista(s) para hoje. Utilize parte do tempo de questões para revisar esses conteúdos, sem aumentar a carga horária.`

            });

        }

        if (errors.available && errors.pending > 0) {

            recommendations.push({

                type: "warning",

                title: "Consultar o caderno de erros",

                description:

                    `Existem ${errors.pending} questão(ões) ainda não dominada(s) nesta disciplina. Analise os erros e identifique os fundamentos jurídicos correspondentes.`

            });

        }

        if (topics.length > 0) {

            recommendations.push({

                type: "gold",

                title: "Reforçar os assuntos prioritários",

                description:

                    topics.slice(0, 3)

                        .map(item => item.topic)

                        .join("; ") + "."

            });

        }

        if (

            questions.available &&

            !questions.sufficient

        ) {

            const remaining = Math.max(

                0,

                CONFIG.minimumQuestions -
                questions.answered

            );

            recommendations.push({

                type: "info",

                title: "Ampliar a base de avaliação",

                description:

                    `Há ${questions.answered} questão(ões) respondida(s) no período analisado. Faltam ${remaining} para atingir a amostra mínima de ${CONFIG.minimumQuestions} questões. Evite conclusões definitivas neste momento.`

            });

        }

        if (

            questions.sufficient &&

            questions.accuracy !== null &&

            questions.accuracy < CONFIG.lowAccuracy

        ) {

            recommendations.push({

                type: "danger",

                title: "Reforçar a compreensão teórica",

                description:

                    "O aproveitamento está abaixo de 60%. Priorize a compreensão dos conceitos, a leitura dos dispositivos legais e a correção fundamentada das questões."

            });

        } else if (

            questions.sufficient &&

            questions.accuracy !== null &&

            questions.accuracy < CONFIG.targetAccuracy

        ) {

            recommendations.push({

                type: "warning",

                title: "Consolidar o conhecimento",

                description:

                    "O desempenho apresenta margem de evolução. Combine leitura direcionada, questões e revisão dos erros recorrentes."

            });

        } else if (

            questions.sufficient &&

            questions.accuracy !== null &&

            questions.accuracy >= CONFIG.targetAccuracy

        ) {

            recommendations.push({

                type: "success",

                title: "Manter o bom desempenho",

                description:

                    "O aproveitamento atingiu a referência de 80%. Mantenha a regularidade e avance para questões mais complexas."

            });

        }

        if (

            simulations.available &&

            simulations.blankRate >= 30

        ) {

            recommendations.push({

                type: "warning",

                title: "Avaliar questões em branco",

                description:

                    `${formatPercent(simulations.blankRate)} dos itens desta disciplina ficaram em branco nos simulados analisados. Avalie se isso decorre de falta de conhecimento, tempo ou estratégia de prova. Considere as regras específicas da banca.`

            });

        }

        if (

            reviews.available &&

            reviews.upcoming > 0

        ) {

            recommendations.push({

                type: "info",

                title: "Preparar as próximas revisões",

                description:

                    `Existem ${reviews.upcoming} revisão(ões) previstas para os próximos sete dias. Os agendamentos originais serão preservados.`

            });

        }

        if (time.theory > 0) {

            recommendations.push({

                type: "gold",

                title: "Cumprir a leitura programada",

                description:

                    `Utilize os ${formatMinutes(time.theory)} destinados à doutrina para avançar nos PDFs previstos na missão do dia.`

            });

        }

        const lawAdvice=lawRecommendation(data);
        if (lawAdvice) recommendations.push(lawAdvice);

        if (time.jurisprudence > 0) {

            recommendations.push({

                type: "info",

                title: "Estudar jurisprudência",

                description:

                    `Utilize ${formatMinutes(time.jurisprudence)} para consultar precedentes do STF e do STJ relacionados à disciplina, preferencialmente pelo Delta Juris.`

            });

        }

        if (target.target > 0) {

            recommendations.push({

                type: "success",

                title: "Meta sugerida de questões",

                description:

                    `Resolva aproximadamente ${target.target} questões novas, considerando o tempo disponível e a correção fundamentada das respostas.`

            });

        }

        if (

            priority.score !== null &&

            priority.score >= 75

        ) {

            recommendations.push({

                type: "danger",

                title: "Disciplina com prioridade urgente",

                description:

                    "O Mentor identificou elevada necessidade de atenção. Cumpra a missão programada e consulte o planejamento adaptativo antes de realizar alterações."

            });

        }

        if (!recommendations.length) {

            recommendations.push({

                type: "info",

                title: "Manter a regularidade",

                description:

                    "Cumpra as atividades planejadas e registre seu desempenho para melhorar as próximas recomendações."

            });

        }

        return recommendations;

    }

    /* ======================================================
       14 — MENSAGEM MOTIVACIONAL
       ====================================================== */

    function getMotivationalMessage(date = today()) {

        const index = String(date)

            .split("")

            .reduce(

                (sum, char) =>
                    sum + char.charCodeAt(0),

                0

            ) % CONFIG.motivationalMessages.length;

        return CONFIG.motivationalMessages[index];

    }

    /* ======================================================
       15 — ANÁLISE COMPLETA DA MISSÃO
       ====================================================== */

    // Agrupa pelo identificador da tarefa (a disciplina do dia é o fallback legado).
    function subjectGroups(day) {
        const groups = new Map();
        for (const task of array(day?.tasks)) {
            if (!task) continue;
            const id = task.subjectId ?? (array(day.subjectIds).length>1 ? null : day.subjectId) ?? null;
            const key = id == null ? "__unassigned__" : String(id);
            const item = groups.get(key) || {
                subject: getSubject(id, task.subjectName),
                id, name: task.subjectName || null, tasks: []
            };
            item.tasks.push(task);
            groups.set(key, item);
        }
        if (!groups.size && day?.subjectId != null) {
            const subject = getSubject(day.subjectId, day.subjectName);
            groups.set(String(day.subjectId), {subject, id: day.subjectId,
                name: day.subjectName, tasks: []});
        }
        return [...groups.values()];
    }

    function analyzeSubjectGroup(day, group, diagnosticReport, ranking, base) {
        const subject = group.subject;
        const planned = group.tasks.reduce((sum, task) =>
            sum + Math.max(0, number(task.plannedMinutes ?? task.minutes)), 0);
        const report = {
            ...base,
            subject: null,
            time: getTimeDistribution({...day, tasks: group.tasks, availableMinutes: planned}),
            diagnosticAvailable: false,
            recommendations: []
        };

        if (!subject) {
            report.subject = {id: group.id, name: group.name || "Disciplina não identificada"};
            report.subjectAvailable = false;
            return report;
        }

        /*
           Cria uma cópia simples dos dados necessários.
           Não modifica o objeto original da disciplina.
        */

        report.subject = {

            id: subject.id,

            name: subject.name

        };

        report.subjectAvailable = true;

        const diagnostic = getSubjectDiagnostic(

            subject,

            diagnosticReport

        );

        report.diagnosticAvailable =
            Boolean(diagnostic);

        report.period = diagnosticReport?.period

            ? {

                start:
                    diagnosticReport.period.start,

                end:
                    diagnosticReport.period.end,

                label:
                    diagnosticReport.period.label

            }

            : null;

        report.questions =
            getQuestionMetrics(diagnostic);

        report.errors =
            getErrorMetrics(diagnostic);

        report.reviews =
            getReviewMetrics(diagnostic);

        report.simulations =
            getSimulationMetrics(diagnostic);

        report.mastery =
            getMastery(diagnostic);

        report.priority =
            getPriority(diagnostic, subject, ranking);

        report.topics =
            getPriorityTopics(

                subject,

                diagnosticReport

            );

        report.contents = {

            available: Boolean(
                diagnostic?.contents
            ),

            total: number(
                diagnostic?.contents?.total
            ),

            completed: number(
                diagnostic?.contents?.completed
            ),

            pending: number(
                diagnostic?.contents?.pending
            ),

            remainingPages: number(
                diagnostic?.contents?.remainingPages
            )

        };

        report.law = getLawCatalogMetrics(subject,ranking);
        report.lawPlan = getLawPlanMetrics(group.tasks);

        report.target = getQuestionTarget(

            report.time,

            report.questions,

            report.reviews

        );

        report.recommendations =
            buildRecommendations(report);

        return report;
    }

    function analyze(date = today()) {
        const state = getState();
        if (!state) return null;

        const day = getDay(date);
        const type = getDayType(day);
        const base = {
            date, type,
            generatedAt: new Date().toISOString(),
            motivation: getMotivationalMessage(date),
            subject: null,
            diagnosticAvailable: false,
            period: null,
            recommendations: []
        };
        if (!day) return base;
        const time = getTimeDistribution(day);
        if (type !== "study") return {...base, time};

        const diagnosticReport = getDiagnosticReport();
        const adaptive = window.DeltaMentorAdaptive;
        let ranking = [];
        try {
            ranking = adaptive?.getPriorities?.() || adaptive?.getRanking?.() || [];
        } catch (error) {
            console.warn("Delta Study — Ranking adaptativo:", error);
        }
        const subjectReports = subjectGroups(day)
            .map(group => analyzeSubjectGroup(day, group, diagnosticReport, ranking, base));
        const first = subjectReports.find(item => item.subjectAvailable) || subjectReports[0];
        // Mantém os campos legados da primeira disciplina; os detalhes de todas
        // as matérias aparecem em subjectReports e o tempo geral em time.
        return {
            ...base, ...first, time, subjectReports,
            subjects: subjectReports.map(item => item.subject),
            subjectIds: subjectReports.map(item => item.subject.id).filter(id => id != null),
            subjectName: subjectReports.map(item => item.subject.name).join(" • "),
            subjectAvailable: subjectReports.some(item => item.subjectAvailable),
            diagnosticAvailable: subjectReports.some(item => item.diagnosticAvailable)
        };
    }

    /* ======================================================
       16 — ESTILOS INDEPENDENTES
       ====================================================== */

    function installStyles() {

        if (document.getElementById(STYLE_ID)) {

            return;

        }

        const style = document.createElement("style");

        style.id = STYLE_ID;

        style.textContent = `

            #${ROOT_ID} {

                --md-gold: #d8b66a;

                --md-bg: #151f2e;

                --md-card: #101923;

                --md-border: #293747;

                --md-text: #e8edf5;

                --md-muted: #9bafc5;

                --md-green: #36b584;

                --md-red: #ef6464;

                --md-blue: #5795e5;

                margin: 24px 0;

                color: var(--md-text);

                font-size: 14px;

            }

            #${ROOT_ID} * {

                box-sizing: border-box;

            }

            #${ROOT_ID} .md-panel {

                background: var(--md-bg);

                border: 1px solid var(--md-border);

                border-radius: 16px;

                padding: 22px;

                margin-bottom: 16px;

            }

            #${ROOT_ID} .md-heading {

                display: flex;

                align-items: center;

                justify-content: space-between;

                flex-wrap: wrap;

                gap: 14px;

                margin-bottom: 14px;

            }

            #${ROOT_ID} h2 {

                color: var(--md-gold);

                font-size: 22px;

                margin: 0;

            }

            #${ROOT_ID} h3 {

                color: var(--md-gold);

                font-size: 17px;

                margin: 0 0 12px;

            }

            #${ROOT_ID} p {

                margin: 8px 0;

                line-height: 1.65;

            }

            #${ROOT_ID} .md-muted {

                color: var(--md-muted);

                font-size: 12px;

            }

            #${ROOT_ID} .md-subject {

                font-size: 24px;

                font-weight: 700;

                color: var(--md-gold);

                margin: 10px 0;

            }

            #${ROOT_ID} .md-grid {

                display: grid;

                grid-template-columns:
                    repeat(auto-fit, minmax(140px, 1fr));

                gap: 12px;

                margin-top: 18px;

            }

            #${ROOT_ID} .md-card {

                min-width: 0;

                background: var(--md-card);

                border: 1px solid var(--md-border);

                border-radius: 12px;

                padding: 16px 12px;

                text-align: center;

            }

            #${ROOT_ID} .md-label {

                font-size: 12px;

                color: var(--md-muted);

                margin-bottom: 10px;

            }

            #${ROOT_ID} .md-value {

                font-size: 25px;

                font-weight: 700;

                color: var(--md-gold);

                overflow-wrap: anywhere;

            }

            #${ROOT_ID} .md-small {

                font-size: 12px;

                color: var(--md-muted);

                margin-top: 8px;

                line-height: 1.5;

            }

            #${ROOT_ID} .md-danger {

                color: var(--md-red);

            }

            #${ROOT_ID} .md-success {

                color: var(--md-green);

            }

            #${ROOT_ID} .md-warning {

                color: #efb86b;

            }

            #${ROOT_ID} .md-info {

                color: var(--md-blue);

            }

            #${ROOT_ID} .md-gold {

                color: var(--md-gold);

            }

            #${ROOT_ID} .md-neutral {

                color: var(--md-muted);

            }

            #${ROOT_ID} .md-button {

                display: inline-flex;

                justify-content: center;

                align-items: center;

                min-height: 42px;

                padding: 10px 16px;

                border: 1px solid var(--md-gold);

                border-radius: 9px;

                color: var(--md-gold);

                background: transparent;

                font-size: 13px;

                font-weight: 700;

                cursor: pointer;

                transition: background .2s;

            }

            #${ROOT_ID} .md-button:hover {

                background: rgba(216,182,106,.10);

            }

            #${ROOT_ID} .md-button:focus-visible {

                outline: 2px solid var(--md-gold);

                outline-offset: 3px;

            }

            #${ROOT_ID} .md-primary {

                background: var(--md-gold);

                color: #111820;

            }

            #${ROOT_ID} .md-primary:hover {

                background: #e4c580;

            }

            #${ROOT_ID} .md-actions {

                display: flex;

                flex-wrap: wrap;

                gap: 10px;

                margin-top: 16px;

            }

            #${ROOT_ID} .md-recommendation {

                background: var(--md-card);

                border-left: 4px solid var(--md-gold);

                border-radius: 8px;

                padding: 14px 16px;

                margin: 10px 0;

            }

            #${ROOT_ID} .md-recommendation.info {

                border-left-color: var(--md-blue);

            }

            #${ROOT_ID} .md-recommendation.success {

                border-left-color: var(--md-green);

            }

            #${ROOT_ID} .md-recommendation.danger {

                border-left-color: var(--md-red);

            }

            #${ROOT_ID} .md-recommendation.warning {

                border-left-color: #efb86b;

            }

            #${ROOT_ID} .md-recommendation strong {

                display: block;

                margin-bottom: 5px;

            }

            #${ROOT_ID} .md-recommendation p {

                color: var(--md-muted);

                margin: 0;

            }

            #${ROOT_ID} .md-table-wrap {

                overflow-x: auto;

            }

            #${ROOT_ID} .md-table {

                width: 100%;

                border-collapse: collapse;

                font-size: 13px;

            }

            #${ROOT_ID} .md-table th {

                color: var(--md-gold);

                background: #1b2736;

                text-align: left;

                padding: 12px;

            }

            #${ROOT_ID} .md-table td {

                padding: 12px;

                border-bottom: 1px solid var(--md-border);

                color: var(--md-text);

            }

            #${ROOT_ID} .md-time-row {

                display: flex;

                align-items: center;

                justify-content: space-between;

                gap: 12px;

                padding: 12px 0;

                border-bottom: 1px solid var(--md-border);

            }

            #${ROOT_ID} .md-time-row strong {

                color: var(--md-gold);

            }

            #${ROOT_ID} .md-bar {

                display: flex;

                height: 10px;

                overflow: hidden;

                border-radius: 8px;

                background: var(--md-border);

                margin: 16px 0;

            }

            #${ROOT_ID} .md-bar span {

                display: block;

                height: 100%;

            }

            #${ROOT_ID} .md-progress {

                height: 8px;

                border-radius: 8px;

                background: var(--md-border);

                overflow: hidden;

                margin: 12px 0;

            }

            #${ROOT_ID} .md-progress span {

                display: block;

                height: 100%;

                background: var(--md-green);

            }

            #${ROOT_ID} .md-quote {

                background: var(--md-card);

                border-left: 3px solid var(--md-gold);

                border-radius: 8px;

                padding: 18px;

                text-align: center;

                color: var(--md-gold);

                font-size: 16px;

                font-style: italic;

                line-height: 1.7;

            }

            #${ROOT_ID} .md-notice {

                background: rgba(87,149,229,.07);

                border-left: 3px solid var(--md-blue);

                padding: 12px;

                margin-top: 14px;

                color: var(--md-muted);

                line-height: 1.6;

            }

            #${ROOT_ID} details {

                margin-top: 14px;

            }

            #${ROOT_ID} summary {

                color: var(--md-gold);

                cursor: pointer;

                padding: 8px 0;

            }

            @media (max-width: 600px) {

                #${ROOT_ID} .md-panel {

                    padding: 15px;

                }

                #${ROOT_ID} .md-grid {

                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));

                    gap: 8px;

                }

                #${ROOT_ID} .md-value {

                    font-size: 21px;

                }

                #${ROOT_ID} .md-subject {

                    font-size: 20px;

                }

                #${ROOT_ID} .md-actions {

                    flex-direction: column;

                }

                #${ROOT_ID} .md-button {

                    width: 100%;

                }

            }

        `;

        document.head.appendChild(style);

    }

    /* ======================================================
       17 — LOCALIZAÇÃO DA PÁGINA MISSÃO DO DIA
       ====================================================== */

    function mount() {

        let root = document.getElementById(ROOT_ID);

        if (root) return root;

        const page = document.getElementById("daily");

        if (!page) return null;

        root = document.createElement("section");

        root.id = ROOT_ID;

        root.setAttribute(

            "aria-label",

            "Orientação do Mentor inteligente"

        );

        /*
           Acrescenta o painel ao final da página.
           Não substitui o HTML das tarefas existentes.
        */

        page.appendChild(root);

        root.addEventListener("click", handleClick);

        return root;

    }

    /* ======================================================
       18 — COMPONENTES VISUAIS
       ====================================================== */

    function metricCard(
        label,
        value,
        description = "",
        color = "gold"
    ) {

        const allowedColors = [

            "gold",
            "danger",
            "success",
            "warning",
            "info",
            "neutral"

        ];

        const safeColor = allowedColors.includes(color)

            ? color

            : "neutral";

        return `

            <div class="md-card">

                <div class="md-label">

                    ${escapeHTML(label)}

                </div>

                <div class="md-value md-${safeColor}">

                    ${escapeHTML(value)}

                </div>

                <div class="md-small">

                    ${escapeHTML(description)}

                </div>

            </div>

        `;

    }

    function renderHeading() {

        return `

            <div class="md-heading">

                <h2>✦ Orientação do Mentor</h2>

                <button
                    type="button"
                    class="md-button"
                    data-md-action="refresh"
                >

                    Atualizar orientação

                </button>

            </div>

        `;

    }

    function renderMotivation(report) {

        return `

            <div class="md-panel">

                <h3>Disciplina e constância</h3>

                <div class="md-quote">

                    “${escapeHTML(report.motivation)}”

                </div>

            </div>

        `;

    }

    /* ======================================================
       19 — PAINEL PRINCIPAL
       ====================================================== */

    function renderOverview(report) {

        const q = report.questions;

        const e = report.errors;

        const r = report.reviews;

        const p = report.priority;

        const m = report.mastery;

        const accuracyColor =

            q.accuracy === null

                ? "neutral"

                : !q.sufficient

                    ? "neutral"

                    : q.accuracy < CONFIG.lowAccuracy

                        ? "danger"

                        : q.accuracy >= CONFIG.targetAccuracy

                            ? "success"

                            : "warning";

        return `

            <div class="md-panel">

                ${renderHeading()}

                <p class="md-muted">

                    Recomendações personalizadas para
                    ${escapeHTML(formatDate(report.date))}.

                </p>

                ${report.date !== today() ? `<p class="md-muted">Atividades da data selecionada; indicadores de desempenho do diagnóstico atualmente disponível.</p>` : ""}

                <div class="md-subject">

                    ${escapeHTML(report.subject.name)}

                </div>

                <p>

                    Prioridade:

                    <strong class="md-${priorityColor(p)}">

                        ${escapeHTML(p.level)}

                    </strong>

                    ${p.score !== null

                        ? ` — ${escapeHTML(p.score)}/100`

                        : ""

                    }

                </p>

                <p class="md-muted">

                    Fonte da prioridade:
                    ${escapeHTML(p.source)}.

                </p>

                <p class="md-muted">

                    Carga horária disponível:

                    ${formatMinutes(
                        report.time.availableMinutes
                    )}

                </p>

                <div class="md-grid">

                    ${metricCard(

                        "Aproveitamento",

                        formatPercent(q.accuracy),

                        `${q.answered} questões respondidas`,

                        accuracyColor

                    )}

                    ${metricCard(

                        "Índice de domínio",

                        m.score === null

                            ? "—"

                            : `${Math.round(m.score)}/100`,

                        m.classification

                    )}

                    ${metricCard(

                        "Erros pendentes",

                        e.available ? e.pending : "—",

                        e.available

                            ? `${e.mastered} dominados`

                            : "Dados indisponíveis",

                        e.pending > 0

                            ? "warning"

                            : "neutral"

                    )}

                    ${metricCard(

                        "Revisões urgentes",

                        r.available ? r.urgent : "—",

                        "Vencidas e previstas para hoje",

                        r.urgent > 0

                            ? "danger"

                            : "neutral"

                    )}

                    ${metricCard(

                        "Próximas revisões",

                        r.available ? r.upcoming : "—",

                        "Próximos sete dias",

                        "info"

                    )}

                    ${metricCard(

                        "Meta de questões novas",

                        report.target.target,

                        "Sugestão para hoje",

                        "success"

                    )}

                </div>

                ${!q.sufficient

                    ? `

                        <div class="md-notice">

                            Amostra insuficiente para uma
                            classificação definitiva.

                            O Mentor utiliza uma referência
                            mínima de
                            ${CONFIG.minimumQuestions}
                            questões respondidas por
                            disciplina.

                        </div>

                    `

                    : ""

                }

                ${report.period?.start &&
                  report.period?.end

                    ? `

                        <p class="md-muted">

                            Período do diagnóstico:

                            ${escapeHTML(
                                formatDate(report.period.start)
                            )}

                            a

                            ${escapeHTML(
                                formatDate(report.period.end)
                            )}.

                        </p>

                    `

                    : ""

                }

                <p class="md-muted">

                    Nenhuma tarefa ou prioridade foi
                    modificada automaticamente.

                </p>

            </div>

        `;

    }

    /* ======================================================
       20 — PAINEL DE RECOMENDAÇÕES
       ====================================================== */

    function renderRecommendations(report) {

        const html = report.recommendations

            .map(item => `

                <div class="md-recommendation ${escapeHTML(item.type)}">

                    <strong>

                        ${escapeHTML(item.title)}

                    </strong>

                    <p>

                        ${escapeHTML(item.description)}

                    </p>

                </div>

            `)

            .join("");

        return `

            <div class="md-panel">

                <h3>Recomendações para a data selecionada</h3>

                ${html}

            </div>

        `;

    }

    /* ======================================================
       21 — PAINEL DE ASSUNTOS PRIORITÁRIOS
       ====================================================== */

    function renderTopics(report) {

        if (!report.topics.length) {

            return `

                <div class="md-panel">

                    <h3>Assuntos prioritários</h3>

                    <p class="md-muted">

                        Ainda não há assuntos com
                        dificuldades identificadas para
                        esta disciplina no diagnóstico
                        disponível.

                    </p>

                </div>

            `;

        }

        const rows = report.topics.map(item => `

            <tr>

                <td>

                    ${escapeHTML(item.topic)}

                </td>

                <td>

                    ${item.pending}

                </td>

                <td>

                    ${item.wrong}

                </td>

                <td>

                    ${formatPercent(item.accuracy)}

                </td>

            </tr>

        `).join("");

        return `

            <div class="md-panel">

                <h3>Assuntos prioritários</h3>

                <p class="md-muted">

                    Ordenação por erros pendentes e
                    ocorrências de erros identificadas.

                </p>

                <div class="md-table-wrap">

                    <table class="md-table">

                        <thead>

                            <tr>

                                <th>Assunto</th>

                                <th>Pendências</th>

                                <th>Erros no período</th>

                                <th>Acertos</th>

                            </tr>

                        </thead>

                        <tbody>

                            ${rows}

                        </tbody>

                    </table>

                </div>

                <p class="md-muted">

                    As colunas de erros e pendências
                    não devem ser somadas, pois podem
                    representar os mesmos registros.

                </p>

            </div>

        `;

    }

    /* ======================================================
       22 — PAINEL DE DISTRIBUIÇÃO DO TEMPO
       ====================================================== */

    function renderTime(report) {

        const time = report.time;

        const categories = [

            {

                name: "Doutrina e PDFs",

                value: time.theory,

                color: "#d8b66a"

            },

            {

                name: "Lei seca",

                value: time.legislation,

                color: "#5795e5"

            },

            {

                name: "Jurisprudência",

                value: time.jurisprudence,

                color: "#36b584"

            },

            {

                name: "Questões",

                value: time.questions,

                color: "#9b87d5"

            },

            {

                name: "Revisões",

                value: time.review,

                color: "#efb86b"

            },

            {

                name: "Simulado",

                value: time.simulation,

                color: "#ef6464"

            },

            {

                name: "Outras atividades",

                value: time.other,

                color: "#8294a8"

            }

        ];

        const visible = categories.filter(

            item => item.value > 0

        );

        const rows = visible.map(item => `

            <div class="md-time-row">

                <span>

                    <span style="color:${item.color}">

                        ●

                    </span>

                    ${escapeHTML(item.name)}

                </span>

                <strong>

                    ${formatMinutes(item.value)}

                </strong>

            </div>

        `).join("");

        const bars = time.total > 0

            ? visible.map(item => `

                <span style="

                    width:${item.value / time.total * 100}%;

                    background:${item.color};

                "></span>

            `).join("")

            : "";

        const progress = time.taskCount > 0

            ? time.completedTasks /
              time.taskCount * 100

            : 0;

        return `

            <div class="md-panel">

                <h3>Distribuição do tempo</h3>

                <p class="md-muted">

                    Fonte: ${escapeHTML(time.source)}.

                    Os valores refletem as tarefas
                    cadastradas, sem redistribuição
                    automática.

                </p>

                ${rows || `

                    <p class="md-muted">

                        Nenhum bloco de estudo identificado.

                    </p>

                `}

                <div class="md-bar">

                    ${bars}

                </div>

                <div class="md-time-row">

                    <span>Carga total planejada</span>

                    <strong>

                        ${formatMinutes(time.total)}

                    </strong>

                </div>

                <div class="md-time-row">

                    <span>Tempo disponível</span>

                    <strong>

                        ${formatMinutes(time.availableMinutes)}

                    </strong>

                </div>

                ${time.total > time.availableMinutes

                    ? `

                        <div class="md-notice">

                            A carga das tarefas supera
                            o tempo disponível informado.
                            Confira o planejamento.

                        </div>

                    `

                    : ""

                }

                <details>

                    <summary>

                        Sugestão para o bloco de questões

                    </summary>

                    <div class="md-time-row">

                        <span>

                            Revisões urgentes dentro
                            do bloco

                        </span>

                        <strong>

                            ${formatMinutes(
                                report.target.reviewMinutes
                            )}

                        </strong>

                    </div>

                    <div class="md-time-row">

                        <span>Questões novas</span>

                        <strong>

                            ${formatMinutes(
                                report.target.newQuestionMinutes
                            )}

                        </strong>

                    </div>

                    <div class="md-time-row">

                        <span>Meta sugerida</span>

                        <strong>

                            ${report.target.target} questões

                        </strong>

                    </div>

                    <p class="md-muted">

                        Estimativa de
                        ${report.target.minutesPerQuestion}
                        minutos por questão, incluindo
                        resolução e correção.

                        Ajuste conforme a complexidade.

                    </p>

                </details>

                <h3 style="margin-top:22px">

                    Progresso das tarefas

                </h3>

                <p>

                    ${time.completedTasks} de
                    ${time.taskCount} tarefas concluídas.

                </p>

                <div class="md-progress">

                    <span style="width:${clamp(progress, 0, 100)}%">

                    </span>

                </div>

                <p class="md-muted">

                    A conclusão continua sendo
                    registrada manualmente nas
                    tarefas originais.

                </p>

            </div>

        `;

    }

    /* ======================================================
       23 — PAINEL DE SIMULADOS
       ====================================================== */

    function renderSimulations(report) {

        const data = report.simulations;

        if (!data.available) {

            return `

                <div class="md-panel">

                    <h3>Histórico nos simulados</h3>

                    <p class="md-muted">

                        Não há resultados por disciplina
                        disponíveis no período analisado.

                    </p>

                </div>

            `;

        }

        return `

            <div class="md-panel">

                <h3>Histórico nos simulados</h3>

                <div class="md-grid">

                    ${metricCard(

                        "Itens",

                        data.total,

                        `${data.sessions} simulado(s)`

                    )}

                    ${metricCard(

                        "Acertos",

                        data.correct,

                        "Respostas corretas",

                        "success"

                    )}

                    ${metricCard(

                        "Erros",

                        data.wrong,

                        "Respostas incorretas",

                        "danger"

                    )}

                    ${metricCard(

                        "Em branco",

                        data.blank,

                        formatPercent(data.blankRate),

                        "neutral"

                    )}

                    ${metricCard(

                        "Aproveitamento",

                        formatPercent(data.accuracy),

                        "Sobre o total de itens"

                    )}

                </div>

                <p class="md-muted">

                    Os resultados dos simulados são
                    apresentados separadamente das
                    questões de treinamento.

                    Não são utilizados pontos líquidos.

                </p>

            </div>

        `;

    }

    /* ======================================================
       24 — ATALHOS PARA OS MÓDULOS
       ====================================================== */

    function findPage(candidates) {

        for (const candidate of candidates) {

            if (

                document.getElementById(candidate) &&

                document.querySelector(

                    `[data-page="${candidate}"]`

                )

            ) {

                return candidate;

            }

        }

        return null;

    }

    function renderActions() {

        const errorPage = findPage([

            "error-book",

            "errorbook",

            "errors",

            "error-notebook",

            "errorBook"

        ]);

        return `

            <div class="md-panel">

                <h3>Acesso rápido</h3>

                <div class="md-actions">

                    <button

                        type="button"

                        class="md-button md-primary"

                        data-md-action="questions"

                    >

                        Abrir questões

                    </button>

                    ${errorPage

                        ? `

                            <button

                                type="button"

                                class="md-button"

                                data-md-action="errors"

                            >

                                Caderno de erros

                            </button>

                        `

                        : ""

                    }

                    <button

                        type="button"

                        class="md-button"

                        data-md-action="reviews"

                    >

                        Revisões inteligentes

                    </button>

                    ${findPage(["legislation"]) ? `<button type="button" class="md-button"
                        data-md-action="legislation">Lei seca</button>` : ""}
                    <button

                        type="button"

                        class="md-button"

                        data-md-action="jurisprudence"

                    >

                        Delta Juris

                    </button>

                    <button

                        type="button"

                        class="md-button"

                        data-md-action="mentor"

                    >

                        Mentor inteligente

                    </button>

                </div>

                <p class="md-muted">

                    Os atalhos apenas abrem os módulos
                    existentes. Nenhum registro será
                    criado automaticamente.

                </p>

            </div>

        `;

    }

    /* ======================================================
       25 — DIAS ESPECIAIS
       ====================================================== */

    function renderSpecialDay(report) {

        let title = "";

        let description = "";

        let action = "";

        if (report.type === "unplanned") {

            title = "Nenhuma missão programada";

            description =

                "Não existe uma missão cadastrada para hoje. Consulte o planejamento para verificar a programação.";

            action = "planning";

        } else if (report.type === "rest") {

            title = "Dia de descanso";

            description =

                "O planejamento reservou este dia para descanso. O Mentor respeitará a programação e não acrescentará novas tarefas.";

            action = "planning";

        } else if (report.type === "simulation") {

            title = "Dia de simulado";

            description =

                "Priorize o simulado programado. Observe as regras da banca, controle o tempo e analise os erros após a conclusão.";

            action = "simulations";

        } else {

            title = "Disciplina não identificada";

            description =

                "A missão existe, mas não foi possível associar a disciplina ao cadastro atual. Confira o planejamento antes de realizar alterações.";

            action = "planning";

        }

        return `

            <div class="md-panel">

                ${renderHeading()}

                <h3>

                    ${escapeHTML(title)}

                </h3>

                <p>

                    ${escapeHTML(description)}

                </p>

                ${report.time

                    ? `

                        <p class="md-muted">

                            Tempo disponível:

                            ${formatMinutes(
                                report.time.availableMinutes
                            )}

                        </p>

                    `

                    : ""

                }

                <div class="md-actions">

                    <button

                        type="button"

                        class="md-button"

                        data-md-action="${action}"

                    >

                        ${action === "simulations"

                            ? "Abrir simulados"

                            : "Abrir planejamento"

                        }

                    </button>

                </div>

            </div>

            ${renderMotivation(report)}

        `;

    }

    /* ======================================================
       26 — RENDERIZAÇÃO PRINCIPAL
       ====================================================== */

    function render() {

        const root = mount();

        if (!root) return false;

        try {

            const selected = document.getElementById("study-selected-date")?.value;
            const report = analyze(/^\d{4}-\d{2}-\d{2}$/.test(selected || "") ? selected : today());

            currentReport = report;

            lastError = null;

            if (!report) {

                root.innerHTML = `

                    <div class="md-panel">

                        ${renderHeading()}

                        <p class="md-muted">

                            Aguardando a inicialização
                            do Delta Study.

                        </p>

                    </div>

                `;

                return false;

            }

            if (

                report.type !== "study" ||

                !report.subjectAvailable

            ) {

                root.innerHTML =
                    renderSpecialDay(report);

                return true;

            }

            const reports = report.subjectReports || [];
            const multi = reports.length > 1;
            root.innerHTML = `
                ${multi ? `
                    <div class="md-panel">
                        ${renderHeading()}
                        <h3>${escapeHTML(report.subjectName)}</h3>
                        <p class="md-muted">Carga diária: ${formatMinutes(report.time.total)}
                            · ${report.time.completedTasks}/${report.time.taskCount} tarefas concluídas</p>
                        ${reports.map(item => `
                            <div class="md-time-row">
                                <span>${escapeHTML(item.subject.name)}</span>
                                <strong>${formatMinutes(item.time.total)} · ${item.time.completedTasks}/${item.time.taskCount} tarefas</strong>
                            </div>`).join("")}
                    </div>` : ""}
                ${reports.map(item => !item.subjectAvailable ? `
                    <div class="md-panel">
                        <h3>${escapeHTML(item.subject.name)}</h3>
                        <p>Não foi possível associar a disciplina. As tarefas foram preservadas.</p>
                    </div>` : `
                    ${renderOverview(item)}
                    ${renderLawOverview(item)}
                    ${renderRecommendations(item)}
                    ${renderTopics(item)}
                    ${renderTime(item)}
                    ${renderSimulations(item)}
                `).join("")}

                ${renderActions()}

                ${renderMotivation(report)}

                <p class="md-muted">

                    Mentor diário — Versão ${VERSION}.

                    Última atualização:

                    ${escapeHTML(

                        new Date(
                            report.generatedAt
                        ).toLocaleString("pt-BR")

                    )}.

                    Módulo somente de leitura.

                </p>

            `;

            return true;

        } catch (error) {

            lastError = String(

                error?.message || error

            );

            console.error(

                "Delta Study — Mentor diário:",

                error

            );

            root.innerHTML = `

                <div class="md-panel">

                    ${renderHeading()}

                    <p class="md-warning">

                        Não foi possível atualizar
                        a orientação do Mentor.

                    </p>

                    <p class="md-muted">

                        As tarefas originais e o
                        histórico não foram alterados.

                    </p>

                </div>

            `;

            return false;

        }

    }

    /* ======================================================
       27 — NAVEGAÇÃO SEGURA
       ====================================================== */

    function navigate(candidates) {

        const page = findPage(candidates);

        if (!page) {

            notify(

                "Não foi possível localizar o módulo solicitado."

            );

            return false;

        }

        const ds = getDS();

        if (typeof ds?.navigate === "function") {

            ds.navigate(page);

            return true;

        }

        const button = document.querySelector(

            `[data-page="${page}"]`

        );

        if (button) {

            button.click();

            return true;

        }

        return false;

    }

    function handleClick(event) {

        const button = event.target.closest(

            "[data-md-action]"

        );

        if (!button) return;

        const action = button.dataset.mdAction;

        switch (action) {

            case "refresh":

                if (render()) {

                    notify(

                        "Orientação do Mentor atualizada."

                    );

                } else {

                    notify(

                        "Diagnóstico ainda indisponível."

                    );

                }

                break;

            case "questions":

                navigate(["questions"]);

                break;

            case "errors":

                navigate([

                    "error-book",

                    "errorbook",

                    "errors",

                    "error-notebook",

                    "errorBook"

                ]);

                break;

            case "reviews":

                navigate(["reviews"]);

                break;

            case "legislation":
                navigate(["legislation"]);
                break;

            case "jurisprudence":

                navigate(["jurisprudence"]);

                break;

            case "mentor":

                navigate(["mentor"]);

                break;

            case "planning":

                navigate(["planning"]);

                break;

            case "simulations":

                navigate(["simulations"]);

                break;

        }

    }

    /* ======================================================
       28 — ATUALIZAÇÃO AUTOMÁTICA
       ====================================================== */

    function scheduleRender() {

        if (scheduled) return;

        scheduled = true;

        window.requestAnimationFrame(() => {

            scheduled = false;

            if (!initialized) {

                init();

                return;

            }

            const page = document.getElementById("daily");

            if (page?.classList.contains("active")) {

                render();

            }

        });

    }

    function handlePage(event) {

        const page = event?.detail?.page;

        if (

            page === "daily" ||

            document.getElementById("daily")

                ?.classList.contains("active")

        ) {

            scheduleRender();

        }

    }

    /* ======================================================
       29 — INICIALIZAÇÃO
       ====================================================== */

    function init() {

        if (initialized) return true;

        const ds = getDS();

        if (

            !ds ||

            typeof ds.getState !== "function" ||

            !getState()

        ) {

            return false;

        }

        installStyles();

        if (!mount()) return false;

        initialized = true;

        document.addEventListener(

            "delta:updated",

            scheduleRender

        );

        document.addEventListener(

            "delta:page",

            handlePage

        );

        document.addEventListener("delta:daily-date", scheduleRender);

        window.addEventListener(

            "focus",

            scheduleRender

        );

        document.addEventListener(

            "visibilitychange",

            function () {

                if (!document.hidden) {

                    scheduleRender();

                }

            }

        );

        render();

        console.info(

            "DELTA STUDY — Mentor diário 1.2 carregado."

        );

        return true;

    }

    /* ======================================================
       30 — INTERFACE PÚBLICA DO MÓDULO
       ====================================================== */

    window.DeltaMentorDaily = Object.freeze({

        version: VERSION,

        init,

        render,

        refresh: render,

        analyze,

        getReport: function () {

            return currentReport

                ? JSON.parse(
                    JSON.stringify(currentReport)
                )

                : null;

        },

        getStatus: function () {

            return {

                version: VERSION,

                initialized,

                mounted: Boolean(

                    document.getElementById(ROOT_ID)

                ),

                diagnosticAvailable: Boolean(

                    currentReport?.diagnosticAvailable

                ),

                lastError

            };

        },

        config: CONFIG

    });

    /* ======================================================
       31 — CARREGAMENTO DO MÓDULO
       ====================================================== */

    document.addEventListener(

        "delta:ready",

        function () {

            if (!initialized) {

                init();

            } else {

                scheduleRender();

            }

        }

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

})();
