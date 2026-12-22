/* DELTA STUDY — Conta e sincronização segura | Missão 17.9.22 | v1.2.0
   Compatível com DeltaCloud 1.6.0. Não modifica credenciais nem tabelas. */
(() => {
'use strict';
const VERSION = '1.2.0';
const LOCAL = 'delta_study_v1';
const META = 'delta_study_sync_meta_v1';
const RECOVERY = 'delta_study_sync_recovery_v1';
const $ = id => document.getElementById(id);
const cloud = () => window.DeltaCloud;
const DS = () => window.DeltaStudy;
let started = false, busy = false, remote = null, inspected = false;
let user = null, enabled = false, blocked = false, baseline = null;
let lastCheck = 0, lastRaw = null, initialRaw = null, beforeInit = null;
try { beforeInit = localStorage.getItem(LOCAL); } catch (_) {}
const clone = x => JSON.parse(JSON.stringify(x));
const normalized = x => Array.isArray(x) ? x.map(normalized) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, normalized(x[k])])) : x;
async function hash(x) {
    const input = new TextEncoder().encode(JSON.stringify(normalized(x)));
    const bytes = await crypto.subtle.digest('SHA-256', input);
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
function metadata() { try { return JSON.parse(localStorage.getItem(META) || 'null'); } catch (_) { return null; } }
function status(t) {
    const el = $('ds-cloud-status'); if (el) el.textContent = t;
}
function alertSync(t) { status(t); DS()?.notify?.(t, 'error'); }
function lock(t) { enabled = false; blocked = true; alertSync(t); }
function remember(rowHash, localHash, revision) {
    baseline = {owner:user.id, remoteHash:rowHash, localHash, revision};
    localStorage.setItem(META, JSON.stringify(baseline));
    enabled = true; blocked = false; lastRaw = localStorage.getItem(LOCAL);
}
function valid(data) {
    return !!data && typeof data === 'object' && !!data.settings &&
        ['subjects','planning','studyLogs','contents','materials','questions','reviews'].every(k => Array.isArray(data[k]));
}
function blank(data) {
    // A catalog, custom state, a task or a history is not considered an empty browser.
    if (!data || typeof data !== 'object') return true;
    const baseKeys = new Set(['version','settings','subjects','materials','contents','legislation','planning','studyLogs','questions','simulations','reviews','notes']);
    return Object.entries(data).every(([k,v]) => {
        if (k === 'settings' || k === 'version') return true;
        if (Array.isArray(v)) return v.length === 0;
        if (k === 'smartQuestionReviews' && v && typeof v === 'object') {
            return Object.keys(v).every(a => a === 'version' || (a === 'entries' && v.entries && Object.keys(v.entries).length === 0));
        }
        if (v && typeof v === 'object') return Object.keys(v).length === 0;
        return baseKeys.has(k) ? !v : v == null || v === false || v === 0 || v === '';
    });
}
async function readLocal() {
    const raw = localStorage.getItem(LOCAL);
    const state = clone(DS().getState());
    return {raw, state, hash: await hash(state)};
}
function show(next) {
    user = next || null; enabled = false; blocked = false; baseline = null; remote = null; inspected = false;
    $('ds-login').hidden = !!user; $('ds-account').hidden = !user;
    $('ds-email-display').textContent = user?.email || '';
}
async function run(fn) {
    if (busy) return; busy = true;
    try { await fn(); } catch (e) { alertSync(e.message || String(e)); }
    finally { busy = false; }
}
function restore(row, snapshot, rowHash) {
    if (!valid(row?.state_data)) throw Error('Backup da nuvem incompatível. Nenhum dado foi alterado.');
    // Compare again immediately before writing: never overwrite edits made during the request.
    if (localStorage.getItem(LOCAL) !== snapshot.raw || JSON.stringify(DS().getState()) !== JSON.stringify(snapshot.state)) {
        lock('O progresso local mudou durante a consulta. Consulte a nuvem novamente.'); return;
    }
    const raw = JSON.stringify(row.state_data);
    // Preserve the preceding version locally. If storage/quota fails, do not restore.
    if (snapshot.raw && snapshot.raw !== raw) {
        localStorage.setItem(RECOVERY, snapshot.raw);
    }
    localStorage.setItem(LOCAL, raw);
    remember(rowHash, rowHash, row.revision);
    status('Progresso recuperado da nuvem. Atualizando a plataforma…');
    window.location.reload();
}
async function reconcile() {
    if (!user) return;
    const known = metadata();
    if (known?.owner && known.owner !== user.id) {
        lock('Há dados locais associados a outra conta. Não serão enviados automaticamente. Consulte a nuvem e restaure os dados desta conta.'); return;
    }
    const first = await readLocal();
    remote = await cloud().read(); inspected = true; lastCheck = Date.now();
    const current = await readLocal();
    if (first.hash !== current.hash || first.raw !== current.raw) {
        lock('Dados locais mudaram durante a consulta. Consulte a nuvem novamente.'); return;
    }
    if (remote && !valid(remote.state_data)) {
        lock('A nuvem contém dados incompatíveis. Faça backup e confira a versão.'); return;
    }
    const remoteHash = remote ? await hash(remote.state_data) : null;
    if (remoteHash === current.hash) {
        remember(remoteHash, current.hash, remote.revision); status('Sincronizado com a nuvem.'); return;
    }
    const sameOwner = known?.owner === user.id;
    const localClean = sameOwner && known.localHash === current.hash;
    const fresh = !known && beforeInit === null && initialRaw === current.raw;
    if (remote && (localClean || (!known && (fresh || blank(current.state))))) {
        restore(remote, current, remoteHash); return;
    }
    if (sameOwner && known.remoteHash === remoteHash && known.revision === (remote?.revision ?? null)) {
        // The cloud is still the last known common version. Local changes can be sent safely.
        baseline = known; enabled = true; blocked = false; lastRaw = null;
        status('Alterações locais pendentes de sincronização.'); return;
    }
    if (!remote && !known && blank(current.state)) {
        remember(null, current.hash, null); status('Nuvem vazia. Seus próximos registros serão sincronizados.'); return;
    }
    lock(remote ? 'Há diferenças entre este navegador e a nuvem. Faça backup e escolha qual versão preservar em Configurações.' : 'Nuvem vazia e dados locais existentes. Confira o backup e use Enviar dados locais para associá-los à sua conta.');
}
async function syncTick(force = false) {
    if (!user || !enabled || blocked || busy || !baseline) return;
    const raw = localStorage.getItem(LOCAL);
    if (!force && raw === lastRaw && Date.now() - lastCheck < 30000) return;
    await run(async () => {
        const current = await readLocal();
        const known = metadata();
        if (!known || known.owner !== user.id || known.remoteHash !== baseline.remoteHash || known.localHash !== baseline.localHash || known.revision !== baseline.revision) {
            lock('Outra aba alterou o controle de sincronização. Recarregue o navegador antes de continuar.'); return;
        }
        remote = await cloud().read(); inspected = true; lastCheck = Date.now();
        if (remote && !valid(remote.state_data)) { lock('Dados remotos incompatíveis. Sincronização pausada.'); return; }
        const rHash = remote ? await hash(remote.state_data) : null;
        const fresh = await readLocal();
        if (fresh.hash !== current.hash || fresh.raw !== current.raw) return; // retry on next tick
        const clean = fresh.hash === baseline.localHash;
        const cloudChanged = rHash !== baseline.remoteHash || (remote?.revision ?? null) !== baseline.revision;
        if (cloudChanged) {
            if (rHash === fresh.hash) { remember(rHash, fresh.hash, remote.revision); status('Sincronizado com a nuvem.'); return; }
            if (clean && remote) { restore(remote, fresh, rHash); return; }
            lock('Conflito: este navegador e a nuvem têm versões diferentes. Nenhum progresso foi sobrescrito.'); return;
        }
        if (clean) { lastRaw = fresh.raw; status('Sincronizado com a nuvem.'); return; }
        // Only send persisted data, not an uncommitted interface edit.
        if (!fresh.raw || JSON.stringify(JSON.parse(fresh.raw)) !== JSON.stringify(fresh.state) || JSON.stringify(DS().getState()) !== JSON.stringify(fresh.state)) return;
        status('Salvando progresso na nuvem…');
        try {
            const revision = await cloud().save();
            remember(fresh.hash, fresh.hash, revision);
            lastRaw = fresh.raw; // changes made while saving must be sent on the next tick
            status('Progresso sincronizado automaticamente.');
        } catch (e) {
            lock('Envio não confirmado: ' + (e.message || String(e)) + ' Faça backup e consulte a nuvem.');
        }
    });
}
async function list() {
    const root = $('ds-pdf-list'); root.replaceChildren();
    for (const item of await cloud().files()) {
        const row = document.createElement('p'), b = document.createElement('button');
        b.type = 'button'; b.className = 'secondary-button'; b.textContent = 'Abrir ' + item.title;
        b.onclick = () => run(async () => {
            const url = await cloud().pdf(item.storage_path), a = document.createElement('a');
            a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Abrir PDF (link válido por 4 horas)'; row.append(' ', a);
        }); row.append(b); root.append(row);
    }
}
function init() {
    if (started || !$('settings') || !DS()?.getState()) return; started = true;
    initialRaw = localStorage.getItem(LOCAL);
    const p = document.createElement('article'); p.className = 'panel';
    p.innerHTML = `<h2>Conta e sincronização</h2><p id="ds-cloud-status" role="status">Dados locais preservados. Entre para sincronizar.</p><button type="button" class="secondary-button" id="ds-download">Baixar backup local</button><form id="ds-login"><label>E-mail</label><input id="ds-email" type="email" required autocomplete="username"><label>Senha</label><input id="ds-password" type="password" required autocomplete="current-password"><button class="primary-button" type="submit">Entrar</button></form><div id="ds-account" hidden><p id="ds-email-display"></p><div class="card-actions"><button id="ds-inspect" type="button" class="secondary-button">Consultar nuvem</button><button id="ds-send" type="button" class="primary-button">Enviar dados locais</button><button id="ds-receive" type="button" class="secondary-button">Restaurar da nuvem</button><button id="ds-backup" type="button" class="secondary-button">Backup na nuvem</button><button id="ds-logout" type="button" class="secondary-button">Sair</button></div><h3>Biblioteca privada de PDFs</h3><input id="ds-pdf" type="file" accept="application/pdf,.pdf"><button id="ds-upload" type="button" class="primary-button">Enviar PDF</button><div id="ds-pdf-list"></div></div>`;
    $('settings').append(p);
    $('ds-download').onclick = () => cloud().download();
    $('ds-login').onsubmit = e => { e.preventDefault(); run(async () => {
        const u = await cloud().login($('ds-email').value, $('ds-password').value); $('ds-password').value = '';
        show(u); status('Consultando o progresso da conta…'); await reconcile(); await list();
    }); };
    $('ds-inspect').onclick = () => run(async () => {
        remote = await cloud().read(); inspected = true;
        status(remote ? 'Dados na nuvem: ' + remote.updated_at + ' | revisão ' + remote.revision + '. Confira antes de enviar ou restaurar.' : 'Nuvem vazia. Confira o histórico local.');
    });
    $('ds-send').onclick = () => run(async () => {
        if (!inspected) throw Error('Consulte a nuvem primeiro.');
        if (metadata()?.owner && metadata().owner !== user.id) throw Error('Dados associados a outra conta. Faça backup e restaure a conta atual primeiro.');
        if (!confirm('Enviar todo o histórico deste navegador para sua conta? Isso substitui a versão consultada na nuvem.')) return;
        const current = await readLocal();
        if (remote && blank(current.state) && !blank(remote.state_data)) throw Error('Envio bloqueado: este navegador está vazio e a nuvem possui registros. Restaure a nuvem primeiro.');
        cloud().download(); if (remote) await cloud().backup();
        const now = await readLocal();
        if (current.hash !== now.hash || current.raw !== now.raw || JSON.stringify(DS().getState()) !== JSON.stringify(now.state)) { lock('Dados locais mudaram. Consulte novamente.'); return; }
        const revision = await cloud().save();
        remember(now.hash, now.hash, revision); lastRaw = now.raw;
        remote = await cloud().read();
        status('Dados enviados com sucesso. Sincronização automática ativada.');
    });
    $('ds-receive').onclick = () => run(async () => {
        if (!inspected || !remote) throw Error('Consulte uma versão existente na nuvem.');
        if (!confirm('Substituir os dados deste navegador pela versão mais recente da nuvem? Um backup local será baixado.')) return;
        const current = await readLocal();
        const latest = await cloud().read();
        if (!latest || !valid(latest.state_data)) throw Error('Não foi encontrada uma versão compatível.');
        cloud().download(); const rHash = await hash(latest.state_data);
        restore(latest, current, rHash);
    });
    $('ds-backup').onclick = () => run(async () => { await cloud().backup(); status('Backup da versão na nuvem criado.'); });
    $('ds-upload').onclick = () => run(async () => { await cloud().upload($('ds-pdf').files[0]); $('ds-pdf').value = ''; status('PDF enviado.'); await list(); });
    $('ds-logout').onclick = () => run(async () => { await cloud().logout(); show(null); status('Sessão encerrada. Dados locais permanecem neste navegador.'); });
    setInterval(() => { void syncTick(); }, 4000);
    window.addEventListener('online', () => { void syncTick(true); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void syncTick(true); });
    run(async () => {
        let u;
        try { u = await cloud().session(); } catch (_) { show(null); status('Entre na conta para sincronizar.'); return; }
        show(u); if (u) { status('Consultando o progresso da conta…'); await reconcile(); await list(); }
    });
}
window.DeltaCloudSync = {version: VERSION, syncNow: () => syncTick(true), getStatus: () => ({enabled, blocked, revision:baseline?.revision ?? null})};
document.addEventListener('delta:ready', init);
if (document.readyState === 'complete') init();
})();
