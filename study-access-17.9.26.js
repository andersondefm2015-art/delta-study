/* DELTA STUDY — Portal externo e autorização | Missão 17.9.26 | 1.0.2 */
(() => {
'use strict';
const VERSION='1.0.2', LOCAL='delta_study_v1', META='delta_study_sync_meta_v1';
const root=document.documentElement, page=root.getAttribute?.('data-ds-page')||root.dataset?.dsPage;
const $=id=>document.getElementById(id);
const cloud=()=>window.DeltaCloud;
const client=()=>cloud().connect();
let identity=null, role=null, authorized=false, shown=false, checking=false, navigating=false;
let initialRaw=null, legacyNotice='', handle=null, startPromise=null, bootPromise=null, adminProfiles=[], adminBusy=false;
const portalURL=(file)=>new URL(file,window.location.href).href;
function message(text,type='info',id='ds-access-message'){
 const el=$(id); if(el){el.textContent=text;el.dataset.kind=type;}
}
function route(file){ if(navigating)return; navigating=true; window.location.replace(portalURL(file==='index.html'?'index.html?release=17.9.26':file)); }
function loginRoute(){route(page==='admin'?'login.html?area=admin':'login.html');}
function hideStudy(text='Verificando sua autorização…'){
 if(page==='study'){
  const r=document.documentElement;r.removeAttribute('data-ds-access');shown=false;
  const panel=document.querySelector('.app-container'), gate=$('ds-access-gate');
  if(panel)panel.hidden=true;if(gate)gate.hidden=false;
  message(text,'info','ds-gate-message');
 }
}
function deny(text,kind='error'){
 authorized=false;
 if(page==='study'){hideStudy(text);message(text,kind,'ds-gate-message');}
 else if(page==='admin'){$('ds-admin-content').hidden=true;message(text,kind);}
 else message(text,kind);
}
function errorText(e){
 const s=String(e?.message||'');
 if(/Invalid login credentials|invalid_credentials/i.test(s))return 'E-mail ou senha inválidos.';
 if(/Email not confirmed|email_not_confirmed/i.test(s))return 'Confirme seu e-mail antes de entrar.';
 if(/already registered|already been registered/i.test(s))return 'Não foi possível solicitar acesso. Se já possui conta, tente entrar.';
 if(/rate limit|too many/i.test(s))return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
 if(/password.*(?:weak|length|least)/i.test(s))return 'A senha não atende aos requisitos de segurança.';
 return 'Não foi possível concluir a operação. Verifique a conexão e tente novamente.';
}
async function rpc(name,args={}){
 const {data,error}=await client().rpc(name,args);if(error)throw error;return data;
}
function deadline(promise,ms=15000){
 let timer;
 return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{
  timer=window.setTimeout(()=>reject(Error('Tempo limite de validação excedido.')),ms);
 })]).finally(()=>window.clearTimeout(timer));
}
async function identify(){
 const {data,error}=await client().auth.getSession();
 if(error)throw error;
 // getSession is only a hint. getUser verifies the identity on the server.
 if(!data?.session)return null;
 try{
   const user=await cloud().session();
   if(!user?.id)return null;
   const approved=(await rpc('ds_is_approved'))===true;
   const admin=approved&&(await rpc('ds_is_admin'))===true;
   return {user,approved,admin};
 }catch(e){
   if(e?.status===401||e?.status===403||e?.name==='AuthSessionMissingError')return null;
   throw e;
 }
}
function ownerKey(base,id){
 if(!['delta_study_v1','delta_study_sync_meta_v1','delta_study_sync_recovery_v1'].includes(base))throw Error('Chave não reconhecida.');
 if(typeof id!=='string'||!id.trim())throw Error('Conta não identificada.');
 return base+':'+id;
}
function storageKey(base){
 if(!identity?.id||!authorized||page!=='study')throw Error('A conta de estudos ainda não foi autorizada.');
 return ownerKey(base,identity.id);
}
function readMeta(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch(_){return null;}}
function migrateLocal(user){
 const dst=ownerKey(LOCAL,user.id), dstMeta=ownerKey(META,user.id);
 const oldRaw=localStorage.getItem(LOCAL), oldMeta=readMeta(META), prior=localStorage.getItem(dst);
 if(prior===null&&oldRaw!==null&&oldMeta?.owner===user.id){
  // Two writes; if storage fails, old data is still intact and no app is shown.
  JSON.parse(oldRaw);localStorage.setItem(dst,oldRaw);
  if(localStorage.getItem(dstMeta)===null)localStorage.setItem(dstMeta,JSON.stringify(oldMeta));
 } else if(prior===null&&oldRaw!==null&&!oldMeta?.owner){
  // Unknown owner: NEVER reveal or import another person's legacy history.
  legacyNotice='Há uma cópia antiga sem vínculo de conta preservada neste navegador. Ela não foi importada automaticamente; seus dados da nuvem serão consultados.';
 }
 initialRaw=localStorage.getItem(dst);
 // Explain origin when legacy metadata exists but the browser is new for this account.
 return initialRaw;
}
function installScopedRestore(){
 // Legacy DeltaCloud.restore wrote to the unscoped key. Keep the same API,
 // but ensure all restores in this release write only to the verified account.
 cloud().restore=function(data){
  if(!isStudyReady()||!data||typeof data!=='object'||!data.settings||
    !['subjects','planning','studyLogs','contents','materials','questions','reviews'].every(k=>Array.isArray(data[k])))throw Error('Backup incompatível ou acesso não autorizado.');
  cloud().download();
  const before=localStorage.getItem(storageKey(LOCAL));
  if(before!==null)localStorage.setItem(storageKey('delta_study_sync_recovery_v1'),before);
  localStorage.setItem(storageKey(META),JSON.stringify({...readMeta(storageKey(META)),owner:identity.id,manualReview:true}));
  localStorage.setItem(storageKey(LOCAL),JSON.stringify(data));
  window.location.reload();
 };
}
function watch(){
 if(handle)return;
 const verify=()=>{void revalidate();};
 handle=window.setInterval(verify,60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify();});
 window.addEventListener('focus',verify);
 window.addEventListener('pageshow',event=>{if(event.persisted){if(page==='study')hideStudy();else if(page==='admin')$('ds-admin-content').hidden=true;verify();}});
 // No asynchronous Supabase calls inside auth callback (avoid auth-lock deadlocks).
 client().auth.onAuthStateChange((event,session)=>{
  if(!identity)return;
  if(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==identity.id)){
   window.DeltaCloudSync?.allowExit();
   deny('Sessão encerrada ou conta alterada. Entre novamente.');loginRoute();
  } else if(event==='TOKEN_REFRESHED'||event==='USER_UPDATED')window.setTimeout(verify,0);
 });
}
async function revalidate(){
 if(checking||navigating||!identity)return false;checking=true;
 try{
  const next=await deadline(identify());
  if(!next||next.user.id!==identity.id){deny('Sessão encerrada. Entre novamente.');loginRoute();return false;}
  if(!next.approved||(page==='admin'&&!next.admin)){deny('Seu acesso não está autorizado. Entre com uma conta autorizada.');loginRoute();return false;}
  role=next.admin?'admin':'student';authorized=true;
  if(page==='study'&&window.DeltaStudy?.bootReady?.()===true&&window.DeltaCloudSync?.getStatus()?.active===true)finishStudy();
  if(page==='admin')$('ds-admin-content').hidden=false;
  return true;
 }catch(_){deny('Não foi possível confirmar sua autorização. Recarregue a página quando a conexão voltar.');return false;}
 finally{checking=false;}
}
async function prepareStudy(){
 if(page!=='study')return false;
 if(startPromise)return startPromise;
 startPromise=(async()=>{
  try{
   if(!cloud()?.connect)throw Error('Módulo de conexão indisponível.');
   const next=await deadline(identify());
   if(!next){loginRoute();return false;}
   if(!next.approved){route('login.html?status=approval');return false;}
   identity=next.user;role=next.admin?'admin':'student';
   // The profile name is display-only. It cannot grant roles or approval.
   try {
    const {data}=await deadline(client().from('ds_profiles').select('full_name').eq('id',identity.id).maybeSingle(),3500);
    if(data?.full_name)identity={...identity,displayName:String(data.full_name)};
   } catch(_) {}
   // Never initialise the study app before identity, approval and storage isolation.
   if(navigating)return false;
   migrateLocal(identity);authorized=true;installScopedRestore();watch();
   message('Conta autorizada. Carregando seu painel de estudos…','info','ds-gate-message');
   return true;
  }catch(e){console.error('Delta Study — validação de acesso:',e?.message||'erro');deny('Não foi possível verificar o acesso. Confira a conexão e clique em Tentar novamente.');return false;}
 })();
 return startPromise;
}
function finishStudy(){
 if(!isStudyReady()||window.DeltaCloudSync?.getStatus()?.active!==true||window.DeltaStudy?.portalVersion!=='17.9.26'||window.DeltaStudy?.bootReady?.()!==true)return false;
 // Set the live DOM attribute AND hidden properties; the gate is not left dependent on a CSS marker alone.
 const r=document.documentElement,panel=document.querySelector('.app-container'),gate=$('ds-access-gate');
 if(!panel||!gate)return false;
 r.setAttribute('data-ds-access','ready');panel.hidden=false;gate.hidden=true;shown=true;
 const admin=$('ds-admin-link');if(admin)admin.hidden=role!=='admin';
 const name=String(identity.displayName||identity.user_metadata?.full_name||'Estudante').trim()||'Estudante';
 const first=name.split(/\s+/)[0];
 if($('ds-profile-name'))$('ds-profile-name').textContent=first;
 if($('ds-profile-avatar'))$('ds-profile-avatar').textContent=first.charAt(0).toUpperCase();
 if($('ds-welcome-name'))$('ds-welcome-name').textContent='Bem-vindo, '+first+'!';
 const logout=$('ds-portal-logout');if(logout)logout.onclick=signOut;
 if(legacyNotice){window.DeltaStudy?.notify?.(legacyNotice,'warning');legacyNotice='';}
 return true;
}
async function bootStudy(){
 if(page!=='study')return false;
 if(bootPromise)return bootPromise;
 bootPromise=(async()=>{
  try{
   if(window.DeltaStudy?.portalVersion!=='17.9.26'||typeof window.DeltaStudy?.init!=='function')throw Error('Núcleo incompatível ou não carregado.');
   message('Validando sua sessão no servidor…','info','ds-gate-message');
   if(!await prepareStudy())return false;
   if(!isStudyReady())return false;
   const sync=window.DeltaCloudSync;
   if(sync?.version!=='1.4.0')throw Error('Módulo de sincronização incompatível ou ausente.');
   message('Consultando o progresso da sua conta na nuvem…','info','ds-gate-message');
   try { if(!await sync.prepare())throw Error('Consulta não confirmada.'); }
   catch(e){deny('Não foi possível verificar ou recuperar o progresso da nuvem. Tente novamente antes de iniciar novos registros.');return false;}
   const done=window.DeltaStudy.init();
   if(done!==true||window.DeltaStudy.bootReady?.()!==true)throw Error('Inicialização do núcleo não confirmada.');
   if(!sync.activate())throw Error('Sincronização não iniciada.');
   if(!finishStudy())throw Error('Não foi possível liberar a página.');
   console.info('DELTA STUDY — Área de estudos liberada (17.9.26).');
   return true;
  }catch(e){
   console.error('Delta Study — inicialização protegida:',e?.message||'erro');
   deny('Não foi possível carregar o painel. Clique em Tentar novamente. Se persistir, consulte o console.');return false;
  }
 })();
 return bootPromise;
}
function isStudyReady(){return page==='study'&&authorized&&!!identity&&!navigating;}
async function signOut(){
 if(navigating)return;
 if(page==='study'&&window.DeltaCloudSync){
  const ok=await window.DeltaCloudSync.flush();
  if(!ok&&!window.confirm('Existem alterações não confirmadas na nuvem. Seus dados locais serão preservados neste navegador. Deseja sair mesmo assim?'))return;
 }
 if(page==='study')hideStudy('Encerrando sua sessão…');
 authorized=false;
 try{
  // End only this browser's session; other devices can remain signed in.
  const {error}=await client().auth.signOut({scope:'local'});if(error)throw error;
  window.DeltaCloudSync?.allowExit();
  identity=null;role=null;route('login.html');
 }catch(_){
  deny('Não foi possível encerrar a sessão. Tente novamente ou recarregue a página.');
 }
}
function setBusy(form,busy){
 if(!form)return; form.querySelectorAll('button[type="submit"]').forEach(b=>b.disabled=busy);
 form.setAttribute('aria-busy',String(busy));
}
function displaySession(info){
 const box=$('ds-session-box');
 $('ds-login-form').hidden=!!info;
 $('ds-register-box').hidden=!!info;
 box.hidden=!info;
 if(!info)return;
 $('ds-session-email').textContent=info.user.email||'Conta autenticada';
 $('ds-session-study').hidden=!info.approved;
 $('ds-session-admin').hidden=!info.admin;
 $('ds-session-recheck').hidden=info.approved;
 if(!info.approved)message('Sua conta está aguardando autorização ou está bloqueada. O administrador precisa liberar o acesso.','warning');
 else message('Sua conta está autorizada.');
}
async function loginInfo(){
 if(!cloud()?.connect){message('A conexão com a plataforma não carregou. Recarregue esta página.','error');return null;}
 try{const info=await identify();displaySession(info);return info;}
 catch(_){message('Não foi possível verificar a sessão. Tente novamente.','error');return null;}
}
function area(){return new URL(window.location.href).searchParams.get('area')==='admin'?'admin':'study';}
async function initLogin(){
 const form=$('ds-login-form'), reg=$('ds-register-form');
 if(!form||!reg)return;
 if(area()==='admin')$('ds-admin-mode').checked=true;
 else $('ds-study-mode').checked=true;
 const status=new URL(window.location.href).searchParams.get('status');
 if(status==='approval')message('Seu perfil ainda não está autorizado.','warning');
 $('ds-switch-register').addEventListener('click',()=>{form.hidden=true;reg.hidden=false;$('ds-switch-register').hidden=true;$('ds-switch-login').hidden=false;message('O cadastro será analisado pelo administrador.');$('ds-register-name').focus();});
 $('ds-switch-login').addEventListener('click',()=>{reg.hidden=true;form.hidden=false;$('ds-switch-register').hidden=false;$('ds-switch-login').hidden=true;message('');$('ds-email').focus();});
 $('ds-password-toggle').addEventListener('click',()=>{const input=$('ds-password'),show=input.type==='password';input.type=show?'text':'password';$('ds-password-toggle').textContent=show?'Ocultar':'Mostrar';$('ds-password-toggle').setAttribute('aria-pressed',String(show));});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(form.getAttribute('aria-busy')==='true')return;setBusy(form,true);message('Confirmando suas credenciais…');
  try{
   const password=$('ds-password').value,email=$('ds-email').value.trim();await cloud().login(email,password);
   $('ds-password').value='';
   const info=await identify();if(!info){message('Não foi possível confirmar a sessão. Entre novamente.','error');return;}
   if(!info.approved){displaySession(info);return;}
   if($('ds-admin-mode').checked&&!info.admin){displaySession(info);message('Esta conta não possui permissão de administrador.','error');return;}
   route($('ds-admin-mode').checked?'admin.html':'index.html');
  }catch(e){$('ds-password').value='';message(errorText(e),'error');}
  finally{setBusy(form,false);}
 });
 reg.addEventListener('submit',async e=>{
  e.preventDefault();if(reg.getAttribute('aria-busy')==='true')return;setBusy(reg,true);message('Enviando a solicitação…');
  try{
   const {data,error}=await client().auth.signUp({email:$('ds-register-email').value.trim(),password:$('ds-register-password').value,
    options:{data:{full_name:$('ds-register-name').value.trim()},emailRedirectTo:portalURL('login.html')}});
   if(error)throw error;
   $('ds-register-password').value='';reg.reset();reg.hidden=true;form.hidden=false;$('ds-switch-register').hidden=false;$('ds-switch-login').hidden=true;
   if(data?.session){const info=await identify();displaySession(info);}
   message('Solicitação recebida. Caso seja necessário, confirme seu e-mail. O acesso depende da aprovação do administrador.','success');
  }catch(e){$('ds-register-password').value='';message(errorText(e),'error');}
  finally{setBusy(reg,false);}
 });
 $('ds-session-study').addEventListener('click',()=>route('index.html'));
 $('ds-session-admin').addEventListener('click',()=>route('admin.html'));
 $('ds-session-recheck').addEventListener('click',loginInfo);
 $('ds-session-signout').addEventListener('click',signOut);
 await loginInfo();
}
const states={pending:'Pendente',approved:'Aprovado',blocked:'Bloqueado'};
const roles={admin:'Administrador',student:'Aluno'};
function renderProfiles(){
 const search=$('ds-user-search').value.trim().toLocaleLowerCase('pt-BR'),filter=$('ds-status-filter').value;
 const list=$('ds-user-list');list.replaceChildren();
 $('ds-count-pending').textContent=String(adminProfiles.filter(x=>x.status==='pending').length);
 $('ds-count-approved').textContent=String(adminProfiles.filter(x=>x.status==='approved').length);
 $('ds-count-blocked').textContent=String(adminProfiles.filter(x=>x.status==='blocked').length);
 const matches=adminProfiles.filter(x=>(!filter||x.status===filter)&&[x.email,x.full_name].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(search)||!search));
 if(!matches.length){const p=document.createElement('p');p.className='empty';p.textContent='Nenhum usuário encontrado.';list.append(p);return;}
 for(const item of matches){
  const row=document.createElement('article');row.className='user-row';
  const info=document.createElement('div'),name=document.createElement('strong'),email=document.createElement('span'),sub=document.createElement('small');
  name.textContent=item.full_name||item.email||'Usuário';email.textContent=item.email||'E-mail não informado';sub.textContent=roles[item.role]||'Perfil desconhecido';
  info.className='user-info';info.append(name,email,sub);
  const status=document.createElement('span');status.className='user-status';status.dataset.status=Object.hasOwn(states,item.status)?item.status:'unknown';status.textContent=states[item.status]||'Desconhecido';
  const actions=document.createElement('div');actions.className='user-actions';
  if(item.role==='student'&&item.id!==identity?.id&&Object.hasOwn(states,item.status)){
   const choices=[['approved','Aprovar'],['blocked','Bloquear'],['pending','Tornar pendente']];
   for(const [next,label] of choices){if(next===item.status)continue;const b=document.createElement('button');b.type='button';b.className=next==='approved'?'primary compact':'secondary compact';b.textContent=label;b.disabled=adminBusy;b.addEventListener('click',()=>void manageProfile(item,next));actions.append(b);}
  }else{const t=document.createElement('small');t.textContent='Perfil protegido';actions.append(t);}
  row.append(info,status,actions);list.append(row);
 }
}
async function listProfiles(){
 // PostgREST pagination; use existing administrator SELECT policy.
 const profiles=[];for(let from=0;from<10000;from+=200){
  const {data,error}=await client().from('ds_profiles').select('id,email,full_name,role,status,created_at').order('created_at',{ascending:false}).order('id',{ascending:true}).range(from,from+199);
  if(error)throw error;if(!Array.isArray(data))throw Error('Resposta inesperada.');
  profiles.push(...data);if(data.length<200){adminProfiles=profiles;renderProfiles();return;}
 }
 throw Error('Limite de listagem alcançado.');
}
async function refreshProfiles(){
 if(adminBusy)return;adminBusy=true;$('ds-admin-refresh').disabled=true;
 try{
  if(!await revalidate())return;
  await listProfiles();message('Lista de usuários atualizada.','success');
 }catch(_){message('Não foi possível consultar os perfis. Verifique a conexão e sua autorização.','error');}
 finally{adminBusy=false;$('ds-admin-refresh').disabled=false;renderProfiles();}
}
async function manageProfile(item,next){
 if(adminBusy||!authorized||role!=='admin'||item.role!=='student'||item.id===identity?.id||!Object.hasOwn(states,next))return;
 const verb={approved:'aprovar',blocked:'bloquear',pending:'tornar pendente'}[next];
 if(!window.confirm('Deseja '+verb+' o acesso de '+(item.email||item.full_name||'este usuário')+'? Nenhum histórico de estudo será apagado.'))return;
 adminBusy=true;renderProfiles();$('ds-admin-refresh').disabled=true;
 try{
  if(!await revalidate())return;
  await rpc('ds_manage_user',{p_user_id:item.id,p_status:next});
  await listProfiles();
  if(adminProfiles.find(x=>x.id===item.id)?.status===next)message('Situação do usuário atualizada.','success');
  else message('A alteração não foi confirmada. Consulte a lista novamente.','warning');
 }catch(_){message('Não foi possível alterar a autorização. Confira suas permissões e tente novamente.','error');}
 finally{adminBusy=false;$('ds-admin-refresh').disabled=false;renderProfiles();}
}
async function initAdmin(){
 $('ds-admin-content').hidden=true;
 $('ds-admin-signout').addEventListener('click',signOut);
 $('ds-admin-refresh').addEventListener('click',refreshProfiles);
 $('ds-user-search').addEventListener('input',renderProfiles);
 $('ds-status-filter').addEventListener('change',renderProfiles);
 try{
  const info=await identify();
  if(!info){loginRoute();return;}
  if(!info.approved||!info.admin){deny('Acesso restrito a administradores autorizados.');return;}
  identity=info.user;role='admin';authorized=true;$('ds-admin-email').textContent=identity.email||'Administrador';
  $('ds-admin-content').hidden=false;watch();await refreshProfiles();
 }catch(_){deny('Não foi possível validar a permissão de administrador. Tente novamente.');}
}
window.DeltaAccess=Object.freeze({version:VERSION,bootStudy,prepareStudy,finishStudy,isStudyReady,
 storageKey,initialRaw:()=>initialRaw,studyUser:()=>isStudyReady()?identity:null,
 isAdmin:()=>authorized&&role==='admin',signOut,revalidate,
 showBootError:()=>deny('Não foi possível inicializar o painel. Recarregue a página; seus dados permanecem preservados.')});
function launch(){if(page==='login')void initLogin();else if(page==='admin')void initAdmin();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',launch,{once:true});else launch();
})();
