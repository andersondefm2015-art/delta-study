/* =========================================================
   DELTA STUDY
   Supabase - Conexão e sincronização
   Versão 1.6.0
   ========================================================= */

(() => {
    'use strict';

    const VERSION = '1.6.0';

    const URL =
        'https://dkbrlekphtxxaegkyjky.supabase.co';

    const KEY =
        'sb_publishable_MYV7D1rC-MUC7EWupASDfA_MPuKLm9Z';

    const LOCAL = 'delta_study_v1';

    let client;
    let user;
    let revision = null;
    let loaded = false;

    const copy = x =>
        JSON.parse(JSON.stringify(x));

    const local = () =>
        window.DeltaStudy.getState();

    /* =====================================================
       1. CONEXÃO
       ===================================================== */

    function connect() {

        if (!client) {

            if (!window.supabase?.createClient) {
                throw Error(
                    'Biblioteca Supabase não carregada.'
                );
            }

            if (
                !URL.startsWith('https://') ||
                KEY.startsWith('COLE_')
            ) {
                throw Error(
                    'Configure supabase.js primeiro.'
                );
            }

            client = window.supabase.createClient(
                URL,
                KEY,
                {
                    auth: {
                        storageKey: 'delta-study-auth-v1',
                        persistSession: true,
                        autoRefreshToken: true
                    }
                }
            );
        }

        return client;
    }

    function check(response) {

        if (response.error) {
            throw response.error;
        }

        return response.data;
    }

    /* =====================================================
       2. AUTENTICAÇÃO
       ===================================================== */

    async function login(email, password) {

        const data = check(
            await connect().auth.signInWithPassword({
                email,
                password
            })
        );

        user = data.user;
        revision = null;
        loaded = false;

        return user;
    }

    async function session() {

        const data = check(
            await connect().auth.getUser()
        );

        const nextUser = data.user;

        if (user?.id !== nextUser?.id) {
            revision = null;
            loaded = false;
        }

        user = nextUser;

        return user;
    }

    function requireUser() {

        if (!user) {
            throw Error('Entre na sua conta.');
        }

        return user.id;
    }

    async function logout() {

        check(
            await connect().auth.signOut()
        );

        user = null;
        loaded = false;
        revision = null;
    }

    /* =====================================================
       3. CONSULTAR DADOS NA NUVEM
       ===================================================== */

    async function read() {

        const id = requireUser();

        loaded = false;

        const row = check(
            await connect()
                .from('ds_user_state')
                .select(
                    'state_data,revision,updated_at'
                )
                .eq('user_id', id)
                .maybeSingle()
        );

        revision = row?.revision ?? null;
        loaded = true;

        return row;
    }

    /* =====================================================
       4. BACKUP LOCAL
       ===================================================== */

    function download() {

        const blob = new Blob(
            [
                JSON.stringify(
                    local(),
                    null,
                    2
                )
            ],
            {
                type: 'application/json'
            }
        );

        const url =
            window.URL.createObjectURL(blob);

        const a = document.createElement('a');

        a.href = url;

        a.download =
            'delta-study-backup-' +
            new Date().toISOString().slice(0, 10) +
            '.json';

        a.click();

        setTimeout(
            () => window.URL.revokeObjectURL(url),
            1000
        );
    }

    /* =====================================================
       5. SINCRONIZAÇÃO COM CONTROLE DE REVISÃO
       ===================================================== */

    async function save() {

        const id = requireUser();

        if (!loaded) {
            throw Error(
                'Consulte a nuvem primeiro.'
            );
        }

        const payload = copy(local());

        let query;

        if (revision === null) {

            query = connect()
                .from('ds_user_state')
                .insert({
                    user_id: id,
                    state_data: payload
                })
                .select('revision')
                .single();

        } else {

            query = connect()
                .from('ds_user_state')
                .update({
                    state_data: payload
                })
                .eq('user_id', id)
                .eq('revision', revision)
                .select('revision')
                .maybeSingle();
        }

        let row;

        try {

            row = check(await query);

        } catch (error) {

            loaded = false;

            throw error;
        }

        if (!row) {

            loaded = false;

            throw Error(
                'Conflito: outro dispositivo alterou ' +
                'a nuvem. Baixe seu backup e consulte novamente.'
            );
        }

        revision = row.revision;

        return revision;
    }

    /* =====================================================
       6. RESTAURAÇÃO
       ===================================================== */

    function restore(data) {

        if (
            !data ||
            typeof data !== 'object' ||
            !data.settings ||
            !Array.isArray(data.subjects) ||
            !Array.isArray(data.planning) ||
            !Array.isArray(data.studyLogs)
        ) {

            throw Error(
                'Backup incompatível.'
            );
        }

        download();

        localStorage.setItem(
            LOCAL,
            JSON.stringify(data)
        );

        location.reload();
    }

    /* =====================================================
       7. BACKUP NA NUVEM
       ===================================================== */

    async function backup() {

        requireUser();

        return check(
            await connect().rpc(
                'ds_create_backup',
                {
                    p_name:
                        'Delta Study ' +
                        new Date().toISOString()
                }
            )
        );
    }

    /* =====================================================
       8. BIBLIOTECA PRIVADA DE PDFs
       ===================================================== */

    async function upload(file) {

        const id = requireUser();

        if (
            !file ||
            !file.name.toLowerCase().endsWith('.pdf') ||
            file.size > 50 * 1024 * 1024
        ) {

            throw Error(
                'Selecione um PDF de até 50 MB.'
            );
        }

        const name =
            crypto.randomUUID() + '.pdf';

        const path =
            id + '/' + name;

        check(
            await connect()
                .storage
                .from('ds-private-pdfs')
                .upload(
                    path,
                    file,
                    {
                        contentType: 'application/pdf',
                        upsert: false
                    }
                )
        );

        try {

            check(
                await connect()
                    .from('ds_materials')
                    .insert({
                        user_id: id,
                        local_id: name,
                        title: file.name,
                        filename: file.name,
                        storage_path: path
                    })
            );

        } catch (error) {

            await connect()
                .storage
                .from('ds-private-pdfs')
                .remove([path]);

            throw error;
        }

        return path;
    }

    async function files() {

        return check(
            await connect()
                .from('ds_materials')
                .select('id,title,storage_path')
                .eq('user_id', requireUser())
                .not('storage_path', 'is', null)
                .order(
                    'created_at',
                    {
                        ascending: false
                    }
                )
        );
    }

    async function pdf(path) {

        requireUser();

        const data = check(
            await connect()
                .storage
                .from('ds-private-pdfs')
                .createSignedUrl(
                    path,
                    14400
                )
        );

        return data.signedUrl;
    }

    /* =====================================================
       9. API PÚBLICA DELTA CLOUD
       ===================================================== */

    window.DeltaCloud = {

        version: VERSION,

        connect,
        login,
        session,
        read,
        save,
        restore,
        download,
        backup,
        logout,
        upload,
        files,
        pdf

    };

    console.log(
        '%cDELTA STUDY - DeltaCloud ' +
        VERSION +
        ' carregado.',
        'color: #36b584; font-weight: bold;'
    );

})();
