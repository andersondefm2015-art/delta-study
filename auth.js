/* Delta Study — painel de conta, backup e PDFs privados */
(() => {
'use strict';
let started=false, busy=false, remote=null, inspected=false;
const $=id=>document.getElementById(id);
const cloud=()=>window.DeltaCloud;
function status(t){$('ds-cloud-status').textContent=t;}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){status(e.message||String(e));}finally{busy=false;}}
function show(user){$('ds-login').hidden=!!user;$('ds-account').hidden=!user;$('ds-email-display').textContent=user?.email||'';remote=null;inspected=false;}
async function list(){const root=$('ds-pdf-list');root.replaceChildren();for(const item of await cloud().files()){const row=document.createElement('p');const b=document.createElement('button');b.type='button';b.className='secondary-button';b.textContent='Abrir '+item.title;b.onclick=()=>run(async()=>{const url=await cloud().pdf(item.storage_path);const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Abrir PDF (link válido por 60 segundos)';row.append(' ',a);});row.append(b);root.append(row);}}
function init(){if(started||!$('settings')||!window.DeltaStudy)return;started=true;const p=document.createElement('article');p.className='panel';p.innerHTML=`<h2>Conta e sincronização</h2><p id="ds-cloud-status" role="status">Dados locais preservados. Faça backup antes de sincronizar.</p><button type="button" class="secondary-button" id="ds-download">Baixar backup local</button><form id="ds-login"><label>E-mail</label><input id="ds-email" type="email" required autocomplete="username"><label>Senha</label><input id="ds-password" type="password" required autocomplete="current-password"><button class="primary-button" type="submit">Entrar</button></form><div id="ds-account" hidden><p id="ds-email-display"></p><div class="card-actions"><button id="ds-inspect" type="button" class="secondary-button">Consultar nuvem</button><button id="ds-send" type="button" class="primary-button">Enviar dados locais</button><button id="ds-receive" type="button" class="secondary-button">Restaurar da nuvem</button><button id="ds-backup" type="button" class="secondary-button">Backup na nuvem</button><button id="ds-logout" type="button" class="secondary-button">Sair</button></div><h3>Biblioteca privada de PDFs</h3><input id="ds-pdf" type="file" accept="application/pdf,.pdf"><button id="ds-upload" type="button" class="primary-button">Enviar PDF</button><div id="ds-pdf-list"></div></div>`;$('settings').append(p);
$('ds-download').onclick=()=>cloud().download();
$('ds-login').onsubmit=e=>{e.preventDefault();run(async()=>{const u=await cloud().login($('ds-email').value,$('ds-password').value);$('ds-password').value='';show(u);status('Conectado. Consulte a nuvem antes de enviar dados.');await list();});};
$('ds-inspect').onclick=()=>run(async()=>{remote=await cloud().read();inspected=true;status(remote?'Dados na nuvem: '+remote.updated_at+' | revisão '+remote.revision+'. Escolha enviar ou restaurar.':'Nuvem vazia. Você pode enviar o histórico local.');});
$('ds-send').onclick=()=>run(async()=>{if(!inspected)throw Error('Consulte a nuvem primeiro.');if(!confirm('Enviar todo o histórico deste navegador para sua conta? Isso substitui a versão consultada na nuvem.'))return;cloud().download();if(remote)await cloud().backup();await cloud().save();remote=await cloud().read();status('Dados enviados com sucesso.');});
$('ds-receive').onclick=()=>run(async()=>{if(!inspected||!remote)throw Error('Consulte uma versão existente na nuvem.');if(confirm('Substituir os dados deste navegador pela versão consultada? Um backup local será baixado.'))cloud().restore(remote.state_data);});
$('ds-backup').onclick=()=>run(async()=>{await cloud().backup();status('Backup da versão na nuvem criado.');});
$('ds-upload').onclick=()=>run(async()=>{await cloud().upload($('ds-pdf').files[0]);$('ds-pdf').value='';status('PDF enviado.');await list();});
$('ds-logout').onclick=()=>run(async()=>{await cloud().logout();show(null);status('Sessão encerrada. Dados locais permanecem neste navegador.');});
run(async()=>{try{const u=await cloud().session();show(u);if(u){status('Sessão ativa. Consulte a nuvem.');await list();}}catch(e){status('Entre na conta após configurar a conexão.');}});
}
document.addEventListener('delta:ready',init);if(document.readyState==='complete')init();
})();
