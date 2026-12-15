
/* ==================================================
   DELTA STUDY
   MISSÃO 16.4 — INTEGRAÇÃO DELTA JURIS 4.0
   Versão 1.0
================================================== */

(() => {
  'use strict';

  if (window.DeltaIntegration) return;

  const BASE = 'https://raw.githubusercontent.com/andersondefm2015-art/Delta-juris/main/data/questoes/';

  let bank = [],
      manifest = null,
      errors = [],
      pending = null,
      loaded = false;

  const norm = v => String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  async function json(file) {

    if (!/^[a-z0-9-]+\.json$/i.test(file)) {
      throw Error('Nome de arquivo inválido');
    }

    const response = await fetch(BASE + file, {
      cache: 'no-cache'
    });

    if (!response.ok) {
      throw Error(`HTTP ${response.status}`);
    }

    return response.json();
  }

  /* VALIDAÇÃO DAS QUESTÕES */

  function valid(q, d) {

    return q &&
      typeof q.id === 'string' &&
      q.id.trim() &&
      q.status === 'validada' &&

      Number.isFinite(Date.parse(q.reviewedAt)) &&
      norm(q.disc) === norm(d.name) &&

      typeof q.prompt === 'string' &&
      q.prompt.trim() &&

      typeof q.topic === 'string' &&
      q.topic.trim() &&

      manifest.banks.some(b => b.id === q.bank) &&

      Array.isArray(q.opts) &&
      q.opts.length === (q.bank === 'CEBRASPE' ? 2 : 5) &&

      q.opts.every(o =>
        typeof o === 'string' && o.trim()
      ) &&

      new Set(q.opts.map(norm)).size === q.opts.length &&

      (
        q.bank !== 'CEBRASPE' ||
        (
          norm(q.opts[0]) === 'certo' &&
          norm(q.opts[1]) === 'errado'
        )
      ) &&

      Number.isInteger(q.right) &&
      q.right >= 0 &&
      q.right < q.opts.length &&

      typeof q.comment === 'string' &&
      q.comment.trim() &&

      Array.isArray(q.optionComments) &&
      q.optionComments.length === q.opts.length &&

      q.optionComments.every(c =>
        typeof c === 'string' && c.trim()
      ) &&

      manifest.difficultyLevels.includes(q.difficulty) &&

      Array.isArray(q.careers) &&
      q.careers.length &&

      q.careers.every(c =>
        manifest.careers.includes(c)
      ) &&

      manifest.contentTypes.some(t =>
        t.id === q.contentType
      ) &&

      (
        q.legalBasis ||
        q.reference ||
        q.jurisprudence ||
        q.sumula ||
        q.doctrine
      ) &&

      Array.isArray(q.sources) &&

      q.sources.some(s => {

        try {

          const u = new URL(
            typeof s === 'string' ? s : s.url
          );

          return u.protocol === 'https:' &&

            [
              'planalto.gov.br',
              'stf.jus.br',
              'stj.jus.br'
            ].some(h =>
              u.hostname === h ||
              u.hostname.endsWith('.' + h)
            );

        } catch {
          return false;
        }

      });
  }

  /* RESUMO DO BANCO */

  function summary() {

    return {

      loaded,

      total: bank.length,

      disciplines: (manifest?.disciplines || []).map(d => ({

        id: d.id,

        name: d.name,

        total: bank.filter(q =>
          norm(q.disc) === norm(d.name)
        ).length

      })),

      errors: errors.map(e => ({ ...e }))

    };
  }

  /* IMPORTAÇÃO DO DELTA JURIS */

  async function load(force = false) {

    if (pending) return pending;

    if (loaded && !force) {
      return summary();
    }

    pending = (async () => {

      const next = await json('manifest.json');

      if (
        !Array.isArray(next.disciplines) ||
        !Array.isArray(next.banks) ||
        !Array.isArray(next.careers) ||
        !Array.isArray(next.difficultyLevels) ||
        !Array.isArray(next.contentTypes)
      ) {
        throw Error('Manifesto incompatível');
      }

      manifest = next;

      const warnings = [];
      const records = [];

      await Promise.all(

        next.disciplines
          .filter(d => d.enabled === true)
          .map(async d => {

            try {

              const data = await json(d.file);

              const rows = Array.isArray(data)
                ? data
                : data.questions;

              if (!Array.isArray(rows)) {
                throw Error('Formato inválido');
              }

              for (const q of rows) {
                records.push({ q, d });
              }

            } catch (e) {

              warnings.push({
                file: d.file,
                message: e.message
              });

            }

          })

      );

      const counts = new Map();

      for (const { q } of records) {

        if (q?.id) {

          counts.set(
            q.id,
            (counts.get(q.id) || 0) + 1
          );

        }

      }

      const accepted = [];

      for (const { q, d } of records) {

        if (q?.status !== 'validada') continue;

        if (
          counts.get(q.id) !== 1 ||
          !valid(q, d)
        ) {

          warnings.push({

            file: d.file,

            message:
              'Questão inválida ou duplicada: ' +
              String(q.id)

          });

          continue;

        }

        accepted.push({
          ...q,
          disciplineId: d.id
        });

      }

      bank = accepted;
      errors = warnings;
      loaded = true;

      return summary();

    })();

    try {

      return await pending;

    } finally {

      pending = null;

    }
  }

  /* FILTROS */

  const clone = v =>
    JSON.parse(JSON.stringify(v));

  function filter(f = {}) {

    return clone(

      bank.filter(q =>

        (
          !f.discipline ||
          [q.disc, q.disciplineId].some(v =>
            norm(v) === norm(f.discipline)
          )
        ) &&

        (
          !f.bank ||
          norm(q.bank) === norm(f.bank)
        ) &&

        (
          !f.difficulty ||
          norm(q.difficulty) === norm(f.difficulty)
        ) &&

        (
          !f.career ||
          q.careers.some(c =>
            norm(c) === norm(f.career)
          )
        ) &&

        (
          !f.contentType ||
          q.contentType === f.contentType
        ) &&

        (
          !f.topic ||
          norm(
            [q.topic, q.subtopic, q.title].join(' ')
          ).includes(norm(f.topic))
        )

      )

    );
  }

  /* SELEÇÃO ALEATÓRIA */

  function sample(f = {}, count = 10) {

    const rows = filter(f);

    for (let i = rows.length - 1; i > 0; i--) {

      const j = Math.floor(
        Math.random() * (i + 1)
      );

      [rows[i], rows[j]] = [rows[j], rows[i]];

    }

    return rows.slice(
      0,
      Math.max(0, Math.floor(Number(count) || 0))
    );
  }

  /* CORREÇÃO DAS QUESTÕES */

  function grade(q, answer) {

    return {

      correct:
        Number.isInteger(answer) &&
        answer === q.right,

      blank:
        !Number.isInteger(answer) ||
        answer < 0 ||
        answer >= q.opts.length,

      right: q.right,

      comment: q.comment,

      optionComments: clone(q.optionComments),

      legalBasis:
        q.legalBasis ||
        q.reference ||
        '',

      sources: clone(q.sources)

    };
  }

  /* API DE INTEGRAÇÃO */

  window.DeltaIntegration = Object.freeze({

    load,
    summary,
    filter,
    sample,
    grade,

    getManifest: () => clone(manifest)

  });

  /* INTERFACE DELTA STUDY */

  function mount() {

    const page = document.getElementById('questions');

    if (
      !page ||
      document.getElementById('dj-integration-panel')
    ) {
      return;
    }

    const panel = document.createElement('article');

    panel.id = 'dj-integration-panel';
    panel.className = 'panel';

    const heading = document.createElement('h2');

    heading.textContent =
      'Banco de questões — Delta Juris';

    const status = document.createElement('p');

    status.textContent =
      'Banco ainda não carregado.';

    status.setAttribute('role', 'status');

    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'primary-button';

    button.textContent =
      'Conectar / atualizar banco';

    const details = document.createElement('div');

    details.style.marginTop = '12px';

    panel.append(
      heading,
      status,
      button,
      details
    );

    page.prepend(panel);

    button.addEventListener('click', async () => {

      button.disabled = true;

      status.textContent =
        'Carregando questões...';

      details.replaceChildren();

      try {

        const s = await load(true);

        status.textContent =
          `${s.total} questões disponíveis • ` +
          `${s.errors.length} avisos`;

        for (const d of s.disciplines) {

          const p = document.createElement('p');

          p.textContent =
            `${d.name}: ${d.total} questões`;

          details.append(p);

        }

        if (s.errors.length) {

          const el = document.createElement('details');

          const title = document.createElement('summary');

          title.textContent =
            'Ver avisos de importação';

          el.append(title);

          for (const e of s.errors) {

            const p = document.createElement('p');

            p.textContent =
              `${e.file}: ${e.message}`;

            el.append(p);

          }

          details.append(el);

        }

      } catch (e) {

        status.textContent =
          'Falha na conexão: ' + e.message;

      } finally {

        button.disabled = false;

      }

    });

  }

  /* INICIALIZAÇÃO */

  document.addEventListener(
    'delta:ready',
    mount
  );

  document.addEventListener(
    'delta:page',
    mount
  );

  if (document.readyState === 'loading') {

    document.addEventListener(
      'DOMContentLoaded',
      mount
    );

  } else {

    mount();

  }

})();
