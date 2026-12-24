/* =====================================================
   DELTA STUDY 1.0
   MOTOR DE PLANEJAMENTO INTELIGENTE
   Missão 17.9.24 — disciplinas com meta e reinício do ciclo
   planner.js
===================================================== */

"use strict";

const DeltaPlanner = (() => {

    const DS = window.DeltaStudy;

    const $ = id => document.getElementById(id);

    const HORIZON = 30;

    const WEIGHTS = {
        priority: 25,
        frequency: 25,
        performance: 20,
        pending: 15,
        workload: 15
    };

    const TASK_NAMES = {
        theory: "Doutrina — PDF",
        law: "Lei seca",
        jurisprudence: "Jurisprudência — Delta Juris",
        questions: "Questões",
        simulation: "Simulado",
        review: "Revisão"
    };

    function state() {
        return DS.getState();
    }

    function escape(value) {
        return DS.escapeHTML(value);
    }

    function daysBetween(first, second) {

        return Math.round(
            (
                Date.parse(second + "T12:00:00Z") -
                Date.parse(first + "T12:00:00Z")
            ) / 86400000
        );

    }

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    /* =================================================
       CONTEÚDOS E DISCIPLINAS
    ================================================= */

    // Uma lista de metas individuais já salva é a seleção do edital.
    // Instalações antigas sem essa configuração continuam usando disciplinas ativas.
    function planningSubjects() {
        const active = DS.activeSubjects?.() ?? (state().subjects || []).filter(subject=>subject.active!==false);
        const goals = state().settings?.mentorGoals?.subjectGoals;
        if (!goals || typeof goals !== "object" || Array.isArray(goals)) return active;
        return active.filter(subject => {
            const value = Object.hasOwn(goals, String(subject.id)) ? goals[String(subject.id)] : null;
            return (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
                Number.isFinite(Number(value)) && Number(value) >= 1 && Number(value) <= 100;
        });
    }

    function archivedTask(task) {
        return ["rescheduled","cancelled"].includes(task.status);
    }

    function completedTask(task) {
        return task.completed === true || task.status === "completed";
    }

    function isTaskEligible(day, task) {
        if (archivedTask(task)) return false;
        const id = taskSubjectId(day, task);
        // Simulados gerais não pertencem a uma matéria isolada.
        return id == null ? planningSubjects().length > 0 :
            planningSubjects().some(subject => String(subject.id) === String(id));
    }

    function visibleTasks(day) {
        return (day?.tasks || []).filter(task => !archivedTask(task) &&
            (completedTask(task) || isTaskEligible(day,task)));
    }

    // Projeção de leitura: nunca altera a tarefa original nem o histórico.
    function viewDay(day) {
        if (!day) return null;
        const tasks = visibleTasks(day);
        const subjectIds = [...new Set(tasks.map(task => taskSubjectId(day,task)).filter(id => id != null))];
        const subjectAllocations = subjectIds.map(id => ({
            subjectId:id,subjectName:DS.subjectName(id),
            minutes:tasks.filter(task=>String(taskSubjectId(day,task))===String(id))
                .reduce((sum,task)=>sum+Number(task.plannedMinutes||0),0)
        }));
        return {...day,tasks,subjectIds,subjectId:subjectIds[0]??null,subjectAllocations,
            subjectName:subjectIds.length ? subjectIds.map(id=>DS.subjectName(id)).join(" • ") :
                tasks.length && day.type==="simulation" ? "Simulado geral" : "Nenhuma disciplina programada",
            availableMinutes:tasks.reduce((sum,task)=>sum+Number(task.plannedMinutes||0),0)};
    }

    function getContents(subjectId) {

        return state().contents
            .filter(content =>
                content.subjectId === subjectId
            )
            .sort((a, b) =>
                Number(a.order || 0) -
                Number(b.order || 0)
            );

    }

    function getPendingContents(subjectId) {

        return getContents(subjectId).filter(
            content => content.completed !== true
        );

    }

    function contentRemainingPages(content) {

        const start = Number(content.startPage);
        const end = Number(content.endPage);

        if (
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start < 1 ||
            end < start
        ) return 0;

        const last = Number(
            content.lastPage ?? start - 1
        );

        return Math.max(
            0,
            end - Math.max(start - 1, last)
        );

    }

    function subjectAccuracy(subjectId) {

        const records = state().questions.filter(
            item => item.subjectId === subjectId
        );

        const correct = records.reduce(
            (sum, item) =>
                sum + Number(item.correct || 0),
            0
        );

        const wrong = records.reduce(
            (sum, item) =>
                sum + Number(item.wrong || 0),
            0
        );

        const total = correct + wrong;

        if (total < 20) return null;

        return correct / total;

    }

    /* =================================================
       HISTÓRICO E FREQUÊNCIA
    ================================================= */

    function taskSubjectId(day, task) {
        return task.type === "simulation" ? null : task.subjectId ?? day?.subjectId ?? null;
    }

    function daySubjectIds(day) {
        if (!day) return [];
        if (Array.isArray(day.subjectIds) && day.subjectIds.length) return day.subjectIds;
        return [...new Set((day.tasks || []).map(task => taskSubjectId(day, task))
            .filter(id => id != null).concat(day.subjectId == null ? [] : [day.subjectId]))];
    }

    function daySubjectLabel(day) {
        if (!day) return "";
        const ids = daySubjectIds(day);
        return ids.length ? ids.map(id => DS.subjectName(id)).join(" • ") : day.subjectName;
    }

    function lastStudyDate(subjectId, beforeDate, plan) {

        const actual = state().studyLogs
            .filter(log =>
                log.subjectId === subjectId &&
                log.date < beforeDate &&
                Number(log.minutes) > 0
            )
            .map(log => log.date);

        const planned = plan
            .filter(day =>
                (day.tasks || []).some(task => !archivedTask(task) && taskSubjectId(day,task) === subjectId) &&
                day.date < beforeDate &&
                day.type === "study"
            )
            .map(day => day.date);

        const dates = [...actual, ...planned].sort();

        return dates.length
            ? dates[dates.length - 1]
            : null;

    }

    function allocatedMinutes(subjectId, plan) {
        return plan.filter(day => day.type === "study")
            .reduce((sum, day) => {
                const tasks = day.tasks || [];
                if (!tasks.length && day.subjectId === subjectId) {
                    return sum + Number(day.availableMinutes || 0);
                }
                return sum + tasks.filter(task => !archivedTask(task) && taskSubjectId(day, task) === subjectId)
                    .reduce((total, task) => total + Number(task.plannedMinutes || 0), 0);
            }, 0);
    }

    function overdueTasks(subjectId, date, plan) {
        return plan.filter(day => day.date < date)
            .flatMap(day => (day.tasks || []).filter(task => taskSubjectId(day, task) === subjectId))
            .filter(task => task.completed !== true &&
                task.status !== "rescheduled" && task.status !== "cancelled");
    }

    /* =================================================
       PONTUAÇÃO DE PRIORIDADE
    ================================================= */

    function scoreSubject(subject, date, plan) {

        const priority = clamp(
            Number(subject.priority || 2),
            1,
            4
        ) / 4;

        const lastDate = lastStudyDate(
            subject.id,
            date,
            plan
        );

        const gap = lastDate
            ? Math.max(
                0,
                daysBetween(lastDate, date)
            )
            : 14;

        const frequency = Math.min(gap / 14, 1);

        const accuracy = subjectAccuracy(subject.id);

        const weakness = accuracy === null
            ? 0.5
            : 1 - accuracy;

        const pending = overdueTasks(
            subject.id,
            DS.today(),
            plan
        );

        const pendingScore = Math.min(
            pending.length / 8,
            1
        );

        const contents = getPendingContents(
            subject.id
        );

        const pages = contents.reduce(
            (sum, content) =>
                sum + contentRemainingPages(content),
            0
        );

        const workload = Math.min(
            pages / 300,
            1
        );

        let score =
            priority * WEIGHTS.priority +
            frequency * WEIGHTS.frequency +
            weakness * WEIGHTS.performance +
            pendingScore * WEIGHTS.pending +
            workload * WEIGHTS.workload;

        const allocated = allocatedMinutes(
            subject.id,
            plan
        );

        const totalAllocated = plan
            .filter(day => day.type === "study")
            .reduce(
                (sum, day) =>
                    sum + visibleTasks(day).reduce((n,task)=>n+Number(task.plannedMinutes||0),0),
                0
            );

        const active = planningSubjects();

        const targetWeight = item =>
            Number(item.targetMinutes) > 0
                ? Number(item.targetMinutes)
                : Number(item.priority || 2) * 60;

        const totalWeights = active.reduce(
            (sum, item) =>
                sum + targetWeight(item),
            0
        );

        const expectedShare =
            targetWeight(subject) /
            Math.max(1, totalWeights);

        if (totalAllocated > 0) {

            const actualShare =
                allocated / totalAllocated;

            score += clamp(
                (expectedShare - actualShare) * 100,
                -40,
                40
            );

        }

        if (lastDate === DS.addDays(date, -1)) {

            if (active.length > 1) {
                score -= 25;
            }

        }

        return {
            subject,
            score
        };

    }

    function rankSubjects(date, plan) {

        const ranked = planningSubjects()
            .map(subject =>
                scoreSubject(subject, date, plan)
            )
            .sort((a, b) =>
                b.score - a.score ||
                a.subject.name.localeCompare(
                    b.subject.name,
                    "pt-BR"
                )
            );

        return ranked.map(item => item.subject);
    }

    function chooseSubject(date, plan) {
        return rankSubjects(date, plan)[0] || null;
    }

    /* =================================================
       DISTRIBUIÇÃO DA CARGA HORÁRIA
    ================================================= */

    // Os valores ausentes mantêm o comportamento da versão anterior.
    // null = automático; zero = atividade desativada.
    function minuteValue(value, fallback, automatic = false, min = 0) {
        if (value == null || value === "") {
            return automatic ? null : fallback;
        }
        const number = Number(value);
        return Number.isInteger(number) && number >= min && number <= 1440
            ? number
            : fallback;
    }

    function getActivityTimes() {
        const settings = state().settings;
        const saved = settings.activityTimes || {};
        return {
            theory: minuteValue(saved.theory, null, true),
            law: minuteValue(saved.law, null, true),
            jurisprudence: minuteValue(saved.jurisprudence,
                minuteValue(settings.jurisprudenceMinutes, 60)),
            questions: minuteValue(saved.questions,
                minuteValue(settings.questionsMinutes, 60)),
            simulation: minuteValue(saved.simulation, null, true, 1)
        };
    }

    // Reduz os tempos proporcionalmente se a disponibilidade não comportar
    // todas as metas explícitas. O arredondamento conserva o total de minutos.
    function fitMinutes(requested, limit) {
        const total = Object.values(requested).reduce((sum, n) => sum + n, 0);
        if (total <= limit) return { ...requested };
        const parts = Object.entries(requested).map(([key, value]) => {
            const exact = value * limit / total;
            return { key, minutes: Math.floor(exact), fraction: exact % 1 };
        });
        let remaining = limit - parts.reduce((sum, part) => sum + part.minutes, 0);
        parts.sort((a, b) => b.fraction - a.fraction);
        for (const part of parts) {
            if (remaining <= 0) break;
            if (part.fraction > 0) {
                part.minutes++;
                remaining--;
            }
        }
        return Object.fromEntries(parts.map(part => [part.key, part.minutes]));
    }

    function hasLawArticles(value) {
        if (Array.isArray(value)) return value.some(hasLawArticles);
        if (value == null || typeof value === "object") return false;
        const text = String(value).trim();
        return Boolean(text && !/^(?:[-–—]+|n\/?a|nenhum(?:a)?|sem artigos)$/i.test(text));
    }

    function hasLawRows(rows) {
        return Array.isArray(rows) && rows.some(row =>
            hasLawArticles(typeof row === "object" && row !== null ? row.articles : row));
    }

    // Lei seca disponível apenas com referências realmente cadastradas,
    // respeitando a desativação expressa da disciplina. Jurisprudência pode
    // ser configurada por disciplina; os padrões são editáveis.
    function subjectActivities(subject) {
        if (!subject) return {law:true,jurisprudence:true};
        const same = id => String(id ?? "") === String(subject.id);
        const law = subject.hasLegislation !== false && (
            subject.id == null ||
            (state().legislation || []).some(item => same(item.subjectId) && hasLawArticles(item.articles)) ||
            (state().contents || []).some(item => same(item.subjectId) && hasLawArticles(item.articles))
        );
        const name = String(subject.name || "").normalize("NFD")
            .replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
        const defaultWithoutJuris = [
            "portugues", "lingua portuguesa", "medicina legal", "criminologia",
            "informatica", "nocoes de informatica", "raciocinio logico",
            "raciocinio logico matematico", "matematica", "ingles", "lingua inglesa"
        ].includes(name);
        const jurisprudence = typeof subject.hasJurisprudence === "boolean"
            ? subject.hasJurisprudence : !defaultWithoutJuris;
        return {law,jurisprudence};
    }

    function redirectUnavailable(distribution, subject) {
        const available = subjectActivities(subject);
        const result = {...distribution};
        for (const key of ["law", "jurisprudence"]) {
            if (!available[key]) {
                result.theory += result[key];
                result[key] = 0;
            }
        }
        return result;
    }

    function distributeMinutes(availableMinutes, subject = null) {
        const settings = state().settings;
        const limit = clamp(Math.round(Number(availableMinutes) || 0), 0, 1440);
        const times = getActivityTimes();
        // Dimensionar antes da transferência, para conservar inclusive
        // minutos de uma meta explícita de lei seca sem material cadastrado.
        const requested = {
            theory: times.theory ?? 0,
            law: times.law ?? 0,
            jurisprudence: times.jurisprudence,
            questions: times.questions
        };

        const result = fitMinutes(requested, limit);
        const remaining = limit - Object.values(result).reduce((sum, n) => sum + n, 0);
        const autoTheory = times.theory === null;
        const autoLaw = times.law === null;

        if (autoTheory && autoLaw) {
            const rawPercentage = Number(settings.theoryPercentage ?? 67);
            const percentage = Number.isFinite(rawPercentage) ? clamp(rawPercentage, 0, 100) : 67;
            result.theory = Math.round(remaining * percentage / 100);
            result.law = remaining - result.theory;
        } else if (autoTheory) {
            result.theory = remaining;
        } else if (autoLaw) {
            result.law = remaining;
        }

        return redirectUnavailable(result, subject);
    }

    /* =================================================
       SELEÇÃO DE PÁGINAS DOS PDFs
    ================================================= */

    function plannedLastPage(contentId, plan) {

        const pages = plan
            .filter(day => day.date >= DS.today())
            .flatMap(day => day.tasks || [])
            .filter(task =>
                task.type === "theory" && !completedTask(task) &&
                task.status !== "rescheduled" &&
                task.status !== "cancelled"
            )
            .flatMap(task => task.contents || [])
            .filter(content =>
                content.contentId === contentId
            )
            .map(content => Number(content.endPage))
            .filter(Number.isFinite);

        return pages.length
            ? Math.max(...pages)
            : null;

    }

    function selectTheory(subjectId, minutes, plan) {

        const readingSpeed = Math.max(
            1,
            Number(state().settings.readingSpeed || 10)
        );

        let capacity = Math.floor(
            minutes * readingSpeed / 60
        );

        const selected = [];

        const pending = getPendingContents(subjectId);

        for (const content of pending) {

            if (capacity <= 0) break;

            const start = Number(content.startPage);
            const end = Number(content.endPage);

            if (
                !Number.isFinite(start) ||
                !Number.isFinite(end) ||
                start < 1 ||
                end < start
            ) continue;

            const actualLast = Number(
                content.lastPage ?? start - 1
            );

            const plannedLast = plannedLastPage(
                content.id,
                plan
            );

            const nextPage = Math.max(
                start,
                actualLast + 1,
                plannedLast === null
                    ? start
                    : plannedLast + 1
            );

            if (nextPage > end) continue;

            const count = Math.min(
                capacity,
                end - nextPage + 1
            );

            selected.push({

                contentId: content.id,

                materialId: content.materialId || null,

                title: content.title || "Conteúdo",

                subtitle: content.subtitle || "",

                startPage: nextPage,

                endPage: nextPage + count - 1,

                articles: content.articles || [],

                lawName: content.lawName || ""

            });

            capacity -= count;

        }

        return selected;

    }

    /* =================================================
       SELEÇÃO DE ARTIGOS DE LEI SECA
    ================================================= */

    function selectLegislation(subjectId, contents) {
        const rows = Array.isArray(contents) ? contents : [];
        const ids = new Set(rows.map(content =>
            String(content.contentId ?? content.id ?? "")).filter(Boolean));
        const linked = rows.flatMap(content => {
            const articles = Array.isArray(content.articles)
                ? content.articles : [content.articles];
            return articles.filter(Boolean).map(article => ({
                law: content.lawName || "",
                articles: String(article),
                title: content.title,
                contentIds: [content.contentId ?? content.id].filter(Boolean),
                associationIds: []
            }));
        });

        const s = state();
        const api = window.DeltaLegislation;
        const registered = typeof api?.getAssociationsForContents === "function"
            ? api.getAssociationsForContents(subjectId, rows, s)
            : (s.legislation || []).filter(item =>
                String(item.subjectId) === String(subjectId) &&
                ids.has(String(item.contentId ?? ""))
            );

        const unique = new Map();
        const readings = [...linked, ...registered.map(item => ({
            law: item.law || "",
            lawKey: item.lawKey || "",
            url: item.url || "",
            articles: Array.isArray(item.articles)
                ? item.articles.join(", ") : String(item.articles || ""),
            title: item.topic || "",
            contentIds: [item.resolvedContentId ?? item.contentId].filter(Boolean),
            associationIds: [item.id].filter(Boolean)
        }))];

        readings.forEach(item => {
            if (!item.articles.trim()) return;
            const key = JSON.stringify([item.law.trim(), item.articles.trim()]);
            const previous = unique.get(key);
            if (!previous) {
                unique.set(key, item);
                return;
            }
            unique.set(key, {
                ...previous,
                lawKey: previous.lawKey || item.lawKey || "",
                url: previous.url || item.url || "",
                contentIds: [...new Set([
                    ...previous.contentIds, ...item.contentIds
                ])],
                associationIds: [...new Set([
                    ...previous.associationIds, ...item.associationIds
                ])]
            });
        });

        return [...unique.values()];
    }

    const lawText = value => String(value ?? "").normalize("NFD")
        .replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
    const lawTopic = value => lawText(value).replace(/^(\d+)\.\s*/,"$1.");
    const readingKey = row => JSON.stringify([lawText(row.law),lawText(row.sourceArticles ?? row.articles)]);
    const lawTaskActive = task => !["cancelled","rescheduled"].includes(task.status);
    const lawSubjectId = (day,task) => task.subjectId ??
        (Array.isArray(day.subjectIds) && day.subjectIds.length > 1 ? null : day.subjectId);

    // Os assuntos da doutrina não são substituídos pelos temas de avanço.
    function lawTaskContexts(day, task) {
        const subjectId = lawSubjectId(day,task);
        const topics = (task.topics || []).filter(Boolean);
        const keys = new Set(topics.map(lawTopic));
        const contexts = (day.tasks || []).filter(other =>
            other.type === "theory" && lawTaskActive(other) && String(lawSubjectId(day,other)) === String(subjectId))
            .flatMap(other => other.contents || [])
            .filter(content => !keys.size || keys.has(lawTopic(content.title)));
        topics.forEach(title => {
            if (!contexts.some(content => lawTopic(content.title) === lawTopic(title))) contexts.push({title});
        });
        // Planos legados sem assuntos: recuperar apenas a referência existente.
        if (!contexts.length && task.lawAllocationVersion !== 2) {
            (task.articles || []).forEach(row => {
                (row.contentIds || []).forEach(id => contexts.push({contentId:id,title:row.title}));
                if (row.title && !row.contentIds?.length) contexts.push({title:row.title});
            });
        }
        return contexts;
    }

    function buildLawPlan(subjectId, currentRows, minutes, plan, date) {
        const api = window.DeltaLegislation;
        if (typeof api?.getArticleProgress !== "function") return {articles:currentRows};
        const s = state();
        const subject = String(subjectId);
        const associations = new Map((s.legislation || [])
            .filter(item => String(item.subjectId) === subject)
            .map(item => [String(item.id),item]));
        const catalogContents = (s.contents || []).filter(item=>String(item.subjectId)===subject)
            .sort((a,b)=>Number(a.order || 0)-Number(b.order || 0));
        const catalog = api.getAssociationsForContents(subjectId,catalogContents,s);
        const candidates = new Map();
        const purposes = new Map();
        const inline = new Map();
        const reserved = new Map();
        const reservedManual = new Set();
        const reservedInline = new Set();
        const reviewed = new Map();
        const reviewedManual = new Set();
        const addId = (id,purpose) => {
            const key = String(id);
            const item = associations.get(key);
            if (item && item.completed !== true && !candidates.has(key)) {
                candidates.set(key,item);
                purposes.set(key,purpose);
            }
        };
        const addRows = (rows, purpose, includeInline = false) => rows.forEach(row => {
            if (row.lawPurpose === "review") return;
            if (row.associationIds?.length) row.associationIds.forEach(id=>addId(id,purpose));
            else if (includeInline && row.articles) inline.set(readingKey(row),row);
        });
        // 1. Conteúdo do dia; 2. fila de estudos anteriores; 3. catálogo da disciplina.
        addRows(currentRows,"current",true);
        const today = DS.today();
        const referenced = [...plan].sort((a,b)=>a.date.localeCompare(b.date));
        for (const day of referenced) {
            for (const task of day.tasks || []) {
                if (task.type !== "law" || !lawTaskActive(task) ||
                    String(lawSubjectId(day,task)) !== subject) continue;
                if (day.date < date) {
                    (task.lawCandidates || []).forEach(id=>addId(id,"carryover"));
                    addRows(task.articles || [],"carryover");
                    api.getAssociationsForContents(subjectId,lawTaskContexts(day,task),s)
                        .forEach(item => addId(item.id,"carryover"));
                }
                if (task.lawPlanVersion !== 1) continue;
                const activeReservation = day.date >= today && task.completed !== true &&
                    task.lawStudyRecorded !== true && Number(task.actualMinutes || 0) <= 0 &&
                    task.status !== "partial" && task.status !== "in-progress";
                // Revisões não reabrem o catálogo. Não repetir a mesma passagem
                // no horizonte, incluindo revisões recentes efetivamente concluídas.
                const recentReview = day.date <= today && task.completed === true &&
                    daysBetween(day.date,today) < HORIZON;
                for (const row of task.articles || []) {
                    if (row.lawPurpose === "review") {
                        if (activeReservation || recentReview) {
                            const key = readingKey(row);
                            if (row.manual) reviewedManual.add(key);
                            else if (Number.isInteger(row.rangeStart) && Number.isInteger(row.rangeEnd)) {
                                if (!reviewed.has(key)) reviewed.set(key,[]);
                                reviewed.get(key).push({start:row.rangeStart,end:row.rangeEnd});
                            }
                        }
                        continue;
                    }
                    if (!activeReservation) continue;
                    if (!row.associationIds?.length) {
                        reservedInline.add(readingKey(row));
                        continue;
                    }
                    row.associationIds.forEach(id => {
                        const item = associations.get(String(id));
                        if (!item || readingKey(item) !== readingKey(row)) return;
                        const key = String(id);
                        if (api.getSegmentProgress(item,row.rangeStart,row.rangeEnd)) {
                            if (!reserved.has(key)) reserved.set(key,[]);
                            reserved.get(key).push({start:row.rangeStart,end:row.rangeEnd});
                        } else if (row.manual === true) reservedManual.add(key);
                    });
                }
            }
        }
        // Conteúdos efetivamente iniciados ou concluídos, inclusive fora do plano.
        api.getAssociationsForContents(subjectId,catalogContents.filter(content=>
            content.completed === true || (Number(content.startPage)>0 &&
                Number(content.lastPage)>=Number(content.startPage))),s)
            .forEach(item=>addId(item.id,"carryover"));
        associations.forEach(item => {
            const progress = api.getArticleProgress(item);
            if (progress && progress.read > 0 && progress.remaining > 0) addId(item.id,"carryover");
        });
        const lawCandidates = [...candidates.values()].map(item => item.id);
        catalog.forEach(item=>addId(item.id,"advance"));
        const rate = api.getReadingRate(s);
        let capacity = Math.max(0,Math.floor(Number(minutes)*rate/60));
        const articles = [];
        const pending = new Map();
        for (const [id,item] of candidates) {
            const progress = api.getArticleProgress(item);
            if (!progress) {
                if (!reservedManual.has(id)) pending.set(id,null);
            } else {
                const gaps = api.subtractRanges(progress,[...progress.ranges,...(reserved.get(id)||[])]);
                if (gaps.length) pending.set(id,gaps);
            }
        }
        const makeRow = (item, ids, extra) => ({
            law:item.law,lawKey:item.lawKey || "",url:item.url || "",
            articles:item.articles,sourceArticles:item.articles,title:item.topic,
            associationIds:ids.map(id=>associations.get(id).id),
            contentIds:[...new Set(ids.map(id=>associations.get(id).contentId).filter(Boolean))],
            ...extra
        });
        // Uma referência manual explícita do conteúdo do dia tem precedência
        // quando não existe um vínculo pendente desse conteúdo.
        const unknown = [...inline.values()].find(row=>!reservedInline.has(readingKey(row)));
        if (unknown && ![...pending.keys()].some(id=>purposes.get(id)==="current")) {
            articles.push({...unknown,sourceArticles:unknown.articles,manual:true,lawPurpose:"current"});
        }
        // Vínculos de uma mesma referência são agrupados; uma passagem é
        // contabilizada uma vez, com registro individual para cada vínculo.
        for (const [id,gaps] of pending) {
            if (articles.some(row=>row.manual) || !pending.has(id)) continue;
            const item = associations.get(id);
            const lawPurpose=purposes.get(id);
            if (gaps === null) {
                if (articles.length) break;
                const group = [...pending].filter(([key,other]) =>
                    other === null && readingKey(associations.get(key)) === readingKey(item)).map(([key])=>key);
                articles.push(makeRow(item,group,{manual:true,lawPurpose}));
                break;
            }
            if (capacity <= 0) break;
            for (const gap of gaps) {
                if (capacity <= 0) break;
                const end = Math.min(gap.end,gap.start+capacity-1);
                const group = [...pending].filter(([key,other]) => other &&
                    readingKey(associations.get(key)) === readingKey(item) &&
                    other.some(part=>part.start<=gap.start && part.end>=end)).map(([key])=>key);
                articles.push(makeRow(item,group,{
                    articles:api.formatArticleRange(gap.start,end),
                    rangeStart:gap.start,rangeEnd:end,lawPurpose
                }));
                capacity -= end-gap.start+1;
                group.forEach(key => {
                    const rest = pending.get(key).flatMap(part => {
                        if (part.end<gap.start || part.start>end) return [part];
                        return [...(part.start<gap.start ? [{start:part.start,end:gap.start-1}] : []),
                            ...(part.end>end ? [{start:end+1,end:part.end}] : [])];
                    });
                    if (rest.length) pending.set(key,rest); else pending.delete(key);
                });
            }
        }
        // 4. Revisão só quando todas as associações conhecidas da disciplina
        // estão realmente concluídas (não basta terem sido agendadas).
        const allCompleted = associations.size>0 && [...associations.values()].every(item=>item.completed===true);
        if (!articles.length && allCompleted && !unknown) {
            for (const item of catalog) {
                const key = readingKey(item);
                const progress = api.getArticleProgress(item);
                if (!progress) {
                    if (reviewedManual.has(key)) continue;
                    if (articles.length) break;
                    articles.push({...makeRow(item,[String(item.id)],{manual:true,lawPurpose:"review"})});
                    reviewedManual.add(key);
                    break;
                }
                if (capacity<=0) break;
                for (const gap of api.subtractRanges(progress,reviewed.get(key)||[])) {
                    if (capacity<=0) break;
                    const end=Math.min(gap.end,gap.start+capacity-1);
                    articles.push(makeRow(item,[String(item.id)],{
                        articles:api.formatArticleRange(gap.start,end),
                        rangeStart:gap.start,rangeEnd:end,lawPurpose:"review"
                    }));
                    capacity-=end-gap.start+1;
                    if (!reviewed.has(key)) reviewed.set(key,[]);
                    reviewed.get(key).push({start:gap.start,end});
                }
            }
        }
        const reason = articles.length ?
            (articles.every(row=>row.lawPurpose==="review") ? "Revisar legislação já concluída da disciplina." :
                articles.some(row=>row.lawPurpose==="advance" || row.lawPurpose==="carryover")
                    ? "Lei seca complementar: avançar nas leituras pendentes da disciplina." :
                articles.some(row=>row.manual) ? "Leitura manual: a extensão não pode ser estimada com segurança." :
                "Ler os trechos de lei seca distribuídos conforme o tempo disponível.") :
            capacity <= 0 && (pending.size || allCompleted) ? "Tempo insuficiente para um artigo pela velocidade configurada." :
            allCompleted ? "Legislação concluída; revisões já distribuídas ou realizadas recentemente." :
            candidates.size ? "Leituras pendentes já distribuídas nas sessões programadas." :
            "Sem legislação pendente cadastrada para esta disciplina.";
        return {articles,lawCandidates,lawPlanVersion:1,lawAllocationVersion:2,lawReadingRate:rate,description:reason};
    }

    // Atualiza exclusivamente as tarefas de lei seca ainda não iniciadas.
    // Não altera a seleção de disciplinas, datas, horas, IDs ou outras tarefas.
    function redistributeLawFuture(options = {}) {
        const s = state();
        const prior = s.planning;
        const today = DS.today();
        const ordered = [...prior].sort((a,b)=>a.date.localeCompare(b.date));
        const preserve = day => day.date < today || hasActivity(day);
        const plan = ordered.filter(preserve);
        let changed = 0;
        for (const day of ordered.filter(day => !preserve(day))) {
            const copy = {...day,tasks:(day.tasks || []).map(task => {
                if (task.type !== "law" || !isTaskEligible(day,task) || !lawSubjectId(day,task)) return task;
                const subjectId = lawSubjectId(day,task);
                const current = selectLegislation(subjectId,lawTaskContexts(day,task));
                (task.articles || []).forEach(row => {
                    if (!row.associationIds?.length && row.articles && row.law && row.lawPurpose !== "review") {
                        current.push({...row,articles:row.sourceArticles || row.articles});
                    }
                });
                changed++;
                return {...task,...buildLawPlan(subjectId,current,task.plannedMinutes,plan,day.date)};
            })};
            plan.push(copy);
        }
        if (!changed) {
            if (!options.silent) DS.notify("Não há tarefas de lei seca futuras sem registros para redistribuir.");
            return Boolean(options.silent);
        }
        const previousSettings = s.settings;
        s.settings = {...s.settings,lawLastRedistributedDate:today};
        s.planning = plan.sort((a,b)=>a.date.localeCompare(b.date));
        if (!DS.commit(options.silent ? undefined :
            changed+" blocos de lei seca redistribuídos; demais tarefas preservadas.")) {
            s.planning = prior;
            s.settings = previousSettings;
            return false;
        }
        return true;
    }

    /* =================================================
       CRIAÇÃO DAS TAREFAS
    ================================================= */

    function createTask(type, minutes, options = {}) {

        return {

            id: DS.uid(),

            type,

            title: TASK_NAMES[type] || type,

            plannedMinutes: minutes,

            actualMinutes: 0,

            completed: false,

            status: "pending",

            completedAt: null,

            contents: [],

            articles: [],

            topics: [],

            notes: "",

            ...options

        };

    }

    function createStudyDay(date, subject, minutes, plan, override = null) {

        const distribution = {...(override || distributeMinutes(minutes, subject))};
        const existingDay = plan.find(day=>day.date===date);
        for (const type of ["questions","jurisprudence"]) {
            if ((existingDay?.tasks||[]).some(task=>task.type===type && completedTask(task) &&
                String(taskSubjectId(existingDay,task))===String(subject.id))) {
                distribution.theory += distribution[type] || 0;
                distribution[type] = 0;
            }
        }
        const scheduledMinutes = Object.values(distribution)
            .reduce((sum, value) => sum + value, 0);
        if (!scheduledMinutes) return createRestDay(date, 0, minutes);

        let contents = selectTheory(
            subject.id,
            distribution.theory,
            plan
        );

        let topicContents = contents.length || distribution.theory > 0
            ? contents
            : getPendingContents(subject.id).slice(0, 1);

        const lawPlan = distribution.law > 0
            ? buildLawPlan(subject.id,selectLegislation(subject.id,topicContents),distribution.law,plan,date)
            : {articles:[]};
        const articles = lawPlan.articles;

        // Mesmo disciplinas jurídicas podem ficar com um bloco sem artigos
        // efetivamente distribuídos. Usar o tempo para avançar no mesmo PDF.
        const lawToPDF = distribution.law > 0 && !hasLawRows(articles);
        if (lawToPDF) {
            distribution.theory += distribution.law;
            distribution.law = 0;
            contents = selectTheory(subject.id,distribution.theory,plan);
            topicContents = contents;
        }
        const topics = [...new Set(
            topicContents.map(content => content.title).filter(Boolean)
        )];

        const tasks = [];

        if (distribution.theory > 0) {

            tasks.push(createTask(

                "theory",

                distribution.theory,

                {

                    subjectId: subject.id,

                    contents,

                    topics,

                    description: contents.length
                        ? (lawToPDF ? "Estudar os conteúdos programados e continuar no PDF pelo tempo sem artigos de lei seca."
                            : "Estudar os conteúdos programados.")
                        : "Conteúdo a definir no catálogo de PDFs."

                }

            ));

        }

        if (distribution.law > 0) {

            tasks.push(createTask(

                "law",

                distribution.law,

                {

                    subjectId: subject.id,

                    ...lawPlan,

                    topics,

                    description: lawPlan.description || (articles.length
                        ? "Ler os artigos vinculados."
                        : "Artigos a definir no catálogo de legislação.")

                }

            ));

        }

        if (distribution.jurisprudence > 0) tasks.push(createTask(

            "jurisprudence",

            distribution.jurisprudence,

            {

                subjectId: subject.id,

                topics,

                source: "delta-juris",

                description:
                    "Estudar jurisprudências da disciplina do dia."

            }

        ));

        if (distribution.questions > 0) tasks.push(createTask(

            "questions",

            distribution.questions,

            {

                subjectId: subject.id,

                topics,

                source: "delta-juris",

                integrationStatus: "pending",

                description:
                    "Resolver e corrigir questões relacionadas ao conteúdo."

            }

        ));

        return {

            id: DS.uid(),

            date,

            type: "study",

            subjectId: subject.id,

            subjectName: subject.name,

            availableMinutes: scheduledMinutes,
            capacityMinutes: minutes,

            tasks,

            createdAt: new Date().toISOString()

        };

    }

    /* =================================================
       DISTRIBUIÇÃO ENTRE DISCIPLINAS NO MESMO DIA
    ================================================= */

    function configuredSubjectsPerDay() {
        const value = Number(state().settings.subjectsPerDay);
        return Number.isInteger(value) && value >= 1 && value <= 100 ? value : 1;
    }

    function createMultiStudyDay(date, minutes, plan) {
        const ranked = rankSubjects(date, plan);
        const count = Math.min(configuredSubjectsPerDay(), ranked.length, Math.max(0, Math.floor(minutes)));
        if (!count) return createRestDay(date, 0, minutes);
        if (count === 1) return createStudyDay(date, ranked[0], minutes, plan);

        // Somente disciplinas para as quais há pelo menos uma atividade viável.
        const subjects = ranked.filter(subject => Object.values(distributeMinutes(minutes, subject))
            .some(value => value > 0)).slice(0, count);
        if (!subjects.length) return createRestDay(date, 0, minutes);

        const budget = distributeMinutes(minutes);
        const allocations = subjects.map(subject => ({
            subject, total: 0, blocks: {theory: 0, law: 0, jurisprudence: 0, questions: 0}
        }));

        // Distribuir as metas diárias uma vez. A parcela de cada disciplina
        // que não tem lei seca/jurisprudência é convertida em doutrina.
        for (const type of ["law", "theory", "jurisprudence", "questions"]) {
            const eligible = [...allocations];
            if (!eligible.length) continue;
            const base = Math.floor(budget[type] / eligible.length);
            let extra = budget[type] % eligible.length;
            eligible.forEach(item => { item.blocks[type] = base; item.total += base; });
            eligible.sort((a, b) => a.total - b.total);
            for (const item of eligible) {
                if (extra <= 0) break;
                item.blocks[type]++;
                item.total++;
                extra--;
            }
        }

        const blocks = allocations.filter(item => item.total > 0)
            .map(item => createStudyDay(date, item.subject, item.total, plan,
                redirectUnavailable(item.blocks, item.subject)));
        if (!blocks.length) return createRestDay(date, 0, minutes);
        if (blocks.length === 1) return {...blocks[0], capacityMinutes: minutes};

        const tasks = blocks.flatMap(block => block.tasks.map(task => ({
            ...task,
            subjectName: block.subjectName,
            title: block.subjectName + " — " + task.title
        })));
        // O campo antigo identifica somente uma disciplina de referência.
        // As tarefas e subjectIds identificam todas as disciplinas reais.
        // Priorizar uma disciplina jurídica para compatibilidade com
        // versões antigas do adaptador de legislação.
        const primary = blocks.find(block => subjectActivities(subjects.find(s => s.id === block.subjectId)).law)
            || blocks[0];
        return {
            id: DS.uid(), date, type: "study",
            subjectId: primary.subjectId,
            subjectIds: blocks.map(block => block.subjectId),
            subjectName: blocks.map(block => block.subjectName).join(" • "),
            subjectAllocations: blocks.map(block => ({
                subjectId: block.subjectId, subjectName: block.subjectName, minutes: block.availableMinutes
            })),
            availableMinutes: tasks.reduce((sum, task) => sum + Number(task.plannedMinutes || 0), 0),
            capacityMinutes: minutes,
            tasks,
            createdAt: new Date().toISOString()
        };
    }

    /* =================================================
       SIMULADOS
    ================================================= */

    function isSimulationDate(date) {

        return DS.simulationSchedule().some(
            item => item.date === date
        );

    }

    function createSimulationDay(date, minutes) {

        const planned = Math.min(minutes, getActivityTimes().simulation ?? minutes);

        return {

            id: DS.uid(),

            date,

            type: "simulation",

            subjectId: null,

            subjectName: "Simulado geral",

            availableMinutes: planned,
            capacityMinutes: minutes,

            tasks: [

                createTask(

                    "simulation",

                    planned,

                    {

                        description:
                            "Realizar e corrigir o simulado de desempenho.",

                        source: "delta-juris",

                        integrationStatus: "pending"

                    }

                )

            ]

        };

    }

    function createRestDay(date, minutes = 0, capacity = minutes) {

        return {

            id: DS.uid(),

            date,

            type: "rest",

            subjectId: null,

            subjectName: "Descanso",

            availableMinutes: 0,
            capacityMinutes: capacity,

            tasks: []

        };

    }

    /* =================================================
       PROTEÇÃO DO HISTÓRICO
    ================================================= */

    function hasActivity(day) {

        return (day.tasks || []).some(task =>

            task.completed === true ||

            Number(task.actualMinutes || 0) > 0 ||

            task.status === "partial" ||

            task.status === "in-progress" ||

            Boolean(task.notes) ||
            Boolean(task.completedAt) ||
            task.lawStudyRecorded === true

        ) || (state().studyLogs || []).some(log =>

            log.date === day.date

        ) || (state().questions || []).some(log => log.date === day.date)
          || (state().simulations || []).some(log => log.date === day.date);

    }

    function protectedDays() {

        const currentDate = DS.today();

        return state().planning.filter(day =>

            day.date < currentDate ||

            hasActivity(day)

        );

    }

    /* =================================================
       ADAPTAR ATIVIDADES SEM FONTE CADASTRADA
    ================================================= */

    function redistributeUnavailableActivities(options = {}) {
        const s = state();
        const initial = s.planning;
        if (!Array.isArray(initial) || !initial.length) return false;
        const today = DS.today();
        const eligibleDay = day => day.type === "study" && day.date >= today;
        const pending = (day,task) => isTaskEligible(day,task) && (!task.status || task.status === "pending") &&
            !task.completed && !task.readingProgress?.length &&
            !task.completedAt && !task.notes && !task.lawStudyRecorded &&
            Number(task.actualMinutes || 0) === 0 &&
            !(s.studyLogs || []).some(log =>
                (log.taskId != null && String(log.taskId) === String(task.id)) ||
                (log.taskId == null && log.date === day.date &&
                    (!log.type || log.type === task.type) &&
                    (log.subjectId == null ||
                        String(log.subjectId) === String(taskSubjectId(day,task)))));
        const resolve = (day,task) => {
            if (task.subjectId == null && daySubjectIds(day).length !== 1) return null;
            const id = taskSubjectId(day,task);
            return (s.subjects || []).find(subject => id != null && String(subject.id) === String(id));
        };
        const availabilityBySubject = new Map();
        const decisions = new Map();
        const shouldConvert = (day,task) => {
            if (decisions.has(task)) return decisions.get(task);
            let convert = false;
            if (["law","jurisprudence"].includes(task.type) && pending(day,task)) {
                const subject = resolve(day,task);
                if (subject) {
                    const key = String(subject.id);
                    if (!availabilityBySubject.has(key)) {
                        availabilityBySubject.set(key,subjectActivities(subject));
                    }
                    const available = availabilityBySubject.get(key);
                    if (task.type === "jurisprudence") {
                        convert = !available.jurisprudence;
                    } else if (!hasLawRows(task.articles)) {
                        // Nunca retirar artigos reais, inclusive referências manuais
                        // ou leituras suplementares resolvidas na Missão do Dia.
                        const readingAPI = window.DeltaDailyStudy?.getLawReadings;
                        const supplemental = task.lawPlanVersion !== 1 &&
                            typeof readingAPI === "function" &&
                            hasLawRows(readingAPI(day,task));
                        const emptyAllocation = Number(task.lawPlanVersion) === 1 ||
                            Number(task.lawAllocationVersion) === 2 ||
                            /sem legisla[cç][aã]o pendente cadastrada|artigos a definir no cat[aá]logo/i
                                .test(String(task.description || ""));
                        // No plano dimensionado, artigos vazios são uma indicação
                        // concreta de que a sessão ficou sem leitura, mesmo que
                        // existam referências cadastradas em outros assuntos.
                        convert = !supplemental && (!available.law || emptyAllocation);
                    }
                }
            }
            decisions.set(task,convert);
            return convert;
        };
        const affected = new Set();
        for (const day of initial.filter(eligibleDay)) {
            for (const task of day.tasks || []) {
                if (shouldConvert(day,task)) affected.add(String(resolve(day,task).id));
            }
        }
        if (!affected.size) {
            if (!options.silent) DS.notify("Não há blocos pendentes sem fonte para adaptar.");
            return false;
        }

        // Tirar apenas as reservas de páginas ainda não iniciadas das
        // disciplinas afetadas. Os blocos serão preenchidos em ordem de
        // data, sem repetir páginas já previstas em blocos protegidos.
        const plan = [...initial].sort((a,b)=>a.date.localeCompare(b.date)).map(day => {
            if (!eligibleDay(day)) return day;
            return {...day,tasks:(day.tasks || []).map(task => {
                const subject = resolve(day,task);
                if (!subject || !affected.has(String(subject.id)) || !pending(day,task)) return task;
                const convert = shouldConvert(day,task);
                // No dia em andamento, conservar também os PDFs já
                // programados. Só substituir os blocos vazios sem registro.
                return convert || (task.type === "theory" && !hasActivity(day))
                    ? {...task,contents:[],__rebuildPDF:true,__convertPDF:convert}
                    : task;
            })};
        });
        let converted = 0;
        for (const day of plan) {
            for (let index=0; index<(day.tasks || []).length; index++) {
                const task = day.tasks[index];
                if (!task.__rebuildPDF) continue;
                const subject = resolve(day,task);
                const contents = selectTheory(subject.id,Number(task.plannedMinutes || 0),plan);
                const {__rebuildPDF, __convertPDF, ...original} = task;
                const topics = [...new Set(contents.map(content=>content.title).filter(Boolean))];
                if (__convertPDF) {
                    converted++;
                    // Manter o ID, a duração, a data, a disciplina e os
                    // campos de registro. Não reutilizar metadados da fonte.
                    const replacement = {...original,type:"theory",title:"Doutrina — PDF (continuação)",
                        subjectId:subject.id,contents,topics,articles:[],
                        redirectedFrom:original.type,
                        description:contents.length
                            ? "Continuação do PDF no tempo de " +
                                (original.type === "law" ? "Lei Seca sem artigos programados." : "jurisprudência indisponível para a disciplina.")
                            : "Não há novas páginas pendentes no catálogo para este bloco."};
                    for (const key of ["source","integrationStatus","lawCandidates","lawPlanVersion",
                        "lawAllocationVersion","lawReadingRate","lawStudyRecorded"]) delete replacement[key];
                    day.tasks[index] = replacement;
                } else {
                    day.tasks[index] = {...original,contents,topics,description:contents.length
                        ? "Estudar os conteúdos programados."
                        : "Não há novas páginas pendentes no catálogo para este bloco."};
                }
            }
        }
        s.planning = plan;
        if (!DS.commit(options.silent ? undefined :
            converted + " bloco(s) adaptados para PDF. Histórico e carga horária preservados.")) {
            s.planning = initial;
            return false;
        }
        return true;
    }

    /* =================================================
       GERAR PLANEJAMENTO
    ================================================= */

    function generatePlan(days = HORIZON, options = {}) {

        if (options.restart) return restartPlan(days);

        if (!planningSubjects().length) {

            DS.notify(
                "Cadastre e ative pelo menos uma disciplina com meta individual.",
                "error"
            );

            return false;

        }

        const start = [

            DS.today(),

            state().settings.startDate

        ].sort().pop();

        const preserved = protectedDays();

        const plan = [...preserved];

        const usedDates = new Set(
            preserved.map(day => day.date)
        );

        const scheduledSimulations =
            DS.simulationSchedule()
                .filter(item => item.date >= start);

        let simulationQueue = [];

        for (let index = 0; index < days; index++) {

            const date = DS.addDays(start, index);

            const minutes = DS.getAvailableMinutes(
                date
            );

            const due = scheduledSimulations.filter(
                item => item.date === date
            );

            simulationQueue.push(...due);

            if (usedDates.has(date)) {

                const existing = preserved.find(
                    day => day.date === date
                );

                if (
                    existing?.type === "simulation" &&
                    simulationQueue.length
                ) {
                    simulationQueue.shift();
                }

                continue;

            }

            if (!Number.isFinite(minutes) || minutes <= 0) {

                plan.push(
                    createRestDay(date, minutes)
                );

                continue;

            }

            if (simulationQueue.length) {

                const scheduled =
                    simulationQueue.shift();

                const simulation = createSimulationDay(
                    date,
                    minutes
                );

                simulation.originalDate =
                    scheduled.date;

                plan.push(simulation);

                continue;

            }

            plan.push(createMultiStudyDay(date, minutes, plan));

        }

        const previousPlan = state().planning;
        const previousSettings = state().settings;
        if (plan.some(day => (day.tasks || []).some(task => task.lawPlanVersion === 1))) {
            state().settings = {...previousSettings,lawLastRedistributedDate:DS.today()};
        }
        state().planning = plan.sort(
            (a, b) => a.date.localeCompare(b.date)
        );

        const saved = DS.commit(
            `Planejamento de ${days} dias gerado.`
        );
        if (!saved) {
            state().planning = previousPlan;
            state().settings = previousSettings;
        }
        return saved;

    }

    /* =================================================
       REPROGRAMAR PENDÊNCIAS
    ================================================= */

    function restartPlan(days = HORIZON) {
        const s = state();
        const today = DS.today();
        const oldPlan = s.planning;
        const oldSettings = s.settings;
        const stamp = new Date().toISOString();
        const historic = new Map();
        const logIds = new Set((s.studyLogs || []).filter(log=>log.taskId != null).map(log=>String(log.taskId)));
        const preservedTask = task => completedTask(task) || Number(task.actualMinutes||0)>0 ||
            Boolean(task.notes || task.completedAt || task.lawStudyRecorded || task.readingProgress?.length) ||
            logIds.has(String(task.id));
        for (const day of oldPlan || []) {
            // O passado continua consultável. No futuro, conservar somente
            // registros reais; reservas vazias serão substituídas.
            const tasks = (day.tasks || []).filter(task =>
                day.date < today || preservedTask(task)).map(task => {
                const original=day.date>=today && task.subjectId == null && task.type!=="simulation"
                    ? {...task,subjectId:taskSubjectId(day,task)} : task;
                if (completedTask(task) || archivedTask(task)) return original;
                return {...original,status:"rescheduled",rescheduledAt:stamp,rescheduledOn:today};
            });
            if (day.date < today || tasks.length) historic.set(day.date,{...day,tasks});
        }
        const plan = [...historic.values()];
        const simulationDates = planningSubjects().length ? (DS.simulationSchedule() || [])
            .filter(item=>item.date>=today) : [];
        const simulationQueue = [];
        for (let i=0;i<days;i++) {
            const date = DS.addDays(today,i);
            const old = historic.get(date);
            const saved = old?.tasks || [];
            const capacity = Math.max(0,Number(DS.getAvailableMinutes(date))||0);
            // Tempo realmente registrado no dia, incluindo atividades acumuladas
            // estudadas nesse dia (sem contar duas vezes os próprios logs).
            const logs = (s.studyLogs || []).filter(log=>log.date===date);
            const logged = logs.reduce((sum,log)=>sum+Math.max(0,Number(log.minutes)||0),0);
            const unlogged = saved.filter(task=>!logIds.has(String(task.id)))
                .reduce((sum,task)=>sum+Math.max(0,Number(task.actualMinutes)||0),0);
            const finishedReserve = saved.filter(completedTask).reduce((sum,task)=>sum+
                Math.max(0,Number(task.plannedMinutes||0)-Number(task.actualMinutes||0)),0);
            const used = Math.min(capacity,logged+unlogged+finishedReserve);
            const remaining = Math.max(0,capacity-used);
            simulationQueue.push(...simulationDates.filter(item=>item.date===date));
            const completedSimulation = saved.some(task=>task.type==="simulation" && completedTask(task));
            if (completedSimulation && simulationQueue.length) simulationQueue.shift();
            let next;
            if (!remaining || !planningSubjects().length) {
                next = createRestDay(date,0,capacity);
            } else if (simulationQueue.length) {
                const due=simulationQueue.shift();
                next=createSimulationDay(date,remaining);
                next.originalDate=due.date;
            } else {
                next=createMultiStudyDay(date,remaining,plan);

            }
            const merged = [...saved,...next.tasks];
            const activeTasks = merged.filter(task=>!archivedTask(task));
            const ids = [...new Set(activeTasks.filter(task=>task.type!=="simulation").map(task=>task.subjectId).filter(id=>id!=null))];
            const day = {...next,id:old?.id||next.id,capacityMinutes:capacity,tasks:merged,
                subjectId:ids[0]??null,subjectIds:ids,
                subjectName: ids.length ? ids.map(id=>DS.subjectName(id)).join(" • ") : next.subjectName,
                subjectAllocations:ids.map(id=>({subjectId:id,subjectName:DS.subjectName(id),
                    minutes:activeTasks.filter(task=>String(task.subjectId)===String(id))
                        .reduce((sum,task)=>sum+Number(task.plannedMinutes||0),0)})),
                type:activeTasks.some(task=>task.type==="simulation") && !ids.length ? "simulation" :
                    ids.length ? "study" : next.type,
                availableMinutes:activeTasks.reduce((sum,task)=>sum+Number(task.plannedMinutes||0),0)};
            const existing=plan.findIndex(item=>item.date===date);
            if(existing>=0) plan[existing]=day; else plan.push(day);
        }
        s.planning=plan.sort((a,b)=>a.date.localeCompare(b.date));
        s.settings={...oldSettings,planningCycleStart:today,lawLastRedistributedDate:today};
        if (!DS.commit("Novo ciclo iniciado. Histórico e progresso preservados.")) {
            s.planning=oldPlan; s.settings=oldSettings; return false;
        }
        return true;
    }

    function reschedulePending() {
        if (!confirm("Iniciar novo ciclo de estudos a partir de hoje? " +
            "As tarefas antigas não concluídas deixarão de ser pendências e o conteúdo restante será redistribuído. " +
            "Registros, páginas já estudadas e atividades finalizadas serão preservados.")) return false;
        return generatePlan(HORIZON,{restart:true});
    }

    /* =================================================
       RENDERIZAÇÃO DAS TAREFAS
    ================================================= */

    function renderTaskDetails(task) {

        let html = "";

        if (task.contents?.length) {

            html += `

                <ul>

                    ${task.contents.map(content => `

                        <li>

                            <strong>
                                ${escape(content.title)}
                            </strong>

                            ${
                                content.subtitle
                                    ? " — " +
                                      escape(content.subtitle)
                                    : ""
                            }

                            <br>

                            Páginas:
                            ${content.startPage}
                            a ${content.endPage}

                        </li>

                    `).join("")}

                </ul>

            `;

        }

        if (task.articles?.length) {

            html += `

                <ul>

                    ${task.articles.map(item => `

                        <li>

                            ${escape(item.law)}

                            — ${escape(item.articles)}
                            ${item.lawPurpose ? `<small> — ${escape({
                                current:"Conteúdo do dia",carryover:"Pendência anterior",
                                advance:"Avanço na disciplina",review:"Revisão"
                            }[item.lawPurpose] || "")}${item.title ? " · "+escape(item.title) : ""}</small>` : ""}
                        </li>

                    `).join("")}

                </ul>

            `;

        }

        if (
            !task.contents?.length &&
            !task.articles?.length &&
            task.topics?.length
        ) {

            html += `

                <p>

                    Assuntos:

                    ${task.topics.map(escape).join("; ")}

                </p>

            `;

        }

        return html;

    }

    /* =================================================
       PLANEJAMENTO VISUAL
    ================================================= */

    let visibleDays = 7;

    function renderPlanning() {

        const container = $("weekly-planning");

        if (!container) return;

        const plan = state().planning.filter(
            day => day.date >= DS.today()
        ).map(viewDay);

        if (!plan.length) {

            container.innerHTML = `

                <div class="empty-state">

                    Gere seu planejamento inteligente.

                </div>

            `;

            return;

        }

        const shown = plan.slice(0, visibleDays);

        container.innerHTML = `

            <div class="section-header">

                <h3>Planejamento de estudos</h3>

                <span class="badge gold">

                    ${plan.length} dias programados

                </span>

            </div>

            <div class="card-actions">

                <button
                    class="secondary-button"
                    data-plan-view="7">

                    Próximos 7 dias

                </button>

                <button
                    class="secondary-button"
                    data-plan-view="15">

                    Próximos 15 dias

                </button>

                <button
                    class="secondary-button"
                    data-plan-view="30">

                    Próximos 30 dias

                </button>

                <button type="button" class="secondary-button" data-plan-adapt-pdf>
                    Adaptar blocos sem Lei Seca/Jurisprudência
                </button>

            </div>

            ${shown.map(day => `

                <article class="planning-day ${
                    day.type === "rest"
                        ? "rest-day"
                        : day.type === "simulation"
                            ? "simulation-day"
                            : ""
                }">

                    <div class="day-header">

                        <span class="day-date">

                            ${DS.formatDate(day.date)}

                        </span>

                        <span class="day-hours">

                            ${DS.formatMinutes(
                                day.availableMinutes
                            )}

                        </span>

                    </div>

                    <h3>

                        ${escape(
                            daySubjectLabel(day)
                        )}

                    </h3>

                    ${Number(day.capacityMinutes) > Number(day.availableMinutes)
                        ? `<p class="muted">Tempo disponível não programado: ${DS.formatMinutes(day.capacityMinutes - day.availableMinutes)}.</p>`
                        : ""}

                    ${day.tasks.map(task => `

                        <div class="content-card mb-10">

                            <div class="section-header">

                                <strong>
                                    ${escape(task.title)}
                                </strong>

                                <span class="task-duration">

                                    ${DS.formatMinutes(
                                        task.plannedMinutes
                                    )}

                                </span>

                            </div>

                            <p>
                                ${escape(task.description)}
                            </p>

                            ${renderTaskDetails(task)}

                            <span class="badge ${
                                task.completed
                                    ? "success"
                                    : "warning"
                            }">

                                ${
                                    task.completed
                                        ? "Finalizada"
                                        : "Pendente"
                                }

                            </span>

                        </div>

                    `).join("")}

                </article>

            `).join("")}

        `;

    }

    /* =================================================
       MISSÃO DO DIA — VISUALIZAÇÃO INICIAL
    ================================================= */

    function getDay(date = DS.today()) {

        return state().planning.find(
            day => day.date === date
        ) || null;

    }

    function renderDailyPreview() {

        /*
           O módulo study.js assumirá esta renderização
           quando for instalado.
        */

        if (window.DeltaDailyStudy) return;

        const day = viewDay(getDay());

        if (!day) {

            DS.setText(
                "daily-subject",
                "Nenhuma disciplina programada"
            );

            DS.setHTML(

                "daily-tasks",

                `<p>Gere seu planejamento para começar.</p>`

            );

            return;

        }

        DS.setText(

            "daily-subject",

            daySubjectLabel(day)

        );

        const tasks = day.tasks || [];

        const completed = tasks.filter(
            task => task.completed
        ).length;

        const progress = DS.percentage(
            completed,
            tasks.length
        );

        DS.setText(
            "daily-progress-text",
            DS.formatPercentage(progress)
        );

        if ($("daily-progress-bar")) {

            $("daily-progress-bar").style.width =
                progress + "%";

        }

        DS.setHTML(

            "daily-tasks",

            tasks.length

                ? tasks.map(task => `

                    <article class="task-card task-${
                        escape(task.type)
                    }">

                        <div class="task-header">

                            <h3>
                                ${escape(task.title)}
                            </h3>

                            <span class="task-duration">

                                ${DS.formatMinutes(
                                    task.plannedMinutes
                                )}

                            </span>

                        </div>

                        <p>
                            ${escape(task.description)}
                        </p>

                        ${renderTaskDetails(task)}

                        <label class="task-checkbox">

                            <input
                                type="checkbox"
                                ${task.completed ? "checked" : ""}
                                disabled>

                            <span>

                                Marcar tarefa como finalizada

                            </span>

                        </label>

                        <small>

                            Controle manual disponível
                            no próximo módulo.

                        </small>

                    </article>

                `).join("")

                : `<p>Dia reservado para descanso.</p>`

        );

    }

    /* =================================================
       DISPONIBILIDADE POR DATA ESPECÍFICA
    ================================================= */

    function renderOverrides() {

        const form = $("settings-form");

        if (!form) return;

        if (!$("date-overrides-panel")) {

            const panel = document.createElement(
                "div"
            );

            panel.id = "date-overrides-panel";

            panel.className = "content-card";

            panel.innerHTML = `

                <h3>Disponibilidade por data</h3>

                <p>

                    Ajuste dias específicos conforme
                    sua escala de serviço.

                </p>

                <label for="override-date">

                    Data

                </label>

                <input
                    id="override-date"
                    type="date"
                    value="${DS.today()}">

                <label for="override-hours">

                    Horas disponíveis

                </label>

                <input
                    id="override-hours"
                    type="number"
                    min="0"
                    max="24"
                    step="any"
                    value="4">

                <div class="card-actions">

                    <button
                        id="save-override"
                        type="button"
                        class="primary-button">

                        Salvar disponibilidade

                    </button>

                </div>

                <div id="overrides-list"></div>

            `;

            form.insertAdjacentElement(
                "afterend",
                panel
            );

            $("save-override").addEventListener(

                "click",

                () => {

                    const date = $("override-date").value;

                    const raw = $("override-hours").value;

                    const hours = Number(raw);

                    if (

                        !date ||

                        date < DS.today() ||

                        raw === "" ||

                        !Number.isFinite(hours) ||

                        hours < 0 ||

                        hours > 24

                    ) {

                        DS.notify(

                            "Informe uma data válida e uma disponibilidade entre 0 e 24 horas.",

                            "error"

                        );

                        return;

                    }

                    state().settings.dateOverrides ||= {};

                    state().settings.dateOverrides[date] =
                        hours;

                    DS.commit(
                        "Disponibilidade específica salva. Gere novamente o planejamento."
                    );

                }

            );

            $("overrides-list").addEventListener(

                "click",

                event => {

                    const button = event.target.closest(
                        "[data-remove-override]"
                    );

                    if (!button) return;

                    delete state().settings.dateOverrides[
                        button.dataset.removeOverride
                    ];

                    DS.commit(
                        "Disponibilidade específica removida."
                    );

                }

            );

        }

        const entries = Object.entries(
            state().settings.dateOverrides || {}
        ).sort(([a], [b]) => a.localeCompare(b));

        DS.setHTML(

            "overrides-list",

            entries.map(([date, hours]) => `

                <div class="content-card mt-10">

                    <div class="section-header">

                        <span>

                            ${DS.formatDate(date)}

                            — ${escape(hours)}h

                        </span>

                        <button
                            type="button"
                            class="danger-button"
                            data-remove-override="${escape(date)}">

                            Remover

                        </button>

                    </div>

                </div>

            `).join("")

        );

    }

    /* =================================================
       METAS POR DISCIPLINA
    ================================================= */

    function renderSubjectTargets() {

        const cards = document.querySelectorAll(
            "#subjects-list .subject-card"
        );

        cards.forEach(card => {

            if (card.querySelector("[data-target-id]")) {
                return;
            }

            const edit = card.querySelector(
                '[data-subject-action="edit"]'
            );

            if (!edit) return;

            const subject = state().subjects.find(
                item => item.id === edit.dataset.id
            );

            if (!subject) return;

            const element = document.createElement(
                "div"
            );

            element.className = "card-actions";

            element.innerHTML = `

                <p>

                    Meta semanal:

                    ${
                        subject.targetMinutes > 0

                            ? DS.formatMinutes(
                                subject.targetMinutes
                            )

                            : "Distribuição automática"

                    }

                </p>

                <button
                    class="secondary-button"
                    data-target-id="${escape(subject.id)}">

                    Definir meta de horas

                </button>

                <label>
                    Jurisprudência nesta disciplina
                    <select data-subject-juris="${escape(subject.id)}">
                        <option value="auto" ${typeof subject.hasJurisprudence !== "boolean" ? "selected" : ""}>Automática (${subjectActivities(subject).jurisprudence ? "sim" : "não"})</option>
                        <option value="yes" ${subject.hasJurisprudence === true ? "selected" : ""}>Sim</option>
                        <option value="no" ${subject.hasJurisprudence === false ? "selected" : ""}>Não — continuar no PDF</option>
                    </select>
                </label>

            `;

            card.appendChild(element);

        });

    }

    function initSubjectTargets() {
        $("subjects-list")?.addEventListener("change",event => {
            const control = event.target.closest("[data-subject-juris]");
            if (!control || !["auto","yes","no"].includes(control.value)) return;
            const subject = state().subjects.find(item => String(item.id) === control.dataset.subjectJuris);
            if (!subject) return;
            const previous = subject.hasJurisprudence;
            if (control.value === "auto") delete subject.hasJurisprudence;
            else subject.hasJurisprudence = control.value === "yes";
            if (!DS.commit("Disponibilidade de jurisprudência atualizada. Blocos pendentes serão adaptados automaticamente.")) {
                if (previous === undefined) delete subject.hasJurisprudence;
                else subject.hasJurisprudence = previous;
                control.value = previous === true ? "yes" : previous === false ? "no" : "auto";
            }
        });

        $("subjects-list")?.addEventListener(

            "click",

            event => {

                const button = event.target.closest(
                    "[data-target-id]"
                );

                if (!button) return;

                const subject = state().subjects.find(
                    item =>
                        item.id === button.dataset.targetId
                );

                if (!subject) return;

                const result = prompt(

                    "Meta semanal em horas. " +
                    "Digite 0 para distribuição automática.",

                    Number(subject.targetMinutes || 0) / 60

                );

                if (result === null) return;

                const hours = Number(result);

                if (

                    result.trim() === "" ||

                    !Number.isFinite(hours) ||

                    hours < 0 ||

                    hours > 168

                ) {

                    DS.notify("Meta inválida.", "error");

                    return;

                }

                subject.targetMinutes = hours > 0

                    ? Math.round(hours * 60)

                    : null;

                DS.commit(
                    "Meta da disciplina atualizada."
                );

            }

        );

    }

    /* =================================================
       INICIALIZAÇÃO
    ================================================= */

    // A rotina também corrige planos gravados anteriormente ou restaurados
    // da nuvem. Executar após os eventos síncronos (catálogo e demais módulos
    // já carregados), evitando reentrar em DS.commit/refreshAll.
    let autoAdaptQueued = false;
    let autoAdaptRunning = false;

    function queueUnavailableAdaptation() {
        if (autoAdaptQueued || autoAdaptRunning) return;
        autoAdaptQueued = true;
        Promise.resolve().then(() => {
            autoAdaptQueued = false;
            autoAdaptRunning = true;
            try {
                redistributeUnavailableActivities({silent:true});
            } catch (error) {
                console.error("Não foi possível adaptar automaticamente os blocos:",error);
            } finally {
                autoAdaptRunning = false;
            }
        });
    }

    function refresh() {

        renderPlanning();

        renderDailyPreview();

        renderOverrides();

        renderSubjectTargets();

    }

    function init() {

        const description = document.querySelector("#planning > article > p");
        if (description && /Planejamento automático de uma disciplina/i.test(description.textContent)) {
            description.textContent = "Planejamento automático conforme sua disponibilidade e a quantidade de disciplinas configurada.";
        }

        const generate = $("generate-plan");

        const reschedule = $("reschedule-plan");

        if (generate) {

            generate.dataset.moduleReady = "true";

            generate.addEventListener(

                "click",

                () => {

                    if (

                        state().planning.length &&

                        !confirm(
                            "Recalcular os próximos 30 dias?"
                        )

                    ) return;

                    generatePlan(HORIZON);

                }

            );

        }

        if (reschedule) {

            reschedule.dataset.moduleReady = "true";
            reschedule.textContent = "Reprogramar a partir de hoje";

            reschedule.addEventListener(
                "click",
                reschedulePending
            );

        }

        $("weekly-planning")?.addEventListener(

            "click",

            event => {

                const adapt = event.target.closest("[data-plan-adapt-pdf]");
                if (adapt) {
                    if (confirm("Adaptar os blocos sem Lei Seca ou jurisprudência para PDF? " +
                        "Datas, disciplinas, duração e tarefas com registros serão preservados. " +
                        "As páginas de blocos de PDF ainda não iniciados em dias sem registros serão recalculadas.")) {
                        redistributeUnavailableActivities();
                    }
                    return;
                }
                const button = event.target.closest(
                    "[data-plan-view]"
                );

                if (!button) return;

                visibleDays = Number(
                    button.dataset.planView
                );

                renderPlanning();

            }

        );

        initSubjectTargets();

        document.addEventListener(
            "delta:updated",
            () => {
                refresh();
                queueUnavailableAdaptation();
            }
        );

        document.addEventListener(

            "delta:page",

            event => {

                if (
                    [
                        "planning",
                        "daily",
                        "settings",
                        "subjects"
                    ].includes(event.detail.page)
                ) {

                    refresh();
                    if (["planning","daily"].includes(event.detail.page)) {
                        queueUnavailableAdaptation();
                    }

                }

            }

        );

        refresh();
        queueUnavailableAdaptation();

        console.log(
            "DELTA STUDY — Planejamento inteligente carregado."
        );

    }

    return {

        version: "1.7.0",
        planningSubjects, isTaskEligible, visibleTasks, viewDay, archivedTask,
        daySubjectIds,
        daySubjectLabel,
        taskSubjectId,
        configuredSubjectsPerDay,
        getActivityTimes,

        init,

        generatePlan,

        reschedulePending,

        chooseSubject,

        scoreSubject,

        distributeMinutes,

        selectTheory,

        selectLegislation,
        buildLawPlan,
        redistributeLawFuture,
        redistributeUnavailableActivities,
        subjectActivities,

        getDay,

        renderPlanning,

        renderDailyPreview,

        refresh,

        WEIGHTS

    };

})();

window.DeltaPlanner = DeltaPlanner;

document.addEventListener(

    "delta:ready",

    () => DeltaPlanner.init()

);

/* =====================================================
   FIM DO PLANNER.JS
===================================================== */
