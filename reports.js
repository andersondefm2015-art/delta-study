
/* ==========================================================
   DELTA STUDY
   MISSÃO 15 — RELATÓRIOS E DESEMPENHO
   Versão 1.0
   ========================================================== */

(() => {
    "use strict";

    let DS;
    let initialized = false;
    let currentReport = null;

    const TYPES = {
        theory: "Doutrina / PDF",
        law: "Lei seca",
        jurisprudence: "Jurisprudência",
        questions: "Questões",
        review: "Revisões",
        simulation: "Simulados"
    };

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

    const sum = (items, getter) =>
        items.reduce((total, item) =>
            total + num(getter(item)), 0);

    const percent = (a, b) =>
        b > 0 ? a / b * 100 : null;

    const pct = value =>
        value === null
            ? "—"
            : value.toFixed(1).replace(".", ",") + "%";

    const integer = value =>
        num(value).toLocaleString("pt-BR");

    const hours = minutes => {
        const m = Math.round(num(minutes));

        return Math.floor(m / 60) +
            "h " +
            String(m % 60).padStart(2, "0") +
            "min";
    };

    const subjectName = id =>
        arr(state().subjects)
            .find(s => s.id === id)?.name ||
        "Sem disciplina";

    function dateKey(date) {
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function validDate(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
            return false;
        }

        const date = new Date(value + "T12:00:00");

        return !isNaN(date.getTime()) &&
            dateKey(date) === value;
    }

    function formatDate(value) {
        if (!validDate(value)) return "—";

        return value.split("-").reverse().join("/");
    }

    function inPeriod(date, start, end) {
        const key = String(date || "").slice(0, 10);

        return validDate(key) &&
            key >= start &&
            key <= end;
    }

    /* ======================================================
       1. DEFINIÇÃO DO PERÍODO
       ====================================================== */

    function getPeriod() {

        const today = DS.today();

        const now = new Date(today + "T12:00:00");

        const mode = $("report-period")?.value || "monthly";

        let start;
        let end;

        if (mode === "weekly") {

            const monday = new Date(now);

            const offset = (monday.getDay() + 6) % 7;

            monday.setDate(monday.getDate() - offset);

            const sunday = new Date(monday);

            sunday.setDate(sunday.getDate() + 6);

            start = dateKey(monday);
            end = dateKey(sunday);

        } else if (mode === "monthly") {

            start = dateKey(new Date(
                now.getFullYear(),
                now.getMonth(),
                1
            ));

            end = dateKey(new Date(
                now.getFullYear(),
                now.getMonth() + 1,
                0
            ));

        } else if (mode === "annual") {

            start = now.getFullYear() + "-01-01";
            end = now.getFullYear() + "-12-31";

        } else {

            start = $("report-start")?.value;
            end = $("report-end")?.value;
        }

        if (!validDate(start) || !validDate(end)) {
            throw new Error("Informe datas válidas.");
        }

        if (start > end) {
            throw new Error(
                "A data inicial não pode ser posterior à final."
            );
        }

        return {
            mode,
            start,
            end,
            cutoff: end < today ? end : today
        };
    }

    function updateDateFields() {

        const custom =
            $("report-period")?.value === "custom";

        const start = $("report-start");
        const end = $("report-end");

        if (!start || !end) return;

        start.disabled = !custom;
        end.disabled = !custom;

        if (!custom) {
            const period = getPeriod();

            start.value = period.start;
            end.value = period.end;
        }
    }

    /* ======================================================
       2. LEITURA DOS REGISTROS
       ====================================================== */

    function getLogs(period) {

        return arr(state().studyLogs).filter(log =>
            inPeriod(
                log.date,
                period.start,
                period.cutoff
            )
        );
    }

    function getQuestions(period) {

        return arr(state().questions).filter(q =>
            inPeriod(
                q.date,
                period.start,
                period.cutoff
            )
        );
    }

    function getSimulations(period) {

        return arr(state().simulations)
            .filter(s =>
                inPeriod(
                    s.date,
                    period.start,
                    period.cutoff
                )
            )
            .sort((a, b) =>
                String(a.date).localeCompare(String(b.date))
            );
    }

    function getPlanning(period, elapsedOnly = false) {

        const end = elapsedOnly
            ? period.cutoff
            : period.end;

        return arr(state().planning).filter(day =>
            inPeriod(day.date, period.start, end)
        );
    }

    /* ======================================================
       3. ESTATÍSTICAS DAS QUESTÕES
       ====================================================== */

    function questionStats(items) {

        const correct = sum(items, q => q.correct);
        const wrong = sum(items, q => q.wrong);
        const blank = sum(items, q => q.blank);

        const answered = correct + wrong;

        return {
            correct,
            wrong,
            blank,
            answered,
            total: answered + blank,
            accuracy: percent(correct, answered),
            errorRate: percent(wrong, answered)
        };
    }

    /* ======================================================
       4. CONTEÚDOS, PÁGINAS E LEI SECA
       ====================================================== */

    function getContentStats(days, period) {

        const details = [];
        const articles = [];
        const ranges = new Map();

        let completedTasks = 0;
        let totalTasks = 0;

        for (const day of days) {

            for (const task of arr(day.tasks)) {

                totalTasks++;

                const completionDate = String(
                    task.completedAt || day.date
                ).slice(0, 10);

                const completed =
                    task.completed === true &&
                    inPeriod(
                        completionDate,
                        period.start,
                        period.cutoff
                    );

                if (completed) completedTasks++;

                if (task.type === "theory") {

                    for (const reading of arr(
                        task.readingProgress
                    )) {

                        const start = Number(reading.startPage);
                        const end = Number(reading.lastPage);

                        if (
                            !Number.isInteger(start) ||
                            !Number.isInteger(end) ||
                            start < 1 ||
                            end < start
                        ) continue;

                        const planned = arr(task.contents)
                            .find(c =>
                                c.contentId === reading.contentId
                            );

                        const content = arr(state().contents)
                            .find(c =>
                                c.id === reading.contentId
                            );

                        const safeEnd = Math.min(
                            end,
                            Number(planned?.endPage) || end
                        );

                        if (safeEnd < start) continue;

                        const key = String(
                            content?.materialId ||
                            planned?.materialId ||
                            reading.contentId ||
                            task.id
                        );

                        if (!ranges.has(key)) {
                            ranges.set(key, []);
                        }

                        ranges.get(key).push([start, safeEnd]);

                        details.push({
                            date: day.date,
                            subject: subjectName(day.subjectId),
                            contentId: reading.contentId,
                            title:
                                content?.title ||
                                planned?.title ||
                                task.title ||
                                "Conteúdo",
                            startPage: start,
                            endPage: safeEnd,
                            pages: safeEnd - start + 1,
                            completed
                        });
                    }
                }

                if (task.type === "law" && completed) {

                    for (const item of arr(task.articles)) {

                        articles.push({
                            date: day.date,
                            subject: subjectName(day.subjectId),
                            law:
                                typeof item === "string"
                                    ? ""
                                    : item.law || item.lawName || "",
                            articles:
                                typeof item === "string"
                                    ? item
                                    : arr(item.articles).length
                                        ? item.articles.join(", ")
                                        : String(item.articles || ""),
                            topic:
                                item.title || item.topic || ""
                        });
                    }
                }
            }
        }

        let uniquePages = 0;

        for (const list of ranges.values()) {

            list.sort((a, b) => a[0] - b[0]);

            let start = null;
            let end = null;

            for (const range of list) {

                if (start === null) {

                    [start, end] = range;

                } else if (range[0] <= end + 1) {

                    end = Math.max(end, range[1]);

                } else {

                    uniquePages += end - start + 1;

                    [start, end] = range;
                }
            }

            if (start !== null) {
                uniquePages += end - start + 1;
            }
        }

        const completedContents = arr(state().contents)
            .filter(c =>
                c.completed === true &&
                c.completedAt &&
                inPeriod(
                    c.completedAt,
                    period.start,
                    period.cutoff
                )
            );

        const cumulativeCompleted = arr(state().contents)
            .filter(c => c.completed === true).length;

        return {
            details,
            articles,
            pages: sum(details, d => d.pages),
            uniquePages,
            completedTasks,
            totalTasks,
            completedContents,
            cumulativeCompleted
        };
    }

    /* ======================================================
       5. DESEMPENHO POR DISCIPLINA
       ====================================================== */

    function getSubjectStats(logs, questions, planning) {

        const ids = new Set();

        arr(state().subjects).forEach(s => ids.add(s.id));

        logs.forEach(l => {
            if (l.subjectId) ids.add(l.subjectId);
        });

        questions.forEach(q => {
            if (q.subjectId) ids.add(q.subjectId);
        });

        planning.forEach(d => {
            if (d.subjectId) ids.add(d.subjectId);
        });

        return [...ids].map(id => {

            const subjectLogs = logs.filter(
                l => l.subjectId === id
            );

            const subjectQuestions = questions.filter(
                q => q.subjectId === id
            );

            const subjectDays = planning.filter(
                d => d.subjectId === id
            );

            const planned = sum(
                subjectDays.flatMap(d => arr(d.tasks)),
                t => t.plannedMinutes
            );

            const actual = sum(
                subjectLogs,
                l => l.minutes
            );

            const q = questionStats(subjectQuestions);

            const contents = arr(state().contents)
                .filter(c => c.subjectId === id);

            return {
                id,
                name: subjectName(id),
                planned,
                actual,
                correct: q.correct,
                wrong: q.wrong,
                answered: q.answered,
                accuracy: q.accuracy,
                totalContents: contents.length,
                completedContents: contents.filter(
                    c => c.completed === true
                ).length
            };

        }).sort((a, b) =>
            b.actual - a.actual ||
            a.name.localeCompare(b.name, "pt-BR")
        );
    }

    /* ======================================================
       6. DISTRIBUIÇÃO DO TEMPO
       ====================================================== */

    function getDistribution(logs) {

        const distribution = {};

        Object.keys(TYPES).forEach(type => {
            distribution[type] = 0;
        });

        distribution.other = 0;

        for (const log of logs) {

            const type = Object.prototype.hasOwnProperty.call(
                TYPES, log.type
            ) ? log.type : "other";

            distribution[type] += num(log.minutes);
        }

        return Object.entries(distribution)
            .map(([type, minutes]) => ({
                type,
                name: TYPES[type] || "Outras atividades",
                minutes
            }));
    }

    /* ======================================================
       7. EVOLUÇÃO MENSAL
       ====================================================== */

    function getMonthlyEvolution(logs, questions, simulations) {

        const months = new Map();

        function entry(date) {

            const month = String(date).slice(0, 7);

            if (!months.has(month)) {

                months.set(month, {
                    month,
                    minutes: 0,
                    correct: 0,
                    wrong: 0,
                    simulations: 0
                });
            }

            return months.get(month);
        }

        logs.forEach(l => {
            entry(l.date).minutes += num(l.minutes);
        });

        questions.forEach(q => {

            const m = entry(q.date);

            m.correct += num(q.correct);
            m.wrong += num(q.wrong);
        });

        simulations.forEach(s => {
            entry(s.date).simulations++;
        });

        return [...months.values()]
            .sort((a, b) =>
                a.month.localeCompare(b.month)
            )
            .map(m => ({
                ...m,
                answered: m.correct + m.wrong,
                accuracy: percent(
                    m.correct,
                    m.correct + m.wrong
                )
            }));
    }

    /* ======================================================
       8. DIAGNÓSTICO DE DESEMPENHO
       ====================================================== */

    function getRecommendations(report) {

        const messages = [];

        if (report.actualMinutes === 0) {

            messages.push(
                "Nenhuma hora efetiva foi registrada neste período."
            );
        }

        if (
            report.adherence !== null &&
            report.adherence < 80
        ) {

            messages.push(
                "O cumprimento da carga horária ficou abaixo de 80%. " +
                "Avalie a disponibilidade e as tarefas pendentes."
            );
        }

        const weak = report.subjects
            .filter(s =>
                s.answered >= 20 &&
                s.accuracy < 70
            )
            .sort((a, b) => a.accuracy - b.accuracy);

        weak.forEach(s => {

            messages.push(
                s.name + ": aproveitamento de " +
                pct(s.accuracy) +
                ". Priorize revisão e resolução de questões."
            );
        });

        const strong = report.subjects.filter(s =>
            s.answered >= 20 &&
            s.accuracy >= 85
        );

        strong.forEach(s => {

            messages.push(
                s.name + ": bom desempenho (" +
                pct(s.accuracy) +
                "). Mantenha as revisões periódicas."
            );
        });

        if (report.questions.answered < 20) {

            messages.push(
                "A amostra de questões ainda é pequena " +
                "para um diagnóstico confiável."
            );
        }

        if (report.simulations.length >= 2) {

            const first = report.simulations[0];
            const last = report.simulations.at(-1);

            if (
                first.accuracy !== null &&
                last.accuracy !== null
            ) {

                const diff =
                    last.accuracy - first.accuracy;

                messages.push(
                    "Variação entre o primeiro e o último " +
                    "simulado do período: " +
                    (diff >= 0 ? "+" : "") +
                    diff.toFixed(1).replace(".", ",") +
                    " pontos percentuais."
                );
            }
        }

        if (!messages.length) {

            messages.push(
                "Continue registrando seus estudos e acompanhe " +
                "a evolução das próximas semanas."
            );
        }

        return messages;
    }

    /* ======================================================
       9. CONSTRUÇÃO DO RELATÓRIO
       ====================================================== */

    function buildReport(period = getPeriod()) {

        const logs = getLogs(period);
        const questions = getQuestions(period);
        const simulations = getSimulations(period);
        const planning = getPlanning(period);
        const elapsedPlanning = getPlanning(period, true);

        const actualMinutes = sum(
            logs,
            l => l.minutes
        );

        const plannedMinutes = sum(
            planning.flatMap(d => arr(d.tasks)),
            t => t.plannedMinutes
        );

        const elapsedPlannedMinutes = sum(
            elapsedPlanning.flatMap(d => arr(d.tasks)),
            t => t.plannedMinutes
        );

        const studiedDays = new Set(
            logs.filter(l => num(l.minutes) > 0)
                .map(l => l.date)
        ).size;

        const report = {

            period,
            generatedAt: new Date().toISOString(),

            actualMinutes,
            plannedMinutes,
            elapsedPlannedMinutes,

            adherence: percent(
                actualMinutes,
                elapsedPlannedMinutes
            ),

            studiedDays,

            averageMinutes: studiedDays
                ? actualMinutes / studiedDays
                : 0,

            questions: questionStats(questions),

            subjects: getSubjectStats(
                logs,
                questions,
                elapsedPlanning
            ),

            distribution: getDistribution(logs),

            contents: getContentStats(
                elapsedPlanning,
                period
            ),

            monthly: getMonthlyEvolution(
                logs,
                questions,
                simulations
            ),

            simulations: simulations.map(s => {

                const correct = num(s.correct);
                const wrong = num(s.wrong);
                const blank = num(s.blank);

                const total = correct + wrong + blank;

                return {
                    date: s.date,
                    name: s.name || "Simulado",
                    correct,
                    wrong,
                    blank,
                    total,
                    minutes: num(s.minutes),
                    accuracy: percent(correct, total)
                };
            }),

            logs: [...logs].sort((a, b) =>
                String(a.date).localeCompare(String(b.date))
            )
        };

        report.recommendations =
            getRecommendations(report);

        return report;
    }

    /* ======================================================
       10. COMPONENTES VISUAIS
       ====================================================== */

    function statCard(label, value, description = "") {

        return `
            <article class="stat-card">
                <span>${esc(label)}</span>
                <h3>${esc(value)}</h3>
                <small>${esc(description)}</small>
            </article>
        `;
    }

    function table(headers, rows) {

        if (!rows.length) {

            return `
                <div class="empty-state">
                    Nenhum registro no período selecionado.
                </div>
            `;
        }

        return `
            <div class="table-wrapper">
                <table>
                    <thead>
                        <tr>
                            ${headers.map(h =>
                                `<th>${esc(h)}</th>`
                            ).join("")}
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                ${row.map(cell =>
                                    `<td>${esc(cell)}</td>`
                                ).join("")}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        `;
    }

    function panel(title, content) {

        return `
            <article class="panel mt-20">
                <h2>${esc(title)}</h2>
                ${content}
            </article>
        `;
    }

    function progressBar(value) {

        const width = Math.min(
            100,
            Math.max(0, Number(value) || 0)
        );

        return `
            <div class="progress-track">
                <div class="progress-fill"
                     style="width:${width}%">
                </div>
            </div>
        `;
    }

    function renderDistribution(report) {

        return report.distribution.map(item => {

            const p = percent(
                item.minutes,
                report.actualMinutes
            );

            return `
                <div class="subject-progress-item mt-10">
                    <div class="ds-report-line">
                        <strong>${esc(item.name)}</strong>
                        <span>
                            ${hours(item.minutes)} · ${pct(p)}
                        </span>
                    </div>
                    ${progressBar(p)}
                </div>
            `;

        }).join("");
    }

    /* ======================================================
       11. RENDERIZAÇÃO PRINCIPAL
       ====================================================== */

    function renderReport(report) {

        const target = $("report-result");

        if (!target) return;

        const r = report;

        target.innerHTML = `

            <div id="ds-print-report">

                <article class="panel ds-report-header">

                    <h2>DELTA STUDY</h2>

                    <h3>Relatório de desempenho</h3>

                    <p>
                        ${formatDate(r.period.start)}
                        até
                        ${formatDate(r.period.end)}
                    </p>

                    <small>
                        Dados realizados considerados até
                        ${formatDate(r.period.cutoff)}
                    </small>

                </article>

                <div class="stats-grid mt-20">

                    ${statCard(
                        "Horas estudadas",
                        hours(r.actualMinutes),
                        "Tempo efetivamente registrado"
                    )}

                    ${statCard(
                        "Horas planejadas",
                        hours(r.plannedMinutes),
                        "Planejamento existente no período"
                    )}

                    ${statCard(
                        "Cumprimento da meta",
                        pct(r.adherence),
                        "Meta planejada até a data atual"
                    )}

                    ${statCard(
                        "Dias estudados",
                        integer(r.studiedDays)
                    )}

                    ${statCard(
                        "Média diária",
                        hours(r.averageMinutes),
                        "Por dia com estudo registrado"
                    )}

                    ${statCard(
                        "Questões respondidas",
                        integer(r.questions.answered),
                        "Sem incluir simulados"
                    )}

                    ${statCard(
                        "Acertos",
                        integer(r.questions.correct)
                    )}

                    ${statCard(
                        "Erros",
                        integer(r.questions.wrong)
                    )}

                    ${statCard(
                        "Aproveitamento",
                        pct(r.questions.accuracy)
                    )}

                    ${statCard(
                        "Páginas distintas",
                        integer(r.contents.uniquePages),
                        "Sem repetir páginas do mesmo material"
                    )}

                    ${statCard(
                        "Tarefas concluídas",
                        integer(r.contents.completedTasks),
                        "Confirmação manual"
                    )}

                    ${statCard(
                        "Simulados realizados",
                        integer(r.simulations.length)
                    )}

                </div>

                ${panel(
                    "Distribuição das horas estudadas",
                    renderDistribution(r)
                )}

                ${panel(
                    "Desempenho por disciplina",
                    table(
                        [
                            "Disciplina",
                            "Planejado até hoje",
                            "Realizado",
                            "Questões",
                            "Acertos",
                            "Erros",
                            "Aproveitamento"
                        ],
                        r.subjects.map(s => [
                            s.name,
                            hours(s.planned),
                            hours(s.actual),
                            integer(s.answered),
                            integer(s.correct),
                            integer(s.wrong),
                            pct(s.accuracy)
                        ])
                    )
                )}

                ${panel(
                    "Evolução mensal",
                    table(
                        [
                            "Mês",
                            "Horas",
                            "Questões",
                            "Acertos",
                            "Erros",
                            "Aproveitamento",
                            "Simulados"
                        ],
                        r.monthly.map(m => [
                            m.month.split("-").reverse().join("/"),
                            hours(m.minutes),
                            integer(m.answered),
                            integer(m.correct),
                            integer(m.wrong),
                            pct(m.accuracy),
                            integer(m.simulations)
                        ])
                    )
                )}

                ${panel(
                    "Histórico dos simulados",
                    table(
                        [
                            "Data",
                            "Simulado",
                            "Acertos",
                            "Erros",
                            "Em branco",
                            "Total",
                            "Aproveitamento"
                        ],
                        r.simulations.map(s => [
                            formatDate(s.date),
                            s.name,
                            integer(s.correct),
                            integer(s.wrong),
                            integer(s.blank),
                            integer(s.total),
                            pct(s.accuracy)
                        ])
                    )
                )}

                ${panel(
                    "Conteúdos e páginas estudadas",
                    `
                    <p class="text-muted">
                        Leituras registradas:
                        ${integer(r.contents.pages)} páginas,
                        incluindo possíveis releituras.
                    </p>
                    ${table(
                        [
                            "Data da tarefa",
                            "Disciplina",
                            "Conteúdo",
                            "Páginas",
                            "Quantidade",
                            "Tarefa"
                        ],
                        r.contents.details.map(d => [
                            formatDate(d.date),
                            d.subject,
                            d.title,
                            d.startPage + " a " + d.endPage,
                            integer(d.pages),
                            d.completed
                                ? "Concluída"
                                : "Não concluída"
                        ])
                    )}
                    `
                )}

                ${panel(
                    "Lei seca — atividades concluídas",
                    table(
                        [
                            "Data",
                            "Disciplina",
                            "Legislação",
                            "Artigos",
                            "Tema"
                        ],
                        r.contents.articles.map(a => [
                            formatDate(a.date),
                            a.subject,
                            a.law,
                            a.articles,
                            a.topic
                        ])
                    )
                )}

                ${panel(
                    "Progresso acumulado dos conteúdos",
                    `
                    <p class="text-muted">
                        Posição atual do catálogo.
                        Não representa exclusivamente
                        as conclusões deste período.
                    </p>
                    ${table(
                        [
                            "Disciplina",
                            "Concluídos",
                            "Total",
                            "Progresso"
                        ],
                        r.subjects.map(s => [
                            s.name,
                            integer(s.completedContents),
                            integer(s.totalContents),
                            pct(percent(
                                s.completedContents,
                                s.totalContents
                            ))
                        ])
                    )}
                    `
                )}

                ${panel(
                    "Diagnóstico estratégico",
                    r.recommendations.map(message => `
                        <div class="mentor-recommendation mt-10">
                            ${esc(message)}
                        </div>
                    `).join("")
                )}

                ${panel(
                    "Histórico detalhado de estudos",
                    table(
                        [
                            "Data",
                            "Disciplina",
                            "Atividade",
                            "Descrição",
                            "Tempo"
                        ],
                        r.logs.map(l => [
                            formatDate(l.date),
                            subjectName(l.subjectId),
                            TYPES[l.type] || l.type || "Outra",
                            l.title || "",
                            hours(l.minutes)
                        ])
                    )
                )}

                <div class="ds-report-footer">

                    <p>A obsessão vence o talento.</p>

                    <small>
                        DELTA STUDY |
                        Relatório gerado em
                        ${formatDate(DS.today())}
                    </small>

                </div>

            </div>
        `;
    }

    /* ======================================================
       12. GERAÇÃO DO RELATÓRIO
       ====================================================== */

    function generateReport(notify = true) {

        try {

            currentReport = buildReport();

            renderReport(currentReport);

            if (notify) {
                DS.notify("Relatório gerado com sucesso.");
            }

            return currentReport;

        } catch (error) {

            DS.notify(error.message, "error");

            return null;
        }
    }

    /* ======================================================
       13. DADOS PARA EXPORTAÇÃO
       ====================================================== */

    function exportData(report) {

        const r = report;

        return {

            Resumo: [
                ["Indicador", "Valor"],
                ["Data inicial", r.period.start],
                ["Data final", r.period.end],
                ["Horas realizadas", r.actualMinutes / 60],
                ["Horas planejadas", r.plannedMinutes / 60],
                ["Horas planejadas até hoje",
                    r.elapsedPlannedMinutes / 60],
                ["Cumprimento (%)", r.adherence ?? ""],
                ["Dias estudados", r.studiedDays],
                ["Questões respondidas", r.questions.answered],
                ["Acertos", r.questions.correct],
                ["Erros", r.questions.wrong],
                ["Aproveitamento (%)",
                    r.questions.accuracy ?? ""],
                ["Páginas distintas", r.contents.uniquePages],
                ["Tarefas concluídas", r.contents.completedTasks],
                ["Simulados", r.simulations.length]
            ],

            Disciplinas: [
                [
                    "Disciplina",
                    "Minutos planejados",
                    "Minutos realizados",
                    "Questões",
                    "Acertos",
                    "Erros",
                    "Aproveitamento (%)"
                ],
                ...r.subjects.map(s => [
                    s.name,
                    s.planned,
                    s.actual,
                    s.answered,
                    s.correct,
                    s.wrong,
                    s.accuracy ?? ""
                ])
            ],

            Atividades: [
                ["Atividade", "Minutos", "Horas"],
                ...r.distribution.map(d => [
                    d.name,
                    d.minutes,
                    d.minutes / 60
                ])
            ],

            Evolucao: [
                [
                    "Mês",
                    "Minutos",
                    "Questões",
                    "Acertos",
                    "Erros",
                    "Aproveitamento (%)",
                    "Simulados"
                ],
                ...r.monthly.map(m => [
                    m.month,
                    m.minutes,
                    m.answered,
                    m.correct,
                    m.wrong,
                    m.accuracy ?? "",
                    m.simulations
                ])
            ],

            Simulados: [
                [
                    "Data",
                    "Nome",
                    "Acertos",
                    "Erros",
                    "Em branco",
                    "Total",
                    "Aproveitamento (%)",
                    "Minutos"
                ],
                ...r.simulations.map(s => [
                    s.date,
                    s.name,
                    s.correct,
                    s.wrong,
                    s.blank,
                    s.total,
                    s.accuracy ?? "",
                    s.minutes
                ])
            ],

            Conteudos: [
                [
                    "Data",
                    "Disciplina",
                    "Título",
                    "Página inicial",
                    "Página final",
                    "Quantidade",
                    "Tarefa concluída"
                ],
                ...r.contents.details.map(d => [
                    d.date,
                    d.subject,
                    d.title,
                    d.startPage,
                    d.endPage,
                    d.pages,
                    d.completed ? "Sim" : "Não"
                ])
            ],

            Lei_seca: [
                [
                    "Data",
                    "Disciplina",
                    "Legislação",
                    "Artigos",
                    "Tema"
                ],
                ...r.contents.articles.map(a => [
                    a.date,
                    a.subject,
                    a.law,
                    a.articles,
                    a.topic
                ])
            ],

            Historico: [
                [
                    "Data",
                    "Disciplina",
                    "Atividade",
                    "Descrição",
                    "Minutos"
                ],
                ...r.logs.map(l => [
                    l.date,
                    subjectName(l.subjectId),
                    TYPES[l.type] || l.type || "",
                    l.title || "",
                    num(l.minutes)
                ])
            ],

            Diagnostico: [
                ["Recomendação"],
                ...r.recommendations.map(m => [m])
            ]
        };
    }

    function filename(report, extension) {

        return "Delta-Study-" +
            report.period.start +
            "-a-" +
            report.period.end +
            "." + extension;
    }

    function download(content, name, type) {

        const blob = new Blob([content], { type });

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = name;

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    /* ======================================================
       14. EXPORTAÇÃO CSV
       ====================================================== */

    function csvCell(value) {

        if (typeof value === "number") {

            return String(value).replace(".", ",");
        }

        let text = String(value ?? "");

        // Proteção contra fórmulas em células de texto.
        if (/^[\s]*[=+\-@]/.test(text)) {
            text = "'" + text;
        }

        return '"' + text.replace(/"/g, '""') + '"';
    }

    function exportCSV() {

        const report = generateReport(false);

        if (!report) return;

        const sheets = exportData(report);

        const rows = [];

        for (const [name, data] of Object.entries(sheets)) {

            rows.push([name]);

            rows.push(...data);

            rows.push([]);
        }

        const csv = "\uFEFF" + rows.map(row =>
            row.map(csvCell).join(";")
        ).join("\r\n");

        download(
            csv,
            filename(report, "csv"),
            "text/csv;charset=utf-8;"
        );

        DS.notify("Arquivo CSV gerado.");
    }

    /* ======================================================
       15. EXPORTAÇÃO EXCEL
       ====================================================== */

    function exportExcel() {

        const report = generateReport(false);

        if (!report) return;

        if (!window.XLSX) {

            DS.notify(
                "Biblioteca Excel indisponível. " +
                "Verifique o index.html ou utilize CSV.",
                "error"
            );

            return;
        }

        try {

            const workbook = XLSX.utils.book_new();

            const sheets = exportData(report);

            for (const [name, rows] of Object.entries(sheets)) {

                const sheet = XLSX.utils.aoa_to_sheet(rows);

                const columnCount = Math.max(
                    ...rows.map(row => row.length)
                );

                sheet["!cols"] = Array.from(
                    { length: columnCount },
                    (_, i) => ({
                        wch: Math.min(
                            65,
                            Math.max(
                                14,
                                ...rows.map(row =>
                                    String(row[i] ?? "").length + 2
                                )
                            )
                        )
                    })
                );

                XLSX.utils.book_append_sheet(
                    workbook,
                    sheet,
                    name
                );
            }

            XLSX.writeFile(
                workbook,
                filename(report, "xlsx")
            );

            DS.notify("Planilha Excel gerada.");

        } catch (error) {

            DS.notify(
                "Erro ao exportar Excel: " + error.message,
                "error"
            );
        }
    }

    /* ======================================================
       16. EXPORTAÇÃO PDF
       ====================================================== */

    function exportPDF() {

        const report = generateReport(false);

        if (!report) return;

        document.body.classList.add("ds-print-mode");

        window.print();

        document.body.classList.remove("ds-print-mode");
    }

    /* ======================================================
       17. ESTILO COMPLEMENTAR
       ====================================================== */

    function injectStyles() {

        if ($("ds-report-styles")) return;

        const style = document.createElement("style");

        style.id = "ds-report-styles";

        style.textContent = `

            .ds-report-header {
                text-align: center;
                border-top: 3px solid #d8b66a;
            }

            .ds-report-header h2 {
                color: #d8b66a;
                letter-spacing: 3px;
            }

            .ds-report-line {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                flex-wrap: wrap;
                margin-bottom: 8px;
            }

            .ds-report-footer {
                padding: 30px 10px;
                text-align: center;
                color: #d8b66a;
            }

            #report-result .table-wrapper {
                overflow-x: auto;
            }

            #report-result table {
                width: 100%;
                border-collapse: collapse;
            }

            #report-result th,
            #report-result td {
                padding: 10px;
                text-align: left;
                border-bottom: 1px solid #344154;
            }

            #report-result th {
                color: #d8b66a;
            }

            @media print {

                @page {
                    size: A4;
                    margin: 12mm;
                }

                body.ds-print-mode {
                    background: white !important;
                    color: black !important;
                }

                body.ds-print-mode .sidebar,
                body.ds-print-mode .topbar,
                body.ds-print-mode .main-footer,
                body.ds-print-mode #report-form,
                body.ds-print-mode .report-actions,
                body.ds-print-mode #notification {
                    display: none !important;
                }

                body.ds-print-mode .app-container,
                body.ds-print-mode .main-content {
                    display: block !important;
                    width: 100% !important;
                    margin: 0 !important;
                    padding: 0 !important;
                }

                body.ds-print-mode .page {
                    display: none !important;
                }

                body.ds-print-mode #reports {
                    display: block !important;
                }

                body.ds-print-mode #ds-print-report,
                body.ds-print-mode #ds-print-report * {
                    color: black !important;
                    background-color: transparent !important;
                    box-shadow: none !important;
                }

                body.ds-print-mode #ds-print-report .panel {
                    border: 1px solid #cccccc !important;
                    margin: 10px 0 !important;
                    padding: 12px !important;
                }

                body.ds-print-mode .stats-grid {
                    display: grid !important;
                    grid-template-columns: repeat(3, 1fr);
                }

                body.ds-print-mode .stat-card,
                body.ds-print-mode tr {
                    break-inside: avoid;
                }

                body.ds-print-mode h2,
                body.ds-print-mode h3 {
                    break-after: avoid;
                }

                body.ds-print-mode table {
                    font-size: 9pt;
                }

                body.ds-print-mode thead {
                    display: table-header-group;
                }

                body.ds-print-mode .table-wrapper {
                    overflow: visible !important;
                }

                body.ds-print-mode th,
                body.ds-print-mode td {
                    white-space: normal !important;
                    overflow-wrap: anywhere;
                    border-color: #cccccc !important;
                }

                body.ds-print-mode .progress-track {
                    background: #eeeeee !important;
                }

                body.ds-print-mode .progress-fill {
                    background: #777777 !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ======================================================
       18. INICIALIZAÇÃO DO MÓDULO
       ====================================================== */

    function init() {

        if (initialized) return;

        DS = window.DeltaStudy;

        if (!DS || !$("report-form")) return;

        initialized = true;

        injectStyles();

        const form = $("report-form");

        form.dataset.moduleReady = "true";

        form.addEventListener("submit", event => {

            event.preventDefault();

            generateReport();
        });

        $("report-period")?.addEventListener(
            "change",
            () => {
                updateDateFields();
                generateReport(false);
            }
        );

        const actions = {
            "export-pdf": exportPDF,
            "export-excel": exportExcel,
            "export-csv": exportCSV
        };

        Object.entries(actions).forEach(([id, handler]) => {

            const button = $(id);

            if (!button) return;

            button.dataset.moduleReady = "true";

            button.addEventListener("click", event => {

                event.preventDefault();

                handler();
            });
        });

        document.addEventListener("delta:page", event => {

            if (event.detail?.page === "reports") {

                updateDateFields();

                generateReport(false);
            }
        });

        document.addEventListener("delta:updated", () => {

            if ($("reports")?.classList.contains("active")) {

                generateReport(false);
            }
        });

        window.addEventListener("afterprint", () => {

            document.body.classList.remove("ds-print-mode");
        });

        updateDateFields();

        console.log("Delta Study — Reports 1.0 carregado.");
    }

    window.DeltaReports = {

        init,
        buildReport,
        generateReport,
        exportCSV,
        exportExcel,
        exportPDF,

        getCurrentReport: () => currentReport
    };

    document.addEventListener("delta:ready", init);

    if (document.readyState === "complete") {

        init();
    }

})();
