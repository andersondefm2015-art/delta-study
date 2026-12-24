/* DELTA STUDY — MISSÃO 17.9.12 — Revisões de Lei Seca v1.2.0.
   Agenda somente leituras efetivamente registradas. Não modifica outras tarefas. */
(() => {
    "use strict";
    const VERSION="1.3.0", KEY="lawReviewSchedule";
    const DEFAULTS=Object.freeze([7,15,30,60,90,120,180]);
    const WORKLOAD_DEFAULTS=Object.freeze({rate:30,share:50});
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
    // O progresso pertence à etapa e ao vencimento, não à leitura do catálogo.
    // Um ciclo repetido por dificuldade tem a mesma etapa, mas novo vencimento.
    const currentProgress=e=>e?.reviewProgress&&e.reviewProgress.step===e.step&&e.reviewProgress.dueDate===e.nextDate?e.reviewProgress:null;
    const union=ranges=>L().mergeRanges(ranges,{start:1,end:1000000});
    const intersect=(a,b)=>union(arr(a).flatMap(r=>L().mergeRanges(b,r)));
    const rangesOf=e=>union(e?.ranges);
    function progressFor(e){
        const p=currentProgress(e);
        if(e.manual)return {manual:true,started:Boolean(p),note:String(p?.note||""),
            remainingMinutes:Number.isInteger(p?.remainingMinutes)&&p.remainingMinutes>=0&&p.remainingMinutes<=1440?p.remainingMinutes:null};
        const totalRanges=rangesOf(e),reviewedRanges=intersect(totalRanges,p?.ranges),remainingRanges=difference(totalRanges,reviewedRanges);
        return {manual:false,started:Boolean(p),total:count(totalRanges),reviewed:count(reviewedRanges),remaining:count(remainingRanges),reviewedRanges,remainingRanges};
    }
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
            const p=currentProgress(e);
            return {...e,ranges:retained,...(retained.length?{}:{status:"archived",previousStatus:e.status,archivedDate:date}),
                ...(p&&retained.length?{reviewProgress:{...p,ranges:intersect(retained,p.ranges)}}:{}),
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
    const activeEntry=id=>validEntries().find(x=>same(x.entry.id,id)&&x.entry.status==="active")?.entry;
    const isDue=e=>Boolean(e&&e.nextDate<=today());
    function getReviewProgress(id){
        const e=activeEntry(id);return e?{...progressFor(e),step:e.step,dueDate:e.nextDate,available:isDue(e)}:null;
    }
    function saveProgress(e,fields,event){
        const previous=currentProgress(e);
        const next={...e,reviewProgress:{step:e.step,dueDate:e.nextDate,...previous,...fields,
            events:[...arr(previous?.events),{date:today(),...event}]}};
        return commit(KEY,schedule().map(x=>same(x?.id,e.id)?next:x),"Progresso da revisão salvo.");
    }
    function changeReviewRange(id,start,end,remove=false){
        const e=activeEntry(id);
        if(!isDue(e)||e.manual||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<start||end>1000000)return false;
        const selected=[{start,end}],scope=rangesOf(e);
        if(difference(selected,scope).length)return false; // não atravessa lacunas/trechos de outro ciclo
        const old=progressFor(e).reviewedRanges;
        const delta=remove?intersect(old,selected):difference(selected,old);
        if(!delta.length){notify(remove?"Nenhum artigo registrado nesse trecho.":"Trecho já registrado nesta revisão.");return true}
        const ranges=remove?difference(old,selected):union([...old,...selected]);
        return saveProgress(e,{ranges},{action:remove?"remove":"register",ranges:delta});
    }
    function markReviewAll(id){
        const e=activeEntry(id);if(!isDue(e)||e.manual)return false;
        const p=progressFor(e);if(!p.remaining){notify("Todos os artigos já estão registrados.");return true}
        return saveProgress(e,{ranges:rangesOf(e)},{action:"register",ranges:p.remainingRanges});
    }
    function saveManualProgress(id,note,minutes){
        const e=activeEntry(id);if(!isDue(e)||!e.manual||typeof note!=="string"||note.length>2000||
            (minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>1440)))return false;
        note=note.trim();const p=progressFor(e);
        if(p.note===note&&p.remainingMinutes===minutes){notify("Nenhuma alteração no progresso manual.");return true}
        return saveProgress(e,{note,remainingMinutes:minutes},{action:"manual",note,remainingMinutes:minutes});
    }
    function recordReview(id,rating){
        if(!Object.hasOwn(RATINGS,rating))return false;
        const e=validEntries().find(x=>same(x.entry.id,id))?.entry,date=today();
        if(!e||e.status!=="active"||e.nextDate>date)return false;
        const progress=progressFor(e),saved=currentProgress(e);
        // Uma conclusão direta sem registros parciais continua sendo uma
        // confirmação de leitura integral. Depois de iniciar, exija todos os números.
        if(!e.manual&&progress.started&&progress.remaining>0)return false;
        const step=rating==="hard"?e.step:e.step+1,finished=step>=e.intervals.length;
        const nextDate=finished?null:addDays(date,rating==="hard"?e.intervals[0]:e.intervals[step]);
        const next={...e,step,status:finished?"completed":"active",lastDate:date,nextDate,difficulty:rating,
            history:[...arr(e.history),{date,rating,step:e.step,scheduledDate:e.nextDate,nextDate,
                ...(e.manual?{...(saved?{progress:saved}:{})}:{reviewedRanges:rangesOf(e),...(saved?{progress:saved}:{})})}]};
        delete next.reviewProgress;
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
            numericDue:due.reduce((sum,{entry:e})=>sum+(e.manual?0:progressFor(e).remaining),0),manualDue:due.filter(({entry:e})=>e.manual).length,
            partialDue:due.filter(({entry:e})=>progressFor(e).started).length,
            readyDue:due.filter(({entry:e})=>!e.manual&&progressFor(e).remaining===0).length};
    }

    /* Carga de revisões: estimativas consultivas, sem gerar tarefas nem mudar datas. */
    const inBounds=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
    const positive=n=>Number.isFinite(Number(n))?Math.max(0,Number(n)):0;
    function getWorkloadSettings(s=S()){
        const rate=s?.settings?.lawReviewRate,share=s?.settings?.lawReviewShare;
        return {rate:inBounds(rate,1,300)?rate:WORKLOAD_DEFAULTS.rate,
            share:inBounds(share,0,100)?share:WORKLOAD_DEFAULTS.share};
    }
    function saveWorkloadSettings(rate,share){
        if(!S()||!inBounds(rate,1,300)||!inBounds(share,0,100))return false;
        return commit("settings",{...S().settings,lawReviewRate:rate,lawReviewShare:share},
            "Planejamento da carga de revisões de Lei Seca salvo.");
    }
    // Estimativa opcional, por ciclo. Nulo significa usar a velocidade geral
    // para intervalos numéricos; referências manuais ficam sem estimativa.
    function estimateMinutes(entry,settings=getWorkloadSettings()){
        if(!entry)return null;
        const p=progressFor(entry),override=inBounds(entry.reviewEstimateMinutes,1,1440)?entry.reviewEstimateMinutes:null;
        if(entry.manual)return p.remainingMinutes??override;
        if(!p.total)return null;
        return Math.ceil(override===null?p.remaining*60/settings.rate:override*p.remaining/p.total);
    }
    function setReviewEstimate(id,minutes){
        if(minutes!==null&&!inBounds(minutes,1,1440))return false;
        const entry=validEntries().find(r=>same(r.entry.id,id))?.entry;
        if(!entry||entry.status!=="active")return false;
        const next={...entry};
        if(minutes===null)delete next.reviewEstimateMinutes;else next.reviewEstimateMinutes=minutes;
        return commit(KEY,schedule().map(e=>same(e?.id,id)?next:e),"Estimativa de revisão salva.");
    }
    function timeBudget(date,settings=getWorkloadSettings(),s=S()){
        const bySubject=new Map();
        if(!s||!validDate(date)||date<today())return bySubject;
        const day=arr(s.planning).find(d=>d?.date===date);
        for(const t of arr(day?.tasks)){
            if(!t||t.type!=="law"||(window.DeltaPlanner?.isTaskEligible?.(day,t)===false)||t.completed===true||["cancelled","rescheduled","completed"].includes(t.status))continue;
            const id=t.subjectId??(arr(day.subjectIds).length>1?null:day.subjectId??arr(day.subjectIds)[0]);
            if(id==null)continue; // Nunca atribuir um bloco ambíguo a outra disciplina.
            const key=String(id),row=bySubject.get(key)||{subjectId:key,remaining:0,budget:0};
            const logs=arr(s.studyLogs).filter(l=>same(l?.taskId,t.id)&&l.date===date);
            // O registro diário vinculado normalmente replica actualMinutes;
            // usar o maior valor observado em vez de somá-los duas vezes.
            const used=Math.max(positive(t.actualMinutes),...logs.map(l=>positive(l.minutes)));
            row.remaining+=Math.floor(Math.max(0,positive(t.plannedMinutes)-used));
            bySubject.set(key,row);
        }
        for(const row of bySubject.values())row.budget=Math.floor(row.remaining*settings.share/100);
        return bySubject;
    }
    function estimateRows(rows,settings){
        return rows.reduce((tot,{entry:e})=>{
            const min=estimateMinutes(e,settings);
            tot.cycles++;if(min===null)tot.unknown++;else tot.minutes+=min;
            if(!e.manual){const p=progressFor(e);tot.articles+=p.remaining;if(p.remaining===0)tot.ready++}
            return tot;
        },{cycles:0,minutes:0,unknown:0,articles:0,ready:0});
    }
    // A agenda original continua preservada nas abas de revisão. A carga
    // recomendada na Missão do Dia considera apenas as matérias do edital.
    function reviewSubjectEligible(entry){
        const selected=window.DeltaPlanner?.planningSubjects?.();
        return !selected || selected.some(subject=>String(subject.id)===String(entry.subjectId));
    }
    function getWorkload(date=today()){
        if(!validDate(date)||date<today())return null;
        const cfg=getWorkloadSettings(),due=getDue(null,date).filter(({entry})=>reviewSubjectEligible(entry)),capacity=timeBudget(date,cfg);
        const debt=estimateRows(due,cfg),late=estimateRows(due.filter(r=>r.entry.nextDate<date),cfg);
        const rows=new Map([...capacity].map(([id,v])=>[id,{...v,required:0,unknown:0,cycles:0,allocated:0,items:[]}]));
        for(const {entry:e,item} of due){
            const id=String(e.subjectId);let row=rows.get(id);
            if(!row){row={subjectId:id,remaining:0,budget:0,required:0,unknown:0,cycles:0,allocated:0,items:[]};rows.set(id,row)}
            const minutes=estimateMinutes(e,cfg);row.cycles++;
            let suggested=0;
            if(minutes===null)row.unknown++;
            else{
                row.required+=minutes;
                suggested=Math.min(minutes,Math.max(0,row.budget-row.allocated));
                row.allocated+=suggested;
            }
            const p=progressFor(e);
            row.items.push({id:e.id,law:item.law||e.law,articles:e.manual?String(e.sourceArticles||""):p.remainingRanges.map(r=>L().formatArticleRange(r.start,r.end)).join("; ")||"Todos os artigos registrados",
                date:e.nextDate,difficulty:e.difficulty,minutes,suggested,progress:p.manual?null:{reviewed:p.reviewed,total:p.total}});
        }
        const subjects=[...rows.values()].map(row=>({...row,shortfall:Math.max(0,row.required-row.allocated)}));
        const sum=k=>subjects.reduce((n,row)=>n+row[k],0);
        return {date,rate:cfg.rate,share:cfg.share,...debt,late,remaining:sum("remaining"),budget:sum("budget"),
            suggested:sum("allocated"),shortfall:sum("shortfall"),subjects};
    }
    // Próximos sete dias: apenas os próximos vencimentos atualmente agendados.
    // Não presume conclusões ou novas leituras, nem repete o mesmo ciclo nos dias seguintes.
    function getUpcomingWorkload(){
        const now=today(),cfg=getWorkloadSettings();
        const future=validEntries().filter(({entry:e})=>e.status==="active"&&e.nextDate>now&&e.nextDate<=addDays(now,7));
        return { ...estimateRows(future,cfg),days:Array.from({length:7},(_,i)=>{
            const date=addDays(now,i+1),rows=future.filter(({entry:e})=>e.nextDate===date);
            return {date,...estimateRows(rows,cfg)};
        })};
    }

    /* Interface isolada em quatro páginas, sem substituir os módulos existentes. */
    let initialized=false,filter="due",filterSubject="",search="";
    const open=new Set(),openProgress=new Set();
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
            /* Isola os formulários do módulo das regras de grid e altura dos
               formulários globais. Os filtros de pesquisa continuam em linha. */
            .lr-panel form#lr-workload-form,.lr-panel form[data-lr-estimate],.lr-panel form[data-lr-form],.lr-panel form[data-lr-progress],.lr-panel form[data-lr-manual]{
                display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:none!important;
                grid-auto-rows:auto!important;align-content:start!important;align-items:start!important;justify-items:stretch!important;
                gap:12px!important;width:100%!important;max-width:none!important;height:auto!important;min-height:0!important;
                padding:0!important;margin:12px 0!important;box-sizing:border-box!important
            }
            .lr-panel form#lr-workload-form>label,.lr-panel form[data-lr-estimate]>label,.lr-panel form[data-lr-form]>label,.lr-panel form[data-lr-progress]>label,.lr-panel form[data-lr-manual]>label{
                display:flex!important;flex-direction:column!important;justify-content:flex-start!important;align-items:stretch!important;
                flex:none!important;gap:6px!important;grid-column:1!important;grid-row:auto!important;
                width:100%!important;max-width:none!important;height:auto!important;min-height:0!important;min-width:0!important;
                margin:0!important;padding:0!important;box-sizing:border-box!important;text-align:left!important
            }
            .lr-panel form#lr-workload-form>label>input,.lr-panel form[data-lr-estimate]>label>input,.lr-panel form[data-lr-form]>label>select,.lr-panel form[data-lr-progress]>label>input,.lr-panel form[data-lr-manual]>label>input,.lr-panel form[data-lr-manual]>label>textarea{
                display:block!important;width:100%!important;max-width:none!important;min-width:0!important;
                margin:0!important;box-sizing:border-box!important
            }
            .lr-panel form#lr-workload-form>button,.lr-panel form[data-lr-estimate]>button,.lr-panel form[data-lr-form]>button,.lr-panel form[data-lr-progress]>button,.lr-panel form[data-lr-manual]>button{
                grid-column:1!important;grid-row:auto!important;justify-self:start!important;align-self:start!important;
                width:auto!important;max-width:100%!important;margin:0!important;white-space:normal!important
            }
            .lr-row{padding:12px 0;border-bottom:1px solid #293747;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
            .lr-workload{margin-top:18px;padding-top:16px;border-top:1px solid #293747}
            .lr-workload details>summary{cursor:pointer}
            .lr-workload h3,.lr-workload h4{color:#d8b66a;margin:0 0 12px}
            .lr-time-estimate{margin:12px 0;padding-top:10px;border-top:1px solid #293747}
            .lr-time-estimate summary{cursor:pointer}
            .lr-progress-box{margin:12px 0;background:#15212e;border:1px solid #293747;padding:12px;border-radius:8px}
            .lr-progress-track{margin:10px 0;width:100%;height:8px;background:#263443;border-radius:6px;overflow:hidden}
            .lr-progress-fill{height:100%;background:#36b584;border-radius:6px}
            .lr-panel form[data-lr-manual] textarea{resize:vertical;min-height:80px}
            .lr-panel button:disabled{opacity:.55;cursor:not-allowed}
            .lr-red{color:#ef7878}.lr-green{color:#36b584}.lr-gold{color:#d8b66a}`;
        document.head.appendChild(x);
    }
    const metric=(label,value)=>`<div class="lr-metric"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
    const rangeText=(e,r)=>r?L().formatArticleRange(r.start,r.end):String(e.sourceArticles||"");
    const duration=n=>{const m=Math.max(0,Math.round(n));return m>=60?`${Math.floor(m/60)}h ${String(m%60).padStart(2,"0")}min`:`${m}min`};
    function workloadMarkup(w,title){
        if(!w)return "";
        const subjects=w.subjects.filter(r=>r.cycles);
        return `<section class="lr-workload"><h3>${esc(title)}</h3>
            <p class="lr-muted">${fmt(w.date)} · ${w.rate} artigos/hora · até ${w.share}% do tempo restante de Lei Seca de cada disciplina.</p>
            <div class="lr-grid">${metric("Tempo estimado pendente",duration(w.minutes))}${metric("Limite de tempo no dia",duration(w.budget))}
                ${metric("Tempo sugerido",duration(w.suggested))}${metric("Tempo sem encaixe",duration(w.shortfall))}</div>
            <p class="lr-muted">${w.cycles} ciclo(s) vencido(s) ou para a data · ${w.unknown} sem estimativa, fora dos totais de tempo${w.ready?` · ${w.ready} aguardando conclusão manual`:""}.
                ${w.remaining?`Restante estimado dos blocos: ${duration(w.remaining)}; sem sugestão de revisão: ${duration(w.remaining-w.suggested)}.`:"Não há tempo restante identificado nos blocos de Lei Seca."}</p>
            ${subjects.length?`<details class="lr-item"><summary><strong>Distribuição sugerida por disciplina</strong></summary>
                ${subjects.map(r=>`<details class="lr-item"><summary><strong>${esc(name(r.subjectId))}</strong> · ${duration(r.allocated)} sugerido(s) de ${duration(r.required)} estimados${r.unknown?` · ${r.unknown} sem estimativa`:""}</summary>
                    <p class="lr-muted">Blocos restantes: ${duration(r.remaining)} · limite: ${duration(r.budget)} · sem encaixe: ${duration(r.shortfall)}.</p>
                    ${r.items.map(i=>`<div class="lr-row"><div><strong>${esc(i.law)}</strong> — ${esc(i.articles)}<p class="lr-muted">Vencimento: ${fmt(i.date)}${i.difficulty?" · "+esc(RATINGS[i.difficulty]||""):""}</p></div>
                        <span>${i.minutes===null?"Defina a estimativa de tempo":i.minutes===0?"0min · conferir e concluir manualmente":i.suggested===0?`${duration(i.minutes)} · sem encaixe`:i.suggested===i.minutes?`${duration(i.suggested)} · revisão completa`:`${duration(i.suggested)} de ${duration(i.minutes)} · sugestão parcial`}</span></div>`).join("")}</details>`).join("")}</details>`:"<p class=\"lr-muted\">Nenhuma revisão prevista até esta data.</p>"}
            <p class="lr-muted">Prioridade: vencidas, difíceis e demais vencimentos por data, respeitando o tempo de cada disciplina. Sugestão parcial não registra progresso: registre os artigos realmente revisados na aba Revisões. Conclua apenas após revisar todo o trecho. Nenhum horário ou tarefa foi alterado.</p></section>`;
    }
    function forecastMarkup(w){
        const upcoming=getUpcomingWorkload();
        return `<section class="lr-workload"><h3>Acúmulo e próximos vencimentos de Lei Seca</h3>
            <div class="lr-grid">${metric("Tempo vencido",duration(w.late.minutes))}${metric("Vencidas sem estimativa",w.late.unknown)}
                ${metric("Próximos 7 dias — ciclos",upcoming.cycles)}${metric("Próximos 7 dias — tempo",duration(upcoming.minutes))}</div>
            <p class="lr-muted">${w.late.cycles} revisão(ões) vencida(s). Nos próximos sete dias, ${upcoming.unknown} ciclo(s) sem estimativa, fora do total de tempo.</p>
            <details class="lr-item"><summary><strong>Calendário dos próximos 7 dias</strong></summary>
                ${upcoming.days.map(r=>`<div class="lr-row"><strong>${fmt(r.date)}</strong><span>${r.cycles} revisão(ões) · ${duration(r.minutes)}${r.unknown?` · ${r.unknown} sem estimativa`:""}</span></div>`).join("")}</details>
            <p class="lr-muted">Somente o próximo vencimento de cada ciclo já existente. Não prevê novas leituras, novas etapas nem o acúmulo que poderá ser quitado até lá. Contagem numérica por associação, não de artigos únicos.</p></section>`;
    }
    const rangesText=rs=>arr(rs).map(r=>L().formatArticleRange(r.start,r.end)).join("; ")||"Nenhum";
    function progressHistoryMarkup(p){
        const events=arr(p?.events);if(!events.length)return "";
        return `<details><summary>Histórico do progresso (${events.length})</summary>${events.map(ev=>`<p class="lr-muted">${fmt(ev.date)} — ${ev.action==="manual"?
            `Anotação: ${esc(ev.note||"(em branco)")}${ev.remainingMinutes!=null?" · "+duration(ev.remainingMinutes)+" restantes":""}`:
            `${ev.action==="remove"?"Registro removido":"Trecho registrado"}: ${esc(rangesText(ev.ranges))}`}</p>`).join("")}</details>`;
    }
    function progressMarkup(e,item,due){
        const p=progressFor(e),expanded=openProgress.has(String(e.id))?"open":"";
        if(e.manual)return `<details class="lr-progress-box" data-lr-progress-box="${esc(e.id)}" ${expanded}>
            <summary><strong>Progresso desta revisão</strong> — ${p.started?"Registro manual iniciado":"Referência não numérica"}</summary>
            ${due?`<form data-lr-manual="${esc(e.id)}"><label>Anotação do ponto de parada<textarea name="note" maxlength="2000" rows="3" placeholder="Ex.: revisei até o final do capítulo II">${esc(p.note)}</textarea></label>
            <label>Tempo restante estimado desta etapa (minutos, opcional)<input name="minutes" type="number" min="0" max="1440" step="1" value="${esc(p.remainingMinutes??"")}"></label>
            <button class="primary-button" type="submit">Salvar progresso manual</button></form>
            <p class="lr-muted">Registre o ponto de parada; a anotação não representa contagem de artigos. Em branco, mantém a estimativa geral deste ciclo, se houver. Conclua manualmente somente quando revisar toda a referência.</p>`:
            `<p class="lr-muted">Registro disponível a partir de ${fmt(e.nextDate)}.</p>`}${progressHistoryMarkup(currentProgress(e))}</details>`;
        const first=p.remainingRanges[0]||rangesOf(e)[0],pct=p.total?Math.round(p.reviewed*100/p.total):0;
        const links=p.remaining&&L().getReadingLinks?.({...item,articles:L().formatArticleRange(first.start,first.end),rangeStart:first.start,rangeEnd:first.end});
        return `<details class="lr-progress-box" data-lr-progress-box="${esc(e.id)}" ${expanded}>
            <summary><strong>Progresso desta revisão</strong> — ${p.reviewed}/${p.total} artigos (${pct}%)</summary>
            <div class="lr-progress-track" role="progressbar" aria-label="Artigos revisados nesta etapa" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.reviewed}"><div class="lr-progress-fill" style="width:${pct}%"></div></div>
            <p><strong>Revisados:</strong> ${esc(rangesText(p.reviewedRanges))}</p><p><strong>Restantes:</strong> ${esc(rangesText(p.remainingRanges))}</p>
            ${due?`${links?`<div class="card-actions"><a class="secondary-button" href="${esc(links.articleUrl||links.fullUrl)}" target="_blank" rel="noopener noreferrer">Continuar no Planalto</a></div>`:""}
                <form data-lr-progress="${esc(e.id)}"><label>Artigo inicial do trecho<input type="number" name="start" min="1" max="1000000" step="1" required value="${first?.start??""}"></label>
                <label>Artigo final do trecho<input type="number" name="end" min="1" max="1000000" step="1" required value="${first?.start??""}"></label>
                <button type="submit" name="action" value="register" class="primary-button">Registrar trecho revisado</button>
                <button type="submit" name="action" value="remove" class="secondary-button">Remover registro do trecho</button></form>
                ${p.remaining?`<button type="button" class="secondary-button" data-lr-all="${esc(e.id)}">Marcar todos os artigos revisados</button>`:'<p class="lr-green"><strong>Todos os artigos registrados. Confirme a dificuldade e conclua a revisão abaixo.</strong></p>'}
                <p class="lr-muted">O registro segue a numeração dos artigos da associação. Inclua subdivisões e artigos com letras dentro do trecho. Não altera leitura, tarefa ou vencimento.</p>`:
                `<p class="lr-muted">Registro disponível a partir de ${fmt(e.nextDate)}.</p>`}${progressHistoryMarkup(currentProgress(e))}</details>`;
    }
    function renderEntry({entry:e,item},date){
        const due=e.status==="active"&&e.nextDate<=date,done=e.status==="completed";
        const ranges=e.manual?[null]:e.ranges;
        const progress=progressFor(e),blocked=!e.manual&&progress.started&&progress.remaining>0;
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
            ${!done?progressMarkup(e,item,due):""}
            ${!done?`<details class="lr-time-estimate"><summary>Estimativa de tempo — ${estimateMinutes(e)===null?"não definida":duration(estimateMinutes(e))}</summary>
                <form data-lr-estimate="${esc(e.id)}" class="lr-controls"><label>Estimativa personalizada em minutos
                <input type="number" name="minutes" min="1" max="1440" step="1" value="${esc(inBounds(e.reviewEstimateMinutes,1,1440)?e.reviewEstimateMinutes:"")}" placeholder="Opcional"></label>
                <button type="submit" class="secondary-button">Salvar estimativa de revisão</button></form>
                <p class="lr-muted">Deixe em branco e salve para voltar à estimativa automática por artigos. Referências não numéricas sem estimativa ficam fora do total. Informe o tempo total para o trecho inteiro. Para números de artigos, o tempo restante será proporcional ao progresso; a estimativa vale também nas próximas etapas.</p></details>`:""}
            ${due?`<form data-lr-form="${esc(e.id)}" class="lr-controls"><label>Dificuldade percebida
                <select name="difficulty" required><option value="normal">Regular</option><option value="hard">Difícil</option><option value="easy">Fácil</option></select></label>
                <button type="submit" class="primary-button" ${blocked?"disabled":""}>Registrar revisão concluída</button></form>
                <small class="lr-muted">${blocked?`Faltam ${progress.remaining} artigo(s) para permitir a conclusão manual.`:"Registre somente após revisar toda a referência. Difícil repete a etapa no menor intervalo."}</small>`:
                done?'<p class="lr-muted">O ciclo terminou. O catálogo permanece inalterado.</p>':
                    '<p class="lr-muted">Registro disponível a partir de '+fmt(e.nextDate)+'.</p>'}
            ${e.history?.length?`<details><summary>Histórico de revisões (${e.history.length})</summary>
                ${e.history.map(h=>`<p class="lr-muted">${fmt(h.date)} — ${esc(RATINGS[h.rating]||h.rating)}${h.nextDate?" · próxima: "+fmt(h.nextDate):" · ciclo concluído"}${h.reviewedRanges?" · "+esc(rangesText(h.reviewedRanges)):""}${h.progress?.note?" · Ponto de parada: "+esc(h.progress.note):""}</p>${progressHistoryMarkup(h.progress)}`).join("")}</details>`:""}
        </details>`;
    }
    function renderReviews(){
        const root=mount("reviews");if(!root)return;
        root.querySelectorAll("details[data-lr-entry]").forEach(e=>e.open?open.add(e.dataset.lrEntry):open.delete(e.dataset.lrEntry));
        root.querySelectorAll("details[data-lr-progress-box]").forEach(e=>e.open?openProgress.add(e.dataset.lrProgressBox):openProgress.delete(e.dataset.lrProgressBox));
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
            root.innerHTML=`<h2>Revisões de Lei Seca</h2><div id="lr-stats"></div><div id="lr-workload-reviews"></div>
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
                const partial=ev.target.closest("form[data-lr-progress]");
                if(partial){ev.preventDefault();const f=partial.elements;
                    if(!changeReviewRange(partial.dataset.lrProgress,Number(f.start.value),Number(f.end.value),ev.submitter?.value==="remove"))
                        notify("Informe um trecho válido, inteiramente dentro desta revisão, e confira o salvamento.","error");return}
                const manual=ev.target.closest("form[data-lr-manual]");
                if(manual){ev.preventDefault();const f=manual.elements,raw=f.minutes.value.trim();
                    if(!saveManualProgress(manual.dataset.lrManual,f.note.value,raw===""?null:Number(raw)))notify("Confira a anotação, o tempo restante e o salvamento.","error");return}
                const estimate=ev.target.closest("form[data-lr-estimate]");
                if(estimate){ev.preventDefault();const raw=estimate.elements.minutes.value.trim();
                    if(!setReviewEstimate(estimate.dataset.lrEstimate,raw===""?null:Number(raw)))notify("Informe minutos inteiros de 1 a 1440 ou deixe em branco; confira o salvamento.","error");return}
                const f=ev.target.closest("form[data-lr-form]");if(!f)return;ev.preventDefault();
                const e=activeEntry(f.dataset.lrForm);
                if(e&&!e.manual&&!progressFor(e).started&&!confirm("Confirma que revisou integralmente todos os artigos desta etapa?"))return;
                if(!recordReview(f.dataset.lrForm,f.elements.difficulty.value))notify("Revisão não registrada. Confira os artigos restantes, a data, o vínculo e o salvamento.","error");
            });
            root.addEventListener("click",ev=>{const button=ev.target.closest("[data-lr-all]");if(!button)return;
                if(confirm("Confirma que revisou todos os artigos restantes desta etapa? A conclusão do ciclo ainda será manual.")&&!markReviewAll(button.dataset.lrAll))notify("Não foi possível registrar os artigos restantes.","error");
            });
        }
        $("lr-filter").value=filter;$("lr-search").value=search;
        $("lr-subject").innerHTML='<option value="">Todas</option>'+options.map(id=>`<option value="${esc(id)}">${esc(name(id))}</option>`).join("");
        $("lr-subject").value=filterSubject;
        $("lr-stats").innerHTML=`<div class="lr-grid">${metric("Vencidas",summary.late)}${metric("Para hoje",summary.today)}
            ${metric("Próximas",summary.upcoming)}${metric("Ciclos concluídos",summary.completed)}</div>`;
        const workload=getWorkload(),target=$("lr-workload-reviews"),markup=workloadMarkup(workload,"Carga de revisões de Lei Seca");
        if(target._lrMarkup!==markup){target.innerHTML=markup;target._lrMarkup=markup}
        $("lr-review-list").innerHTML=rows.length?[...groups].map(([id,items])=>`<h3>${esc(name(id))} — ${items.length}</h3>${items.map(r=>renderEntry(r,date)).join("")}`).join(""):
            "<p>Nenhuma revisão encontrada nesta seleção.</p>";
    }
    function showReviews(future=false){
        filter=future?"upcoming":"due";filterSubject="";search="";renderReviews();
        DS()?.navigate?.("reviews");$("lr-review-root")?.scrollIntoView?.({block:"start"});
    }
    function renderSettings(){
        const root=mount("settings");if(!root)return;
        if(root.querySelector("#lr-interval-form")){renderWorkloadSettings(root);return}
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
        renderWorkloadSettings(root);
    }
    function renderWorkloadSettings(root){
        const cfg=getWorkloadSettings(),signature=JSON.stringify(cfg);
        let form=$("lr-workload-form");
        if(!form){
            const box=document.createElement("section");box.className="lr-workload";
            box.innerHTML=`<h3>Planejamento da carga de revisões de Lei Seca</h3>
                <form id="lr-workload-form" class="lr-controls"><label>Velocidade estimada de revisão (artigos/hora)
                <input id="lr-review-rate" type="number" min="1" max="300" step="1" required></label>
                <label>Limite de revisão (% do tempo restante de Lei Seca)
                <input id="lr-review-share" type="number" min="0" max="100" step="1" required></label>
                <button type="submit" class="primary-button">Salvar planejamento de revisões</button></form>
                <p class="lr-muted">A velocidade de leitura inicial não muda. O limite se aplica ao tempo restante dos blocos não finalizados da mesma disciplina, descontando minutos já registrados. Não conta cronômetro ainda não salvo. Intervalos numéricos são estimados por ciclo; referências manuais ou artigos longos podem receber uma estimativa personalizada em Revisões. Nenhum horário é modificado.</p>`;
            root.appendChild(box);form=$("lr-workload-form");
            form.addEventListener("submit",ev=>{ev.preventDefault();
                const rate=$("lr-review-rate").value,share=$("lr-review-share").value;
                if(!rate.trim()||!share.trim()||!saveWorkloadSettings(Number(rate),Number(share)))notify("Informe velocidade inteira de 1 a 300 e limite inteiro de 0 a 100%; confira o salvamento.","error");
            });
        }
        // Atualizações não relacionadas não apagam o que o usuário está digitando.
        // Uma revisão das configurações vinda da nuvem atualiza os campos.
        if(form._lrSettingsSignature!==signature){
            $("lr-review-rate").value=String(cfg.rate);$("lr-review-share").value=String(cfg.share);form._lrSettingsSignature=signature;
        }
    }
    function renderDaily(){
        const root=mount("daily");if(!root)return;
        const selected=$("study-selected-date")?.value,now=today(),date=validDate(selected)?selected:now;
        if(date<now){
            root.innerHTML='<h3>Revisões de Lei Seca da data selecionada</h3><p class="lr-muted">O calendário é atual; vencimentos passados não são reconstruídos.</p><button class="secondary-button" type="button" data-lr-nav>Acessar revisões de Lei Seca</button>';
        }else{
            const day=arr(S()?.planning).find(d=>d.date===date),ids=new Set();
            for(const task of arr(day?.tasks)){
                if(!task||window.DeltaPlanner?.isTaskEligible?.(day,task)===false||["cancelled","rescheduled"].includes(task.status))continue;
                const id=task.subjectId??(arr(day.subjectIds).length>1?null:day.subjectId);
                if(id!=null)ids.add(String(id));
            }
            const due=getDue(null,date).filter(({entry})=>reviewSubjectEligible(entry)),matched=due.filter(({entry:e})=>ids.has(String(e.subjectId)));
            const subjects=[...ids].map(id=>({id,summary:getSummary(id,date)})).filter(x=>x.summary.due);
            const lawBlock=arr(day?.tasks).some(t=>t?.type==="law"&&window.DeltaPlanner?.isTaskEligible?.(day,t)!==false&&!["rescheduled","cancelled","completed"].includes(t.status)&&!t.completed);
            root.innerHTML=`<h3>Revisões de Lei Seca da data selecionada</h3><p class="lr-muted">${fmt(date)} · ${date>now?"Previsão do calendário atual; não antecipa registros.":"Vencimentos até hoje."}</p>
                <div class="lr-grid">${metric("Revisões das disciplinas do dia",matched.length)}${metric("Outras disciplinas",due.length-matched.length)}
                    ${metric("Difíceis nas disciplinas do dia",matched.filter(({entry:e})=>e.difficulty==="hard").length)}</div>
                ${subjects.map(x=>`<div class="lr-row"><span>${esc(name(x.id))}</span><strong>${x.summary.due} revisão(ões) · ${x.summary.numericDue} números de artigos restantes · ${x.summary.manualDue} manual(is)</strong></div>`).join("")}
                <p class="lr-muted">${matched.length?(lawBlock?"Se necessário, use parte do tempo já reservado à Lei Seca; registre só o que realmente estudou.":"Consulte o calendário; nenhum tempo foi acrescentado ao planejamento."):"Nenhuma revisão prevista até a data para as disciplinas programadas."}</p>
                ${workloadMarkup(getWorkload(date),"Sugestão de tempo para revisões de Lei Seca")}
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
            ${forecastMarkup(getWorkload())}
            ${workloadMarkup(getWorkload(),"Sugestão de tempo para revisões de Lei Seca")}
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
        seedRecordedReadings,recordReview,getSummary,getDue,getWorkloadSettings,saveWorkloadSettings,estimateMinutes,
        getReviewProgress,changeReviewRange,markReviewAll,saveManualProgress,setReviewEstimate,getWorkload,getUpcomingWorkload,render,init});
    document.addEventListener("delta:ready",init);
    if(document.readyState!=="loading")init();
})();
