/* DELTA STUDY — MISSÃO 17.9.10 — Revisões de Lei Seca v1.0.0.
   Agenda somente leituras efetivamente registradas. Não modifica outras tarefas. */
(() => {
    "use strict";
    const VERSION="1.0.0", KEY="lawReviewSchedule";
    const DEFAULTS=Object.freeze([7,15,30,60,90,120,180]);
    const RATINGS={hard:"Difícil",normal:"Regular",easy:"Fácil"};
    const DS=()=>window.DeltaStudy, L=()=>window.DeltaLegislation, S=()=>DS()?.getState?.();
    const today=()=>DS().today(), $=id=>document.getElementById(id);
    const arr=x=>Array.isArray(x)?x:[];
    const same=(a,b)=>a!=null&&b!=null&&String(a)===String(b);
    const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
    const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||"")&&!Number.isNaN(Date.parse(d+"T12:00:00Z"))&&new Date(d+"T12:00:00Z").toISOString().slice(0,10)===d;
    const addDays=(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
    const fmt=d=>validDate(d)?d.split("-").reverse().join("/"):"—";
    const sig=x=>JSON.stringify([String(x.subjectId),norm(x.lawKey||x.law),norm(Array.isArray(x.articles)?x.articles.join(", "):x.articles)]);
    const name=id=>arr(S()?.subjects).find(x=>same(x.id,id))?.name||"Disciplina não identificada";
    const schedule=(s=S())=>arr(s?.[KEY]);
    const notify=(m,t)=>DS()?.notify?.(m,t);
    const validIntervals=a=>Array.isArray(a)&&a.length>0&&a.length<=12&&a.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=730&&(!i||n>a[i-1]));
    const getIntervals=(s=S())=>validIntervals(s?.settings?.lawReviewIntervals)?[...s.settings.lawReviewIntervals]:[...DEFAULTS];
    const difference=(a,b)=>arr(a).flatMap(r=>L().subtractRanges(r,arr(b)));
    const count=a=>arr(a).reduce((sum,r)=>sum+r.end-r.start+1,0);
    const live=e=>Boolean(e&&(e.status==="active"||e.status==="completed"));
    const relates=(e,item)=>same(e.associationId,item.id)&&e.signature===sig(item);
    const tracked=(entries,item)=>entries.filter(e=>live(e)&&relates(e,item)&&!e.manual).flatMap(e=>arr(e.ranges));
    const trackedManual=(entries,item)=>entries.some(e=>live(e)&&relates(e,item)&&e.manual);
    function create(item,ranges,date,source){
        const intervals=getIntervals(),copy=arr(ranges).map(r=>({...r}));
        return {id:DS().uid(),associationId:item.id,subjectId:item.subjectId,signature:sig(item),
            law:item.law,topic:item.topic,sourceArticles:item.articles,manual:ranges===null,
            ranges:copy,originalRanges:copy.map(r=>({...r})),createdDate:date,lastDate:date,
            intervals,step:0,nextDate:addDays(date,intervals[0]),status:"active",difficulty:null,
            source,history:[],adjustments:[]};
    }
    // Chamada antes do commit da leitura. Retorna reversão para falha de salvamento.
    function stageReadingChange(previous,item){
        const s=S();if(!s||!previous||!item||item.id==null)return ()=>{};
        const original=s[KEY],date=today(),before=L().getArticleProgress(previous),after=L().getArticleProgress(item);
        let changed=false;
        let entries=schedule(s).map(e=>{
            if(!e||!live(e)||!relates(e,item))return e;
            if(e.manual){
                if(!after&&item.completed===true)return e;
                changed=true;return {...e,status:"archived",previousStatus:e.status,archivedDate:date,
                    adjustments:[...arr(e.adjustments),{date,reason:"Leitura reaberta",manual:true}]};
            }
            const removed=difference(e.ranges,after?.ranges);
            if(!removed.length)return e;
            changed=true;const retained=difference(e.ranges,removed);
            return {...e,ranges:retained,...(retained.length?{}:{status:"archived",previousStatus:e.status,archivedDate:date}),
                adjustments:[...arr(e.adjustments),{date,reason:"Leitura reaberta",removed}]};
        });
        if(after){
            const added=difference(after.ranges,[...arr(before?.ranges),...tracked(entries,item)]);
            if(added.length){entries.push(create(item,added,date,"leitura registrada"));changed=true}
        }else if(item.completed===true&&previous.completed!==true&&!trackedManual(entries,item)){
            entries.push(create(item,null,date,"leitura registrada"));changed=true;
        }
        if(!changed)return ()=>{};
        s[KEY]=entries;
        return ()=>{if(original===undefined)delete s[KEY];else s[KEY]=original};
    }
    function commit(key,value,message){
        const s=S();if(!s)return false;
        const old=s[key];s[key]=value;let ok=false;
        try{ok=Boolean(DS().commit(message))}catch(error){console.error("Delta Study — revisões de Lei Seca",error)}
        if(!ok){if(old===undefined)delete s[key];else s[key]=old}
        return ok;
    }
    function setIntervals(values){
        return validIntervals(values)&&Boolean(S())&&commit("settings",{...S().settings,lawReviewIntervals:[...values]},
            "Intervalos de revisão de Lei Seca salvos para novos ciclos.");
    }
    function seedRecordedReadings(){
        const s=S();if(!s||!L()?.getArticleProgress)return null;
        const entries=[...schedule(s)],date=today();let created=0;
        for(const item of arr(s.legislation)){
            if(item.id==null)continue;
            const p=L().getArticleProgress(item);
            if(p){
                const missing=difference(p.ranges,tracked(entries,item));
                if(missing.length){entries.push(create(item,missing,date,"leitura anterior confirmada"));created++}
            }else if(item.completed===true&&!trackedManual(entries,item)){
                entries.push(create(item,null,date,"leitura anterior confirmada"));created++;
            }
        }
        if(!created){notify("Nenhuma leitura registrada sem ciclo de revisão.");return 0}
        return commit(KEY,entries,created+" ciclo(s) de revisão iniciado(s) a partir de hoje.")?created:null;
    }
    function validEntries(){
        if(!S()||!L()?.getArticleProgress)return [];
        const catalog=new Map(arr(S().legislation).map(item=>[String(item.id),item]));
        return schedule().flatMap(e=>{
            if(!e||!live(e)||!validIntervals(e.intervals))return [];
            const item=catalog.get(String(e.associationId));
            if(!item||!relates(e,item))return [];
            const progress=L().getArticleProgress(item);
            if(e.manual ? progress||item.completed!==true :
                !progress||!arr(e.ranges).length||!e.ranges.every(r=>L().getSegmentProgress(item,r.start,r.end)?.complete===true))return [];
            if(e.status==="active"&&(!validDate(e.nextDate)||!Number.isInteger(e.step)||e.step<0||e.step>=e.intervals.length))return [];
            return [{entry:e,item}];
        });
    }
    function recordReview(id,rating){
        if(!Object.hasOwn(RATINGS,rating))return false;
        const e=validEntries().find(x=>same(x.entry.id,id))?.entry,date=today();
        if(!e||e.status!=="active"||e.nextDate>date)return false;
        const step=rating==="hard"?e.step:e.step+1,finished=step>=e.intervals.length;
        const nextDate=finished?null:addDays(date,rating==="hard"?e.intervals[0]:e.intervals[step]);
        const next={...e,step,status:finished?"completed":"active",lastDate:date,nextDate,difficulty:rating,
            history:[...arr(e.history),{date,rating,step:e.step,scheduledDate:e.nextDate,nextDate}]};
        return commit(KEY,schedule().map(x=>same(x.id,id)?next:x),finished?"Ciclo de revisão de Lei Seca concluído.":
            rating==="hard"?"Revisão registrada. A etapa será repetida no menor intervalo.":"Revisão registrada. Próxima revisão agendada.");
    }
    function order(a,b,date){
        const weight=e=>e.difficulty==="hard"?2:e.difficulty==="normal"?1:0;
        return Number(b.entry.nextDate<date)-Number(a.entry.nextDate<date)||weight(b.entry)-weight(a.entry)||
            String(a.entry.nextDate||"").localeCompare(String(b.entry.nextDate||""))||String(a.entry.id).localeCompare(String(b.entry.id));
    }
    function getDue(subjectId=null,date=today()){
        return validEntries().filter(({entry:e})=>e.status==="active"&&e.nextDate<=date&&(subjectId==null||same(e.subjectId,subjectId)))
            .sort((a,b)=>order(a,b,date));
    }
    function getSummary(subjectId=null,date=today()){
        const scope=validEntries().filter(({entry:e})=>subjectId==null||same(e.subjectId,subjectId));
        const active=scope.filter(({entry:e})=>e.status==="active"),due=active.filter(({entry:e})=>e.nextDate<=date);
        const late=due.filter(({entry:e})=>e.nextDate<date).length;
        return {active:active.length,due:due.length,late,today:due.length-late,upcoming:active.length-due.length,
            completed:scope.length-active.length,hardDue:due.filter(({entry:e})=>e.difficulty==="hard").length,
            numericDue:due.reduce((sum,{entry:e})=>sum+count(e.ranges),0),manualDue:due.filter(({entry:e})=>e.manual).length};
    }

    /* Interface isolada em quatro páginas, sem substituir os módulos existentes. */
    let initialized=false,filter="due",filterSubject="",search="";
    const open=new Set();
    const roots={settings:"lr-settings-root",reviews:"lr-review-root",daily:"lr-daily-root",mentor:"lr-mentor-root"};
    function mount(page){
        const host=$(page);if(!host)return null;
        let root=$(roots[page]);if(root)return root;
        root=document.createElement("article");root.id=roots[page];root.className="panel lr-panel";
        host.appendChild(root);return root;
    }
    function styles(){
        if($("lr-style"))return;
        const x=document.createElement("style");x.id="lr-style";x.textContent=`
            .lr-panel h2,.lr-panel h3{color:#d8b66a}
            .lr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:12px;margin:14px 0}
            .lr-metric{padding:14px;background:#101923;border:1px solid #293747;border-radius:10px;text-align:center}
            .lr-metric strong{display:block;color:#d8b66a;font-size:22px;margin-top:5px}
            .lr-muted{font-size:13px;color:#94a3b8;line-height:1.55}
            .lr-item{padding:14px;background:#192635;border:1px solid #293747;border-radius:10px;margin:8px 0}
            .lr-item summary{cursor:pointer;line-height:1.5;color:#e8eef7}
            .lr-controls{display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin:12px 0}
            .lr-controls label{flex:1 1 155px}
            .lr-controls select,.lr-controls input{width:100%;box-sizing:border-box}
            .lr-row{padding:12px 0;border-bottom:1px solid #293747;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
            .lr-red{color:#ef7878}.lr-green{color:#36b584}.lr-gold{color:#d8b66a}`;
        document.head.appendChild(x);
    }
    const metric=(label,value)=>`<div class="lr-metric"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
    const rangeText=(e,r)=>r?L().formatArticleRange(r.start,r.end):String(e.sourceArticles||"");
    function renderEntry({entry:e,item},date){
        const due=e.status==="active"&&e.nextDate<=date,done=e.status==="completed";
        const ranges=e.manual?[null]:e.ranges;
        return `<details class="lr-item" data-lr-entry="${esc(e.id)}" ${open.has(String(e.id))?"open":""}>
            <summary><strong>${esc(item.law||e.law)}</strong> — ${esc(ranges.map(r=>rangeText(e,r)).join("; "))}
                · <span class="${done?"lr-green":due?"lr-red":"lr-gold"}">${done?"Ciclo concluído":fmt(e.nextDate)}</span>
                ${e.difficulty?" · "+esc(RATINGS[e.difficulty]||""):""}</summary>
            <p class="lr-muted">${esc(name(e.subjectId))} · ${esc(item.topic||e.topic||"")}
                · ${done?"Etapas concluídas":"Etapa "+(e.step+1)+"/"+e.intervals.length+" · intervalo "+e.intervals[e.step]+" dia(s)"}
                · Referência: ${fmt(e.createdDate)}</p>
            ${ranges.map(r=>{
                const articles=rangeText(e,r),l=L().getReadingLinks?.({...item,articles,rangeStart:r?.start,rangeEnd:r?.end});
                return `<p><strong>${esc(articles)}</strong></p>${l?`<div class="card-actions"><a class="primary-button" href="${esc(l.articleUrl||l.fullUrl)}" target="_blank" rel="noopener noreferrer">Ler no Planalto</a>
                    ${l.articleUrl?`<a class="secondary-button" href="${esc(l.fullUrl)}" target="_blank" rel="noopener noreferrer">Lei completa</a>`:""}</div>`:
                    '<p class="lr-muted">Fonte oficial não identificada.</p>'}`;
            }).join("")}
            ${due?`<form data-lr-form="${esc(e.id)}" class="lr-controls"><label>Dificuldade percebida
                <select name="difficulty" required><option value="normal">Regular</option><option value="hard">Difícil</option><option value="easy">Fácil</option></select></label>
                <button type="submit" class="primary-button">Registrar revisão concluída</button></form>
                <small class="lr-muted">Registre somente após revisar. Difícil repete a etapa no menor intervalo.</small>`:
                done?'<p class="lr-muted">O ciclo terminou. O catálogo permanece inalterado.</p>':
                    '<p class="lr-muted">Registro disponível a partir de '+fmt(e.nextDate)+'.</p>'}
            ${e.history?.length?`<details><summary>Histórico de revisões (${e.history.length})</summary>
                ${e.history.map(h=>`<p class="lr-muted">${fmt(h.date)} — ${esc(RATINGS[h.rating]||h.rating)}${h.nextDate?" · próxima: "+fmt(h.nextDate):" · ciclo concluído"}</p>`).join("")}</details>`:""}
        </details>`;
    }
    function renderReviews(){
        const root=mount("reviews");if(!root)return;
        root.querySelectorAll("details[data-lr-entry]").forEach(e=>e.open?open.add(e.dataset.lrEntry):open.delete(e.dataset.lrEntry));
        const valid=validEntries(),date=today(),summary=getSummary();
        const options=[...new Set(valid.map(({entry:e})=>String(e.subjectId)))];
        if(filterSubject&&!options.includes(filterSubject))filterSubject="";
        const rows=valid.filter(({entry:e,item})=>{
            if(filter==="due"&&(e.status!=="active"||e.nextDate>date))return false;
            if(filter==="upcoming"&&(e.status!=="active"||e.nextDate<=date))return false;
            if(filter==="completed"&&e.status!=="completed")return false;
            if(filterSubject&&!same(filterSubject,e.subjectId))return false;
            return !search||norm([item.law,item.topic,item.articles,name(e.subjectId)].join(" ")).includes(norm(search));
        }).sort((a,b)=>order(a,b,date));
        const groups=new Map();
        rows.forEach(r=>{const id=String(r.entry.subjectId);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(r)});
        if(!root.querySelector("#lr-review-list")){
            root.innerHTML=`<h2>Revisões de Lei Seca</h2><div id="lr-stats"></div>
                <div class="lr-controls"><label>Situação<select id="lr-filter"><option value="due">Pendentes até hoje</option>
                    <option value="upcoming">Próximas</option><option value="completed">Ciclos concluídos</option>
                    <option value="all">Todos os ciclos</option></select></label>
                    <label>Disciplina<select id="lr-subject"></select></label>
                    <label>Pesquisar<input id="lr-search" type="search" placeholder="Lei ou assunto"></label></div>
                <div id="lr-review-list"></div><p class="lr-muted">Independente das revisões de questões e da conclusão das tarefas.</p>`;
            root.addEventListener("change",ev=>{
                if(ev.target.id==="lr-filter"){filter=ev.target.value;renderReviews()}
                if(ev.target.id==="lr-subject"){filterSubject=ev.target.value;renderReviews()}
            });
            root.addEventListener("input",ev=>{if(ev.target.id==="lr-search"){search=ev.target.value;renderReviews()}});
            root.addEventListener("submit",ev=>{
                const f=ev.target.closest("form[data-lr-form]");if(!f)return;ev.preventDefault();
                if(!recordReview(f.dataset.lrForm,f.elements.difficulty.value))notify("Revisão não registrada. Confira a data, o vínculo e o salvamento.","error");
            });
        }
        $("lr-filter").value=filter;$("lr-search").value=search;
        $("lr-subject").innerHTML='<option value="">Todas</option>'+options.map(id=>`<option value="${esc(id)}">${esc(name(id))}</option>`).join("");
        $("lr-subject").value=filterSubject;
        $("lr-stats").innerHTML=`<div class="lr-grid">${metric("Vencidas",summary.late)}${metric("Para hoje",summary.today)}
            ${metric("Próximas",summary.upcoming)}${metric("Ciclos concluídos",summary.completed)}</div>`;
        $("lr-review-list").innerHTML=rows.length?[...groups].map(([id,items])=>`<h3>${esc(name(id))} — ${items.length}</h3>${items.map(r=>renderEntry(r,date)).join("")}`).join(""):
            "<p>Nenhuma revisão encontrada nesta seleção.</p>";
    }
    function showReviews(future=false){
        filter=future?"upcoming":"due";filterSubject="";search="";renderReviews();
        DS()?.navigate?.("reviews");$("lr-review-root")?.scrollIntoView?.({block:"start"});
    }
    function renderSettings(){
        const root=mount("settings");if(!root||root.querySelector("#lr-interval-form"))return;
        root.innerHTML=`<h2>Intervalos de revisão de Lei Seca</h2>
            <form id="lr-interval-form"><label for="lr-intervals">Intervalos em dias, separados por vírgula</label>
                <input id="lr-intervals" value="${esc(getIntervals().join(", "))}" required>
                <p class="lr-muted">O primeiro vencimento conta da data do registro efetivo; os seguintes, da revisão realizada.
                    Difícil repete a etapa no menor intervalo. Alterações valem para novos ciclos; os existentes preservam seus intervalos.</p>
                <button type="submit" class="primary-button">Salvar intervalos de revisão</button>
            </form><button type="button" class="secondary-button mt-10" id="lr-seed">Agendar leituras já registradas</button>
            <p class="lr-muted">Opcional: inicia hoje os ciclos de trechos já registrados e ainda sem ciclo, sem criar datas retroativas ou alterar o progresso.</p>`;
        $("lr-interval-form").addEventListener("submit",ev=>{
            ev.preventDefault();const parts=$("lr-intervals").value.trim().split(",").map(x=>x.trim());
            const values=parts.every(x=>/^\d+$/.test(x))?parts.map(Number):[];
            if(!setIntervals(values))notify("Informe de 1 a 12 intervalos inteiros crescentes, de 1 a 730 dias; ou verifique o salvamento.","error");
            else $("lr-intervals").value=getIntervals().join(", ");
        });
        $("lr-seed").addEventListener("click",()=>{
            if(confirm("Iniciar hoje os ciclos das leituras já registradas e ainda sem revisão, sem modificar o catálogo?")&&seedRecordedReadings()===null)
                notify("Não foi possível salvar os ciclos.","error");
        });
    }
    function renderDaily(){
        const root=mount("daily");if(!root)return;
        const selected=$("study-selected-date")?.value,now=today(),date=validDate(selected)?selected:now;
        if(date<now){
            root.innerHTML='<h3>Revisões de Lei Seca da data selecionada</h3><p class="lr-muted">O calendário é atual; vencimentos passados não são reconstruídos.</p><button class="secondary-button" type="button" data-lr-nav>Acessar revisões de Lei Seca</button>';
        }else{
            const day=arr(S()?.planning).find(d=>d.date===date),ids=new Set();
            for(const task of arr(day?.tasks)){
                if(!task||["cancelled","rescheduled"].includes(task.status))continue;
                const id=task.subjectId??(arr(day.subjectIds).length>1?null:day.subjectId);
                if(id!=null)ids.add(String(id));
            }
            const due=getDue(null,date),matched=due.filter(({entry:e})=>ids.has(String(e.subjectId)));
            const subjects=[...ids].map(id=>({id,summary:getSummary(id,date)})).filter(x=>x.summary.due);
            const lawBlock=arr(day?.tasks).some(t=>t?.type==="law"&&!["rescheduled","cancelled","completed"].includes(t.status)&&!t.completed);
            root.innerHTML=`<h3>Revisões de Lei Seca da data selecionada</h3><p class="lr-muted">${fmt(date)} · ${date>now?"Previsão do calendário atual; não antecipa registros.":"Vencimentos até hoje."}</p>
                <div class="lr-grid">${metric("Revisões das disciplinas do dia",matched.length)}${metric("Outras disciplinas",due.length-matched.length)}
                    ${metric("Difíceis nas disciplinas do dia",matched.filter(({entry:e})=>e.difficulty==="hard").length)}</div>
                ${subjects.map(x=>`<div class="lr-row"><span>${esc(name(x.id))}</span><strong>${x.summary.due} revisão(ões) · ${x.summary.numericDue} números de artigos · ${x.summary.manualDue} manual(is)</strong></div>`).join("")}
                <p class="lr-muted">${matched.length?(lawBlock?"Se necessário, use parte do tempo já reservado à Lei Seca; registre só o que realmente estudou.":"Consulte o calendário; nenhum tempo foi acrescentado ao planejamento."):"Nenhuma revisão prevista até a data para as disciplinas programadas."}</p>
                <button class="secondary-button" type="button" data-lr-nav>Acessar revisões de Lei Seca</button>`;
        }
        root.querySelector("[data-lr-nav]")?.addEventListener("click",()=>showReviews(date>now));
    }
    function renderMentor(){
        const root=mount("mentor");if(!root)return;
        const s=getSummary(),ids=[...new Set(getDue().map(({entry:e})=>String(e.subjectId)))];
        const rows=ids.map(id=>({id,...getSummary(id)})).sort((a,b)=>b.late-a.late||b.hardDue-a.hardDue||b.due-a.due);
        root.innerHTML=`<h3>Revisões de Lei Seca — prioridades</h3>
            <div class="lr-grid">${metric("Vencidas",s.late)}${metric("Para hoje",s.today)}
                ${metric("Difíceis e pendentes",s.hardDue)}${metric("Próximas",s.upcoming)}</div>
            ${rows.map(r=>`<div class="lr-row"><strong>${esc(name(r.id))}</strong><span>${r.late} vencida(s) · ${r.today} para hoje · ${r.hardDue} difícil(is)</span></div>`).join("")}
            <p class="lr-muted">${s.due?"Priorize revisões vencidas e trechos avaliados como difíceis.":"Nenhuma revisão de lei seca pendente até hoje."}
                Painel consultivo: não altera o ranking, os horários ou a conclusão das tarefas.</p>
            <button type="button" class="secondary-button" data-lr-nav>Acessar revisões de Lei Seca</button>`;
        root.querySelector("[data-lr-nav]")?.addEventListener("click",()=>showReviews());
    }
    function render(){if(!S()||!L()?.getArticleProgress)return;renderReviews();renderDaily();renderMentor();renderSettings()}
    function init(){
        if(initialized||!S()||!L()?.getArticleProgress)return;
        initialized=true;styles();
        document.addEventListener("delta:updated",render);
        document.addEventListener("delta:page",render);
        document.addEventListener("delta:daily-date",renderDaily);
        render();
    }
    window.DeltaLawReviews=Object.freeze({version:VERSION,defaults:DEFAULTS,getIntervals,setIntervals,stageReadingChange,
        seedRecordedReadings,recordReview,getSummary,getDue,render,init});
    document.addEventListener("delta:ready",init);
    if(document.readyState!=="loading")init();
})();
