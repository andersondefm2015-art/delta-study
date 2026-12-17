/* =====================================================
   DELTA STUDY
   Central de cadastro e gerenciamento de materiais
   Missão 17.9.5.1
   Versão 1.0.0
===================================================== */

(() => {

    'use strict';

    const VERSION = '1.0.0';

    let initialized = false;

    const PAGE_ID = 'material-manager';

    function getPage() {
        return document.getElementById(PAGE_ID);
    }

    function updateTitle() {

        const page = getPage();

        if (!page || !page.classList.contains('active')) {
            return;
        }

        const title = document.getElementById('page-title');

        if (title) {
            title.textContent = 'Cadastro de materiais';
        }

    }

    function render() {

        const root = document.getElementById(
            'material-manager-intelligent'
        );

        if (!root) return;

        if (document.getElementById(
            'material-manager-welcome'
        )) return;

        const panel = document.createElement('article');

        panel.id = 'material-manager-welcome';

        panel.className = 'panel';

        panel.innerHTML = `

            <h3>Central de gerenciamento</h3>

            <p>
                Organize sua biblioteca pessoal
                de materiais de estudo.
            </p>

            <div class="dashboard-grid">

                <article class="panel">

                    <h3>✦ Importação inteligente</h3>

                    <p>
                        Importe capítulos, tópicos e
                        subtópicos pelo sumário do PDF.
                    </p>

                    <small>
                        Integração na próxima etapa.
                    </small>

                </article>

                <article class="panel">

                    <h3>＋ Cadastro manual</h3>

                    <p>
                        Cadastre materiais, conteúdos
                        e intervalos de páginas.
                    </p>

                    <small>
                        Integração na próxima etapa.
                    </small>

                </article>

                <article class="panel">

                    <h3>▤ Gerenciar biblioteca</h3>

                    <p>
                        Edite materiais, vincule PDFs
                        e organize seus conteúdos.
                    </p>

                    <small>
                        Integração na próxima etapa.
                    </small>

                </article>

            </div>

        `;

        root.appendChild(panel);

    }

    function init() {

        if (initialized) return;

        if (!getPage()) return;

        initialized = true;

        render();

        updateTitle();

        console.log(
            'DELTA STUDY — Material Manager ' +
            VERSION +
            ' carregado.'
        );

    }

    document.addEventListener(
        'delta:ready',
        init
    );

    document.addEventListener(
        'delta:page',
        updateTitle
    );

    if (document.readyState === 'loading') {

        document.addEventListener(
            'DOMContentLoaded',
            init
        );

    } else {

        init();

    }

    window.DeltaMaterialManager = {

        version: VERSION,

        init,

        render

    };

})();
