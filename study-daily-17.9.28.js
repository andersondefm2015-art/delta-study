
/* =====================================================
   DELTA STUDY 1.1
   CONTROLE DIÁRIO DE ESTUDOS
   CORREÇÃO DA CONCLUSÃO MANUAL
   Missão 17.9.28.1 — jurisprudência por assunto e histórico recolhível
===================================================== */

"use strict";

const DeltaDailyStudy = (() => {

    const DS = window.DeltaStudy;
    const DP = window.DeltaPlanner;

    const $ = id => document.getElementById(id);
    const esc = value => DS.escapeHTML(value ?? "");

    let selectedDate = null;
    let initialized = false;
    let lastRenderedToday = null;

    function state() {
        return DS.getState();
    }

    function currentDate() {
        return selectedDate || DS.today();
    }

    const archived = task => ["rescheduled","cancelled"].includes(task.status);
    const eligible = (day,task) => !archived(task) && (DP.isTaskEligible?.(day,task) ?? true);
    const visible = day => DP.viewDay?.(day) ?? day;

    function getDay() {
        return DP.getDay(currentDate());
    }

    // Pendências são referências às tarefas originais: nunca copiar ou
    // mover tarefas no planejamento só por causa da mudança de data.
    function pendingEntries(date = DS.today()) {
        if (date !== DS.today()) return [];
        const seen = new Set((DP.getDay(date)?.tasks || []).map(task => String(task.id)));
        const result = [];
        const previousDays = (state().planning || []).filter(day => day.date < date)
            .slice().sort((a,b) => String(a.date).localeCompare(String(b.date)));
        for (const day of previousDays) {
            for (const task of day.tasks || []) {
                if (task.id == null || task.completed === true ||
                    ["completed","cancelled","rescheduled"].includes(task.status) || !eligible(day,task)) continue;
                const key = String(task.id);
                if (seen.has(key)) continue;
                seen.add(key);
                result.push({day,task});
            }
        }
        return result;
    }

    function getTaskContext(id) {
        const day = getDay();
        const task = day?.tasks?.find(task => String(task.id) === String(id));
        if (task && !archived(task) && (task.completed || eligible(day,task))) return {day,task};
        return pendingEntries(currentDate()).find(entry => String(entry.task.id) === String(id)) || null;
    }

    function getTask(id) {
        return getTaskContext(id)?.task;
    }

    function recordDateFor(day) {
        return currentDate() === DS.today() && day.date < currentDate()
            ? currentDate() : day.date;
    }

    function taskSubjectId(day, task) {
        return task?.type === "simulation" ? null : task?.subjectId ?? day?.subjectId ?? null;
    }

    // Rótulo de exibição: usa o vínculo cadastrado, sem modificar o planejamento.
    // Nos dias antigos com várias disciplinas, não atribui a tarefa à primeira.
    function taskSubjectLabel(day, task) {
        const hasId = id => id != null && String(id).trim() !== "";
        const labelFor = id => state().subjects.find(
            subject => String(subject.id) === String(id)
        )?.name;
        const snapshot = String(task?.subjectName ?? "").trim();

        if (hasId(task?.subjectId)) {
            return labelFor(task.subjectId) || snapshot || "Não identificada";
        }

        if (snapshot) return snapshot;
        if (day?.type === "simulation" && task?.type === "simulation") {
            return "Simulado geral";
        }

        const ids = new Set([
            day?.subjectId,
            ...(Array.isArray(day?.subjectIds) ? day.subjectIds : []),
            ...(Array.isArray(day?.subjectAllocations)
                ? day.subjectAllocations.map(item => item?.subjectId) : []),
            ...(Array.isArray(day?.tasks) ? day.tasks.map(item => item?.subjectId) : [])
        ].filter(hasId).map(String));

        if (ids.size === 1) {
            const id = [...ids][0];
            return labelFor(id) || (
                String(day?.subjectId) === id && day?.subjectName
                    ? day.subjectName : "Não identificada"
            );
        }
        return "Não identificada";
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

    function syncTaskLog(day, task, recordDate = day.date) {
        if (!task || task.id == null) return;
        const logs = state().studyLogs;
        const matches = logs.filter(log => String(log.taskId ?? "") === String(task.id));
        if (matches.length && task.actualMinutes == null) return;

        const minutes = Math.max(0, Number(task.actualMinutes || 0) - externalMinutes(day, task));
        if (!Number.isFinite(minutes)) return;

        // Um registro por tarefa e data efetiva. A conclusão tardia não
        // desloca os minutos anteriormente registrados na data original.
        const byDate = new Map();
        for (const log of matches) {
            const date = log.date || day.date;
            if (!byDate.has(date)) byDate.set(date, {
                previous:log, minutes:Math.max(0, Number(log.minutes || 0) || 0)
            });
        }
        let difference = minutes - [...byDate.values()].reduce((sum,row) => sum+row.minutes,0);
        if (difference > 0) {
            const row = byDate.get(recordDate) || {previous:null,minutes:0};
            row.minutes += difference;
            byDate.set(recordDate,row);
        } else if (difference < 0) {
            // Correção explícita: reduzir primeiro a data editada, depois as
            // mais recentes. Nunca produzir minutos negativos ou duplicados.
            const dates = [recordDate,...[...byDate.keys()].filter(date=>date!==recordDate).sort().reverse()];
            for (const date of dates) {
                const row = byDate.get(date);
                if (!row || difference >= 0) continue;
                const amount = Math.min(row.minutes,-difference);
                row.minutes -= amount;
                difference += amount;
            }
        }
        const kept = new Set();
        const nextByDate = new Map();
        for (const [date,row] of byDate) {
            if (row.minutes <= 0) continue;
            nextByDate.set(date,{
                ...row.previous,
                id:row.previous?.id || DS.uid(),
                taskId:task.id,
                date,
                subjectId:taskSubjectId(day,task),
                type:task.type,
                title:task.title,
                minutes:row.minutes,
                source:"daily-study"
            });
        }
        const result = logs.flatMap(log => {
            if (String(log.taskId ?? "") !== String(task.id)) return [log];
            const date = log.date || day.date;
            if (kept.has(date) || !nextByDate.has(date)) return [];
            kept.add(date);
            return [nextByDate.get(date)];
        });
        for (const [date,log] of nextByDate) if (!kept.has(date)) result.push(log);
        if (JSON.stringify(result) !== JSON.stringify(logs)) state().studyLogs = result;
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

    function statusLabel(task, day = getDay()) {

        if (task.completed === true) {
            return "Finalizada";
        }

        if (task.status === "partial") {
            return day?.date < DS.today() ? "Parcialmente estudada — em atraso" : "Parcialmente estudada";
        }

        if (day?.date < DS.today()) {
            return "Pendente em atraso";
        }

        return "Pendente";
    }

    function statusClass(task, day = getDay()) {

        if (task.completed === true) {
            return "status-completed";
        }

        if (task.status === "partial") {
            return "status-partial";
        }

        if (day?.date < DS.today()) {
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

        const context = getTaskContext(taskId);
        if (!context) return false;
        const {day,task} = context;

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

        syncTaskLog(day, task, recordDateFor(day));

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

        const day = getTaskContext(task.id)?.day;

        if (!day || day.date > DS.today() || currentDate() > DS.today()) return;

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

        syncTaskLog(day, task, recordDateFor(day));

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

    // Resolve o material pelo ID gravado no planejamento. Planos antigos
    // podem recuperar o ID pelo conteúdo do catálogo, jamais pelo título.
    // A abertura é exclusivamente de leitura e não registra progresso.
    function plannedPDF(task, content) {
        const present = value => value != null && String(value).trim() !== "";
        const same = (a, b) => String(a) === String(b);
        const error = (reason, material = null) => ({ reason, material });
        const catalog = present(content?.contentId)
            ? (state().contents || []).filter(item => same(item.id, content.contentId))
            : [];
        if (catalog.length > 1) return error("Conteúdo com vínculo ambíguo.");
        const registered = catalog[0];
        const snapshotId = content?.materialId;
        const catalogId = registered?.materialId;

        if (present(snapshotId) && present(catalogId) && !same(snapshotId, catalogId)) {
            return error("O vínculo deste conteúdo mudou. Confira o material cadastrado.");
        }
        const materialId = present(snapshotId) ? snapshotId : catalogId;
        if (!present(materialId)) return error("Material não identificado no planejamento.");
        const matches = (state().materials || []).filter(item => same(item.id, materialId));
        if (matches.length !== 1) return error("Material não encontrado ou com vínculo ambíguo.");
        const material = matches[0];

        for (const id of [task?.subjectId, registered?.subjectId]) {
            if (present(id) && present(material.subjectId) && !same(id, material.subjectId)) {
                return error("O material não corresponde à disciplina vinculada.", material);
            }
        }

        const start = Number(content?.startPage);
        const end = Number(content?.endPage);
        const total = Number(material.totalPages);
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 ||
            end < start || (Number.isInteger(total) && total > 0 && end > total)) {
            return error("Confira o intervalo de páginas programado.", material);
        }
        if (!material.privatePdf?.ownerId || !material.privatePdf?.storagePath) {
            return error("PDF não vinculado. Vincule o arquivo em Materiais de estudo.", material);
        }

        return { material, start, end, reason: null };
    }

    function renderPlannedPDF(task, content, index) {
        const pdf = plannedPDF(task, content);
        const materialName = pdf.material?.title || pdf.material?.filename;
        return `
            ${materialName ? `<p class="text-muted">Material: ${esc(materialName)}${pdf.material?.privatePdf?.filename ? " · " + esc(pdf.material.privatePdf.filename) : ""}</p>` : ""}
            <div class="card-actions">
                <button type="button" class="secondary-button"
                    data-study-action="open-pdf" data-pdf-index="${index}"
                    ${pdf.reason ? "disabled" : ""}>
                    Estudar — páginas ${esc(content.startPage)} a ${esc(content.endPage)}
                </button>
            </div>
            ${pdf.reason ? `<small>${esc(pdf.reason)}</small>` : ""}
        `;
    }

    function openPlannedPDF(task, rawIndex) {
        if (task?.type !== "theory" || !/^\d+$/.test(String(rawIndex ?? ""))) return false;
        const content = task.contents?.[Number(rawIndex)];
        if (!content) return false;
        const pdf = plannedPDF(task, content);
        if (pdf.reason) {
            DS.notify(pdf.reason, "error");
            return false;
        }

        const library = window.DeltaPDFLibrary;
        if (typeof library?.openPDF !== "function") {
            DS.notify("Biblioteca privada de PDFs indisponível. Atualize a página.", "error");
            return false;
        }

        // openPDF abre a nova aba imediatamente e valida a sessão e o dono,
        // usando a URL assinada; não chamar openContent (início do capítulo).
        return library.openPDF(pdf.material.id, pdf.start);
    }

    function renderReadingFields(task, future = false) {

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

                    ${renderPlannedPDF(task, content, index)}

                    <label>
                        Última página efetivamente lida
                    </label>

                    <input
                        type="number"
                        data-reading-index="${index}"
                        min="${Number(content.startPage) - 1}"
                        max="${Number(content.endPage)}"
                        step="1"
                        ${future ? "disabled" : ""}
                        value="${esc(lastPage)}">

                    <small>
                        Registre somente as páginas
                        efetivamente estudadas.
                    </small>

                </div>

            `;

        }).join("");
    }

    const normalizedLawText = value => String(value ?? "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/\s+/g, " ").trim();
    const lawArticleText = value => Array.isArray(value)
        ? value.join(", ") : String(value ?? "");
    const lawTopicKey = value => normalizedLawText(value)
        .replace(/^(\d+)\.\s*/, "$1.");
    const sameReading = (a, b) =>
        ((a.lawKey && b.lawKey && a.lawKey === b.lawKey) ||
            (normalizedLawText(a.law) && normalizedLawText(a.law) === normalizedLawText(b.law))) &&
        normalizedLawText(lawArticleText(a.articles)) ===
            normalizedLawText(lawArticleText(b.articles));

    // Resolve apenas vínculos da disciplina e dos conteúdos programados.
    // Não escreve em tarefas, nem reprograma dias anteriores.
    function getLawReadings(day, task) {
        if (!day || task.type !== "law") return [];
        const api = window.DeltaLegislation;
        const snapshots = Array.isArray(task.articles) ? task.articles : [];
        const rows = snapshots.map(item => ({
            ...item, articles: lawArticleText(item.articles),
            associations: [], supplemental: false
        }));
        const subjectId = taskSubjectId(day, task);
        if (!subjectId || (task.subjectId == null &&
            Array.isArray(day.subjectIds) && day.subjectIds.length > 1) ||
            typeof api?.getAssociationsForContents !== "function") return rows;

        if (task.lawPlanVersion === 1) {
            // Programação já dimensionada: nunca acrescentar a leitura integral
            // do catálogo ou vínculos extras por fora do orçamento do bloco.
            const items = new Map(state().legislation.filter(item =>
                String(item.subjectId) === String(subjectId)).map(item => [String(item.id),item]));
            return rows.map(row => {
                const source = {...row,articles:row.sourceArticles ?? row.articles};
                const associations = [...new Set((row.associationIds || []).map(String))]
                    .map(id=>items.get(id)).filter(item=>item && sameReading(source,item))
                    .filter(item=>row.manual === true ||
                        api.getSegmentProgress?.(item,row.rangeStart,row.rangeEnd));
                return {...row,associations};
            });
        }

        const topics = [...(Array.isArray(task.topics) ? task.topics : []),
            ...snapshots.map(item => item.title)].filter(Boolean);
        const topicKeys = new Set(topics.map(lawTopicKey));
        const contexts = [];
        // IDs das tarefas de doutrina do mesmo dia, inclusive planos antigos.
        (day.tasks || []).filter(other => !archived(other) &&
            other.type === "theory" &&
            String(taskSubjectId(day, other)) === String(subjectId)
        ).forEach(other => {
            (other.contents || []).forEach(content => {
                if (!topicKeys.size || topicKeys.has(lawTopicKey(content.title))) {
                    contexts.push(content);
                }
            });
        });
        snapshots.forEach(item => {
            if (Array.isArray(item.contentIds)) item.contentIds.forEach(id => {
                if (id != null && id !== "") contexts.push({contentId: id, title: item.title});
            });
        });
        // Recupera pelo título somente quando não há um ID conhecido para o tema.
        topics.forEach(title => {
            if (!contexts.some(content => lawTopicKey(content.title) === lawTopicKey(title))) {
                contexts.push({title});
            }
        });
        const candidates = api.getAssociationsForContents(subjectId, contexts, state());
        const used = new Set();
        rows.forEach(row => {
            const explicitIds = Array.isArray(row.associationIds)
                ? new Set(row.associationIds.map(String)) : null;
            const explicitContents = Array.isArray(row.contentIds)
                ? new Set(row.contentIds.map(String)) : null;
            row.associations = candidates.filter(item => {
                const id = String(item.id);
                if (used.has(id) || !sameReading(row, item)) return false;
                if (explicitIds?.size) return explicitIds.has(id);
                if (explicitContents?.size) return explicitContents.has(String(item.resolvedContentId));
                if (!row.title) return true;
                return lawTopicKey(item.topic) === lawTopicKey(row.title) ||
                    contexts.some(content =>
                        String(content.contentId ?? content.id ?? "") === String(item.resolvedContentId) &&
                        lawTopicKey(content.title) === lawTopicKey(row.title));
            });
            row.associations.forEach(item => used.add(String(item.id)));
        });

        // Vínculos adicionados depois do planejamento aparecem separadamente,
        // somente nas tarefas ainda abertas. A programação original é preservada.
        if (task.completed !== true) {
            candidates.filter(item => !used.has(String(item.id))).forEach(item => {
                const existing = rows.find(row => row.supplemental && sameReading(row, item));
                if (existing) existing.associations.push(item);
                else rows.push({
                    ...item, articles: lawArticleText(item.articles),
                    associations: [item], supplemental: true
                });
                used.add(String(item.id));
            });
        }
        return rows;
    }

    function renderLawProgress(row, item, future) {
        const api = window.DeltaLegislation;
        const segment = api?.getSegmentProgress?.(item,row.rangeStart,row.rangeEnd);
        const progress = api?.getArticleProgress?.(item);
        if (segment) return `
            <div class="content-card mt-10" data-law-segment-box>
                <small>${esc(item.topic)}</small>
                <p><small>Trecho: ${segment.read}/${segment.total} registrados.
                Associação completa: ${progress.read}/${progress.total}.</small></p>
                <label style="display:flex;align-items:center;gap:10px">
                    <input type="checkbox" data-daily-law-id="${esc(item.id)}"
                        data-law-start="${row.rangeStart}" data-law-end="${row.rangeEnd}"
                        ${segment.complete ? "checked" : ""} ${future ? "disabled" : ""}
                        style="appearance:auto;-webkit-appearance:checkbox;width:22px;height:22px;flex:none;accent-color:#36b584">
                    <span>${segment.complete ? "Trecho finalizado" : "Marcar trecho finalizado"}</span>
                </label>
                ${!segment.complete ? `<label>Li a partir do artigo ${row.rangeStart} até:</label>
                    <input type="number" data-law-through min="${row.rangeStart}"
                        max="${row.rangeEnd}" step="1"
                        value="${segment.through >= row.rangeStart ? segment.through : ""}"
                        placeholder="Último artigo lido" ${future ? "disabled" : ""}>
                    <button type="button" class="secondary-button" data-law-save-segment="${esc(item.id)}"
                        data-law-start="${row.rangeStart}" data-law-end="${row.rangeEnd}"
                        ${future ? "disabled" : ""}>Salvar leitura parcial</button>` : ""}
                ${segment.read > 0 && !segment.complete ? `<button type="button"
                    class="secondary-button" data-law-clear-segment="${esc(item.id)}"
                    data-law-start="${row.rangeStart}" data-law-end="${row.rangeEnd}"
                    ${future ? "disabled" : ""}>Limpar leitura deste trecho</button>` : ""}
            </div>`;
        // Associação integral (planos antigos e referências indivisíveis).
        return `<label style="display:flex;align-items:center;gap:10px;margin-top:12px">
            <input type="checkbox" data-daily-law-id="${esc(item.id)}"
                ${item.completed ? "checked" : ""} ${future || !api?.toggleCompleted ? "disabled" : ""}
                style="appearance:auto;-webkit-appearance:checkbox;width:22px;height:22px;flex:none;accent-color:#36b584">
            <span>${item.completed ? "Leitura finalizada" : "Marcar leitura finalizada"}
                <small style="display:block">${esc(item.topic)}</small>
                ${progress && !item.completed && progress.read ?
                    `<small>Progresso integral: ${progress.read}/${progress.total}. Marque somente após ler tudo.</small>` : ""}
            </span>
        </label>`;
    }

    function renderArticles(day, task, lawRows) {
        if (task.type !== "law") {
            if (!task.articles?.length) return "";
            return `<div class="content-card"><strong>Artigos programados</strong>
                <ul>${task.articles.map(item => `<li>${esc(item.law)} — ${esc(item.articles)}</li>`).join("")}</ul></div>`;
        }
        const rows = lawRows ?? getLawReadings(day, task);
        if (!rows.length) return `<div class="content-card">
            <strong>Lei seca</strong><p>${esc(task.lawPlanVersion === 1 ?
                task.description : "Nenhum artigo vinculado aos assuntos programados.")}</p>
            <small>${task.lawPlanVersion === 1 ?
                "Redistribua as leituras nas Configurações se necessário." :
                "Vincule a legislação na seção Lei seca, se houver norma aplicável."}</small>
            </div>`;
        const api = window.DeltaLegislation;
        const future = day.date > DS.today();
        return `<div class="content-card">
            <strong>${rows.every(row => row.supplemental)
                ? "Legislação vinculada aos assuntos" : "Artigos programados"}</strong>
            ${task.lawPlanVersion === 1 ? `<p><small>Velocidade utilizada: ${esc(task.lawReadingRate)} artigos/hora.
                ${rows.some(row=>row.manual) ? "Este bloco exige leitura manual." :
                    rows.reduce((sum,row)=>sum+Math.max(0,Number(row.rangeEnd)-Number(row.rangeStart)+1 || 0),0)+" números de artigos previstos."}
                </small></p>
                <small>Inclua as subdivisões e os artigos com letras dentro do trecho, quando existirem.</small>` : ""}
            <p><small>${rows.every(row=>row.lawPurpose==="review")
                ? "Revisão de leitura concluída: registre o tempo e finalize a tarefa normalmente. O catálogo não será alterado."
                : "As leituras atualizam o catálogo de Lei Seca. A conclusão da tarefa e o tempo de estudo continuam independentes."}</small></p>
            ${rows.map(row => {
                const links = api?.getReadingLinks?.({...row.associations[0],...row});
                return `<div class="content-card" style="margin-top:10px">
                    <strong>${esc(row.law || "Legislação")}</strong>
                    <p>${esc(row.articles)}</p>
                    ${row.lawPurpose ? `<p><small>${esc({
                        current:"Conteúdo do dia",
                        carryover:"Pendência de estudos anteriores",
                        advance:"Avanço na legislação da disciplina",
                        review:"Revisão de legislação concluída"
                    }[row.lawPurpose] || "")}${row.title ? " — "+esc(row.title) : ""}</small></p>` : ""}
                    ${row.supplemental ? '<small>Vínculo disponível após o planejamento (complementar).</small>' : ""}
                    ${links ? `<div class="card-actions">
                        <a class="primary-button"
                            href="${esc(links.articleUrl || links.fullUrl)}"
                            target="_blank" rel="noopener noreferrer">Ler no Planalto</a>
                        ${links.articleUrl ? `<a class="secondary-button"
                            href="${esc(links.fullUrl)}" target="_blank"
                            rel="noopener noreferrer">Lei completa</a>` : ""}
                    </div>${links.articleUrl ? `<small>O navegador tenta localizar ${esc(links.firstArticle)}. Se necessário, use Ctrl + F.</small>` : ""}` :
                    '<small>Fonte oficial não identificada no catálogo.</small>'}
                    ${row.manual ? "<p><small>Leitura manual: extensão não estimada. Conclua somente quando ler toda a referência.</small></p>" : ""}
                    ${row.lawPurpose === "review" ?
                        "<small>Não altera o progresso do catálogo. Utilize a conclusão manual da tarefa.</small>" :
                        row.associations.map(item=>renderLawProgress(row,item,future)).join("")}
                    ${row.associations.length || row.lawPurpose === "review" ? "" : "<small>Esta leitura não possui associação individual identificada no catálogo.</small>"}
                </div>`;
            }).join("")}
        </div>`;
    }

    // Uma conclusão de lei seca dispara a atualização geral. Os campos não
    // salvos de todos os cartões da Missão do dia são mantidos na tela.
    const lawDraftSelectors = ["[data-actual-minutes]", "[data-task-notes]", "[data-reading-index]"];
    function captureDailyDrafts(container) {
        return Array.from(container.querySelectorAll("[data-study-task]"), card => ({
            id: card.dataset.studyTask,
            fields: lawDraftSelectors.flatMap(selector =>
                Array.from(card.querySelectorAll(selector), (input, index) =>
                    ({selector, index, value: input.value})))
        }));
    }
    function restoreDailyDrafts(container, drafts) {
        const byId = new Map(drafts.map(draft => [draft.id, draft]));
        container.querySelectorAll("[data-study-task]").forEach(card => {
            byId.get(card.dataset.studyTask)?.fields.forEach(field => {
                const input = card.querySelectorAll(field.selector)[field.index];
                if (input) input.value = field.value;
            });
        });
    }

    function lawActionContext(control,id) {
        const card = control.closest("[data-study-task]");
        const context = card && getTaskContext(card.dataset.studyTask);
        const {day,task} = context || {};
        if (!day || !task || task.type !== "law" || day.date > DS.today()) return null;
        const api = window.DeltaLegislation;
        if (!api) return null;
        const start = control.dataset.lawStart == null ? null : Number(control.dataset.lawStart);
        const end = control.dataset.lawEnd == null ? null : Number(control.dataset.lawEnd);
        const row = getLawReadings(day,task).find(row =>
            row.lawPurpose !== "review" && row.associations.some(item=>String(item.id) === String(id)) &&
            (start === null ? !api.getSegmentProgress?.(
                row.associations.find(item=>String(item.id) === String(id)),row.rangeStart,row.rangeEnd) :
                row.rangeStart === start && row.rangeEnd === end));
        if (!row) return null;
        return {day,task,api,start,end,id};
    }

    function persistLawAction(container,context,action) {
        const drafts = captureDailyDrafts(container);
        const viewDate = currentDate();
        const previous = context.task.lawStudyRecorded;
        context.task.lawStudyRecorded = true;
        const saved = action();
        if (!saved) {
            if (previous === undefined) delete context.task.lawStudyRecorded;
            else context.task.lawStudyRecorded = previous;
            DS.notify("Não foi possível salvar a leitura.","error");
        } else if (context.task.lawPlanVersion === 1 &&
            typeof DP.redistributeLawFuture === "function") {
            // Tarefas futuras ainda abertas passam a considerar a leitura real,
            // e não o término pressuposto do bloco de hoje.
            if (!DP.redistributeLawFuture({silent:true})) {
                DS.notify("Leitura salva; redistribua os próximos blocos nas Configurações.","error");
            }
        }
        if (currentDate() === viewDate) restoreDailyDrafts(container,drafts);
        return saved;
    }

    function handleLawCheckbox(container, checkbox) {
        const context = lawActionContext(checkbox,checkbox.dataset.dailyLawId);
        if (!context) {checkbox.checked = !checkbox.checked;return;}
        const {api,id,start,end} = context;
        const checked = checkbox.checked;
        if (!persistLawAction(container,context,()=>start === null
            ? api.toggleCompleted(id,checked)
            : api.setSegmentProgress(id,start,end,end,!checked))) checkbox.checked = !checked;
    }

    function handleLawSegment(container,button,clear) {
        const id = clear ? button.dataset.lawClearSegment : button.dataset.lawSaveSegment;
        const context = lawActionContext(button,id);
        if (!context || context.start === null) return;
        const {api,start,end} = context;
        let through = end;
        if (!clear) {
            const raw = button.closest("[data-law-segment-box]")?.querySelector("[data-law-through]")?.value;
            through = Number(raw);
            if (!raw || !Number.isInteger(through) || through < start || through > end) {
                DS.notify("Informe um artigo dentro do trecho programado.","error");return;
            }
        } else if (!confirm("Reabrir apenas o trecho programado desta associação?")) return;
        persistLawAction(container,context,()=>api.setSegmentProgress(id,start,end,through,clear));
    }

    /* =================================================
       DELTA JURIS
    ================================================= */

    function renderIntegration(day, task) {

        if (task.type === "jurisprudence") {
            const api = window.DeltaJurisMission;
            const subject = taskSubjectLabel(day, task);
            const topics = Array.isArray(task.topics) ? task.topics : [];
            const href = api?.missionURL(subject, topics);
            if (!href) {
                return `<section class="ds-juris-mission"><h4>Jurisprudências da tarefa</h4><p>${!topics.length ? "A tarefa não possui assuntos programados para pesquisar." : !api ? "Integração temática indisponível. Atualize a página." : "Disciplina sem identificação no banco jurisprudencial."}</p></section>`;
            }
            return `
                <section class="ds-juris-mission"
                    data-juris-mission="${esc(JSON.stringify({subject,topics}))}">
                    <h4>Jurisprudências da tarefa</h4>
                    <a class="primary-button" href="${esc(href)}"
                       target="_blank" rel="noopener noreferrer">Abrir jurisprudências dos assuntos programados</a>
                    <div data-juris-mission-results role="status">
                        <p>Consultando o índice temático do Delta Juris…</p>
                    </div>
                </section>
            `;
        }

        if (task.type !== "questions") return "";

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

    function renderTask(day, task, overdue = false) {

        const future = day.date > DS.today();
        const subjectLabel = taskSubjectLabel(day, task);
        const subjectPrefix = subjectLabel + " — ";
        const taskTitle = String(task.title ?? "");
        const displayTitle = subjectLabel !== "Não identificada" &&
            taskTitle.startsWith(subjectPrefix)
            ? taskTitle.slice(subjectPrefix.length) : taskTitle;
        const lawRows = task.type === "law" ? getLawReadings(day, task) : null;
        const description = task.type === "law" &&
            !task.articles?.length && lawRows?.some(row => row.supplemental)
            ? "Consulte os vínculos complementares dos assuntos programados."
            : task.description;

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

                    <h3>${esc(displayTitle)}</h3>

                    <span class="task-duration">

                        ${formatMinutes(
                            task.plannedMinutes
                        )}

                    </span>

                </div>

                <p style="margin:4px 0 10px;font-size:1rem;color:inherit;">
                    <strong>${day.type === "simulation" && task.type === "simulation"
                        ? "Abrangência" : "Disciplina"}: ${esc(subjectLabel)}</strong>
                </p>

                <span class="status-badge
                    ${statusClass(task, day)}">

                    ${statusLabel(task, day)}

                </span>

                ${overdue ? `<p style="color:#e2ba6b;margin:8px 0;"><strong>Programada para ${esc(DS.formatDate(day.date))}</strong> — pendência acumulada.</p>` : ""}

                <p>${esc(description)}</p>

                ${task.topics?.length ? `

                    <p>
                        <strong>Assuntos:</strong>
                        ${task.topics.map(esc).join("; ")}
                    </p>

                ` : ""}

                ${renderIntegration(day, task)}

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

                ${renderReadingFields(task, future)}

                <fieldset
                    ${future ? "disabled" : ""}
                    style="border:0;padding:0;margin:0;">

                    ${renderArticles(day, task, lawRows)}

                    <label>
                        ${overdue ? "Tempo acumulado nesta tarefa (minutos)" : "Tempo efetivamente estudado (minutos)"}
                    </label>

                    <input
                        type="number"
                        data-actual-minutes
                        min="0"
                        max="1440"
                        step="1"
                        value="${actual}">

                    ${overdue ? `<small>Valor acumulado. Some apenas o tempo adicional de hoje; os minutos anteriores permanecem no histórico.
                        ${["questions","simulation"].includes(task.type) ? "Não some o tempo já registrado separadamente em Questões ou Simulados de hoje." : ""}
                    </small>` : ""}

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

                    selectedDate = null;

                    render();
                }
            );

            $("study-selected-date").addEventListener(
                "change",
                event => {

                    if (!event.target.value) return;

                    selectedDate = event.target.value === DS.today() ? null : event.target.value;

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

            const history = document.createElement("details");
            history.id = "daily-study-history";
            history.className = "panel";
            history.open = false;

            const summary = document.createElement("summary");
            summary.innerHTML = '<span>Histórico de estudos</span><span class="ds-history-arrow" aria-hidden="true">▾</span>';
            history.appendChild(summary);

            const list = document.createElement("div");
            list.id = "daily-study-history-list";
            history.appendChild(list);

            if (!$("ds-history-collapse-style")) {
                const style = document.createElement("style");
                style.id = "ds-history-collapse-style";
                style.textContent = `
                    #daily-study-history > summary {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 12px;
                        list-style: none;
                        cursor: pointer;
                        font-size: 1.05rem;
                        font-weight: 700;
                        line-height: 1.5;
                        color: inherit;
                        padding: 4px 0;
                    }
                    #daily-study-history > summary::-webkit-details-marker { display: none; }
                    #daily-study-history > summary:focus-visible {
                        outline: 2px solid #e2ba6b;
                        outline-offset: 5px;
                        border-radius: 4px;
                    }
                    #daily-study-history .ds-history-arrow {
                        color: #e2ba6b;
                        font-size: 1.2rem;
                        line-height: 1;
                        display: inline-block;
                    }
                    #daily-study-history[open] > summary > .ds-history-arrow { transform: rotate(180deg); }
                    #daily-study-history[open] > #daily-study-history-list { padding-top: 16px; }
                `;
                document.head.appendChild(style);
            }

            container.insertAdjacentElement("afterend", history);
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

            "daily-study-history-list",

            `

                ${sorted.length ? sorted.map(date => {

                    const day = DP.getDay(date);

                    const tasks = (day?.tasks || []).filter(task=>!archived(task));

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

    function renderSummary(day, pending = []) {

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

                ${pending.length ? `<div class="result-item">
                    <small>Pendências acumuladas</small>
                    <strong style="color:#e2ba6b;">${pending.length}</strong>
                    <small>${formatMinutes(pending.reduce((sum,{day,task}) => sum + Math.max(0,
                        Number(task.plannedMinutes || 0) - Math.max(Number(task.actualMinutes || 0),externalMinutes(day,task))),0))} de tempo estimado restante</small>
                </div>` : ""}

                ${tasks.length && progress === 100 && !pending.length ? `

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

        const originalDay = getDay();
        const day = visible(originalDay);
        const pending = pendingEntries(currentDate());
        lastRenderedToday = DS.today();

        renderDateControls();

        DS.setText("daily-date",DS.formatDate(currentDate()));
        DS.setText("daily-subject", dayLabel(day));
        renderSummary(day,pending);

        const backlog = pending.length ? `
            <section class="panel" data-daily-carryover>
                <h3 style="color:#e2ba6b;margin-bottom:8px;">Pendências acumuladas (${pending.length})</h3>
                <p>Atividades anteriores ainda não finalizadas. Continue de onde parou.
                    O planejamento de hoje permanece separado.</p>
                ${pending.map(({day,task})=>renderTask(day,task,true)).join("")}
            </section>` : "";

        const todayHTML = !day
            ? '<div class="empty-state">Nenhuma atividade programada para esta data.</div>'
            : !(day.tasks || []).length
                ? '<div class="empty-state">Nenhuma atividade programada para esta data.</div>'
                : day.tasks.map(task=>renderTask(day,task)).join("");

        const archivedHistory = currentDate() < DS.today() && originalDay
            ? (originalDay.tasks || []).filter(task=>task.status==="rescheduled" &&
                (hasProgress(task)||task.notes||task.lawStudyRecorded)).map(task=>`
                <article class="task-card">
                    <h3>${esc(task.title)}</h3>
                    <p>Disciplina: ${esc(taskSubjectLabel(originalDay,task))}</p>
                    <span class="status-badge">Reprogramada — registro histórico</span>
                    <p>Tempo registrado: ${formatMinutes(task.actualMinutes||0)}</p>
                    ${(task.readingProgress||[]).map(item=>`<p>Páginas registradas: ${esc(item.startPage)} a ${esc(item.lastPage)}</p>`).join("")}
                    ${task.notes ? `<p>${esc(task.notes)}</p>` : ""}
                </article>`).join("") : "";
        DS.setHTML("daily-tasks",backlog +
            (pending.length ? '<h3 style="margin:20px 0 12px;">Atividades programadas para hoje</h3>' : "") +
            todayHTML + archivedHistory);

        // Consulta somente leitura: não cria registros, não marca conclusão.
        if ($("daily")?.classList?.contains("active") !== false) window.DeltaJurisMission?.hydrate($("daily-tasks"));
        renderHistory();
        document.dispatchEvent(new CustomEvent("delta:daily-date", {
            detail: {date: currentDate()}
        }));
    }

    /* =================================================
       PRESERVAR CAMPOS ANTES DA CONCLUSÃO
    ================================================= */

    function completeFromCard(card, task, completed) {

        const day = getTaskContext(task.id)?.day;

        if (!day || day.date > DS.today() || currentDate() > DS.today()) return;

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

    function alignLawOnNewDay() {
        const s = state();
        if (s.settings?.lawLastRedistributedDate &&
            s.settings.lawLastRedistributedDate < DS.today() &&
            typeof DP.redistributeLawFuture === "function") {
            DP.redistributeLawFuture({silent:true});
        }
    }

    function initEvents() {

        const container = $("daily-tasks");

        if (!container) return;

        container.addEventListener(

            "change",

            event => {

                const lawCheckbox = event.target.closest("[data-daily-law-id]");
                if (lawCheckbox) {
                    handleLawCheckbox(container, lawCheckbox);
                    return;
                }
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

                const segmentButton = event.target.closest("[data-law-save-segment],[data-law-clear-segment]");
                if (segmentButton) {
                    event.preventDefault();
                    handleLawSegment(container,segmentButton,segmentButton.dataset.lawClearSegment != null);
                    return;
                }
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
                            taskSubjectId(getTaskContext(task.id)?.day, task) ?? "";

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

                // A consulta ao PDF é somente leitura, inclusive em dias futuros.
                if (action === "open-pdf") {
                    openPlannedPDF(task, button.dataset.pdfIndex);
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

                    const input = card.querySelector("[data-actual-minutes]");
                    const context = getTaskContext(task.id);
                    input.value = context?.day.date < currentDate()
                        ? Math.max(Number(task.actualMinutes || 0),externalMinutes(context.day,task)) + minutes
                        : minutes;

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

                    alignLawOnNewDay();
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

        selectedDate = null;

        initEvents();

        // Aba deixada aberta durante a virada do dia: atualizar apenas
        // quando a data mudar; não tocar nos formulários a cada intervalo.
        if (typeof window.setInterval === "function") {
            const checkDate = () => {
                const today = DS.today();
                if (lastRenderedToday !== today && (selectedDate === null || selectedDate === lastRenderedToday)) {
                    selectedDate = null;
                    const drafts = $("daily-tasks") && captureDailyDrafts($("daily-tasks"));
                    render();
                    if (drafts) restoreDailyDrafts($("daily-tasks"),drafts);
                }
            };
            window.setInterval(checkDate,30000);
            document.addEventListener("visibilitychange",()=>{if (!document.hidden) checkDate();});
        }

        reconcileLogs();

        DS.saveState();

        render();

        console.log(

            "DELTA STUDY — study.js 1.9.3 carregado."

        );
    }

    return {

        version: "1.9.3",

        init,

        render,

        dayLabel,

        daySubjects,
        getLawReadings,

        getDay,

        getTask,
        pendingEntries,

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
   FIM DO STUDY.JS — VERSÃO 1.9.2
===================================================== */
