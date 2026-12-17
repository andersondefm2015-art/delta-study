
/* =====================================================
   DELTA STUDY
   Missão 17.9.2 — Extração inteligente de sumários
   Versão 1.0.0
===================================================== */

(() => {
    'use strict';

    const VERSION = '1.0.0';

    const reader = () => window.DeltaPDFReader;

    function normalize(value) {

        return String(value || '')
            .replace(/\s+/g, ' ')
            .trim();

    }

    /* Identificar nível do tópico */

    function detectLevel(title) {

        const text = normalize(title);

        const numbered = text.match(
            /^(\d+(?:\.\d+)*)(?:[.)]|\s)/
        );

        if (numbered) {
            return numbered[1].split('.').length - 1;
        }

        if (/^[a-z][.)]\s/i.test(text)) {
            return 1;
        }

        return 0;

    }

    /* Interpretar linha do sumário */

    function parseLine(line) {

        const text = normalize(line);

        if (!text || text.length < 4) {
            return null;
        }

        const match = text.match(
            /^(.+?)(?:\.{2,}|…+|\s+)(\d{1,5})\s*$/
        );

        if (!match) {
            return null;
        }

        const title = normalize(match[1])
            .replace(/[.\s…]+$/, '');

        const page = Number(match[2]);

        if (
            title.length < 3 ||
            !/[a-zÀ-ÿ]/i.test(title) ||
            !Number.isInteger(page) ||
            page < 1
        ) {
            return null;
        }

        return {

            title,

            printedPage: page,

            page,

            level: detectLevel(title),

            source: 'text',

            needsReview: true

        };

    }

    /* Extrair sumário textual */

    function parseSummaryPages(pages) {

        const entries = [];

        for (const page of pages || []) {

            for (const line of page.lines || []) {

                const entry = parseLine(line);

                if (!entry) continue;

                entries.push({

                    ...entry,

                    summaryPage: page.page

                });

            }

        }

        return entries;

    }

    /* Converter marcadores internos */

    function parseOutline(outline) {

        return (outline || [])
            .filter(item =>
                item.title &&
                Number.isInteger(item.page) &&
                item.page > 0
            )
            .map(item => ({

                title: normalize(item.title),

                page: item.page,

                printedPage: null,

                level: Number(item.level) || 0,

                parent: item.parent || null,

                source: 'outline',

                needsReview: true

            }));

    }

    /* Remover entradas duplicadas */

    function removeDuplicates(entries) {

        const seen = new Set();

        return entries.filter(entry => {

            const key =
                normalize(entry.title).toLowerCase() +
                '|' +
                entry.page;

            if (seen.has(key)) {
                return false;
            }

            seen.add(key);

            return true;

        });

    }

    /* Ajustar diferença entre página impressa
       e posição real dentro do PDF */

    function applyOffset(entries, offset = 0) {

        const adjustment = Number(offset);

        if (!Number.isInteger(adjustment)) {
            throw new Error(
                'O ajuste de páginas deve ser inteiro.'
            );
        }

        return entries.map(entry => ({

            ...entry,

            page: entry.source === 'text'
                ? Number(entry.printedPage) + adjustment
                : entry.page

        }));

    }

    /* Validar entradas */

    function validateEntries(entries, totalPages) {

        return entries.map(entry => {

            const warnings = [];

            if (
                !Number.isInteger(entry.page) ||
                entry.page < 1 ||
                entry.page > totalPages
            ) {

                warnings.push(
                    'Página fora dos limites do PDF.'
                );

            }

            if (!normalize(entry.title)) {

                warnings.push(
                    'Título não identificado.'
                );

            }

            return {

                ...entry,

                valid: warnings.length === 0,

                warnings

            };

        });

    }

    /* Sugerir intervalos de leitura */

    function buildRanges(entries, totalPages) {

        const valid = entries
            .filter(entry =>
                entry.valid !== false &&
                Number.isInteger(entry.page) &&
                entry.page >= 1 &&
                entry.page <= totalPages
            )
            .sort((a, b) => a.page - b.page);

        return valid.map((entry, index) => {

            const next = valid
                .slice(index + 1)
                .find(item => item.page > entry.page);

            const endPage = next
                ? next.page - 1
                : totalPages;

            const samePage = valid.some(
                (item, i) =>
                    i !== index &&
                    item.page === entry.page
            );

            return {

                ...entry,

                startPage: entry.page,

                endPage,

                totalPages:
                    endPage - entry.page + 1,

                samePage,

                needsReview: true

            };

        });

    }

    /* Analisar PDF aberto */

    async function analyze(pdf, options = {}) {

        if (!reader()) {

            throw new Error(
                'Motor DeltaPDFReader indisponível.'
            );

        }

        const info = await reader().getInfo(pdf);

        const outline = await reader()
            .readOutline(pdf)
            .catch(() => []);

        const summaryPages = await reader()
            .findSummaryPages(
                pdf,
                options.maxPages || 30,
                options.onProgress || null
            );

        const digitalEntries =
            parseOutline(outline);

        const textualEntries =
            parseSummaryPages(summaryPages);

        const useOutline =
            options.source !== 'text' &&
            digitalEntries.length > 0;

        const source = useOutline
            ? 'outline'
            : 'text';

        let entries = useOutline
            ? digitalEntries
            : textualEntries;

        entries = removeDuplicates(entries);

        entries = applyOffset(
            entries,
            options.offset || 0
        );

        entries = validateEntries(
            entries,
            info.totalPages
        );

        const ranges = buildRanges(
            entries,
            info.totalPages
        );

        const warnings = [];

        if (!entries.length) {

            warnings.push(
                'Nenhum sumário reconhecido. Utilize o cadastro manual.'
            );

        }

        if (source === 'text') {

            warnings.push(
                'Confira se a numeração impressa corresponde às páginas reais do PDF.'
            );

        }

        if (entries.some(e => !e.valid)) {

            warnings.push(
                'Existem entradas com páginas inválidas.'
            );

        }

        if (ranges.some(e => e.samePage)) {

            warnings.push(
                'Existem tópicos na mesma página. Confira os intervalos antes de importar.'
            );

        }

        if (ranges.length) {

            warnings.push(
                'Os intervalos são sugestões. Confira especialmente a última página de cada capítulo.'
            );

        }

        return {

            version: VERSION,

            title: info.title,

            totalPages: info.totalPages,

            source,

            digitalEntries,

            textualEntries,

            summaryPages: summaryPages.map(p => p.page),

            entries,

            ranges,

            warnings,

            requiresConfirmation: true

        };

    }

    /* Analisar arquivo local */

    async function analyzeFile(file, options = {}) {

        if (!reader()) {
            throw new Error('Motor PDF indisponível.');
        }

        const pdf = await reader().openFile(file);

        try {

            return await analyze(pdf, options);

        } finally {

            await reader().close(pdf);

        }

    }

    /* Analisar PDF privado por URL autorizada */

    async function analyzeURL(url, options = {}) {

        if (!reader()) {
            throw new Error('Motor PDF indisponível.');
        }

        const pdf = await reader().openURL(url);

        try {

            return await analyze(pdf, options);

        } finally {

            await reader().close(pdf);

        }

    }

    /* Interface pública */

    window.DeltaPDFSummary = {

        version: VERSION,

        parseLine,

        detectLevel,

        parseSummaryPages,

        parseOutline,

        removeDuplicates,

        applyOffset,

        validateEntries,

        buildRanges,

        analyze,

        analyzeFile,

        analyzeURL

    };

    console.info(
        '[Delta Study] PDF Summary ' +
        VERSION +
        ' carregado.'
    );

})();
