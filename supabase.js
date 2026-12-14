/* Delta Study — conexão e sincronização explícita com controle de revisão */
(() => {
'use strict';
const URL = 'const URL = 'https://sflufykddtiafeisfskq.supabase.co';
const KEY = 'sb_publishable_ReWRaRX2MN3auurADLwlvQ_Em7xqo8F';
const LOCAL = 'delta_study_v1';
let client, user, revision = null, loaded = false;
const copy = x => JSON.parse(JSON.stringify(x));
const local = () => window.DeltaStudy.getState();
function connect(){
 if(!client){if(!URL.startsWith('https://') || KEY.startsWith('COLE_')) throw Error('Configure supabase.js primeiro.');
 client=window.supabase.createClient(URL,KEY,{auth:{storageKey:'delta-study-auth-v1'}});}
 return client;
}
function check(r){if(r.error) throw r.error; return r.data;}
async function login(email,password){const d=check(await connect().auth.signInWithPassword({email,password})); user=d.user; revision=null; loaded=false; return user;}
async function session(){const d=check(await connect().auth.getUser()); user=d.user; return user;}
function requireUser(){if(!user) throw Error('Entre na sua conta.'); return user.id;}
async function read(){const id=requireUser(); const row=check(await connect().from('ds_user_state').select('state_data,revision,updated_at').eq('user_id',id).maybeSingle()); revision=row?.revision??null; loaded=true; return row;}
function download(){const blob=new Blob([JSON.stringify(local(),null,2)],{type:'application/json'});const u=window.URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='delta-study-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>window.URL.revokeObjectURL(u),1000);}
async function save(){const id=requireUser();if(!loaded) throw Error('Consulte a nuvem primeiro.');const payload=copy(local());let q;
 if(revision===null){q=connect().from('ds_user_state').insert({user_id:id,state_data:payload}).select('revision').single();}
 else {q=connect().from('ds_user_state').update({state_data:payload}).eq('user_id',id).eq('revision',revision).select('revision').maybeSingle();}
 const row=check(await q);if(!row) {loaded=false;throw Error('Conflito: outro dispositivo alterou a nuvem. Baixe seu backup e consulte novamente.');}revision=row.revision;return revision;}
function restore(data){if(!data||typeof data!=='object'||!data.settings||!Array.isArray(data.subjects)||!Array.isArray(data.planning)||!Array.isArray(data.studyLogs)) throw Error('Backup incompatível.');download();localStorage.setItem(LOCAL,JSON.stringify(data));location.reload();}
async function backup(){requireUser();return check(await connect().rpc('ds_create_backup',{p_name:'Delta Study '+new Date().toISOString()}));}
async function logout(){check(await connect().auth.signOut());user=null;loaded=false;revision=null;}
async function upload(file){const id=requireUser();if(!file||!file.name.toLowerCase().endsWith('.pdf')||file.size>50*1024*1024)throw Error('Selecione um PDF de até 50 MB.');const name=crypto.randomUUID()+'.pdf';const path=id+'/'+name;check(await connect().storage.from('ds-private-pdfs').upload(path,file,{contentType:'application/pdf',upsert:false}));try{check(await connect().from('ds_materials').insert({user_id:id,local_id:name,title:file.name,filename:file.name,storage_path:path}));}catch(e){await connect().storage.from('ds-private-pdfs').remove([path]);throw e;}return path;}
async function files(){return check(await connect().from('ds_materials').select('id,title,storage_path').eq('user_id',requireUser()).not('storage_path','is',null).order('created_at',{ascending:false}));}
async function pdf(path){requireUser();return check(await connect().storage.from('ds-private-pdfs').createSignedUrl(path,60)).signedUrl;}
window.DeltaCloud={connect,login,session,read,save,restore,download,backup,logout,upload,files,pdf};
})();
