/* Delta Study — sincronização verificada antes da abertura | Missão 17.9.26 */
(() => {
'use strict';
const VERSION='1.4.0', $=id=>document.getElementById(id),
 A=()=>window.DeltaAccess, DS=()=>window.DeltaStudy, C=()=>window.DeltaCloud;
let user, LOCAL, META, RECOVERY, observedRaw=null, meta=null, prepared=false, active=false;
let remote=null, inspected=false, confirmedRead=false, mode='loading', detail='Consultando a nuvem…', busy=null, timer=null, lastCheck=0, closing=false, staleTab=false;
const clone=x=>JSON.parse(JSON.stringify(x));
const norm=x=>Array.isArray(x)?x.map(norm):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,norm(x[k])])):x;
async function hash(x){if(x===null)return null;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(norm(x))))),v=>v.toString(16).padStart(2,'0')).join('');}
function valid(x){return !!x&&typeof x==='object'&&!!x.settings&&['subjects','materials','contents','planning','studyLogs','questions','reviews'].every(k=>Array.isArray(x[k]));}
function parse(raw){try{const x=JSON.parse(raw);return valid(x)?x:null;}catch(_){return null;}}
function blank(x){return !x||Object.entries(x).every(([k,v])=>k==='settings'||k==='version'||(Array.isArray(v)?v.length===0:k==='smartQuestionReviews'&&v&&typeof v==='object'?Object.keys(v).every(a=>a==='version'||(a==='entries'&&v.entries&&Object.keys(v.entries).length===0)):v&&typeof v==='object'?Object.keys(v).length===0:v==null||v===false||v===0||v===''));}
const raw=()=>localStorage.getItem(LOCAL);
function assertAccount(){if(!user?.id||!A()?.isStudyReady()||A().studyUser()?.id!==user.id)throw Error('Sessão alterada. Entre novamente.');}
function readMeta(){try{return JSON.parse(localStorage.getItem(META)||'null');}catch(_){return null;}}
function persistMeta(next){assertAccount();localStorage.setItem(META,JSON.stringify(next));meta=next;}
function setState(next,msg){mode=next;detail=msg;paint();}
function paint(){
 const labels={loading:'Consultando nuvem…',synced:'Salvo na nuvem',pending:'Alterações aguardando envio',saving:'Salvando na nuvem…',offline:'Salvo apenas neste navegador',conflict:'Sincronização pausada',empty:'Nuvem vazia — nenhum registro enviado',error:'Sincronização indisponível'};
 const el=$('ds-sync-summary');if(el){el.textContent=labels[mode]||detail;el.dataset.state=mode;el.title=detail;}
 const status=$('ds-cloud-status');if(status)status.textContent=detail;
 const date=$('ds-cloud-last-sync');if(date)date.textContent=meta?.syncedAt?'Última confirmação: '+formatDate(meta.syncedAt)+' · Revisão '+(meta.revision??'—'):'Nenhum envio confirmado nesta sessão.';
 const recovery=$('ds-recovery-download');if(recovery)recovery.disabled=!RECOVERY||!parse(localStorage.getItem(RECOVERY));
 const summary=$('ds-cloud-comparison');if(summary)summary.textContent=inspected?('Navegador: '+describe(parse(raw()))+' | Nuvem: '+(remote?describe(remote.state_data)+' · '+formatDate(remote.updated_at)+' · revisão '+remote.revision:'sem registro')):'Consulte a nuvem para comparar as versões.';
}
function formatDate(v){if(!v)return 'data não informada';const d=new Date(v);return Number.isNaN(d.getTime())?String(v):d.toLocaleString('pt-BR');}
function describe(x){if(!x)return 'sem dados';const min=(x.studyLogs||[]).reduce((a,r)=>a+Number(r.minutes||0),0);return (x.studyLogs?.length||0)+' registros de estudo, '+min+' min, '+(x.questions?.length||0)+' registros de questões, '+(x.contents?.filter(c=>c.completed).length||0)+' conteúdos concluídos, '+(x.planning?.length||0)+' dias planejados';}
function deadline(p,ms=12000){let t;return Promise.race([Promise.resolve(p),new Promise((_,r)=>t=setTimeout(()=>r(Error('Tempo de espera da nuvem excedido.')),ms))]).finally(()=>clearTimeout(t));}
async function readRemote(){
 assertAccount();const row=await deadline(C().read());assertAccount();
 if(row!==null&&(!valid(row?.state_data)||!Number.isInteger(Number(row.revision))||row.revision==null))throw Error('Versão da nuvem inválida ou incompatível.');
 confirmedRead=true;remote=row;inspected=true;lastCheck=Date.now();return row;
}
function fingerprint(row){return row?String(row.revision)+'|'+String(row.updated_at||''):null;}
function preserveLocal(prior){if(prior!==null&&prior!==raw())throw Error('Outro dispositivo ou aba modificou a cópia local.');if(prior!==null)localStorage.setItem(RECOVERY,prior);}
function restoreLocal(row,snap,rh,reload=false){
 assertAccount();if(raw()!==snap)throw Error('Os dados locais mudaram durante a leitura.');
 const incoming=JSON.stringify(row.state_data);
 if(snap&&snap!==incoming)preserveLocal(snap);
 localStorage.setItem(LOCAL,incoming);observedRaw=incoming;
 persistMeta({owner:user.id,remoteHash:rh,localHash:rh,revision:row.revision,syncedAt:row.updated_at||new Date().toISOString(),backupDay:meta?.backupDay});
 setState('synced','Progresso da conta recuperado da nuvem.');
 if(reload){closing=true;window.location.reload();}
}
function baseline(row,h,lh){
 persistMeta({owner:user.id,remoteHash:h,localHash:lh,revision:row?.revision??null,syncedAt:row?(row.updated_at||new Date().toISOString()):null,backupDay:meta?.backupDay});
 setState(row?'synced':'empty',row?'Progresso confirmado na nuvem.':'A conta não possui registro na nuvem. Novas alterações serão enviadas automaticamente.');
}
function conflict(message){setState('conflict',message+' Consulte Configurações → Conta e sincronização. Nenhuma versão foi substituída.');}
function sameRemote(m,row,h){return m?.owner===user.id&&m.remoteHash===h&&String(m.revision??'')===String(row?.revision??'');}
async function reconcile(row,snap,{startup=false}={}){
 assertAccount();const local=parse(snap), lh=await hash(local), rh=await hash(row?.state_data??null);
 if(raw()!==snap)throw Error('Outra aba mudou os dados locais; recarregue a página.');
 if(meta?.owner&&meta.owner!==user.id){conflict('Controle local pertence a outra conta.');return false;}
 if(meta?.manualReview){conflict('Backup local importado: escolha expressamente a versão a preservar.');return false;}
 // Never let a fresh browser overwrite an existing cloud row, even if modules will seed defaults.
 if(row&&(!local||(blank(local)&&!blank(row.state_data)))){
   if(!startup&&observedRaw!==snap){conflict('A cópia local mudou fora desta aba.');return false;}
   restoreLocal(row,snap,rh,!startup);return true;
 }
 if(!local&&snap!==null){conflict('Cópia local incompatível.');return false;}
 if(row&&lh===rh){baseline(row,rh,lh);return true;}
 if(!row){
   if(meta?.remoteHash!=null){conflict('O registro anteriormente sincronizado não foi localizado na nuvem.');return false;}
   if(!local){baseline(null,null,null);return true;}
   if(!meta||meta.owner===user.id){baseline(null,null,null);setState('pending','Cópia local preservada. Envio automático após a abertura.');return true;}
 }
 if(row&&meta?.owner===user.id&&meta.pendingHash===rh){
   // If the previous answer was lost, recognize the exact snapshot already committed.
   persistMeta({owner:user.id,remoteHash:rh,localHash:rh,revision:row.revision,syncedAt:row.updated_at||new Date().toISOString(),backupDay:meta.backupDay});
   setState('pending','Envio anterior localizado; verificando novas alterações.');return true;
 }
 if(row&&sameRemote(meta,row,rh)){setState('pending','Alterações locais aguardando confirmação.');return true;}
 if(row&&meta?.owner===user.id&&meta.localHash===lh){restoreLocal(row,snap,rh,!startup);return true;}
 conflict('Há duas versões de progresso diferentes.');return false;
}
async function prepare(){
 if(prepared)return true;
 user=A()?.studyUser();assertAccount();
 LOCAL=A().storageKey('delta_study_v1');META=A().storageKey('delta_study_sync_meta_v1');RECOVERY=A().storageKey('delta_study_sync_recovery_v1');
 observedRaw=raw();meta=readMeta();
 try{
   const row=await readRemote();
   await reconcile(row,observedRaw,{startup:true});
   if(!parse(raw())&&(raw()!==null||mode==='conflict'))throw Error('Não foi encontrada uma cópia válida para abrir com segurança.');
 }catch(e){
   if(!parse(raw()))throw Error('Não foi possível verificar ou recuperar o progresso da nuvem. Tente novamente antes de iniciar novos registros.');
   setState('offline','Cópia local preservada. A nuvem não respondeu: '+(e.message||'erro de conexão'));
 }
 observedRaw=raw();prepared=true;return true;
}
function beforeLocalWrite(){
 if(!prepared||!A()?.isStudyReady()||closing||staleTab)return false;
 if(raw()!==observedRaw){staleTab=true;conflict('Outra aba alterou o progresso neste navegador; recarregue antes de salvar.');DS()?.notify?.(detail,'error');return false;}
 return true;
}
function enqueue(ms=220){if(!active||closing)return;clearTimeout(timer);timer=setTimeout(()=>{void syncNow();},ms);}
function localSaved(value){
 if(!prepared||closing)return;
 observedRaw=value;
 if(mode!=='conflict'){setState('pending','Registro salvo neste navegador. Aguardando confirmação da nuvem.');enqueue();}
}
async function writeSnapshot(data,expected){
 assertAccount();
 // Use the explicit immutable snapshot (never the mutable application state).
 const q=C().connect().from('ds_user_state');
 let request;
 if(expected)request=q.update({state_data:data}).eq('user_id',user.id).eq('revision',expected.revision).select('state_data,revision,updated_at').maybeSingle();
 else request=q.insert({user_id:user.id,state_data:data}).select('state_data,revision,updated_at').single();
 const {data:row,error}=await deadline(request);assertAccount();
 if(error)throw Error(error.message||'Servidor recusou o envio.');
 if(!row||!valid(row.state_data)||row.revision==null||await hash(row.state_data)!==await hash(data))throw Error('O servidor não confirmou a versão enviada.');
 if(expected&&Number(row.revision)<=Number(expected.revision))throw Error('O servidor não incrementou a revisão. Confira a versão na nuvem antes de novo envio.');
 return row;
}
async function sendSnapshot(snap,row,{manual=false}={}){
 const local=parse(snap);if(!local)throw Error('Não há cópia local válida para enviar.');
 if(row&&blank(local)&&!blank(row.state_data))throw Error('Envio de uma cópia vazia sobre progresso da nuvem foi bloqueado.');
 const lh=await hash(local),rh=await hash(row?.state_data??null);
 if(!manual&&!sameRemote(meta,row,rh))throw Error('A versão da nuvem mudou; nova consulta necessária.');
 if(raw()!==snap||staleTab)return;
 // Preserve cloud version at the beginning of each day; manual replacement always gets a backup.
 const day=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
 if(row&&(manual||meta?.backupDay!==day)){
   try{await deadline(C().backup(),10000);meta={...meta,backupDay:day};}
   catch(e){if(manual)throw Error('Backup da nuvem não confirmado. Nenhuma substituição manual efetuada.');console.warn('Delta Study: backup diário não confirmado',e?.message);}
 }
 if(raw()!==snap||staleTab)return;
 assertAccount();persistMeta({...meta,owner:user.id,remoteHash:rh,localHash:meta?.localHash??null,revision:row?.revision??null,pendingHash:lh,pendingAt:new Date().toISOString(),manualReview:false});
 setState('saving','Enviando a versão salva para a nuvem…');
 const saved=await writeSnapshot(local,row);
 remote=saved;lastCheck=Date.now();inspected=true;
 baseline(saved,lh,lh);
 if(raw()!==snap){setState('pending','Uma alteração mais recente está aguardando envio.');enqueue();}
}
async function work(fn){if(busy)return busy;busy=(async()=>{try{return await fn();}catch(e){const reason=e.message||'erro';if(mode!=='conflict')setState('offline','Nuvem não confirmada: '+reason+'. Seus registros locais foram preservados.');else DS()?.notify?.(reason,'error');return false;}finally{busy=null;paint();}})();return busy;}
async function syncNow(){
 if(!active||closing||staleTab||!A()?.isStudyReady())return false;
 return work(async()=>{
   const snap=raw();
   if(snap!==observedRaw){staleTab=true;conflict('Outra aba atualizou os dados locais; recarregue.');return false;}
   const row=await readRemote();
   if(raw()!==snap){enqueue();return false;}
   inspected=true;
   // Recheck metadata from disk in case another tab synchronized without changing state.
   meta=readMeta();
   if(!await reconcile(row,snap))return false;
   if(closing)return true;
   if(!parse(snap))return true;
   const lh=await hash(parse(snap)),rh=await hash(row?.state_data??null);
   if(lh===rh)return true;
   if(raw()!==snap){enqueue();return false;}
   // Do not send an uninitialised empty default state when the account has no cloud row.
   if(!row&&blank(parse(snap))){setState('empty','Nuvem sem progresso. Registre uma atividade para iniciar a sincronização.');return true;}
   await sendSnapshot(snap,row);return mode==='synced';
 });
}
function download(data,name){
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=window.URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>window.URL.revokeObjectURL(url),1000);
}
function localBackup(){const data=parse(raw())||DS()?.getState();if(valid(data))download(data,'delta-study-backup-local');}
async function list(){
 const root=$('ds-pdf-list');if(!root)return;root.replaceChildren();
 for(const item of await C().files()){const row=document.createElement('p'),b=document.createElement('button');b.type='button';b.className='secondary-button';b.textContent='Abrir '+item.title;
 b.onclick=async()=>{try{const url=await C().pdf(item.storage_path),a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Abrir PDF (link válido por 4 horas)';row.append(' ',a);}catch(e){DS()?.notify?.('Não foi possível abrir o PDF.','error');}};row.append(b);root.append(row);}
}
function setupPanel(){
 if($('ds-cloud-status'))return;
 const p=document.createElement('article');p.className='panel';p.innerHTML=`<h2>Conta e sincronização</h2><p id="ds-email-display"></p><p id="ds-cloud-status" role="status"></p><p id="ds-cloud-last-sync"></p><p id="ds-cloud-comparison"></p><div class="card-actions"><button id="ds-download" type="button" class="secondary-button">Baixar backup local</button><button id="ds-recovery-download" type="button" class="secondary-button">Baixar cópia de recuperação local</button><button id="ds-inspect" type="button" class="secondary-button">Consultar nuvem</button><button id="ds-cloud-download" type="button" class="secondary-button">Baixar cópia da nuvem</button><button id="ds-sync-now" type="button" class="primary-button">Sincronizar agora</button><button id="ds-send" type="button" class="secondary-button">Enviar dados locais</button><button id="ds-receive" type="button" class="secondary-button">Restaurar da nuvem</button><button id="ds-backup" type="button" class="secondary-button">Backup na nuvem</button></div><h3>Recuperar backup JSON</h3><input id="ds-import-file" type="file" accept=".json,application/json"><button id="ds-import" type="button" class="secondary-button">Restaurar arquivo local</button><p>A importação exige revisão antes de enviar para a nuvem.</p><h3>Biblioteca privada de PDFs</h3><input id="ds-pdf" type="file" accept="application/pdf,.pdf"><button id="ds-upload" type="button" class="primary-button">Enviar PDF</button><div id="ds-pdf-list"></div>`;
 $('settings').append(p);$('ds-email-display').textContent=user.email||'Conta autenticada';
 $('ds-download').onclick=localBackup;
 $('ds-recovery-download').onclick=()=>{const data=parse(localStorage.getItem(RECOVERY));if(data)download(data,'delta-study-recuperacao-local');};
 $('ds-inspect').onclick=()=>work(async()=>{await readRemote();inspected=true;paint();DS()?.notify?.('Versões consultadas. Compare os registros antes de substituir.');});
 $('ds-cloud-download').onclick=()=>work(async()=>{const row=await readRemote();inspected=true;if(!row)throw Error('Ainda não existe progresso na nuvem.');download(row.state_data,'delta-study-backup-nuvem');});
 $('ds-sync-now').onclick=()=>void syncNow();
 $('ds-receive').onclick=()=>work(async()=>{
   const snap=raw(),row=await readRemote();inspected=true;if(!row)throw Error('Nenhum registro encontrado na nuvem.');
   if(!confirm('Restaurar a versão da nuvem? '+describe(row.state_data)+'. A versão local será preservada em backup.'))return;
   if(snap&&parse(snap))localBackup();restoreLocal(row,snap,await hash(row.state_data),true);
 });
 $('ds-send').onclick=()=>work(async()=>{
   if(!inspected)throw Error('Consulte a nuvem antes de escolher uma versão.');
   if(meta?.owner&&meta.owner!==user.id)throw Error('A cópia local não pertence à conta verificada.');
   const selected=remote,snap=raw(),local=parse(snap);if(!local)throw Error('Cópia local inválida.');
   const row=await readRemote();if(fingerprint(selected)!==fingerprint(row)||await hash(selected?.state_data??null)!==await hash(row?.state_data??null))throw Error('A nuvem mudou. Consulte e compare novamente.');
   if(row&&blank(local)&&!blank(row.state_data))throw Error('A cópia local vazia não pode substituir a nuvem.');
   if(!confirm('Substituir a nuvem pela versão LOCAL? '+describe(local)+'. Será criado backup da versão anterior.'))return;
   localBackup();await sendSnapshot(snap,row,{manual:true});
 });
 $('ds-backup').onclick=()=>work(async()=>{assertAccount();await deadline(C().backup());DS()?.notify?.('Backup da nuvem criado.');});
 $('ds-import').onclick=()=>work(async()=>{
   const file=$('ds-import-file').files?.[0];if(!file||file.size>50*1024*1024)throw Error('Selecione um backup JSON de até 50 MB.');
   const snap=raw(),data=JSON.parse(await file.text());if(!valid(data))throw Error('Backup JSON incompatível.');
   if(!confirm('Confirme que este backup pertence à sua conta. Importar '+describe(data)+' somente neste navegador? O envio à nuvem ficará pausado.'))return;
   assertAccount();if(raw()!==snap)throw Error('Dados locais mudaram durante a importação.');
   if(snap){localBackup();preserveLocal(snap);}
   persistMeta({...meta,owner:user.id,manualReview:true});localStorage.setItem(LOCAL,JSON.stringify(data));closing=true;window.location.reload();
 });
 $('ds-upload').onclick=async()=>{try{await C().upload($('ds-pdf').files[0]);$('ds-pdf').value='';await list();DS()?.notify?.('PDF enviado.');}catch(e){DS()?.notify?.(e.message||'Falha no PDF.','error');}};
 paint();void list().catch(()=>{});
}
function activate(){
 if(active||!prepared)return false;setupPanel();const summary=$('ds-sync-summary');if(summary)summary.onclick=()=>DS()?.navigate?.('settings');active=true;
 if(mode!=='conflict'){
   // Persist the actual initial state, including schema defaults; cloud was already checked.
   if(DS()?.getState()&&parse(raw())&&JSON.stringify(DS().getState())!==raw())DS().saveState();
   enqueue(0);
 }
 setInterval(()=>{if(!active||closing||mode==='conflict')return;if(mode!=='synced'&&mode!=='empty'||Date.now()-lastCheck>30000)void syncNow();},4000);
 window.addEventListener('online',()=>{if(mode!=='conflict')void syncNow();});
 document.addEventListener('visibilitychange',()=>{if(mode!=='conflict'&&!closing)void syncNow();});
 window.addEventListener('storage',e=>{if(e.key===LOCAL&&raw()!==observedRaw){staleTab=true;conflict('Outra aba atualizou o progresso. Recarregue para evitar sobrescrever dados.');}});
 window.addEventListener('beforeunload',e=>{if(!closing&&hasPending()){e.preventDefault();e.returnValue='';}});
 return true;
}
function hasPending(){return !!parse(raw())&&['pending','saving','offline','conflict','error'].includes(mode);}
async function flush(){if(!active)return true;if(mode==='conflict')return false;try{await deadline(syncNow(),8000);return !hasPending();}catch(_){return false;}}
window.DeltaCloudSync=Object.freeze({version:VERSION,prepare,activate,beforeLocalWrite,localSaved,syncNow,flush,allowExit:()=>{closing=true;},getStatus:()=>({active,enabled:active&&mode!=='conflict',blocked:mode==='conflict',revision:meta?.revision??null,state:mode,lastConfirmed:meta?.syncedAt??null})});
})();
