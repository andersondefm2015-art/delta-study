
/* =====================================================
   DELTA STUDY 1.0
   MISSÃO 17.9.10 — LEI SECA / INTEGRAÇÃO COM REVISÕES
===================================================== */

(() => {
    "use strict";

    let DS;
    let initialized = false;

    const state = () => DS.getState();

    const $ = id => document.getElementById(id);

    const esc = value =>
        DS.escapeHTML(String(value ?? ""));

    const norm = value =>
        String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();

    /* =================================================
       FONTES OFICIAIS
    ================================================= */

    const laws = {

        CP: {
            name: "Código Penal",
            url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm"
        },

        CPP: {
            name: "Código de Processo Penal",
            url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del3689compilado.htm"
        },

        CF: {
            name: "Constituição Federal",
            url: "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm"
        },

        CC: {
            name: "Código Civil",
            url: "https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm"
        },

        CPC: {
            name: "Código de Processo Civil",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm"
        },

        LINDB: {
            name: "LINDB",
            url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del4657compilado.htm"
        },

        ECA: {
            name: "Estatuto da Criança e do Adolescente",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l8069.htm"
        },

        LEP: {
            name: "Lei de Execução Penal",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l7210.htm"
        },

        DROGAS: {
            name: "Lei 11.343/2006 — Drogas",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2006/lei/l11343.htm"
        },

        HEDIONDOS: {
            name: "Lei 8.072/1990 — Crimes Hediondos",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l8072.htm"
        },

        TORTURA: {
            name: "Lei 9.455/1997 — Tortura",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l9455.htm"
        },

        ARMAS: {
            name: "Lei 10.826/2003 — Desarmamento",
            url: "https://www.planalto.gov.br/ccivil_03/leis/2003/l10.826.htm"
        },

        ORGANIZACAO: {
            name: "Lei 12.850/2013 — Organização Criminosa",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12850.htm"
        },

        LAVAGEM: {
            name: "Lei 9.613/1998 — Lavagem de Capitais",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l9613.htm"
        },

        ABUSO: {
            name: "Lei 13.869/2019 — Abuso de Autoridade",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2019/lei/l13869.htm"
        },

        MARIA: {
            name: "Lei 11.340/2006 — Maria da Penha",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2006/lei/l11340.htm"
        },

        TEMPORARIA: {
            name: "Lei 7.960/1989 — Prisão Temporária",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l7960.htm"
        },

        INTERCEPTACAO: {
            name: "Lei 9.296/1996 — Interceptação Telefônica",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l9296.htm"
        },

        AMBIENTAL: {
            name: "Lei 9.605/1998 — Crimes Ambientais",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l9605.htm"
        },

        PNMA: {
            name: "Lei 6.938/1981 — Política Nacional do Meio Ambiente",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l6938compilada.htm"
        },

        FLORESTAL: {
            name: "Lei 12.651/2012 — Código Florestal",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12651.htm"
        },

        SNUC: {
            name: "Lei 9.985/2000 — SNUC",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l9985.htm"
        },

        LICITACOES: {
            name: "Lei 14.133/2021 — Licitações",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm"
        },

        IMPROBIDADE: {
            name: "Lei 8.429/1992 — Improbidade",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l8429.htm"
        },

        HENRY: {
            name: "Lei 14.344/2022 — Henry Borel",
            url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14344.htm"
        },

        ADI: {
            name: "Lei 9.868/1999 — ADI, ADC e ADO",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l9868.htm"
        },

        ADPF: {
            name: "Lei 9.882/1999 — ADPF",
            url: "https://www.planalto.gov.br/ccivil_03/leis/l9882.htm"
        }

    };

    // Usa o catálogo oficial antes de URLs guardadas em registros antigos.
    function getReadingLinks(reading = {}) {
        const name = norm(reading.law ?? reading.lawName);
        const explicit = Object.prototype.hasOwnProperty.call(laws, reading.lawKey)
            ? laws[reading.lawKey] : null;
        const law = explicit && (!name || norm(explicit.name) === name)
            ? explicit
            : Object.values(laws).find(item => name && norm(item.name) === name);
        let url;
        try {
            url = new URL(law?.url || reading.url || "");
            if (url.protocol !== "https:" ||
                !["www.planalto.gov.br", "planalto.gov.br"].includes(url.hostname) ||
                !/^\/ccivil_03\//i.test(url.pathname) ||
                url.username || url.password || url.port || url.search) return null;
            url.hash = "";
        } catch {
            return null;
        }
        const fullUrl = url.href;
        const raw = Array.isArray(reading.articles)
            ? reading.articles.join(", ") : String(reading.articles ?? "");
        const match = raw.match(/^\s*(?:arts?\.?|artigos?)\s*(\d+(?:\.\d{3})*)(?:[º°o])?(?:\s*-\s*([A-Za-z]+))?/i);
        if (!match) return {fullUrl, articleUrl: null, firstArticle: null};
        const number = match[1];
        const suffix = match[2] ? "-" + match[2].toUpperCase() : "";
        const article = number + suffix;
        // Fragmento de texto: não depende de âncoras HTML inventadas.
        // O navegador tenta localizar o texto, mas pode abrir o início da lei.
        const variants = Number(number.replace(/\./g, "")) <= 9
            ? ["Art. " + number + "º" + suffix,
               "Art. " + number + "o" + suffix,
               "Art. " + number + "°" + suffix,
               "Art. " + article + "."]
            : ["Art. " + article + ".", "Art. " + article + " -"];
        url.hash = ":~:" + variants.map(text =>
            "text=" + encodeURIComponent(text)).join("&");
        return {fullUrl, articleUrl: url.href, firstArticle: "Art. " + article};
    }

    /* Distribuição: apenas intervalos numéricos simples são divisíveis.
       Incisos, letras, listas, capítulos e lei integral permanecem manuais. */
    function getReadingRate(s = state()) {
        const n = Number(s?.settings?.lawReadingSpeed);
        return Number.isInteger(n) && n >= 1 && n <= 300 ? n : 20;
    }

    function parseArticleRange(articles) {
        if (typeof articles !== "string") return null;
        const number = "(\\d{1,6}|\\d{1,3}(?:\\.\\d{3}){1,2})";
        const rx = new RegExp("^\\s*arts?\\.?\\s*" + number +
            "[º°o]?\\s*(?:(?:a|até)\\s*" + number + "[º°o]?)?\\.?\\s*$", "i");
        const match = articles.match(rx);
        if (!match) return null;
        const start = Number(match[1].replace(/\./g, ""));
        const end = match[2] ? Number(match[2].replace(/\./g, "")) : start;
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
            start < 1 || end < start || end > 1000000) return null;
        return {start, end};
    }

    function formatArticleRange(start, end) {
        const fmt = n => n.toLocaleString("pt-BR") + (n <= 9 ? "º" : "");
        return start === end ? "Art. " + fmt(start) : "Arts. " + fmt(start) + " a " + fmt(end);
    }

    function mergeRanges(ranges, bounds) {
        const clean = (Array.isArray(ranges) ? ranges : [])
            .filter(item => Number.isSafeInteger(item?.start) &&
                Number.isSafeInteger(item?.end) && item.start <= item.end)
            .map(item => ({start: Math.max(item.start, bounds.start),
                end: Math.min(item.end, bounds.end)}))
            .filter(item => item.start <= item.end).sort((a,b) => a.start-b.start);
        const result = [];
        clean.forEach(item => {
            const last = result[result.length-1];
            if (last && item.start <= last.end+1) last.end = Math.max(last.end,item.end);
            else result.push({...item});
        });
        return result;
    }

    function subtractRanges(bounds, ranges) {
        const result = [];
        let next = bounds.start;
        mergeRanges(ranges, bounds).forEach(item => {
            if (next < item.start) result.push({start:next,end:item.start-1});
            next = item.end+1;
        });
        if (next <= bounds.end) result.push({start:next,end:bounds.end});
        return result;
    }

    function getArticleProgress(item) {
        const bounds = parseArticleRange(item?.articles);
        if (!bounds) return null;
        const ranges = item.completed === true ? [{...bounds}] :
            mergeRanges(item.articleProgress, bounds);
        const read = ranges.reduce((sum, part) => sum + part.end-part.start+1, 0);
        const total = bounds.end-bounds.start+1;
        return {...bounds, ranges, read, total, remaining:total-read,
            pending:subtractRanges(bounds,ranges)};
    }

    function getSegmentProgress(item, start, end) {
        const progress = getArticleProgress(item);
        if (!progress || !Number.isInteger(start) || !Number.isInteger(end) ||
            start < progress.start || end > progress.end || end < start) return null;
        const ranges = mergeRanges(progress.ranges, {start,end});
        const read = ranges.reduce((sum, part) => sum + part.end-part.start+1, 0);
        return {read,total:end-start+1,
            through:ranges[0]?.start === start ? ranges[0].end : start-1,
            complete:read === end-start+1};
    }

    function persistReading(item, completed, ranges, message) {
        const previous = {...item};
        item.completed = completed;
        item.completedAt = completed ? (previous.completedAt || new Date().toISOString()) : null;
        if (ranges !== undefined) item.articleProgress = ranges;
        // A revisão espaçada é parte da mesma transação da leitura, quando
        // o módulo está instalado. Falhas de salvamento revertem os dois.
        let rollbackReview = () => {};
        let saved = false;
        try {
            const reviews = window.DeltaLawReviews;
            if (typeof reviews?.stageReadingChange === "function") {
                rollbackReview = reviews.stageReadingChange(previous,item);
            }
            saved = DS.commit(message);
        } catch (error) {
            console.error("Delta Study — registro de leitura e revisão:",error);
            DS.notify("Não foi possível registrar a leitura e sua revisão.","error");
        }
        if (!saved) {
            rollbackReview();
            Object.keys(item).forEach(key => {if (!(key in previous)) delete item[key]});
            Object.assign(item,previous);
        }
        return Boolean(saved);
    }

    // A associação só é concluída quando todos os números do intervalo
    // original estão cobertos. Lacunas permanecem pendentes.
    function setSegmentProgress(id, start, end, through, clear = false) {
        const item = state().legislation.find(entry => String(entry.id) === String(id));
        const progress = getArticleProgress(item);
        if (!progress || !getSegmentProgress(item,start,end)) return false;
        if (!clear && (!Number.isInteger(through) || through < start || through > end)) return false;
        let ranges;
        if (clear) {
            ranges = progress.ranges.flatMap(part => {
                if (part.end < start || part.start > end) return [part];
                const next = [];
                if (part.start < start) next.push({start:part.start,end:start-1});
                if (part.end > end) next.push({start:end+1,end:part.end});
                return next;
            });
        } else ranges = [...progress.ranges, {start,end:through}];
        ranges = mergeRanges(ranges,progress);
        const completed = !subtractRanges(progress,ranges).length;
        return persistReading(item,completed,ranges,completed ?
            "Leitura integral da associação concluída." :
            clear ? "Progresso do trecho reaberto." : "Progresso da leitura registrado.");
    }

    function renderRateSettings() {
        const page = $("settings");
        if (!page) return;
        let panel = $("law-rate-settings");
        if (!panel) {
            panel = document.createElement("article");
            panel.id = "law-rate-settings";
            panel.className = "panel";
            panel.innerHTML = `
                <h2>Planejamento de Lei Seca</h2>
                <form id="law-rate-form">
                    <label for="law-reading-speed">Velocidade estimada de leitura (artigos/hora)</label>
                    <input id="law-reading-speed" type="number" min="1" max="300" step="1" required>
                    <p><small>Estimativa para intervalos numéricos simples; artigos longos ou com letras,
                    capítulos e leituras integrais exigem controle manual.</small></p>
                    <button class="primary-button" type="submit">Salvar velocidade de Lei Seca</button>
                </form>
                <button class="secondary-button mt-10" id="law-redistribute" type="button">
                    Redistribuir leituras pendentes</button>
                <p><small>A redistribuição modifica apenas a Lei Seca dos dias de hoje em diante
                ainda sem registros. Demais tarefas, disciplinas, horários e histórico são preservados.</small></p>`;
            const form = $("settings-form");
            const base = form?.closest("article");
            if (base && base.parentElement === page) base.insertAdjacentElement("afterend",panel);
            else page.appendChild(panel);
            $("law-rate-form").addEventListener("submit",event => {
                event.preventDefault();
                const rate = Number($("law-reading-speed").value);
                if (!Number.isInteger(rate) || rate < 1 || rate > 300) {
                    DS.notify("Informe de 1 a 300 artigos por hora.","error"); return;
                }
                const s = state();
                const previous = s.settings;
                s.settings = {...s.settings,lawReadingSpeed:rate};
                if (!DS.commit("Velocidade de Lei Seca salva. Redistribua as leituras para aplicá-la.")) {
                    s.settings = previous;
                    $("law-reading-speed").value = getReadingRate(s);
                }
            });
            $("law-redistribute").addEventListener("click",() => {
                if (typeof window.DeltaPlanner?.redistributeLawFuture !== "function") {
                    DS.notify("Atualize o módulo de planejamento.","error"); return;
                }
                if (confirm("Redistribuir apenas as leituras de lei seca dos dias sem registros, sem alterar as demais atividades?")) {
                    window.DeltaPlanner.redistributeLawFuture();
                }
            });
        }
        $("law-reading-speed").value = getReadingRate();
    }

    /* =================================================
       MATRIZ INICIAL DE ASSUNTOS E ARTIGOS
       DISCIPLINA / ASSUNTO / LEI / ARTIGOS
    ================================================= */

    const rules = [

        // DIREITO PENAL

        ["Direito Penal", "principios fundamentais", "CP", "Art. 1º"],
        ["Direito Penal", "principios fundamentais", "CF", "Art. 5º, XXXIX a XLVII"],
        ["Direito Penal", "lei penal no tempo", "CP", "Arts. 1º a 4º"],
        ["Direito Penal", "lei penal no espaco", "CP", "Arts. 5º a 12"],
        ["Direito Penal", "teoria do crime", "CP", "Arts. 13 a 25"],
        ["Direito Penal", "dolo", "CP", "Art. 18, I"],
        ["Direito Penal", "culpa", "CP", "Arts. 18, II, e 19"],
        ["Direito Penal", "iter criminis", "CP", "Art. 14"],
        ["Direito Penal", "crime impossivel", "CP", "Art. 17"],
        ["Direito Penal", "desistencia voluntaria", "CP", "Art. 15"],
        ["Direito Penal", "arrependimento eficaz", "CP", "Art. 15"],
        ["Direito Penal", "arrependimento posterior", "CP", "Art. 16"],
        ["Direito Penal", "causalidade", "CP", "Art. 13"],
        ["Direito Penal", "concausas", "CP", "Art. 13, § 1º"],
        ["Direito Penal", "crimes omissivos", "CP", "Art. 13, § 2º"],
        ["Direito Penal", "ilicitude", "CP", "Arts. 23 a 25"],
        ["Direito Penal", "culpabilidade", "CP", "Arts. 21, 22 e 26 a 28"],
        ["Direito Penal", "teoria do erro", "CP", "Arts. 20 e 21"],
        ["Direito Penal", "concurso de pessoas", "CP", "Arts. 29 a 31"],
        ["Direito Penal", "concurso de crimes", "CP", "Arts. 69 a 71"],
        ["Direito Penal", "teoria da pena", "CP", "Arts. 32 a 58"],
        ["Direito Penal", "dosimetria", "CP", "Arts. 59 a 68"],
        ["Direito Penal", "livramento condicional", "CP", "Arts. 83 a 90"],
        ["Direito Penal", "sursis", "CP", "Arts. 77 a 82"],
        ["Direito Penal", "punibilidade", "CP", "Arts. 107 a 120"],
        ["Direito Penal", "homicidio", "CP", "Art. 121"],
        ["Direito Penal", "lesao corporal", "CP", "Art. 129"],
        ["Direito Penal", "furto", "CP", "Art. 155"],
        ["Direito Penal", "roubo", "CP", "Art. 157"],
        ["Direito Penal", "extorsao", "CP", "Arts. 158 a 160"],
        ["Direito Penal", "estelionato", "CP", "Art. 171"],
        ["Direito Penal", "receptacao", "CP", "Art. 180"],
        ["Direito Penal", "estupro", "CP", "Arts. 213 e 217-A"],
        ["Direito Penal", "importunacao sexual", "CP", "Art. 215-A"],
        ["Direito Penal", "peculato", "CP", "Arts. 312 e 313"],
        ["Direito Penal", "concussao", "CP", "Art. 316"],
        ["Direito Penal", "corrupcao passiva", "CP", "Art. 317"],
        ["Direito Penal", "corrupcao ativa", "CP", "Art. 333"],
        ["Direito Penal", "prevaricacao", "CP", "Art. 319"],

        // PROCESSO PENAL

        ["Direito Processual Penal", "principios", "CF", "Art. 5º, XXXVII, LIII a LXVIII"],
        ["Direito Processual Penal", "lei processual penal", "CPP", "Arts. 1º a 3º"],
        ["Direito Processual Penal", "investigacao criminal", "CPP", "Arts. 4º a 23"],
        ["Direito Processual Penal", "inquerito policial", "CPP", "Arts. 4º a 23"],
        ["Direito Processual Penal", "acao penal", "CPP", "Arts. 24 a 62"],
        ["Direito Processual Penal", "anpp", "CPP", "Art. 28-A"],
        ["Direito Processual Penal", "competencia", "CPP", "Arts. 69 a 91"],
        ["Direito Processual Penal", "questoes prejudiciais", "CPP", "Arts. 92 a 94"],
        ["Direito Processual Penal", "processos incidentes", "CPP", "Arts. 95 a 154"],
        ["Direito Processual Penal", "direito probatorio", "CPP", "Arts. 155 a 250"],
        ["Direito Processual Penal", "cadeia de custodia", "CPP", "Arts. 158-A a 158-F"],
        ["Direito Processual Penal", "comunicacao dos atos", "CPP", "Arts. 351 a 372"],
        ["Direito Processual Penal", "procedimentos processuais", "CPP", "Arts. 394 a 497"],
        ["Direito Processual Penal", "sentenca penal", "CPP", "Arts. 381 a 393"],
        ["Direito Processual Penal", "nulidades", "CPP", "Arts. 563 a 573"],
        ["Direito Processual Penal", "recursos", "CPP", "Arts. 574 a 646"],
        ["Direito Processual Penal", "acoes autonomas", "CPP", "Arts. 621 a 631 e 647 a 667"],
        ["Direito Processual Penal", "medidas cautelares", "CPP", "Arts. 282 a 300 e 319 a 320"],
        ["Direito Processual Penal", "prisao em flagrante", "CPP", "Arts. 301 a 310"],
        ["Direito Processual Penal", "prisao preventiva", "CPP", "Arts. 311 a 316"],
        ["Direito Processual Penal", "prisao domiciliar", "CPP", "Arts. 317 a 318-B"],
        ["Direito Processual Penal", "cautelares diversas", "CPP", "Arts. 319 e 320"],
        ["Direito Processual Penal", "prisao temporaria", "TEMPORARIA", "Leitura integral"],
        ["Direito Processual Penal", "provas digitais", "CPP", "Arts. 155, 157 e 158-A a 158-F"],

        // CONSTITUCIONAL

        ["Direito Constitucional", "poder constituinte", "CF", "Art. 60"],
        ["Direito Constitucional", "organizacao do estado", "CF", "Arts. 18 a 33"],
        ["Direito Constitucional", "intervencao", "CF", "Arts. 34 a 36"],
        ["Direito Constitucional", "organizacao dos poderes", "CF", "Arts. 44 a 135"],
        ["Direito Constitucional", "poder legislativo", "CF", "Arts. 44 a 75"],
        ["Direito Constitucional", "comissoes parlamentares", "CF", "Art. 58, § 3º"],
        ["Direito Constitucional", "parlamentares", "CF", "Arts. 53 a 56"],
        ["Direito Constitucional", "funcao fiscalizatoria", "CF", "Arts. 70 a 75"],
        ["Direito Constitucional", "processo legislativo", "CF", "Arts. 59 a 69"],
        ["Direito Constitucional", "poder executivo", "CF", "Arts. 76 a 91"],
        ["Direito Constitucional", "poder judiciario", "CF", "Arts. 92 a 126"],
        ["Direito Constitucional", "funcoes essenciais", "CF", "Arts. 127 a 135"],
        ["Direito Constitucional", "defesa do estado", "CF", "Arts. 136 a 144"],
        ["Direito Constitucional", "controle de constitucionalidade", "CF", "Arts. 97, 102 e 103"],
        ["Direito Constitucional", "controle concentrado", "ADI", "Leitura integral"],
        ["Direito Constitucional", "controle concentrado", "ADPF", "Leitura integral"],
        ["Direito Constitucional", "direitos fundamentais", "CF", "Art. 5º"],
        ["Direito Constitucional", "garantias fundamentais", "CF", "Art. 5º, LXVIII a LXXIII"],
        ["Direito Constitucional", "direitos sociais", "CF", "Arts. 6º a 11"],
        ["Direito Constitucional", "nacionalidade", "CF", "Arts. 12 e 13"],
        ["Direito Constitucional", "direitos politicos", "CF", "Arts. 14 a 16"],

        // DIREITO CIVIL

        ["Direito Civil", "introducao as normas", "LINDB", "Arts. 1º a 30"],
        ["Direito Civil", "personalidade da pessoa natural", "CC", "Arts. 1º a 10"],
        ["Direito Civil", "capacidade juridica", "CC", "Arts. 3º a 5º"],
        ["Direito Civil", "direitos da personalidade", "CC", "Arts. 11 a 21"],
        ["Direito Civil", "direito ao corpo", "CC", "Arts. 13 a 15"],
        ["Direito Civil", "direito ao nome", "CC", "Arts. 16 a 19"],
        ["Direito Civil", "direito a imagem", "CC", "Art. 20"],
        ["Direito Civil", "direito a privacidade", "CC", "Art. 21"],
        ["Direito Civil", "pessoa juridica", "CC", "Arts. 40 a 69"],
        ["Direito Civil", "domicilio", "CC", "Arts. 70 a 78"],
        ["Direito Civil", "bens", "CC", "Arts. 79 a 103"],
        ["Direito Civil", "negocios juridicos", "CC", "Arts. 104 a 184"],
        ["Direito Civil", "prescricao", "CC", "Arts. 189 a 211"],
        ["Direito Civil", "teoria geral dos contratos", "CC", "Arts. 421 a 480"],
        ["Direito Civil", "compra e venda", "CC", "Arts. 481 a 532"],
        ["Direito Civil", "doacao", "CC", "Arts. 538 a 564"],
        ["Direito Civil", "emprestimo", "CC", "Arts. 579 a 592"],
        ["Direito Civil", "prestacao de servico", "CC", "Arts. 593 a 609"],
        ["Direito Civil", "empreitada", "CC", "Arts. 610 a 626"],
        ["Direito Civil", "deposito", "CC", "Arts. 627 a 652"],
        ["Direito Civil", "mandato", "CC", "Arts. 653 a 692"],
        ["Direito Civil", "adimplemento", "CC", "Arts. 304 a 333"],
        ["Direito Civil", "posse", "CC", "Arts. 1.196 a 1.224"],
        ["Direito Civil", "propriedade", "CC", "Arts. 1.228 a 1.276"],
        ["Direito Civil", "responsabilidade civil", "CC", "Arts. 186, 187 e 927 a 954"],

        // PROCESSO CIVIL

        ["Direito Processual Civil", "normas fundamentais", "CPC", "Arts. 1º a 12"],
        ["Direito Processual Civil", "jurisdicao", "CPC", "Arts. 16 a 20"],
        ["Direito Processual Civil", "competencia", "CPC", "Arts. 42 a 69"],
        ["Direito Processual Civil", "deveres das partes", "CPC", "Arts. 77 a 81"],
        ["Direito Processual Civil", "procuradores", "CPC", "Arts. 103 a 107"],
        ["Direito Processual Civil", "gratuidade", "CPC", "Arts. 98 a 102"],
        ["Direito Processual Civil", "sujeitos do processo", "CPC", "Arts. 70 a 187"],
        ["Direito Processual Civil", "litisconsorcio", "CPC", "Arts. 113 a 118"],
        ["Direito Processual Civil", "assistencia", "CPC", "Arts. 119 a 124"],
        ["Direito Processual Civil", "denunciacao da lide", "CPC", "Arts. 125 a 129"],
        ["Direito Processual Civil", "chamamento ao processo", "CPC", "Arts. 130 a 132"],
        ["Direito Processual Civil", "desconsideracao", "CPC", "Arts. 133 a 137"],
        ["Direito Processual Civil", "amicus curiae", "CPC", "Art. 138"],
        ["Direito Processual Civil", "atos processuais", "CPC", "Arts. 188 a 235"],
        ["Direito Processual Civil", "citacao", "CPC", "Arts. 238 a 259"],
        ["Direito Processual Civil", "intimacao", "CPC", "Arts. 269 a 275"],
        ["Direito Processual Civil", "cartas", "CPC", "Arts. 260 a 268"],
        ["Direito Processual Civil", "invalidade", "CPC", "Arts. 276 a 283"],
        ["Direito Processual Civil", "tutela provisoria", "CPC", "Arts. 294 a 311"],
        ["Direito Processual Civil", "formacao", "CPC", "Arts. 312 a 317"],
        ["Direito Processual Civil", "peticao inicial", "CPC", "Arts. 319 a 331"],
        ["Direito Processual Civil", "conciliacao", "CPC", "Art. 334"],
        ["Direito Processual Civil", "contestacao", "CPC", "Arts. 335 a 342"],
        ["Direito Processual Civil", "saneamento", "CPC", "Art. 357"],
        ["Direito Processual Civil", "teoria geral das provas", "CPC", "Arts. 369 a 380"],
        ["Direito Processual Civil", "producao antecipada", "CPC", "Arts. 381 a 383"],
        ["Direito Processual Civil", "meios de prova", "CPC", "Arts. 384 a 484"],
        ["Direito Processual Civil", "embargos de terceiro", "CPC", "Arts. 674 a 681"],

        // ADMINISTRATIVO

        ["Direito Administrativo", "principios", "CF", "Art. 37, caput"],
        ["Direito Administrativo", "organizacao administrativa", "CF", "Art. 37, XIX e XX"],
        ["Direito Administrativo", "licitacoes", "LICITACOES", "Arts. 1º a 71"],
        ["Direito Administrativo", "contrato administrativo", "LICITACOES", "Arts. 89 a 154"],
        ["Direito Administrativo", "servico publico", "CF", "Art. 175"],
        ["Direito Administrativo", "direito de pessoal", "CF", "Arts. 37 a 41"],
        ["Direito Administrativo", "controle da administracao", "CF", "Arts. 70 a 75"],
        ["Direito Administrativo", "responsabilidade civil do estado", "CF", "Art. 37, § 6º"],
        ["Direito Administrativo", "bens publicos", "CC", "Arts. 98 a 103"],
        ["Direito Administrativo", "ordem economica", "CF", "Arts. 170 a 181"],
        ["Direito Administrativo", "improbidade", "IMPROBIDADE", "Leitura integral"],

        // AMBIENTAL

        ["Direito Ambiental", "tutela constitucional", "CF", "Art. 225"],
        ["Direito Ambiental", "competencias", "CF", "Arts. 23, VI e VII, e 24, VI a VIII"],
        ["Direito Ambiental", "politica nacional do meio ambiente", "PNMA", "Arts. 2º a 14"],
        ["Direito Ambiental", "codigo florestal", "FLORESTAL", "Leitura por capítulos"],
        ["Direito Ambiental", "unidade de conservacao", "SNUC", "Leitura integral"],
        ["Direito Ambiental", "responsabilidade ambiental", "CF", "Art. 225, § 3º"],
        ["Direito Ambiental", "responsabilidade ambiental", "PNMA", "Art. 14, § 1º"],
        ["Direito Ambiental", "responsabilidade ambiental", "AMBIENTAL", "Arts. 2º a 4º"],

        // LEGISLAÇÃO PENAL ESPECIAL

        ["Legislação Penal Especial", "crimes hediondos", "HEDIONDOS", "Leitura integral"],
        ["Legislação Penal Especial", "tortura", "TORTURA", "Leitura integral"],
        ["Legislação Penal Especial", "desarmamento", "ARMAS", "Arts. 12 a 21"],
        ["Legislação Penal Especial", "organizacao criminosa", "ORGANIZACAO", "Leitura integral"],
        ["Legislação Penal Especial", "lavagem de capitais", "LAVAGEM", "Leitura integral"],
        ["Legislação Penal Especial", "lei de drogas", "DROGAS", "Arts. 28 a 47 e 48 a 59"],
        ["Legislação Penal Especial", "abuso de autoridade", "ABUSO", "Leitura integral"],
        ["Legislação Penal Especial", "maria da penha", "MARIA", "Leitura integral"],
        ["Legislação Penal Especial", "crimes ambientais", "AMBIENTAL", "Leitura integral"],
        ["Legislação Penal Especial", "prisao temporaria", "TEMPORARIA", "Leitura integral"],
        ["Legislação Penal Especial", "interceptacao telefonica", "INTERCEPTACAO", "Leitura integral"],
        ["Legislação Penal Especial", "estatuto da crianca", "ECA", "Leitura por capítulos"],
        ["Legislação Penal Especial", "henry borel", "HENRY", "Leitura integral"],
        ["Legislação Penal Especial", "execucao penal", "LEP", "Leitura por capítulos"],

        // DIREITOS HUMANOS

        ["Direitos Humanos", "constituicao e direitos humanos", "CF", "Arts. 1º a 5º"]

    ];

    /* =================================================
       MATERIAIS COMPLEMENTARES
    ================================================= */

    const materialRules = [

        ["ECA_EAA_DELTA.pdf", "introducao", "ECA", "Arts. 1º a 6º"],
        ["ECA_EAA_DELTA.pdf", "protecao integral", "ECA", "Arts. 1º a 6º"],
        ["ECA_EAA_DELTA.pdf", "medidas de protecao", "ECA", "Arts. 98 a 102"],
        ["ECA_EAA_DELTA.pdf", "adocao", "ECA", "Arts. 19 a 52-D"],
        ["ECA_EAA_DELTA.pdf", "direito a educacao", "ECA", "Arts. 53 a 59"],
        ["ECA_EAA_DELTA.pdf", "conselho tutelar", "ECA", "Arts. 131 a 140"],
        ["ECA_EAA_DELTA.pdf", "ato infracional", "ECA", "Arts. 103 a 128"],

        ["Execucao_Penal_EAA.pdf", "introducao", "LEP", "Arts. 1º a 4º"],
        ["Execucao_Penal_EAA.pdf", "direitos e deveres", "LEP", "Arts. 38 a 43"],
        ["Execucao_Penal_EAA.pdf", "faltas disciplinares", "LEP", "Arts. 44 a 60"],
        ["Execucao_Penal_EAA.pdf", "progressao", "LEP", "Art. 112"],
        ["Execucao_Penal_EAA.pdf", "regressao", "LEP", "Art. 118"],
        ["Execucao_Penal_EAA.pdf", "remicao", "LEP", "Arts. 126 a 130"],
        ["Execucao_Penal_EAA.pdf", "autorizacao de saida", "LEP", "Arts. 120 a 125"],
        ["Execucao_Penal_EAA.pdf", "livramento condicional", "LEP", "Arts. 131 a 146"],
        ["Execucao_Penal_EAA.pdf", "agravo", "LEP", "Art. 197"],

        ["lei-henry-borel.pdf", "", "HENRY", "Leitura integral"],
        ["prisao-temporaria-aprofundamento.pdf", "", "TEMPORARIA", "Leitura integral"]

    ];

    /* =================================================
       CADASTRO DE ASSOCIAÇÕES
    ================================================= */

    // Índice de vínculos: identificadores têm precedência sobre títulos.
    // Títulos antigos só recuperam vínculos quando são únicos na disciplina.
    const keyId = value => String(value ?? "").trim();
    const topicKey = value => norm(value)
        .replace(/\s+/g, " ")
        .replace(/^(\d+)\.\s*/, "$1.")
        .trim();
    const scopedKey = (subjectId, title) =>
        JSON.stringify([keyId(subjectId), topicKey(title)]);

    function buildAssociationIndex(s) {
        const catalog = Array.isArray(s.contents) ? s.contents : [];
        const registered = Array.isArray(s.legislation) ? s.legislation : [];
        const byId = new Map();
        const byTopic = new Map();
        const byContent = new Map();
        const unresolved = [];
        catalog.forEach(content => {
            const id = keyId(content.id);
            if (!id) return;
            if (!byId.has(id)) byId.set(id, []);
            byId.get(id).push(content);
            if (!topicKey(content.title)) return;
            const key = scopedKey(content.subjectId, content.title);
            if (!byTopic.has(key)) byTopic.set(key, []);
            byTopic.get(key).push(content);
        });
        registered.forEach(item => {
            const id = keyId(item.contentId);
            const subjectId = keyId(item.subjectId);
            let content;
            const exact = byId.get(id);
            if (id && exact) {
                // Nunca usamos o título para contornar um ID existente
                // incorreto ou ambíguo, mesmo que o outro título seja igual.
                if (exact.length === 1 &&
                    keyId(exact[0].subjectId) === subjectId) content = exact[0];
            } else if (subjectId && topicKey(item.topic)) {
                const legacy = byTopic.get(scopedKey(subjectId, item.topic));
                if (legacy?.length === 1) content = legacy[0];
            }
            if (!content) {
                unresolved.push(item);
                return;
            }
            const resolvedId = keyId(content.id);
            if (!byContent.has(resolvedId)) byContent.set(resolvedId, []);
            byContent.get(resolvedId).push(item);
        });
        return {byId, byTopic, byContent, unresolved};
    }

    function getAssociationsForContents(subjectId, contents, s = state()) {
        const index = buildAssociationIndex(s);
        const selected = new Set();
        const subject = keyId(subjectId);
        if (!subject) return [];
        (Array.isArray(contents) ? contents : []).forEach(content => {
            const id = keyId(content.contentId ?? content.id);
            if (id) {
                const exact = index.byId.get(id);
                if (exact?.length === 1 &&
                    keyId(exact[0].subjectId) === subject) selected.add(id);
                return;
            }
            const legacy = index.byTopic.get(scopedKey(subject, content.title));
            if (legacy?.length === 1) selected.add(keyId(legacy[0].id));
        });
        return [...selected].flatMap(id =>
            (index.byContent.get(id) || []).map(item => ({
                ...item, resolvedContentId: id
            }))
        );
    }

    function eligibleSubject(subject) {
        return subject && subject.hasLegislation !== false &&
            !["portugues", "lingua portuguesa", "jurisprudencia"]
                .includes(norm(subject.name));
    }

    function getCoverage(s = state()) {
        const index = buildAssociationIndex(s);
        return {
            subjects: s.subjects.filter(eligibleSubject).map(subject => {
                const contents = s.contents.filter(content =>
                    keyId(content.subjectId) === keyId(subject.id));
                const missing = contents.filter(content =>
                    !(index.byContent.get(keyId(content.id)) || []).length);
                return {
                    subjectId: subject.id,
                    subject: subject.name,
                    total: contents.length,
                    linked: contents.length - missing.length,
                    missing
                };
            }),
            unresolved: index.unresolved.length
        };
    }

    function renderCoverage() {
        const report = getCoverage();
        const total = report.subjects.reduce((sum, row) => sum + row.total, 0);
        const linked = report.subjects.reduce((sum, row) => sum + row.linked, 0);
        return `
            <div class="panel">
                <h2>Cobertura por conteúdo</h2>
                <p>${linked} de ${total} conteúdos com pelo menos uma associação cadastrada.</p>
                <small>Conteúdos sem vínculo podem ser teóricos ou exigir associação manual.
                Nenhuma associação é removida automaticamente.</small>
                ${report.unresolved ? `<p>${report.unresolved} vínculo(s) antigo(s) sem conteúdo identificável.
                Os registros foram preservados.</p>` : ""}
                ${report.subjects.filter(row => row.total).map(row => `
                    <details class="content-card mt-10">
                        <summary>${esc(row.subject)} — ${row.linked}/${row.total} vinculados</summary>
                        ${row.missing.length ? `
                            <ul>
                                ${row.missing.map(content => `
                                    <li style="margin:8px 0">
                                        ${esc(content.title)}
                                        <button type="button" class="secondary-button"
                                            data-law-link-content="${esc(content.id)}">Vincular</button>
                                    </li>`).join("")}
                            </ul>` : "<p>Todos os conteúdos estão vinculados.</p>"}
                    </details>`).join("")}
            </div>
        `;
    }

    function addAssociation(content, lawKey, articles) {

        const law = laws[lawKey];

        if (!law || !content) return false;

        const s = state();

        const exists = getAssociationsForContents(
            content.subjectId, [content], s
        ).some(item =>
            (item.lawKey === lawKey || norm(item.law) === norm(law.name)) &&
            norm(item.articles) === norm(articles)
        );

        if (exists) return false;

        s.legislation.push({

            id: DS.uid(),

            contentId: content.id,

            subjectId: content.subjectId,

            topic: content.title,

            lawKey,

            law: law.name,

            articles,

            url: law.url,

            completed: false,

            completedAt: null,

            minutes: 0,

            notes: "",

            createdAt: DS.today()

        });

        return true;
    }

    /* =================================================
       IMPORTAÇÃO AUTOMÁTICA
    ================================================= */

    function importAssociations() {

        const s = state();

        if (!s.contents.length) {

            DS.notify(
                "Importe primeiro os conteúdos dos PDFs.",
                "error"
            );

            return;
        }

        let added = 0;

        s.contents.forEach(content => {

            const subject = s.subjects.find(
                item => item.id === content.subjectId
            );

            if (!subject) return;

            if (
                subject.hasLegislation === false ||
                norm(subject.name) === "portugues" ||
                norm(subject.name) === "lingua portuguesa"
            ) return;

            const title = norm(content.title);
            const subtitle = norm(content.subtitle);

            const material = s.materials.find(
                item => item.id === content.materialId
            );

            rules.forEach(rule => {

                const [
                    subjectName,
                    keyword,
                    lawKey,
                    articles
                ] = rule;

                if (
                    norm(subject.name) === norm(subjectName) &&
                    (
                        title.includes(norm(keyword)) ||
                        // Reutiliza a regra já cadastrada para PNMA quando
                        // a lei é nomeada explicitamente no subtítulo.
                        (lawKey === "PNMA" &&
                         norm(keyword) === "politica nacional do meio ambiente" &&
                         subtitle.includes(norm(keyword)))
                    )
                ) {

                    if (
                        addAssociation(
                            content,
                            lawKey,
                            articles
                        )
                    ) added++;

                }

            });

            materialRules.forEach(rule => {

                const [
                    filename,
                    keyword,
                    lawKey,
                    articles
                ] = rule;

                if (
                    norm(material?.filename) === norm(filename) &&
                    title.includes(norm(keyword))
                ) {

                    if (
                        addAssociation(
                            content,
                            lawKey,
                            articles
                        )
                    ) added++;

                }

            });

        });

        DS.commit(
            `${added} novas associações de lei seca cadastradas.`
        );

    }

    /* =================================================
       ESTATÍSTICAS
    ================================================= */

    function getStatistics() {

        const items = state().legislation;

        const completed = items.filter(
            item => item.completed === true
        ).length;

        return {

            total: items.length,

            completed,

            pending: items.length - completed,

            percent: items.length
                ? Math.round(completed / items.length * 100)
                : 0

        };

    }

    /* =================================================
       CONCLUSÃO MANUAL
    ================================================= */

    function toggleCompleted(id, completed) {
        const item = state().legislation.find(entry => String(entry.id) === String(id));
        if (!item) return false;
        const next = Boolean(completed);
        if (Boolean(item.completed) === next) return true;
        const bounds = parseArticleRange(item.articles);
        return persistReading(item, next, bounds ? (next ? [bounds] : []) : undefined,
            next ? "Leitura da legislação concluída." : "Leitura reaberta.");
    }

    /* =================================================
       CADASTRO MANUAL
    ================================================= */

    function addManual(event) {

        event.preventDefault();

        const contentId = $("law-content").value;

        const lawKey = $("law-select").value;

        const articles = $("law-articles").value.trim();

        const content = state().contents.find(
            item => item.id === contentId
        );

        if (!content || !laws[lawKey] || !articles) {

            DS.notify(
                "Preencha todos os campos.",
                "error"
            );

            return;
        }

        if (!addAssociation(content, lawKey, articles)) {

            DS.notify(
                "Associação já cadastrada.",
                "error"
            );

            return;
        }

        DS.commit("Associação cadastrada.");

    }

    function renderContentOptions(subjectId) {

        const select = $("law-content");

        if (!select) return;

        select.innerHTML = `

            <option value="">
                Selecione o conteúdo
            </option>

            ${state().contents
                .filter(item => item.subjectId === subjectId)
                .map(item => `

                    <option value="${esc(item.id)}">
                        ${esc(item.title)}
                    </option>

                `).join("")}

        `;

    }

    /* =================================================
       ANOTAÇÕES
    ================================================= */

    function saveNotes(id) {

        const item = state().legislation.find(
            entry => entry.id === id
        );

        if (!item) return;

        const notes = prompt(
            "Anotações sobre a leitura:",
            item.notes || ""
        );

        if (notes === null) return;

        item.notes = notes.trim();

        DS.commit("Anotações salvas.");

    }

    /* =================================================
       RENDERIZAÇÃO DOS REGISTROS
    ================================================= */

    const lawOpenGroups = new Map();

    function rememberLawGroups(container) {
        if (!container) return;
        container.querySelectorAll("details[data-law-group]").forEach(details => {
            lawOpenGroups.set(details.dataset.lawGroup,details.open);
        });
    }

    function groupLibraryReadings(items, s = state()) {
        const index = buildAssociationIndex(s);
        const resolved = new Map();
        for (const [contentId, readings] of index.byContent) {
            const content = index.byId.get(contentId)?.[0];
            if (content) readings.forEach(item=>resolved.set(item,content));
        }
        const subjects = new Map((s.subjects || []).map((subject,order)=>
            [keyId(subject.id),{subject,order}]));
        const contentOrder = new Map((s.contents || []).map((content,order)=>[content,order]));
        const groups = new Map();
        items.forEach(item => {
            const subjectId = keyId(item.subjectId);
            const known = subjects.get(subjectId);
            let group = groups.get(subjectId);
            if (!group) {
                group = {
                    key:JSON.stringify(["discipline",subjectId]),
                    subjectId,name:known?.subject?.name || "Disciplina não identificada",
                    order:known?.order ?? Number.MAX_SAFE_INTEGER,
                    contents:new Map(),total:0,completed:0
                };
                groups.set(subjectId,group);
            }
            const content = resolved.get(item);
            // Identificadores são essenciais para distinguir PDFs diferentes
            // com títulos iguais. Vínculos antigos sem resolução ficam separados.
            const id = keyId(item.contentId);
            const contentKey = JSON.stringify(["content",subjectId,
                content ? "resolved" : id ? "unresolved-id" : "unresolved-title",
                content ? keyId(content.id) : id || topicKey(item.topic),
                content || !id ? "" : topicKey(item.topic)]);
            let topic = group.contents.get(contentKey);
            if (!topic) {
                topic = {
                    key:contentKey,title:content?.title || item.topic || "Conteúdo sem título",
                    order:content ? contentOrder.get(content) ?? Number.MAX_SAFE_INTEGER :
                        Number.MAX_SAFE_INTEGER,
                    unresolved:!content,items:[],completed:0,
                    materialId:content?.materialId ?? null
                };
                group.contents.set(contentKey,topic);
            }
            topic.items.push(item);
            group.total++;
            if (item.completed === true) {topic.completed++;group.completed++;}
        });
        return [...groups.values()].sort((a,b)=>a.order-b.order).map(group=>({
            ...group,contents:[...group.contents.values()].sort((a,b)=>a.order-b.order)
        }));
    }

    function groupOpenAttribute(key) {
        return lawOpenGroups.get(key) === true ? " open" : "";
    }

    function renderGroupedCards(items, subjectFilter, s = state()) {
        const groups = groupLibraryReadings(items,s);
        const countLabel = (complete,total) => complete + "/" + total +
            (total === 1 ? " leitura concluída" : " leituras concluídas");

        const contentHTML = (group, topic) => {
            const duplicate = group.contents.some(other =>
                other.key !== topic.key && topicKey(other.title) === topicKey(topic.title));
            const material = duplicate ? (s.materials || []).find(item =>
                topic.materialId != null && keyId(item.id) === keyId(topic.materialId)) : null;
            return `
                <details class="content-card mt-10" data-law-group="${esc(topic.key)}"${groupOpenAttribute(topic.key)}>
                    <summary style="display:list-item;list-style:revert;cursor:pointer;padding:4px 0;line-height:1.55">
                        <strong>${esc(topic.title)}</strong>
                        <small style="display:block;margin-left:1.15em;color:inherit;opacity:.8">
                            ${esc(countLabel(topic.completed,topic.items.length))}
                            ${material ? " — " + esc(material.filename || material.name || "") : ""}
                            ${topic.unresolved ? " — vínculo antigo sem conteúdo identificado" : ""}
                        </small>
                    </summary>
                    <div class="mt-10">${topic.items.map(renderLawCard).join("")}</div>
                </details>`;
        };

        return `<p><small>${items.length} ${items.length === 1 ? "leitura encontrada" : "leituras encontradas"}.
            Selecione a seta para expandir o conteúdo.</small></p>` +
            groups.map(group => {
                const contents = group.contents.map(topic=>contentHTML(group,topic)).join("");
                // Ao escolher uma disciplina no filtro, mostre diretamente seus
                // conteúdos recolhíveis, sem um nível extra de navegação.
                if (subjectFilter) return contents;
                return `
                    <details class="content-card mt-10" data-law-group="${esc(group.key)}"${groupOpenAttribute(group.key)}>
                        <summary style="display:list-item;list-style:revert;cursor:pointer;padding:4px 0;line-height:1.55">
                            <strong>${esc(group.name)}</strong>
                            <small style="display:block;margin-left:1.15em;color:inherit;opacity:.8">
                                ${group.contents.length} ${group.contents.length === 1 ? "conteúdo" : "conteúdos"} —
                                ${esc(countLabel(group.completed,group.total))}
                            </small>
                        </summary>
                        <div class="mt-10">${contents}</div>
                    </details>`;
            }).join("");
    }

    function renderLawCard(item) {

            const progress = getArticleProgress(item);
            const links = getReadingLinks(item);
            const officialUrl = links?.articleUrl || links?.fullUrl || "";

            return `

                <article class="legislation-card">

                    <div class="section-header">

                        <h3>${esc(item.law)}</h3>

                        <span class="badge ${
                            item.completed
                                ? "status-completed"
                                : "status-pending"
                        }">

                            ${
                                item.completed
                                    ? "Concluído"
                                    : "Pendente"
                            }

                        </span>

                    </div>

                    <p class="text-gold">
                        ${esc(DS.subjectName(item.subjectId))}
                    </p>

                    <p>
                        <strong>Conteúdo:</strong>
                        ${esc(item.topic)}
                    </p>

                    <p>
                        <strong>Leitura:</strong>
                        ${esc(item.articles)}
                    </p>
                    ${progress ? `<p><small>Progresso: ${progress.read}/${progress.total} números de artigos registrados.
                        ${progress.remaining ? `Próximo trecho pendente: ${esc(formatArticleRange(progress.pending[0].start,progress.pending[0].end))}.` : ""}
                        </small></p>` : ""}

                    <label class="task-completion mt-10">

                        <input
                            type="checkbox"
                            data-law-completed="${esc(item.id)}"
                            ${item.completed ? "checked" : ""}
                            style="
                                appearance:auto;
                                width:22px;
                                height:22px;
                                accent-color:#36b584;
                                cursor:pointer;
                            ">

                        <span>
                            Leitura finalizada
                        </span>

                    </label>

                    ${item.notes ? `

                        <div class="content-card mt-10">

                            <strong>Anotações</strong>

                            <p>${esc(item.notes)}</p>

                        </div>

                    ` : ""}

                    <div class="card-actions">

                        ${officialUrl ? `

                            <a
                                class="primary-button"
                                href="${esc(officialUrl)}"
                                target="_blank"
                                rel="noopener noreferrer">

                                Ler no Planalto

                            </a>

                        ` : ""}

                        ${links?.articleUrl ? `
                            <a class="secondary-button"
                                href="${esc(links.fullUrl)}"
                                target="_blank" rel="noopener noreferrer">
                                Lei completa
                            </a>
                            <small>O navegador tenta localizar ${esc(links.firstArticle)}.</small>
                        ` : ""}
                        <button
                            type="button"
                            class="secondary-button"
                            data-law-notes="${esc(item.id)}">

                            Anotações

                        </button>

                    </div>

                </article>

            `;

    }

    function renderCards() {

        const root = $("law-cards");

        if (!root) return;
        rememberLawGroups(root);

        const subjectId = $("law-filter-subject").value;

        const status = $("law-filter-status").value;

        const search = norm($("law-search").value);

        const items = state().legislation.filter(item => {

            if (
                subjectId &&
                keyId(item.subjectId) !== keyId(subjectId)
            ) return false;

            if (
                status === "completed" &&
                !item.completed
            ) return false;

            if (
                status === "pending" &&
                item.completed
            ) return false;

            return norm(
                item.topic + " " +
                item.law + " " +
                item.articles
            ).includes(search);

        });

        if (!items.length) {

            root.innerHTML = `

                <div class="empty-state">
                    Nenhuma legislação encontrada.
                </div>

            `;

            return;

        }

        root.innerHTML = renderGroupedCards(items,subjectId);

        root.querySelectorAll(
            "[data-law-completed]"
        ).forEach(input => {

            input.addEventListener("change", () => {

                if (!toggleCompleted(
                    input.dataset.lawCompleted,
                    input.checked
                )) input.checked = !input.checked;

            });

        });

        root.querySelectorAll(
            "[data-law-notes]"
        ).forEach(button => {

            button.addEventListener("click", () => {

                saveNotes(button.dataset.lawNotes);

            });

        });

    }

    /* =================================================
       PÁGINA PRINCIPAL
    ================================================= */

    function render() {

        const root = $("legislation-list");

        if (!root) return;
        rememberLawGroups($("law-cards"));

        const stats = getStatistics();

        const previousSubject =
            $("law-filter-subject")?.value || "";

        const previousStatus =
            $("law-filter-status")?.value || "";

        const previousSearch =
            $("law-search")?.value || "";

        const subjects = state().subjects.filter(
            item =>
                item.hasLegislation !== false &&
                !["portugues", "lingua portuguesa", "jurisprudencia"]
                    .includes(norm(item.name))
        );

        const subjectOptions = subjects.map(item => `

            <option value="${esc(item.id)}">
                ${esc(item.name)}
            </option>

        `).join("");

        root.innerHTML = `

            <div class="panel">

                <h2>Lei Seca Inteligente</h2>

                <p>
                    Legislação vinculada aos conteúdos
                    dos seus materiais de estudo.
                </p>

                <div class="result-grid mt-20">

                    <div class="result-item">
                        <small>Leituras cadastradas</small>
                        <h3>${stats.total}</h3>
                    </div>

                    <div class="result-item">
                        <small>Concluídas</small>
                        <h3 class="correct">
                            ${stats.completed}
                        </h3>
                    </div>

                    <div class="result-item">
                        <small>Pendentes</small>
                        <h3>${stats.pending}</h3>
                    </div>

                    <div class="result-item">
                        <small>Progresso</small>
                        <h3 class="text-gold">
                            ${stats.percent}%
                        </h3>
                    </div>

                </div>

                <div class="progress-track mt-20">

                    <div
                        class="progress-fill"
                        style="width:${stats.percent}%">

                    </div>

                </div>

                <button
                    id="import-law"
                    type="button"
                    class="primary-button mt-20">

                    Importar associações de lei seca

                </button>

            </div>

            ${renderCoverage()}

            <div class="panel">

                <h2>Vincular legislação manualmente</h2>

                <form id="law-form">

                    <label>Disciplina</label>

                    <select id="law-subject" required>

                        <option value="">
                            Selecione
                        </option>

                        ${subjectOptions}

                    </select>

                    <label>Conteúdo do PDF</label>

                    <select id="law-content" required>

                        <option value="">
                            Selecione a disciplina
                        </option>

                    </select>

                    <label>Legislação</label>

                    <select id="law-select" required>

                        <option value="">
                            Selecione
                        </option>

                        ${Object.entries(laws).map(
                            ([key, law]) => `

                                <option value="${esc(key)}">
                                    ${esc(law.name)}
                                </option>

                            `
                        ).join("")}

                    </select>

                    <label>Artigos para estudo</label>

                    <input
                        id="law-articles"
                        required
                        placeholder="Ex.: Arts. 13 a 25">

                    <button
                        type="submit"
                        class="primary-button mt-10">

                        Vincular legislação

                    </button>

                </form>

            </div>

            <div class="panel">

                <h2>Minha legislação</h2>

                <div class="settings-grid">

                    <div>

                        <label>Disciplina</label>

                        <select id="law-filter-subject">

                            <option value="">
                                Todas
                            </option>

                            ${subjectOptions}

                        </select>

                    </div>

                    <div>

                        <label>Situação</label>

                        <select id="law-filter-status">

                            <option value="">
                                Todas
                            </option>

                            <option value="pending">
                                Pendentes
                            </option>

                            <option value="completed">
                                Concluídas
                            </option>

                        </select>

                    </div>

                    <div>

                        <label>Pesquisar</label>

                        <input
                            id="law-search"
                            placeholder="Lei, artigo ou assunto">

                    </div>

                </div>

                <div id="law-cards" class="mt-20"></div>

            </div>

        `;

        root.querySelectorAll("[data-law-link-content]").forEach(button => {
            button.addEventListener("click", () => {
                const content = state().contents.find(item =>
                    keyId(item.id) === button.dataset.lawLinkContent);
                if (!content) return;
                $("law-subject").value = content.subjectId;
                renderContentOptions(content.subjectId);
                $("law-content").value = content.id;
                $("law-select").focus();
                $("law-form").scrollIntoView({block: "start", behavior: "smooth"});
            });
        });

        $("law-filter-subject").value = previousSubject;
        $("law-filter-status").value = previousStatus;
        $("law-search").value = previousSearch;

        $("import-law").addEventListener(
            "click",
            importAssociations
        );

        $("law-form").addEventListener(
            "submit",
            addManual
        );

        $("law-subject").addEventListener(
            "change",
            event => renderContentOptions(
                event.target.value
            )
        );

        $("law-filter-subject").addEventListener(
            "change",
            renderCards
        );

        $("law-filter-status").addEventListener(
            "change",
            renderCards
        );

        $("law-search").addEventListener(
            "input",
            renderCards
        );

        renderCards();

    }

    /* =================================================
       INICIALIZAÇÃO
    ================================================= */

    function init() {

        if (initialized || !window.DeltaStudy) return;

        DS = window.DeltaStudy;

        if (!DS.getState()) return;

        initialized = true;

        renderRateSettings();
        render();

        document.addEventListener(

            "delta:updated",

            render

        );

        document.addEventListener(

            "delta:page",

            event => {

                if (event.detail?.page === "settings") renderRateSettings();
                if (event.detail?.page === "legislation") {

                    render();

                }

            }

        );

    }

    window.DeltaLegislation = {
        version: "1.4.0",
        getReadingRate, parseArticleRange, formatArticleRange, mergeRanges, subtractRanges,
        getArticleProgress, getSegmentProgress, setSegmentProgress,
        getReadingLinks,
        getAssociationsForContents,
        getCoverage,

        init,

        render,

        laws,

        rules,

        importAssociations,

        getStatistics,

        toggleCompleted

    };

    document.addEventListener(
        "delta:ready",
        init
    );

    if (document.readyState === "complete") {

        init();

    }

})();

/* =====================================================
   FIM — LEGISLATION.JS
===================================================== */
