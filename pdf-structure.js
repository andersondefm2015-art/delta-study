
/* =====================================================
   DELTA STUDY
   Missão 17.9.3 — Organização inteligente de sumários
   Versão 1.0.0
===================================================== */

(() => {
    'use strict';

    const VERSION = '1.0.0';

    const normalize = value =>
        String(value || '').replace(/\s+/g, ' ').trim();

    /* Validar entradas do sumário */

    function prepareEntries(entries, totalPages) {

        return (entries || [])
            .map((entry, index) => ({
                id: 'pdf-topic-' + index,
                title: normalize(entry.title),
                page: Number(entry.page),
                level: Math.max(
                    0,
                    Math.floor(Number(entry.level) || 0)
                ),
                source: entry.source || 'unknown',
                originalIndex: index
            }))
            .filter(entry =>
                entry.title &&
                Number.isInteger(entry.page) &&
                entry.page >= 1 &&
                entry.page <= totalPages
            );

    }

    /* Construir árvore hierárquica */

    function buildTree(entries, totalPages) {

        const prepared = prepareEntries(
            entries,
            totalPages
        );

        const roots = [];
        const stack = [];

        for (const entry of prepared) {

            const node = {
                ...entry,
                startPage: entry.page,
                endPage: entry.page,
                children: [],
                warnings: []
            };

            while (
                stack.length &&
                stack[stack.length - 1].level >= node.level
            ) {
                stack.pop();
            }

            if (stack.length) {

                stack[stack.length - 1]
                    .children.push(node);

            } else {

                roots.push(node);

            }

            stack.push(node);

        }

        return roots;

    }

    /* Calcular intervalos respeitando a hierarquia */

    function assignRanges(nodes, parentEnd) {

        for (let i = 0; i < nodes.length; i++) {

            const node = nodes[i];
            const next = nodes[i + 1];

            let end = parentEnd;

            if (next) {

                if (next.startPage > node.startPage) {

                    end = Math.min(
                        parentEnd,
                        next.startPage - 1
                    );

                } else {

                    end = node.startPage;

                    node.warnings.push(
                        'Tópicos na mesma página ou fora de ordem.'
                    );

                }

            }

            if (end < node.startPage) {

                node.warnings.push(
                    'Intervalo incompatível com o capítulo superior.'
                );

            }

            node.endPage = Math.max(
                node.startPage,
                end
            );

            node.totalPages =
                node.endPage - node.startPage + 1;

            node.requiresReview = true;

            assignRanges(
                node.children,
                node.endPage
            );

            if (node.children.some(child =>
                child.startPage < node.startPage ||
                child.endPage > node.endPage
            )) {

                node.warnings.push(
                    'Existem subtópicos fora do intervalo do capítulo.'
                );

            }

        }

        return nodes;

    }

    /* Transformar árvore em lista */

    function flatten(nodes, depth = 0) {

        const result = [];

        for (const node of nodes || []) {

            result.push({
                ...node,
                depth
            });

            result.push(
                ...flatten(node.children, depth + 1)
            );

        }

        return result;

    }

    /* Obter todos os subtítulos */

    function collectSubtitles(node) {

        return flatten(node.children)
            .map(child => child.title);

    }

    /* Criar conteúdo compatível com a biblioteca */

    function toContent(node, includeSubtitles = true) {

        return {

            sourceId: node.id,

            title: node.title,

            subtitle: includeSubtitles
                ? collectSubtitles(node).join('; ')
                : '',

            startPage: node.startPage,

            endPage: node.endPage,

            totalPages:
                node.endPage - node.startPage + 1,

            level: node.level,

            selected: true,

            requiresReview: true,

            warnings: [...node.warnings],

            subtopics: includeSubtitles
                ? node.children
                : []

        };

    }

    /* Selecionar apenas capítulos principais */

    function simplifiedMode(tree) {

        return tree.map(node =>
            toContent(node, false)
        );

    }

    /* Capítulos com subtítulos agrupados */

    function hierarchicalMode(tree) {

        return tree.map(node =>
            toContent(node, true)
        );

    }

    /* Selecionar tópicos terminais */

    function detailedMode(tree) {

        return flatten(tree)
            .filter(node => !node.children.length)
            .map(node => toContent(node, false));

    }

    /* Seleção personalizada */

    function customMode(tree, selectedIds = []) {

        const selected = new Set(selectedIds);

        return flatten(tree)
            .filter(node => selected.has(node.id))
            .map(node => toContent(node, true));

    }

    /* Contar páginas únicas, sem duplicidade */

    function countUniquePages(contents) {

        const intervals = (contents || [])
            .filter(item => item.selected !== false)
            .map(item => ({
                start: Number(item.startPage),
                end: Number(item.endPage)
            }))
            .filter(item =>
                Number.isInteger(item.start) &&
                Number.isInteger(item.end) &&
                item.start >= 1 &&
                item.end >= item.start
            )
            .sort((a, b) => a.start - b.start);

        if (!intervals.length) return 0;

        let total = 0;
        let current = {...intervals[0]};

        for (const item of intervals.slice(1)) {

            if (item.start <= current.end + 1) {

                current.end = Math.max(
                    current.end,
                    item.end
                );

            } else {

                total += current.end - current.start + 1;
                current = {...item};

            }

        }

        return total + current.end - current.start + 1;

    }

    /* Verificar sobreposição de páginas */

    function findOverlaps(contents) {

        const overlaps = [];

        const sorted = (contents || [])
            .filter(item => item.selected !== false)
            .slice()
            .sort((a, b) =>
                a.startPage - b.startPage
            );

        for (let i = 0; i < sorted.length; i++) {

            for (let j = i + 1; j < sorted.length; j++) {

                const first = sorted[i];
                const second = sorted[j];

                if (second.startPage > first.endPage) {
                    break;
                }

                overlaps.push({

                    first: first.title,

                    second: second.title,

                    startPage: Math.max(
                        first.startPage,
                        second.startPage
                    ),

                    endPage: Math.min(
                        first.endPage,
                        second.endPage
                    )

                });

            }

        }

        return overlaps;

    }

    /* Estatísticas da estrutura */

    function getStatistics(tree) {

        const all = flatten(tree);

        return {

            chapters: tree.length,

            subtopics: all.length - tree.length,

            totalEntries: all.length,

            maxDepth: all.length
                ? Math.max(...all.map(item => item.depth))
                : 0,

            uniquePages: countUniquePages(tree),

            warnings: all.reduce(
                (total, item) =>
                    total + item.warnings.length,
                0
            )

        };

    }

    /* Organizar resultado do extrator */

    function organize(summary) {

        if (
            !summary ||
            !Array.isArray(summary.entries) ||
            !Number.isInteger(summary.totalPages) ||
            summary.totalPages < 1
        ) {

            throw new Error(
                'Resultado do sumário inválido.'
            );

        }

        const tree = assignRanges(

            buildTree(
                summary.entries,
                summary.totalPages
            ),

            summary.totalPages

        );

        return {

            version: VERSION,

            title: summary.title || '',

            totalPages: summary.totalPages,

            source: summary.source,

            tree,

            statistics: getStatistics(tree),

            modes: {

                simplified: simplifiedMode(tree),

                hierarchical: hierarchicalMode(tree),

                detailed: detailedMode(tree)

            },

            requiresConfirmation: true

        };

    }

    /* Gerar prévia de importação */

    function createPreview(
        structure,
        mode = 'hierarchical',
        selectedIds = []
    ) {

        let contents;

        switch (mode) {

            case 'simplified':

                contents = simplifiedMode(
                    structure.tree
                );

                break;

            case 'detailed':

                contents = detailedMode(
                    structure.tree
                );

                break;

            case 'custom':

                contents = customMode(
                    structure.tree,
                    selectedIds
                );

                break;

            default:

                mode = 'hierarchical';

                contents = hierarchicalMode(
                    structure.tree
                );

        }

        const overlaps = findOverlaps(contents);

        const warnings = [];

        if (overlaps.length) {

            warnings.push(
                'Existem intervalos sobrepostos. ' +
                'Confira antes de importar.'
            );

        }

        if (!contents.length) {

            warnings.push(
                'Nenhum conteúdo selecionado.'
            );

        }

        if (structure.statistics.warnings) {

            warnings.push(
                'Existem avisos na estrutura hierárquica.'
            );

        }

        return {

            mode,

            contents,

            totalContents: contents.length,

            uniquePages: countUniquePages(contents),

            overlaps,

            warnings,

            requiresConfirmation: true

        };

    }

    /* Interface pública */

    window.DeltaPDFStructure = {

        version: VERSION,

        prepareEntries,

        buildTree,

        assignRanges,

        flatten,

        collectSubtitles,

        simplifiedMode,

        hierarchicalMode,

        detailedMode,

        customMode,

        countUniquePages,

        findOverlaps,

        getStatistics,

        organize,

        createPreview

    };

    console.info(
        '[Delta Study] PDF Structure ' +
        VERSION +
        ' carregado.'
    );

})();
