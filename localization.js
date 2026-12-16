
/* ==========================================================
   DELTA STUDY
   MISSÃO 17.3.3.2
   LOCALIZAÇÃO E PADRONIZAÇÃO ORTOGRÁFICA
   Português brasileiro
   Versão 1.0.0
   ========================================================== */

(() => {
    "use strict";

    const VERSION = "1.0.0";

    let initialized = false;
    let observer = null;
    let scheduled = false;
    let corrections = 0;

    /* ======================================================
       01 - DICIONÁRIO DE CORREÇÕES
       ====================================================== */

    const dictionary = {

        // A

        "acao": "ação",
        "acoes": "ações",
        "acuracia": "acurácia",
        "administracao": "administração",
        "alteracao": "alteração",
        "alteracoes": "alterações",
        "analise": "análise",
        "analises": "análises",
        "analisara": "analisará",
        "aplicacao": "aplicação",
        "aprovacao": "aprovação",
        "aprovacoes": "aprovações",
        "aprovavel": "aprovável",
        "area": "área",
        "areas": "áreas",
        "ate": "até",
        "atencao": "atenção",
        "atraves": "através",
        "atualizacao": "atualização",
        "atualizacoes": "atualizações",
        "automatico": "automático",
        "automatica": "automática",
        "automaticos": "automáticos",
        "automaticas": "automáticas",
        "automaticamente": "automaticamente",
        "avaliacao": "avaliação",
        "avaliacoes": "avaliações",
        "avancado": "avançado",
        "avancada": "avançada",
        "avanco": "avanço",

        // B

        "basico": "básico",
        "basica": "básica",
        "bibliografico": "bibliográfico",

        // C

        "cabecalho": "cabeçalho",
        "calculo": "cálculo",
        "calculos": "cálculos",
        "calendario": "calendário",
        "calendarios": "calendários",
        "caracteristica": "característica",
        "caracteristicas": "características",
        "catalogo": "catálogo",
        "classificacao": "classificação",
        "codigo": "código",
        "codigos": "códigos",
        "combinacao": "combinação",
        "comentario": "comentário",
        "comentarios": "comentários",
        "comparacao": "comparação",
        "competencia": "competência",
        "competencias": "competências",
        "complementacao": "complementação",
        "composicao": "composição",
        "comunicacao": "comunicação",
        "conclusao": "conclusão",
        "conclusoes": "conclusões",
        "conexao": "conexão",
        "configuracao": "configuração",
        "configuracoes": "configurações",
        "confirmacao": "confirmação",
        "constancia": "constância",
        "conteudo": "conteúdo",
        "conteudos": "conteúdos",
        "correcao": "correção",
        "correcoes": "correções",
        "criterio": "critério",
        "criterios": "critérios",
        "critico": "crítico",
        "critica": "crítica",

        // D

        "decisao": "decisão",
        "decisoes": "decisões",
        "definicao": "definição",
        "demonstracao": "demonstração",
        "descricao": "descrição",
        "descricoes": "descrições",
        "diagnostico": "diagnóstico",
        "diagnosticos": "diagnósticos",
        "diferenca": "diferença",
        "diferencas": "diferenças",
        "disponivel": "disponível",
        "disponiveis": "disponíveis",
        "distribuicao": "distribuição",
        "divisao": "divisão",
        "dominio": "domínio",
        "dominios": "domínios",
        "duvida": "dúvida",
        "duvidas": "dúvidas",
        "duracao": "duração",

        // E

        "edicao": "edição",
        "eficiencia": "eficiência",
        "elegivel": "elegível",
        "estatistica": "estatística",
        "estatisticas": "estatísticas",
        "estrategia": "estratégia",
        "estrategias": "estratégias",
        "estrategico": "estratégico",
        "estrategica": "estratégica",
        "estrategicos": "estratégicos",
        "estrategicas": "estratégicas",
        "evolucao": "evolução",
        "excecao": "exceção",
        "excecoes": "exceções",
        "execucao": "execução",
        "exercicio": "exercício",
        "exercicios": "exercícios",
        "exibicao": "exibição",
        "explicacao": "explicação",
        "exportacao": "exportação",

        // F

        "facil": "fácil",
        "frequencia": "frequência",
        "frequencias": "frequências",
        "funcao": "função",
        "funcoes": "funções",

        // G

        "geracao": "geração",
        "grafico": "gráfico",
        "graficos": "gráficos",

        // H

        "historico": "histórico",
        "historicos": "históricos",
        "horario": "horário",
        "horarios": "horários",
        "horaria": "horária",
        "horarias": "horárias",
        "habito": "hábito",
        "habitos": "hábitos",

        // I

        "identificacao": "identificação",
        "imediato": "imediato",
        "importacao": "importação",
        "indice": "índice",
        "indices": "índices",
        "informacao": "informação",
        "informacoes": "informações",
        "inicio": "início",
        "integracao": "integração",
        "integracoes": "integrações",
        "inteligencia": "inteligência",
        "interpretacao": "interpretação",
        "invalido": "inválido",
        "invalida": "inválida",

        // J

        "juridico": "jurídico",
        "juridica": "jurídica",
        "juridicos": "jurídicos",
        "juridicas": "jurídicas",
        "jurisprudencia": "jurisprudência",
        "jurisprudencias": "jurisprudências",

        // L

        "legislacao": "legislação",
        "legislacoes": "legislações",
        "liquido": "líquido",
        "liquidos": "líquidos",
        "logica": "lógica",

        // M

        "maximo": "máximo",
        "maxima": "máxima",
        "media": "média",
        "medias": "médias",
        "metodo": "método",
        "metodos": "métodos",
        "metrica": "métrica",
        "metricas": "métricas",
        "minimo": "mínimo",
        "minima": "mínima",
        "missao": "missão",
        "missoes": "missões",
        "modulo": "módulo",
        "modulos": "módulos",
        "modificacao": "modificação",
        "motivacao": "motivação",

        // N

        "nao": "não",
        "necessario": "necessário",
        "necessaria": "necessária",
        "notificacao": "notificação",
        "notificacoes": "notificações",
        "numero": "número",
        "numeros": "números",

        // O

        "observacao": "observação",
        "observacoes": "observações",
        "ocorrencia": "ocorrência",
        "ocorrencias": "ocorrências",
        "opcao": "opção",
        "opcoes": "opções",
        "operacao": "operação",
        "organizacao": "organização",
        "orientacao": "orientação",

        // P

        "padrao": "padrão",
        "padroes": "padrões",
        "padronizacao": "padronização",
        "pagina": "página",
        "paginas": "páginas",
        "parametro": "parâmetro",
        "parametros": "parâmetros",
        "pendencia": "pendência",
        "pendencias": "pendências",
        "periodo": "período",
        "periodos": "períodos",
        "periodico": "periódico",
        "periodica": "periódica",
        "policia": "polícia",
        "pontuacao": "pontuação",
        "pontuacoes": "pontuações",
        "portugues": "português",
        "possivel": "possível",
        "possiveis": "possíveis",
        "pratica": "prática",
        "pratico": "prático",
        "praticas": "práticas",
        "praticos": "práticos",
        "precisao": "precisão",
        "preparacao": "preparação",
        "previsao": "previsão",
        "principio": "princípio",
        "principios": "princípios",
        "projecao": "projeção",
        "projecoes": "projeções",
        "proporcao": "proporção",
        "protecao": "proteção",
        "proximo": "próximo",
        "proxima": "próxima",
        "proximos": "próximos",
        "proximas": "próximas",
        "publico": "público",
        "publica": "pública",
        "publicos": "públicos",
        "publicas": "públicas",

        // Q

        "questao": "questão",
        "questoes": "questões",

        // R

        "razao": "razão",
        "razoes": "razões",
        "recomendacao": "recomendação",
        "recomendacoes": "recomendações",
        "redistribuicao": "redistribuição",
        "referencia": "referência",
        "referencias": "referências",
        "relacao": "relação",
        "relacoes": "relações",
        "relatorio": "relatório",
        "relatorios": "relatórios",
        "reposicao": "reposição",
        "resolucao": "resolução",
        "resolucoes": "resoluções",
        "restricao": "restrição",
        "restricoes": "restrições",
        "revisao": "revisão",
        "revisoes": "revisões",

        // S

        "secao": "seção",
        "secoes": "seções",
        "selecao": "seleção",
        "sera": "será",
        "serao": "serão",
        "sessao": "sessão",
        "sessoes": "sessões",
        "sincronizacao": "sincronização",
        "situacao": "situação",
        "situacoes": "situações",
        "solucao": "solução",
        "solucoes": "soluções",
        "subtitulo": "subtítulo",
        "subtitulos": "subtítulos",
        "sugestao": "sugestão",
        "sugestoes": "sugestões",
        "sumario": "sumário",
        "sumula": "súmula",
        "sumulas": "súmulas",

        // T

        "tecnica": "técnica",
        "tecnico": "técnico",
        "tecnicas": "técnicas",
        "tecnicos": "técnicos",
        "teorico": "teórico",
        "teorica": "teórica",
        "teoricos": "teóricos",
        "teoricas": "teóricas",
        "titulo": "título",
        "titulos": "títulos",
        "topico": "tópico",
        "topicos": "tópicos",
        "transicao": "transição",

        // U

        "ultimo": "último",
        "ultima": "última",
        "ultimos": "últimos",
        "ultimas": "últimas",
        "unico": "único",
        "unica": "única",
        "usuario": "usuário",
        "usuarios": "usuários",
        "util": "útil",
        "uteis": "úteis",

        // V

        "validacao": "validação",
        "variavel": "variável",
        "variaveis": "variáveis",
        "versao": "versão",
        "versoes": "versões",
        "visao": "visão",
        "visualizacao": "visualização",
        "vinculo": "vínculo",
        "vinculos": "vínculos"

    };

    /* ======================================================
       02 - EXPRESSÕES ESPECÍFICAS
       ====================================================== */

    const phrases = [

        ["questao(oes)", "questão(ões)"],
        ["pagina(s)", "página(s)"],
        ["revisao(oes)", "revisão(ões)"],
        ["questao(s)", "questão(ões)"],

        ["Como o indice e calculado?",
         "Como o índice é calculado?"],

        ["O diagnostico consulta",
         "O diagnóstico consulta"],

        ["Nenhuma alteracao sera aplicada",
         "Nenhuma alteração será aplicada"],

        ["A aprovacao nesta versao",
         "A aprovação nesta versão"],

        ["Distribuicao estrategica",
         "Distribuição estratégica"],

        ["Proposta adaptativa gerada",
         "Proposta adaptativa gerada"]

    ];

    /* ======================================================
       03 - ELEMENTOS PROTEGIDOS
       ====================================================== */

    const ignoredSelector = [

        "script",
        "style",
        "noscript",
        "textarea",
        "input",
        "pre",
        "code",
        "kbd",
        "samp",
        "svg",
        "canvas",
        "iframe",
        "object",
        "embed",
        "[contenteditable]:not([contenteditable='false'])",
        "[data-no-localization]",
        "[data-user-content]",
        "[data-private-note]"

    ].join(",");

    const allowedAttributes = [

        "title",
        "placeholder",
        "aria-label"

    ];

    /* ======================================================
       04 - PRESERVAÇÃO DE MAIÚSCULAS
       ====================================================== */

    function preserveCase(original, corrected) {

        if (original === original.toUpperCase()) {
            return corrected.toUpperCase();
        }

        if (original === original.toLowerCase()) {
            return corrected.toLowerCase();
        }

        if (
            original.charAt(0) ===
            original.charAt(0).toUpperCase()
        ) {

            return corrected.charAt(0).toUpperCase() +
                corrected.slice(1);

        }

        return corrected;

    }

    function escapeRegex(value) {

        return value.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
        );

    }

    const words = Object.keys(dictionary)
        .filter(key => dictionary[key] !== key)
        .sort((a, b) => b.length - a.length)
        .map(escapeRegex);

    const wordPattern = new RegExp(
        "(^|[^\\p{L}\\p{N}_])(" +
        words.join("|") +
        ")(?=$|[^\\p{L}\\p{N}_])",
        "giu"
    );

    /* ======================================================
       05 - CORREÇÃO DE TEXTO
       ====================================================== */

    function correctText(value) {

        if (typeof value !== "string") {
            return value;
        }

        if (!value.trim()) {
            return value;
        }

        // Protege textos que contenham URLs ou e-mails.

        if (
            /https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.\w+/i
                .test(value)
        ) {
            return value;
        }

        let result = value;

        for (const [original, corrected] of phrases) {

            const pattern = new RegExp(
                escapeRegex(original),
                "gi"
            );

            result = result.replace(
                pattern,
                match => preserveCase(match, corrected)
            );

        }

        result = result.replace(
            wordPattern,
            (match, prefix, word) => {

                const replacement =
                    dictionary[word.toLowerCase()];

                if (!replacement) {
                    return match;
                }

                return prefix +
                    preserveCase(word, replacement);

            }
        );

        return result;

    }

    /* ======================================================
       06 - ESCOPO DA INTERFACE
       ====================================================== */

    const interfaceSelector = [

        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "button",
        "label",
        "summary",
        "th",
        "nav",
        ".sidebar",
        ".notification",
        "#notification",
        "#mentor",
        "#mentor-analysis",
        "#mentor-diagnostics-root",
        "#mentor-adaptive-root"

    ].join(",");

    function isProtected(element) {

        if (!element) {
            return true;
        }

        return Boolean(
            element.closest(ignoredSelector)
        );

    }

    function isInterface(element) {

        if (!element) {
            return false;
        }

        return Boolean(
            element.closest(interfaceSelector)
        );

    }

    /* ======================================================
       07 - CORREÇÃO DOS NÓS DE TEXTO
       ====================================================== */

    function correctNode(node) {

        if (!node || node.nodeType !== 3) {
            return;
        }

        const parent = node.parentElement;

        if (
            isProtected(parent) ||
            !isInterface(parent)
        ) {
            return;
        }

        const original = node.nodeValue;
        const corrected = correctText(original);

        if (original !== corrected) {

            node.nodeValue = corrected;
            corrections++;

        }

    }

    /* ======================================================
       08 - CORREÇÃO DOS ATRIBUTOS VISÍVEIS
       ====================================================== */

    function correctAttributes(element) {

        if (!element || element.nodeType !== 1) {
            return;
        }

        // Permite corrigir placeholders sem alterar
        // os valores digitados nos campos.

        const field = element.matches("input, textarea");

        if (!field && isProtected(element)) {
            return;
        }

        if (
            element.closest(
                "[data-no-localization], " +
                "[data-user-content], " +
                "[data-private-note], " +
                "[contenteditable='true']"
            )
        ) {
            return;
        }

        for (const attribute of allowedAttributes) {

            if (!element.hasAttribute(attribute)) {
                continue;
            }

            const original =
                element.getAttribute(attribute);

            const corrected = correctText(original);

            if (original !== corrected) {

                element.setAttribute(
                    attribute,
                    corrected
                );

                corrections++;

            }

        }

    }

    /* ======================================================
       09 - VARREDURA DA INTERFACE
       ====================================================== */

    function scan(root = document.body) {

        if (!root) {
            return;
        }

        if (root.nodeType === 3) {

            correctNode(root);
            return;

        }

        if (root.nodeType !== 1) {
            return;
        }

        if (isProtected(root)) {

            if (root.matches("input, textarea")) {
                correctAttributes(root);
            }

            return;

        }

        correctAttributes(root);

        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(node) {

                    if (
                        isProtected(node.parentElement) ||
                        !isInterface(node.parentElement)
                    ) {

                        return NodeFilter.FILTER_REJECT;

                    }

                    return NodeFilter.FILTER_ACCEPT;

                }
            }
        );

        let node;

        while ((node = walker.nextNode())) {

            correctNode(node);

        }

        root.querySelectorAll(
            "[title], [placeholder], [aria-label]"
        ).forEach(correctAttributes);

    }

    /* ======================================================
       10 - ATUALIZAÇÃO CONTROLADA
       ====================================================== */

    function refresh() {

        if (!document.body) {
            return;
        }

        if (observer) {
            observer.disconnect();
        }

        try {

            scan(document.body);

        } finally {

            if (observer) {

                observer.observe(document.body, {

                    childList: true,
                    subtree: true,
                    characterData: true,
                    attributes: true,

                    attributeFilter: allowedAttributes

                });

            }

        }

    }

    function scheduleRefresh() {

        if (scheduled) {
            return;
        }

        scheduled = true;

        window.requestAnimationFrame(() => {

            scheduled = false;
            refresh();

        });

    }

    /* ======================================================
       11 - MONITORAMENTO DE CONTEÚDO DINÂMICO
       ====================================================== */

    function installObserver() {

        if (observer) {
            observer.disconnect();
        }

        observer = new MutationObserver(() => {

            scheduleRefresh();

        });

        observer.observe(document.body, {

            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,

            attributeFilter: allowedAttributes

        });

    }

    /* ======================================================
       12 - DIAGNÓSTICO
       ====================================================== */

    function getStatus() {

        return {

            version: VERSION,
            language: "pt-BR",
            initialized,
            dictionarySize: Object.keys(dictionary).length,
            phraseCount: phrases.length,
            corrections,
            observerActive: Boolean(observer)

        };

    }

    /* ======================================================
       13 - INICIALIZAÇÃO
       ====================================================== */

    function init() {

        if (initialized || !document.body) {
            return;
        }

        initialized = true;

        refresh();
        installObserver();

        document.addEventListener(
            "delta:ready",
            scheduleRefresh
        );

        document.addEventListener(
            "delta:updated",
            scheduleRefresh
        );

        document.addEventListener(
            "delta:page",
            scheduleRefresh
        );

        console.info(
            "DELTA STUDY — Localização pt-BR " +
            VERSION +
            " carregada."
        );

    }

    /* ======================================================
       14 - API PÚBLICA
       ====================================================== */

    window.DeltaLocalization = {

        version: VERSION,
        init,
        refresh,
        correctText,
        getStatus

    };

    /* ======================================================
       15 - CARREGAMENTO
       ====================================================== */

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
