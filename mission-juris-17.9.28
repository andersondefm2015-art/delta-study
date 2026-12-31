/* Delta Study ↔ Delta Juris | índice temático de acórdãos, somente leitura */
(() => {
"use strict";
const BASE = "https://andersondefm2015-art.github.io/Delta-juris/";
const IDX = BASE + "data/missoes-juris/";
const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const key = s => norm(String(s ?? "").replace(/(^|[\/;])\s*\d+\s*\.\s*/g,"$1"));
const disciplines = Object.freeze({
 "direito administrativo":"administrativo","administrativo":"administrativo",
 "direito agrario":"agrario","agrario":"agrario",
 "direito ambiental":"ambiental","ambiental":"ambiental",
 "direito civil":"civil","civil":"civil",
 "direito constitucional":"constitucional","constitucional":"constitucional",
 "direito do consumidor":"consumidor","consumidor":"consumidor",
 "direito da crianca e do adolescente":"crianca_adolescente","estatuto da crianca e do adolescente":"crianca_adolescente","eca":"crianca_adolescente",
 "direito penal":"direito_penal","penal":"direito_penal",
 "direitos humanos":"direitos_humanos","direito eleitoral":"eleitoral","direito empresarial":"empresarial",
 "execucao penal":"execucao_penal","direito de execucao penal":"execucao_penal",
 "direito financeiro":"financeiro","direito internacional":"internacional",
 "legislacao penal especial":"legislacao_penal_especial","legislacao especial penal":"legislacao_penal_especial",
 "direito previdenciario":"previdenciario","direito processual civil":"processo_civil","direito processo civil":"processo_civil","processo civil":"processo_civil",
 "direito processual penal":"processo_penal","direito processo penal":"processo_penal","processo penal":"processo_penal",
 "direito do trabalho":"trabalhista","direito tributario":"tributario","tributario":"tributario"
});
const validSlug = s => typeof s==="string" && /^[a-z0-9_]+$/.test(s);
function subjectId(value){const normalized=norm(value);return Object.prototype.hasOwnProperty.call(disciplines,normalized) ? disciplines[normalized] : (validSlug(value)&&Object.values(disciplines).includes(value)?value:null);}
function topicList(value){
 if(!Array.isArray(value))return [];
 const seen=new Set(), result=[];
 for(const raw of value){
  if(typeof raw!=="string")continue;
  const t=raw.trim(), k=key(t);
  if(!k||seen.has(k))continue;
  seen.add(k);result.push(t);
 }
 return result;
}
function missionURL(subject, topics, record){
 const slug=subjectId(subject), list=topicList(topics);
 if(!slug || !list.length)return null;
 const url=new URL("missao-jurisprudencial.html",BASE);
 url.searchParams.set("materia",slug);
 list.forEach(t=>url.searchParams.append("assunto",t));
 if(typeof record==="string"&&/^STJ-\d{1,20}$/.test(record))url.searchParams.set("julgado",record);
 return url.href;
}
function queryFromURL(value){
 const p=new URL(value,BASE).searchParams;
 const slug=subjectId(p.get("materia"));
 const topics=topicList(p.getAll("assunto"));
 const record=p.get("julgado");
 return {slug,topics,record:/^STJ-\d{1,20}$/.test(record||"")?record:null};
}
const cache=new Map();
async function json(url){
 const now=Date.now(), hit=cache.get(url);
 if(hit&&now-hit.time<120000)return hit.promise;
 const promise=(async()=>{
  const res=await fetch(url,{cache:"no-cache"});
  if(!res.ok)throw Error("HTTP "+res.status);
  return res.json();
 })();
 cache.set(url,{time:now,promise});
 try{return await promise;}catch(e){if(cache.get(url)?.promise===promise)cache.delete(url);throw e;}
}
async function load(subject){
 const slug=subjectId(subject);
 if(!slug)return {kind:"unsupported",reason:"Disciplina não identificada no banco."};
 const manifest=await json(IDX+"manifest.json");
 if(manifest?.schema_version!==1||!Array.isArray(manifest.disciplinas))throw Error("Índice temático incompatível.");
 const meta=manifest.disciplinas.find(d=>d.id===slug);
 if(!meta||!meta.supported)return {kind:"unsupported",reason:"Esta disciplina ainda não possui indexação temática por assunto.",meta};
 if(meta.arquivo!=="materia-"+slug+".json")throw Error("Arquivo temático inválido.");
 const index=await json(IDX+meta.arquivo);
 if(index?.schema_version!==1||index.disciplina_id!==slug||!index.topics||!index.matches||!index.records||
    index.indexed!==meta.indexed||index.total!==meta.total)throw Error("Índice em atualização; tente novamente.");
 return {kind:"ready",slug,meta,index,manifest};
}
function match(index, labels){
 const results=new Map(), perTopic=[], termsSet=new Set(Object.values(index.topics).flatMap(x=>Array.isArray(x.terms)?x.terms:[]));
 for(const label of topicList(labels)){
  const k=key(label);
  // Somente título normalizado idêntico ou termo indexado idêntico.
  // Nunca substituir pela matéria inteira, nem usar palavras isoladas do título.
  const mapped=Object.prototype.hasOwnProperty.call(index.topics,k)?index.topics[k]:null;
  const terms=Array.isArray(mapped?.terms)&&mapped.terms.length?mapped.terms:(termsSet.has(k)?[k]:[]);
  const ids=new Set();
  for(const term of terms){
   const hits=Object.prototype.hasOwnProperty.call(index.matches,term)?index.matches[term]:[];
   if(!Array.isArray(hits))continue;
   for(const id of hits){
    if(typeof id!=="string"||!/^STJ-\d{1,20}$/.test(id)||!Object.prototype.hasOwnProperty.call(index.records,id)||!index.records[id]||typeof index.records[id]!=="object")continue;
    ids.add(id);
    const old=results.get(id)||{id,record:index.records[id],terms:new Set(),topics:new Set()};
    old.terms.add(term);old.topics.add(label);results.set(id,old);
   }
  }
  perTopic.push({label,indexed:terms.length>0,count:ids.size});
 }
 const rows=[...results.values()].map(x=>({...x,terms:[...x.terms].sort(),topics:[...x.topics]})).sort((a,b)=>String(b.record.data||"").localeCompare(String(a.record.data||""))||b.id.localeCompare(a.id));
 return {rows,perTopic};
}
function el(tag, text, cls){
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cls)node.className=cls;
 return node;
}
function openLink(href,label){
 const a=el("a",label,"secondary-button");
 a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a;
}
function show(node,text){node.replaceChildren(el("p",text));}
async function hydratePanel(panel){
 const target=panel.querySelector("[data-juris-mission-results]");
 if(!target||panel.dataset.jurisLoaded)return;
 panel.dataset.jurisLoaded="1";
 let source;
 try{source=JSON.parse(panel.dataset.jurisMission);}catch(_){return;}
 const {subject,topics}=source;
 const url=missionURL(subject,topics);
 if(!url)return;
 try{
  const bundle=await load(subject);
  if(!panel.isConnected)return;
  if(bundle.kind!=="ready"){show(target,bundle.reason);return;}
  const {index}=bundle,result=match(index,topics);
  target.replaceChildren();
  const count=result.rows.length;
  target.append(el("p",count?count+" acórdão(s) com correspondência temática no banco.":"Nenhum acórdão com correspondência temática encontrado no índice disponível."));
  if(index.indexed<index.total)target.append(el("p","Indexação parcial da matéria: "+index.indexed+" de "+index.total+" acórdãos; podem existir outros resultados ainda não indexados."));
  const missing=result.perTopic.filter(t=>!t.indexed);
  if(missing.length)target.append(el("p","Assuntos sem termos indexados: "+missing.map(x=>x.label).join("; ")+"."));
  for(const row of result.rows.slice(0,3)){
   const p=el("p",null);
   const a=openLink(missionURL(subject,topics,row.id),row.record.tribunal+" · "+row.record.processo);
   p.append(a,document.createTextNode(" — "+row.terms.slice(0,2).join("; ")));
   target.append(p);
  }
  if(count)target.append(el("p","Correspondências textuais automáticas; consulte a revisão e o inteiro teor no banco."));
 }catch(_){
  if(panel.isConnected)show(target,"Índice temático ainda indisponível. Não foram exibidos julgados genéricos; tente após a indexação no Delta Juris.");
 }
}
function hydrate(root){
 if(!root?.querySelectorAll)return;
 for(const panel of root.querySelectorAll("[data-juris-mission]"))void hydratePanel(panel);
}
function officialLink(value){
 try{
  const u=new URL(value);
  const hosts=["stj.jus.br","stf.jus.br","tst.jus.br","tse.jus.br","tcu.gov.br"];
  if(u.protocol==="https:"&&!u.username&&!u.password&&hosts.some(h=>u.hostname===h||u.hostname.endsWith("."+h)))return u.href;
 }catch(_){}
 return null;
}
async function loadBank(slug){
 if(!validSlug(slug))throw Error("Matéria inválida.");
 const manifest=await json(BASE+"data/jurisprudencia/manifest.json");
 const d=manifest?.disciplinas?.find(x=>x.id===slug);
 if(manifest?.schema_version!==1||!d||d.arquivo!=="materia-"+slug+".json")throw Error("Matéria não localizada no banco.");
 const rows=await json(BASE+"data/jurisprudencia/"+d.arquivo);
 if(!Array.isArray(rows)||rows.length!==d.total)throw Error("Banco em atualização.");
 return {meta:d,rows};
}
window.DeltaJurisMission=Object.freeze({version:"1.0.0",BASE,norm,key,subjectId,topicList,missionURL,queryFromURL,load,match,hydrate,officialLink,loadBank});
})();
