
/* =====================================================
   DELTA STUDY
   Missão 17.9.1 — Motor de leitura inteligente de PDFs
   Versão 1.0
===================================================== */

(() => {
    'use strict';

    const VERSION = '1.0.0';

    const PDFJS_VERSION = '4.10.38';

    const PDFJS_BASE =
        `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/`;

    const MAX_FILE_SIZE = 50 * 1024 * 1024;

    let libraryPromise = null;

    /* Carregar biblioteca PDF.js */

    async function loadLibrary() {

        if (!libraryPromise) {

            libraryPromise = import(
                PDFJS_BASE + 'pdf.min.mjs'
            ).then(lib => {

                lib.GlobalWorkerOptions.workerSrc =
                    PDFJS_BASE + 'pdf.worker.min.mjs';

                return lib;

            }).catch(error => {

                libraryPromise = null;
                throw error;

            });

        }

        return libraryPromise;

    }

    /* Validar arquivo */

    function validateFile(file) {

        if (!(file instanceof Blob)) {
            throw new Error('Selecione um arquivo PDF.');
        }

        if (
            file.type !== 'application/pdf' &&
            !String(file.name || '').toLowerCase().endsWith('.pdf')
        ) {
            throw new Error('O arquivo deve estar no formato PDF.');
        }

        if (file.size > MAX_FILE_SIZE) {
            throw new Error('O PDF ultrapassa o limite de 50 MB.');
        }

        if (!file.size) {
            throw new Error('O arquivo está vazio.');
        }

        return true;

    }

    /* Abrir PDF local */

    async function openFile(file) {

        validateFile(file);

        const pdfjs = await loadLibrary();

        const buffer = await file.arrayBuffer();

        return pdfjs.getDocument({
            data: new Uint8Array(buffer),
            isEvalSupported: false
        }).promise;

    }

    /* Abrir PDF por URL autorizada */

    async function openURL(url) {

        const address = new URL(url);

        if (address.protocol !== 'https:') {
            throw new Error('Endereço de PDF inválido.');
        }

        const pdfjs = await loadLibrary();

        return pdfjs.getDocument({
            url: address.href,
            isEvalSupported: false
        }).promise;

    }

    /* Informações gerais do documento */

    async function getInfo(pdf) {

        const metadata = await pdf.getMetadata()
            .catch(() => null);

        const labels = await pdf.getPageLabels()
            .catch(() => null);

        return {

            totalPages: pdf.numPages,

            title: metadata?.info?.Title || '',

            author: metadata?.info?.Author || '',

            pageLabels: labels || []

        };

    }

    /* Extrair texto de uma página */

    async function readPage(pdf, pageNumber) {

        const number = Number(pageNumber);

        if (
            !Number.isInteger(number) ||
            number < 1 ||
            number > pdf.numPages
        ) {
            throw new Error('Página inválida.');
        }

        const page = await pdf.getPage(number);

        const content = await page.getTextContent();

        const items = content.items.filter(
            item => typeof item.str === 'string'
        );

        const lines = [];

        let current = '';
        let previousY = null;

        for (const item of items) {

            const y = item.transform?.[5];

            if (
                previousY !== null &&
                Number.isFinite(y) &&
                Math.abs(y - previousY) > 3 &&
                current.trim()
            ) {

                lines.push(current.trim());
                current = '';

            }

            current += item.str + ' ';

            if (item.hasEOL) {

                if (current.trim()) {
                    lines.push(current.trim());
                }

                current = '';
                previousY = null;

            } else {

                previousY = y;

            }

        }

        if (current.trim()) {
            lines.push(current.trim());
        }

        return {

            page: number,

            text: lines.join('\n'),

            lines,

            hasText: lines.join('').trim().length > 0

        };

    }

    /* Extrair intervalo de páginas */

    async function readRange(
        pdf,
        startPage = 1,
        endPage = 20,
        onProgress = null
    ) {

        const start = Math.max(
            1,
            Math.trunc(Number(startPage))
        );

        const end = Math.min(
            pdf.numPages,
            Math.trunc(Number(endPage))
        );

        if (
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start > end
        ) {
            throw new Error('Intervalo de páginas inválido.');
        }

        const result = [];

        const total = end - start + 1;

        for (let page = start; page <= end; page++) {

            result.push(
                await readPage(pdf, page)
            );

            if (typeof onProgress === 'function') {

                onProgress({

                    current: page - start + 1,

                    total,

                    percentage: Math.round(
                        ((page - start + 1) / total) * 100
                    )

                });

            }

        }

        return result;

    }

    /* Resolver página de um marcador interno */

    async function resolveDestination(pdf, destination) {

        try {

            const dest = typeof destination === 'string'
                ? await pdf.getDestination(destination)
                : destination;

            if (!Array.isArray(dest) || !dest.length) {
                return null;
            }

            const ref = dest[0];

            if (Number.isInteger(ref)) {
                return ref + 1;
            }

            if (ref && typeof ref === 'object') {
                return (await pdf.getPageIndex(ref)) + 1;
            }

            return null;

        } catch {

            return null;

        }

    }

    /* Extrair marcadores e sumário interno */

    async function readOutline(pdf) {

        const outline = await pdf.getOutline();

        const result = [];

        async function walk(items, level = 0, parent = null) {

            for (const item of items || []) {

                const title = String(item.title || '').trim();

                const entry = {

                    title,

                    level,

                    parent,

                    page: await resolveDestination(
                        pdf,
                        item.dest
                    )

                };

                if (title) {
                    result.push(entry);
                }

                if (item.items?.length) {

                    await walk(
                        item.items,
                        level + 1,
                        title || parent
                    );

                }

            }

        }

        await walk(outline || []);

        return result;

    }

    /* Localizar possíveis páginas de sumário */

    async function findSummaryPages(
        pdf,
        maxPages = 30,
        onProgress = null
    ) {

        const limit = Math.min(
            pdf.numPages,
            Math.max(1, Math.trunc(Number(maxPages) || 30))
        );

        const pages = await readRange(
            pdf,
            1,
            limit,
            onProgress
        );

        const candidates = [];

        for (const page of pages) {

            const normalized = page.text
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase();

            const hasHeading =
                /(?:^|\n)\s*(sumario|indice|table of contents|conteudo)\s*(?:\n|$)/i
                    .test(normalized);

            const numberedLines = page.lines.filter(line =>
                /(?:\.{2,}|…+|\s+)\d{1,5}\s*$/.test(line)
            ).length;

            const score =
                (hasHeading ? 10 : 0) +
                Math.min(numberedLines, 15);

            if (hasHeading || numberedLines >= 4) {

                candidates.push({

                    page: page.page,

                    score,

                    hasHeading,

                    numberedLines,

                    text: page.text,

                    lines: page.lines

                });

            }

        }

        return candidates;

    }

    /* Diagnóstico inicial do documento */

    async function inspect(pdf, onProgress = null) {

        const info = await getInfo(pdf);

        const outline = await readOutline(pdf)
            .catch(() => []);

        const summaryPages = await findSummaryPages(
            pdf,
            30,
            onProgress
        );

        const firstPage = await readPage(pdf, 1);

        return {

            ...info,

            outline,

            summaryPages,

            hasTextOnFirstPage: firstPage.hasText,

            hasOutline: outline.length > 0,

            hasSummaryCandidates: summaryPages.length > 0

        };

    }

    /* Encerrar leitura e liberar memória */

    async function close(pdf) {

        if (pdf && typeof pdf.destroy === 'function') {
            await pdf.destroy();
        }

    }

    /* Interface pública */

    window.DeltaPDFReader = {

        version: VERSION,

        loadLibrary,

        validateFile,

        openFile,

        openURL,

        getInfo,

        readPage,

        readRange,

        readOutline,

        findSummaryPages,

        inspect,

        close

    };

    console.info(
        '[Delta Study] Motor PDF Reader ' +
        VERSION +
        ' disponível.'
    );

})();
