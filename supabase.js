(async () => {

    console.log(
        '=== DELTA STUDY - TESTE DE CONEXÃO ==='
    );

    const cloud = window.DeltaCloud;

    if (!cloud) {

        console.error('DeltaCloud não encontrado.');

        return;
    }

    const client = cloud.connect();

    console.table([{

        'Módulo carregado': true,

        'Versão': cloud.version,

        'URL atual': client.supabaseUrl,

        'Banco correto':
            client.supabaseUrl ===
            'https://dkbrlekphtxxaegkyjky.supabase.co',

        'Disciplinas locais':
            window.DeltaStudy.getState().subjects.length,

        'Conteúdos locais':
            window.DeltaStudy.getState().contents.length

    }]);

    try {

        const response =
            await client.auth.getSession();

        if (response.error) {
            throw response.error;
        }

        console.log(
            'Sessão ativa:',
            !!response.data.session
        );

    } catch (e) {

        console.error(e.message);
    }

    try {

        const response = await fetch(
            client.supabaseUrl + '/auth/v1/health',
            {
                headers: {
                    apikey: client.supabaseKey
                }
            }
        );

        console.log(
            'Status HTTP do Supabase:',
            response.status
        );

        console.log(
            'Serviço de autenticação acessível:',
            response.ok
        );

    } catch (e) {

        console.error(
            'Falha no teste de rede:',
            e.message
        );
    }

    console.log(
        '=== FIM DO TESTE ==='
    );

})();
