/* DELTA STUDY — MISSÃO 17.9.14 — Painel integrado por conteúdo v1.0.2.
   Consulta os registros existentes. Não grava, não recalcula tarefas, não altera prioridades do planejador. */
(() => {
  "use strict";
  const VERSION="1.0.2", MIN_SAMPLE=20, LOW_ACCURACY=60;
  const DS=()=>window.DeltaStudy, L=()=>window.DeltaLegislation, LR=()=>window.DeltaLawReviews, S=()=>DS()?.getState?.();
  const arr=x=>Array.isArray(x)?x:[], $=id=>document.getElementById(id), key=x=>String(x??"").trim();
  const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const norm=x=>key(x).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
  const topical=x=>norm(x).replace(/^(?:\d+(?:\.\d+)*|[a-z])[.)]\s*/,"").replace(/[.:;]$/g,"").trim();
  // Equivalências verificadas no catálogo original, sempre restritas à disciplina.
  // Nunca usar aproximação por trecho ou inferir um vínculo de conteúdo genérico.
  const VERIFIED_ALIASES=Object.freeze([
    ["Direito Penal","direito penal no tempo","Aplicação da Lei Penal no tempo"],
    ["Direito Penal","lei penal no tempo","Aplicação da Lei Penal no tempo"],
    ["Direito Administrativo","controle da administração","Controle da Administração Pública"]
  ]);
  function smartReviewSource(s){
    const base=s.smartQuestionReviews;
    // Estrutura atual do smart-reviews.js: smartQuestionReviews.entries.
    if(Array.isArray(base?.entries))return {path:"smartQuestionReviews.entries",records:base.entries};
    if(base?.entries&&typeof base.entries==="object")return {path:"smartQuestionReviews.entries",records:Object.values(base.entries)};
    // Compatibilidade de leitura apenas. Não duplicar quando a fonte principal existe.
    if(Array.isArray(s.smartReviews))return {path:"smartReviews",records:s.smartReviews};
    if(Array.isArray(s.smartReviews?.items))return {path:"smartReviews.items",records:s.smartReviews.items};
    return null;
  }
  const dateOK=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||"")&&!Number.isNaN(Date.parse(x+"T12:00:00Z"))&&new Date(x+"T12:00:00Z").toISOString().slice(0,10)===x;
  const integer=x=>typeof x!=="boolean"&&x!==null&&x!==undefined&&key(x)!==""&&Number.isSafeInteger(Number(x))&&Number(x)>=0?Number(x):null;
  const amount=x=>integer(x)??0, percent=(n,d)=>d>0?100*n/d:null, pct=x=>x===null?"—":x.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";
  const round=x=>Math.round(x*10)/10, dur=x=>Math.floor(x/60)+"h "+String(x%60).padStart(2,"0")+"min";
  const textOf=x=>typeof x==="string"?x:x?.title??x?.name??x?.text??"";
  const names=x=>Array.isArray(x)?x.map(textOf):typeof x==="string"?x.split(/[;\n]+/):[];
  function append(map,k,v){if(!k)return;if(!map.has(k))map.set(k,[]);map.get(k).push(v)}
  const unique=vs=>Array.isArray(vs)&&vs.length===1?vs[0]:null;
  const scoped=(sid,t)=>JSON.stringify([sid,t]);
  const status=x=>norm(x).replace(/[_-]/g," ");
  function pdfMetric(c){
    const start=integer(c.startPage),end=integer(c.endPage),last=integer(c.lastPage);
    if(start===null||start<1||end===null||end<start){return {read:null,total:null,percent:c.completed===true?100:null,completed:c.completed===true};}
    const total=end-start+1,read=c.completed===true?total:last===null?null:Math.min(total,Math.max(0,last-start+1));
    return {read,total,percent:read===null?null:percent(read,total),completed:c.completed===true};
  }
  function newLaw(){return {available:false,links:0,completed:0,numericRead:0,numericTotal:0,manual:0,manualCompleted:0,percent:null,ratios:[]}}
  const newJuris=()=>({blocks:0,completed:0,minutes:0});
  const newQuestions=()=>({records:0,correct:0,wrong:0,answered:0,accuracy:null,sufficient:false});
  const newReviews=()=>({due:0,late:0,upcoming:0,undated:0,total:0});
  function incrementReview(m,d,today){m.total++;if(!dateOK(d)){m.undated++;return}if(d<today)m.late++;else if(d===today)m.due++;else m.upcoming++;}
  function pendingReview(x){
    if(!x||x.completed===true||x.mastered===true||x.dominated===true||x.active===false)return null;
    const st=status(x.status??x.state),next=x.nextReviewDate??x.nextDate??x.nextReview??x.dueDate??x.scheduledDate;
    if(["completed","complete","done","finished","mastered","dominated","concluida","concluido","finalizada","finalizado","dominado","dominado(a)","cancelled","canceled","cancelada","cancelado","archived","arquivado","rescheduled"].includes(st))return null;
    const explicit=["pending","active","scheduled","partial","learning","due","overdue","pendente","ativa","ativo","agendada","agendado","atrasada","atrasado","em andamento","a revisar"].includes(st)||x.completed===false||x.mastered===false;
    if(!explicit&&!(dateOK(next)&&!st))return null;
    return {date:next??x.reviewDate??x.date??null};
  }
  function getReport(s=S(),today=DS()?.today?.()){
    if(!s||!dateOK(today))return null;
    const audit={duplicateContents:0,unassignedLaw:0,unassignedQuestions:0,unassignedQuestionRecords:0,unassignedJurisBlocks:0,unassignedJurisMinutes:0,
      unassignedLawReviews:0,mixedQuestions:0,mixedQuestionRecords:0,mixedQuestionReviews:0,unassignedQuestionReviews:0,unassignedOtherReviews:0,unknownReviewRecords:0,unassignedQuestionTopics:[],unassignedQuestionReviewTopics:[]};
    const subjects=arr(s.subjects).filter(x=>key(x?.id)),subjectById=new Map(),subjectByName=new Map();
    for(const sub of subjects){append(subjectById,key(sub.id),sub);append(subjectByName,norm(sub.name),sub)}
    const catalog=arr(s.contents).filter(c=>key(c?.id)),byId=new Map(),titleMap=new Map(),aliasMap=new Map(),rows=new Map(),materialMap=new Map();
    for(const c of catalog)append(byId,key(c.id),c);
    for(const m of arr(s.materials))if(key(m?.id))append(materialMap,key(m.id),m);
    for(const c of catalog){
      const cid=key(c.id),sid=key(c.subjectId);if(byId.get(cid).length!==1||!unique(subjectById.get(sid))){audit.duplicateContents++;continue}
      const mat=unique(materialMap.get(key(c.materialId))),sub=unique(subjectById.get(sid));
      const row={id:cid,subjectId:sid,subject:sub.name||"Disciplina",title:c.title||"Conteúdo sem título",
        material:mat?.filename??mat?.name??mat?.title??"Material não identificado",materialId:key(c.materialId),order:integer(c.order)??integer(c.startPage)??0,
        pdf:pdfMetric(c),law:newLaw(),lawApplicable:sub.hasLegislation!==false&&!(["portugues","lingua portuguesa","jurisprudencia"].includes(norm(sub.name))),
        juris:newJuris(),questions:newQuestions(),lawReviews:newReviews(),questionReviews:newReviews(),otherReviews:newReviews(),coverage:null,basis:[],priority:[]};
      rows.set(cid,row);
      // Não atribuir por busca parcial. Títulos e subtítulos exatos e únicos na disciplina.
      const title=topical(c.title);if(title)append(titleMap,scoped(sid,title),cid);
      const aliases=new Set([...names(c.subtitle),...names(c.subtopics)].map(topical).filter(t=>t&&t!==title));
      for(const alias of aliases)append(aliasMap,scoped(sid,alias),cid);
    }
    // Inclui somente equivalências de título que sejam únicas no catálogo atual.
    const verifiedMap=new Map();
    for(const [discipline,alias,title] of VERIFIED_ALIASES){
      const sub=unique(subjectByName.get(norm(discipline)));
      if(!sub)continue;
      const sid=key(sub.id),target=unique(titleMap.get(scoped(sid,topical(title))));
      if(target)append(verifiedMap,scoped(sid,topical(alias)),target);
    }
    function resolveSubject(x,fallback){
      const provided=key(x?.subjectId);if(provided)return unique(subjectById.get(provided))?provided:null;
      const label=typeof x?.subject==="string"?x.subject:x?.subjectName??x?.disc;
      if(key(label)){const sub=unique(subjectByName.get(norm(label)));return sub?key(sub.id):null;}
      return unique(subjectById.get(key(fallback)))?key(fallback):null;
    }
    function resolve(sid,id,topic,verified=false){
      if(key(id)){const r=rows.get(key(id));return r&&r.subjectId===sid?r.id:null;}
      if(!sid||!topical(topic))return null;
      const k=scoped(sid,topical(topic)),candidates=new Set([...(titleMap.get(k)||[]),...(aliasMap.get(k)||[]),...(verified?verifiedMap.get(k)||[]:[])]);
      return candidates.size===1?[...candidates][0]:null;
    }
    const missedQuestions=new Map(),missedReviews=new Map();
    const sourceTopic=x=>typeof x?.topic==="string"?x.topic:x?.topic?.name??x?.topicName??x?.title??"";
    // Registros marcados como variados são disciplinares e nunca recebem crédito por conteúdo.
    // Reconhece também a denominação histórica exata, sem alterar registros antigos.
    const mixed=x=>x?.contentScope==="mixed"||(!key(x?.contentId)&&topical(sourceTopic(x))==="assuntos variados");
    function resolveQuestion(x,sid){
      if(mixed(x)||x.contentScope==="catalog"&&!key(x.contentId))return null;
      return resolve(sid,x.contentId,sourceTopic(x),true);
    }
    function missed(map,x,sid,count){
      const label=unique(subjectById.get(sid))?.name??(typeof x.subject==="string"?x.subject:"Disciplina não identificada");
      const topic=key(sourceTopic(x))||"Assunto não informado",k=scoped(norm(label),topical(topic));
      if(!map.has(k))map.set(k,{subject:label,topic,number:0,records:0});
      const m=map.get(k);m.number+=count;m.records++;
    }
    const assocById=new Map(),assignedLaw=new Set(),laws=arr(s.legislation);
    const lawAvailable=typeof L()?.getAssociationsForContents==="function"&&typeof L()?.getArticleProgress==="function";
    if(lawAvailable){
      for(const r of rows.values())r.law.available=true;
      for(const sub of subjects){
        const sid=key(sub.id),scope=catalog.filter(c=>key(c.subjectId)===sid&&rows.has(key(c.id)));
        // Usa exatamente a rotina de associação do catálogo atual.
        const refs=L().getAssociationsForContents(sid,scope,s);
        for(const a of arr(refs)){
          const r=rows.get(key(a.resolvedContentId));if(!r||r.subjectId!==sid)continue;
          const aid=key(a.id);if(aid){append(assocById,aid,r.id);assignedLaw.add(aid)}
          const p=L().getArticleProgress(a);r.law.links++;if(a.completed===true)r.law.completed++;
          if(p&&p.total>0&&Number.isFinite(p.read)){r.law.numericRead+=p.read;r.law.numericTotal+=p.total;r.law.ratios.push(p.read/p.total);}
          else{r.law.manual++;if(a.completed===true)r.law.manualCompleted++;r.law.ratios.push(a.completed===true?1:0);}
        }
      }
      audit.unassignedLaw=laws.filter(a=>!key(a?.id)||!assignedLaw.has(key(a.id))).length;
    }
    // Questões: somente registros efetivos, sem usar tarefas de questões planejadas como respostas.
    for(const q of arr(s.questions)){
      if(!q||dateOK(q.date)&&q.date>today)continue;
      const correct=integer(q.correct),wrong=integer(q.wrong);if(correct===null||wrong===null||correct+wrong===0)continue;
      const sid=resolveSubject(q),id=resolveQuestion(q,sid);
      if(!id){
        audit.unassignedQuestions+=correct+wrong;audit.unassignedQuestionRecords++;
        if(mixed(q)){audit.mixedQuestions+=correct+wrong;audit.mixedQuestionRecords++;}
        else missed(missedQuestions,q,sid,correct+wrong);
        continue;
      }
      const m=rows.get(id).questions;m.records++;m.correct+=correct;m.wrong+=wrong;m.answered+=correct+wrong;
    }
    // Jurisprudência: minutos efetivamente salvos e/ou conclusão manual. Sem rateio de blocos compartilhados.
    const linkedLogs=new Map(),consumedTaskLogs=new Set();
    for(const log of arr(s.studyLogs))if(log?.type==="jurisprudence"&&key(log.taskId))append(linkedLogs,key(log.taskId),log);
    for(const day of arr(s.planning)){
      if(!dateOK(day?.date)||day.date>today)continue;
      const fallback=arr(day.subjectIds).length>1?null:day.subjectId??arr(day.subjectIds)[0];
      for(const task of arr(day.tasks)){
        if(task?.type!=="jurisprudence")continue;
        const tid=key(task.id),logs=arr(linkedLogs.get(tid)).filter(l=>l.date===day.date);
        // Mesmo um bloco removido não pode ser contado duas vezes através do registro vinculado.
        for(const log of logs)consumedTaskLogs.add(log);
        if(["cancelled","rescheduled"].includes(task.status))continue;
        const minutes=Math.max(amount(task.actualMinutes),...logs.map(l=>amount(l.minutes)));
        if(!minutes&&task.completed!==true)continue;
        const sid=resolveSubject(task,fallback),refs=key(task.contentId)?[{contentId:task.contentId}]:arr(task.contents).length?task.contents:arr(task.topics).map(t=>({title:textOf(t)}));
        const ids=refs.map(r=>resolve(sid,r?.contentId??r?.id,r?.title??r?.topic)),distinct=new Set(ids.filter(Boolean));
        const id=refs.length&&ids.every(Boolean)&&distinct.size===1?[...distinct][0]:null;
        if(!id){audit.unassignedJurisBlocks++;audit.unassignedJurisMinutes+=minutes;continue;}
        const m=rows.get(id).juris;m.blocks++;m.minutes+=minutes;if(task.completed===true)m.completed++;
      }
    }
    for(const log of arr(s.studyLogs)){
      if(log?.type!=="jurisprudence"||consumedTaskLogs.has(log)||!dateOK(log.date)||log.date>today||!amount(log.minutes))continue;
      // Registro ligado a uma tarefa não encontrada: não misturar com uma sessão avulsa.
      const id=key(log.taskId)?null:resolve(resolveSubject(log),log.contentId,log.topic??log.title);
      if(!id){audit.unassignedJurisBlocks++;audit.unassignedJurisMinutes+=amount(log.minutes);continue;}
      const m=rows.get(id).juris;m.blocks++;m.minutes+=amount(log.minutes);
    }
    // Revisões de lei: apenas ciclos válidos retornados pela API instalada.
    const lawReviewsAvailable=s===S()&&typeof LR()?.getDue==="function";
    if(lawReviewsAvailable){
      const horizon=arr(s.lawReviewSchedule).filter(e=>e?.status==="active"&&dateOK(e.nextDate)).reduce((d,e)=>e.nextDate>d?e.nextDate:d,today);
      for(const {entry:e} of arr(LR().getDue(null,horizon))){
        const id=unique(assocById.get(key(e.associationId))),r=rows.get(id);
        if(!r||r.subjectId!==key(e.subjectId)){audit.unassignedLawReviews++;continue;}
        incrementReview(r.lawReviews,e.nextDate,today);
      }
    }
    // Não assumir que os agendamentos da revisão de questões são idênticos aos antigos agendamentos gerais.
    const smartSource=smartReviewSource(s),smart=smartSource?.records??null;
    const other=Array.isArray(s.reviews)?s.reviews:null,seenReviewIds=new Set();
    for(const [source,records] of [["questionReviews",smart],["otherReviews",other]]){
      for(const x of arr(records)){
        if(!x||typeof x!=="object"||Array.isArray(x)){audit.unknownReviewRecords++;continue;}const rid=key(x.id);if(rid&&seenReviewIds.has(rid))continue;
        if(rid)seenReviewIds.add(rid);
        const info=pendingReview(x);if(!info){if(!x.completed&&!x.mastered&&!x.dominated&&!key(x.status))audit.unknownReviewRecords++;continue;}
        const sid=resolveSubject(x),id=resolveQuestion(x,sid),r=rows.get(id);
        if(!r){
          if(source==="questionReviews"){audit.unassignedQuestionReviews++;if(mixed(x))audit.mixedQuestionReviews++;else missed(missedReviews,x,sid,1);}
          else audit.unassignedOtherReviews++;
          continue;
        }
        incrementReview(r[source],info.date,today);
      }
    }
    for(const r of rows.values()){
      const law=r.law,q=r.questions;law.percent=law.ratios.length?100*law.ratios.reduce((a,b)=>a+b,0)/law.ratios.length:null;delete law.ratios;
      q.accuracy=percent(q.correct,q.answered);q.sufficient=q.answered>=MIN_SAMPLE;
      const measured=[];if(r.pdf.percent!==null){measured.push(r.pdf.percent);r.basis.push("PDF")};if(law.percent!==null){measured.push(law.percent);r.basis.push("Lei Seca")};
      r.coverage=measured.length?round(measured.reduce((a,b)=>a+b,0)/measured.length):null;
      r.law.percent=law.percent===null?null:round(law.percent);r.pdf.percent=r.pdf.percent===null?null:round(r.pdf.percent);
      const late=r.lawReviews.late+r.questionReviews.late+r.otherReviews.late,due=r.lawReviews.due+r.questionReviews.due+r.otherReviews.due;
      if(late)r.priority.push({kind:"late",count:late,label:`${late} registro(s) de revisão vencido(s)`});
      if(due)r.priority.push({kind:"due",count:due,label:`${due} registro(s) de revisão para hoje`});
      if(q.sufficient&&q.accuracy<LOW_ACCURACY)r.priority.push({kind:"accuracy",count:q.answered,label:`Aproveitamento ${pct(q.accuracy)} em ${q.answered} questões`});
      if((r.pdf.percent>0&&r.pdf.percent<100)||(law.percent>0&&law.percent<100))r.priority.push({kind:"reading",count:1,label:"Leitura iniciada e ainda incompleta"});
    }
    const list=[...rows.values()].sort((a,b)=>String(a.subject).localeCompare(String(b.subject),"pt-BR")||a.order-b.order||a.title.localeCompare(b.title,"pt-BR"));
    const rank=r=>r.priority.some(x=>x.kind==="late")?0:r.priority.some(x=>x.kind==="due")?1:r.priority.some(x=>x.kind==="accuracy")?2:3;
    const priority=list.filter(r=>r.priority.length).sort((a,b)=>rank(a)-rank(b)||
      (b.priority.find(x=>x.kind==="late")?.count||0)-(a.priority.find(x=>x.kind==="late")?.count||0)||
      (b.priority.find(x=>x.kind==="due")?.count||0)-(a.priority.find(x=>x.kind==="due")?.count||0)||
      (a.coverage??101)-(b.coverage??101)||a.title.localeCompare(b.title,"pt-BR"));
    audit.unassignedQuestionTopics=[...missedQuestions.values()];audit.unassignedQuestionReviewTopics=[...missedReviews.values()];
    return {date:today,rows:list,priority,audit,questionReviewSource:smartSource?.path??null,sources:{law:lawAvailable,lawReviews:lawReviewsAvailable,questionReviews:smart!==null,otherReviews:other!==null},
      subjects:subjects.map(x=>({id:key(x.id),name:x.name})),minimumSample:MIN_SAMPLE,lowAccuracy:LOW_ACCURACY};
  }

  const ui={sid:"",query:"",filter:"all",groups:new Set(),contents:new Set(),report:null,display:new Map()};
  function styles(){
    if($("cp-styles"))return;
    const el=document.createElement("style");el.id="cp-styles";
    el.textContent=`
      .cp-panel{min-width:0}.cp-panel .cp-muted{font-size:.84rem;color:var(--muted,#9baec1);line-height:1.55}
      .cp-panel .cp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:12px;margin:14px 0}
      .cp-panel .cp-tile{background:rgba(0,0,0,.13);border:1px solid var(--border,#2b3948);border-radius:10px;padding:12px;min-width:0;overflow-wrap:anywhere}
      .cp-panel .cp-tile strong{display:block;margin:5px 0;color:var(--gold,#dbb96b);font-size:1.15rem}
      .cp-panel .cp-tile h4{margin:0 0 6px;font-size:.88rem;color:inherit}
      .cp-panel .cp-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0;align-items:start}
      .cp-panel .cp-fields label{display:block;margin:0;min-width:0}
      .cp-panel .cp-fields input,.cp-panel .cp-fields select{width:100%;min-width:0;display:block;box-sizing:border-box;margin:5px 0 0}
      .cp-panel details{border:1px solid var(--border,#2b3948);border-radius:10px;background:rgba(0,0,0,.07);margin:8px 0;overflow:hidden}
      .cp-panel summary{padding:13px;cursor:pointer;overflow-wrap:anywhere;line-height:1.6}
      .cp-panel summary strong{color:var(--gold,#dbb96b)}
      .cp-panel .cp-body{padding:0 12px 12px;min-width:0}
      .cp-panel .cp-content summary strong{color:inherit}
      .cp-panel .cp-tag{display:inline-block;color:#dfbe76;font-size:.78rem;margin-left:6px}
      .cp-panel .cp-track{height:7px;background:var(--border,#2b3948);border-radius:20px;overflow:hidden;margin:7px 0}
      .cp-panel .cp-track span{display:block;background:#ba9a55;height:100%;border-radius:20px}
      .cp-panel .cp-audit ul{padding-left:21px}
      .cp-panel .cp-priority{padding:12px 0;border-bottom:1px solid var(--border,#2b3948);display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
      .cp-panel .cp-priority:last-child{border:0}
      .cp-panel .cp-priority button{flex-shrink:0;margin:0}
      @media(max-width:850px){.cp-panel .cp-fields{grid-template-columns:1fr}}
    `;document.head.appendChild(el);
  }
  function mount(page,id){
    let root=$(id);if(root)return root;
    const host=$(page);if(!host)return null;
    root=document.createElement("article");root.id=id;root.className="panel cp-panel";host.appendChild(root);return root;
  }
  const num=x=>Number(x).toLocaleString("pt-BR");
  const tile=(title,value,body)=>`<div class="cp-tile"><h4>${esc(title)}</h4><strong>${esc(value)}</strong><div class="cp-muted">${body}</div></div>`;
  const reviewTile=(label,m,available)=>available?tile(label,num(m.total),`${num(m.late)} vencido(s) · ${num(m.due)} para hoje · ${num(m.upcoming)} próximo(s)${m.undated?` · ${num(m.undated)} sem data válida`:""}`):tile(label,"—","Fonte não identificada ou indisponível.");
  function renderRow(r,report){
    const p=r.pdf,l=r.law,j=r.juris,q=r.questions;
    const pdfText=p.total!==null?(p.read===null?`Intervalo de ${num(p.total)} páginas; leitura não identificada.`:`${num(p.read)}/${num(p.total)} páginas.`):"Intervalo de páginas indisponível.";
    const lawText=!report.sources.law?"Módulo de Lei Seca indisponível.":!l.links?(r.lawApplicable?"Sem associação de Lei Seca identificada.":"Disciplina sem indicação de Lei Seca."):`${num(l.completed)}/${num(l.links)} vínculos concluídos. ${num(l.numericRead)}/${num(l.numericTotal)} números de artigos registrados por associação.${l.manual?` Referências manuais: ${num(l.manualCompleted)}/${num(l.manual)} concluídas.`:""}`;
    const qText=q.answered?`${num(q.answered)} respondidas · ${num(q.correct)} acertos · ${num(q.wrong)} erros · ${num(q.records)} registro(s).${q.sufficient?"":" Amostra inferior a "+MIN_SAMPLE+" questões."}`:"Nenhuma resposta atribuída inequivocamente a este conteúdo.";
    return `<details class="cp-content" data-cp-content="${esc(r.id)}"${ui.contents.has(r.id)?" open":""}>
      <summary><strong>${esc(r.title)}</strong> · ${r.coverage===null?"Sem dados mensuráveis":pct(r.coverage)+" de leitura"}${r.priority.length?'<span class="cp-tag">Atenção</span>':""}</summary>
      <div class="cp-body">
        <div class="cp-muted">${esc(r.material)} · Base do cálculo: ${esc(r.basis.join(" + ")||"não disponível")}</div>
        ${r.coverage===null?"":`<div class="cp-track" role="progressbar" aria-label="Progresso de leitura" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.coverage}"><span style="width:${r.coverage}%"></span></div>`}
        <div class="cp-grid">
          ${tile("PDF",pct(p.percent),esc(pdfText)+" "+(p.completed?"Conclusão manual registrada.":"Sem conclusão manual."))}
          ${tile("Lei Seca",pct(l.percent),esc(lawText))}
          ${tile("Jurisprudência",dur(j.minutes),`${num(j.blocks)} bloco(s) ou sessão(ões) identificado(s) · ${num(j.completed)} bloco(s) concluído(s). Sem meta percentual.`)}
          ${tile("Aproveitamento em questões",pct(q.accuracy),esc(qText))}
          ${reviewTile("Revisões de Lei Seca",r.lawReviews,report.sources.lawReviews)}
          ${reviewTile("Revisões de questões",r.questionReviews,report.sources.questionReviews)}
          ${reviewTile("Outros registros de revisão",r.otherReviews,report.sources.otherReviews)}
        </div>
        ${r.priority.length?`<div class="cp-muted"><b>Atenção:</b> ${r.priority.map(x=>esc(x.label)).join(" · ")}</div>`:""}
      </div></details>`;
  }
  function remember(root){
    if(!root)return;
    root.querySelectorAll("[data-cp-group]").forEach(e=>{const set=ui.groups,id=e.dataset.cpGroup;if(e.open)set.add(id);else set.delete(id)});
    root.querySelectorAll("[data-cp-content]").forEach(e=>{const set=ui.contents,id=e.dataset.cpContent;if(e.open)set.add(id);else set.delete(id)});
    const a=root.querySelector("#cp-audit");if(a)ui.auditOpen=a.open;
  }
  function filteredRows(report){
    const q=topical(ui.query);
    return report.rows.filter(r=>(!ui.sid||r.subjectId===ui.sid)&&(!q||topical([r.title,r.subject,r.material].join(" ")).includes(q))&&
      (ui.filter==="all"||ui.filter==="attention"&&r.priority.length||ui.filter==="reading"&&r.coverage!==null&&r.coverage<100||ui.filter==="noquestions"&&!r.questions.answered));
  }
  function drawGroups(root,report){
    const list=filteredRows(report),groups=new Map();
    for(const r of list)append(groups,r.subjectId,r);
    ui.display=groups;
    root.querySelector("#cp-count").textContent=`${num(list.length)} de ${num(report.rows.length)} conteúdos nesta seleção.`;
    root.querySelector("#cp-groups").innerHTML=groups.size?[...groups.entries()].map(([id,rows])=>`<details data-cp-group="${esc(id)}"${ui.groups.has(id)?" open":""}>
      <summary><strong>${esc(rows[0].subject)}</strong> — ${num(rows.length)} conteúdo(s)${rows.some(r=>r.priority.length)?" · "+num(rows.filter(r=>r.priority.length).length)+" com atenção":""}</summary>
      <div class="cp-body" data-cp-group-body>${ui.groups.has(id)?rows.map(r=>renderRow(r,report)).join(""):""}</div></details>`).join(""):'<p class="cp-muted">Nenhum conteúdo encontrado nesta seleção.</p>';
  }
  function drawPanel(report){
    const root=mount("subjects","cp-content-root");if(!root)return;
    remember(root);
    const restoreFocus=document.activeElement?.id,searchEl=restoreFocus==="cp-search"?document.activeElement:null,selection=searchEl?.selectionStart;
    const a=report.audit,r=report.rows;
    if(ui.sid&&!report.subjects.some(s=>s.id===ui.sid))ui.sid="";
    root.innerHTML=`<h2>Painel integrado de progresso por conteúdo</h2>
      <p class="cp-muted">Leitura (PDF e Lei Seca), jurisprudência, respostas e revisões atribuídas a cada assunto. Consulte os detalhes expandindo a disciplina e o conteúdo.</p>
      <div class="cp-grid">
        ${tile("Conteúdos",num(r.length),"Catálogo atual")}
        ${tile("Com leitura registrada",num(r.filter(x=>x.coverage>0).length),"Ao menos um progresso mensurável")}
        ${tile("Com questões identificadas",num(r.filter(x=>x.questions.answered>0).length),"Respostas efetivas")}
        ${tile("Com atenção",num(report.priority.length),"Critérios consultivos")}
      </div>
      <div class="cp-fields">
        <label for="cp-subject">Disciplina<select id="cp-subject"><option value="">Todas</option>${report.subjects.map(s=>`<option value="${esc(s.id)}"${s.id===ui.sid?" selected":""}>${esc(s.name)}</option>`).join("")}</select></label>
        <label for="cp-search">Pesquisar<input type="search" id="cp-search" placeholder="Assunto ou material" value="${esc(ui.query)}"></label>
        <label for="cp-filter">Situação<select id="cp-filter">${[["all","Todos"],["attention","Com atenção"],["reading","Leitura abaixo de 100%"],["noquestions","Sem questões identificadas"]].map(([v,t])=>`<option value="${v}"${ui.filter===v?" selected":""}>${t}</option>`).join("")}</select></label>
      </div>
      <p class="cp-muted" id="cp-count"></p><div id="cp-groups"></div>
      <details class="cp-audit" id="cp-audit"${ui.auditOpen?" open":""}><summary><strong>Registros sem atribuição segura</strong></summary>
        <div class="cp-body cp-muted">
          <ul>
            <li>Conteúdos com identificação duplicada ou disciplina inválida: ${num(a.duplicateContents)}.</li>
            <li>Vínculos de Lei Seca sem ID ou sem associação identificável: ${report.sources.law?num(a.unassignedLaw):"fonte indisponível"}.</li>
            <li>Questões respondidas sem vínculo específico: ${num(a.unassignedQuestions)} em ${num(a.unassignedQuestionRecords)} registro(s)${a.mixedQuestions?` (inclui ${num(a.mixedQuestions)} de assuntos variados, mantidas somente no desempenho geral/disciplinar)`:""}.</li>
            <li>Jurisprudência compartilhada ou sem vínculo inequívoco: ${num(a.unassignedJurisBlocks)} registro(s), ${dur(a.unassignedJurisMinutes)}.</li>
            <li>Ciclos válidos de Lei Seca sem conteúdo inequívoco: ${report.sources.lawReviews?num(a.unassignedLawReviews):"fonte indisponível"}.</li>
            <li>Revisões inteligentes de questões pendentes sem conteúdo inequívoco: ${report.sources.questionReviews?num(a.unassignedQuestionReviews):"fonte indisponível"}${a.mixedQuestionReviews?` (${num(a.mixedQuestionReviews)} de assuntos variados)`:""}.</li>
            <li>Registros pendentes de outras revisões sem conteúdo inequívoco: ${num(a.unassignedOtherReviews)}.</li>
            <li>Registros de revisão sem indicação reconhecível de situação/data: ${num(a.unknownReviewRecords)}.</li>
          </ul>
          ${a.unassignedQuestionTopics.length?`<p><b>Assuntos de questões sem vínculo seguro:</b></p><ul>${a.unassignedQuestionTopics.map(x=>`<li>${esc(x.subject)} — ${esc(x.topic)}: ${num(x.number)} questão(ões).</li>`).join("")}</ul>`:""}
          ${a.unassignedQuestionReviewTopics.length?`<p><b>Assuntos de revisões inteligentes sem vínculo seguro:</b></p><ul>${a.unassignedQuestionReviewTopics.map(x=>`<li>${esc(x.subject)} — ${esc(x.topic)}: ${num(x.number)} revisão(ões).</li>`).join("")}</ul>`:""}
          ${!report.sources.questionReviews?"A base de revisões inteligentes de questões não foi identificada neste estado. ":""}
          Registros sem vínculo seguro não são distribuídos artificialmente entre conteúdos.
        </div>
      </details>
      <p class="cp-muted">O percentual de leitura é a média simples entre os indicadores disponíveis de PDF e Lei Seca (esta última por associação). Se apenas um for disponível, a base é indicada. Não mede domínio, não inclui aproveitamento ou jurisprudência e não conclui tarefas. Os números por associação podem conter artigos repetidos. Revisões de fontes distintas não representam necessariamente itens únicos.</p>`;
    const change=()=>{remember(root);ui.sid=$("cp-subject").value;ui.query=$("cp-search").value;ui.filter=$("cp-filter").value;drawGroups(root,report)};
    $("cp-subject").addEventListener("change",change);$("cp-filter").addEventListener("change",change);$("cp-search").addEventListener("input",change);
    if(!root.dataset.cpBound){
      root.dataset.cpBound="1";
      root.addEventListener("toggle",e=>{
        const el=e.target;if(!root.contains(el)||!el.dataset)return;
        if(el.dataset.cpGroup){const id=el.dataset.cpGroup;if(el.open){ui.groups.add(id);const body=el.querySelector("[data-cp-group-body]");if(body&&!body.hasChildNodes())body.innerHTML=(ui.display.get(id)||[]).map(r=>renderRow(r,ui.report)).join("");}else ui.groups.delete(id);}
        if(el.dataset.cpContent){if(el.open)ui.contents.add(el.dataset.cpContent);else ui.contents.delete(el.dataset.cpContent);}
      },true);
    }
    drawGroups(root,report);
    if(["cp-search","cp-subject","cp-filter"].includes(restoreFocus)){const input=$(restoreFocus);input?.focus({preventScroll:true});if(input?.id==="cp-search"&&selection!==null&&selection!==undefined)input.setSelectionRange(selection,selection);}
  }
  function openPanel(id){
    const row=ui.report?.rows.find(r=>r.id===id);
    if(row){
      remember($("cp-content-root"));ui.sid=row.subjectId;ui.query="";ui.filter="all";ui.groups.add(row.subjectId);ui.contents.add(row.id);
      // Não permitir que os detalhes anteriores, fechados, sobrescrevam a seleção de navegação.
      const target=[...($("cp-content-root")?.querySelectorAll("[data-cp-group]")||[])].find(el=>el.dataset.cpGroup===row.subjectId);
      if(target)target.open=true;
      const detail=[...($("cp-content-root")?.querySelectorAll("[data-cp-content]")||[])].find(el=>el.dataset.cpContent===row.id);
      if(detail)detail.open=true;
    }
    DS()?.navigate?.("subjects");
    render();
    const root=$("cp-content-root"),detail=row&&[...(root?.querySelectorAll("[data-cp-content]")||[])].find(el=>el.dataset.cpContent===id);
    (detail||root)?.scrollIntoView?.({behavior:"smooth",block:"start"});
  }
  function drawMentor(report){
    const root=mount("mentor","cp-mentor-root");if(!root)return;
    root.innerHTML=`<h2>Prioridades por conteúdo</h2>
      <p class="cp-muted">Revisões vencidas, revisões para hoje, aproveitamento abaixo de ${LOW_ACCURACY}% com pelo menos ${MIN_SAMPLE} questões e leituras iniciadas ainda incompletas. A análise não altera as prioridades do planejamento.</p>
      ${report.priority.length?`<p class="cp-muted">Exibindo ${Math.min(12,report.priority.length)} de ${num(report.priority.length)} conteúdos com atenção.</p>`+report.priority.slice(0,12).map(r=>`<div class="cp-priority"><div><b>${esc(r.title)}</b><div class="cp-muted">${esc(r.subject)} · ${r.priority.map(p=>esc(p.label)).join(" · ")}</div></div><button class="secondary-button" type="button" data-cp-open="${esc(r.id)}">Ver conteúdo</button></div>`).join(""):'<p class="cp-muted">Nenhum alerta identificado pelos critérios atuais. Isso não significa domínio dos conteúdos sem registros.</p>'}
      <button class="secondary-button" type="button" data-cp-open="">Acessar painel por conteúdo</button>`;
    root.querySelectorAll("[data-cp-open]").forEach(b=>b.addEventListener("click",()=>openPanel(b.dataset.cpOpen)));
  }
  let initialized=false;
  function render(){
    if(!S())return;const report=getReport();if(!report)return;ui.report=report;drawPanel(report);drawMentor(report);
  }
  function init(){
    if(initialized||!S())return;initialized=true;styles();document.addEventListener("delta:updated",render);document.addEventListener("delta:page",render);render();
  }
  window.DeltaContentProgress=Object.freeze({version:VERSION,getReport,render,init});
  document.addEventListener("delta:ready",init);
  if(document.readyState!=="loading")init();
})();
