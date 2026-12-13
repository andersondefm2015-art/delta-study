/* DELTA STUDY — Missão 12: Revisões inteligentes */
(() => {
  'use strict';
  let DS, initialized = false, filter = 'due';
  const $ = id => document.getElementById(id);
  const S = () => DS.getState();
  const esc = x => DS.escapeHTML(String(x ?? ''));
  const today = () => DS.today();
  const add = (date, n) => { const d = new Date(date+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
  const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && Number.isFinite(Date.parse(d));
  const config = () => S().settings.reviewConfig;
  function ensure() {
    if (!Array.isArray(S().reviews)) S().reviews = [];
    if (!S().settings.reviewConfig) S().settings.reviewConfig = { intervals:[1,7,15,30,60,90], repeat:0, minutes:15 };
  }
  const rows = () => S().reviews.filter(r => r.module === 'reviews-v1');
  function sources() {
    const s = S(), out = [];
    const dateOf = (v, fallback) => validDate(String(v || '').slice(0,10)) ? String(v).slice(0,10) : fallback;
    for (const c of s.contents || []) {
      if (c.completed !== true) continue;
      const dates = (s.planning || []).filter(d => (d.tasks || []).some(t => t.type === 'theory' && (t.readingProgress || []).some(p => p.contentId === c.id && Number(p.lastPage) >= Number(c.endPage)))).map(d=>d.date).filter(validDate).sort();
      out.push({key:'pdf:'+c.id, type:'pdf', subjectId:c.subjectId, title:c.title, detail:`Páginas ${c.startPage}–${c.endPage}`, anchor:dateOf(c.completedAt, dates.at(-1) || today())});
    }
    for (const l of s.legislation || []) if (l.completed === true) out.push({key:'law:'+l.id,type:'law',subjectId:l.subjectId,title:l.topic || l.law,detail:`${l.law} — ${l.articles}`,anchor:dateOf(l.completedAt,today())});
    for (const q of s.errorNotebook || []) out.push({key:'error:'+q.id,type:'error',subjectId:q.subjectId,title:q.topic,detail:q.question,anchor:dateOf(q.date,today())});
    return out;
  }
  function nextDue(r) {
    const i = r.intervals[r.stage];
    if (i !== undefined) return add(r.anchor,i);
    return r.repeat > 0 ? add(r.history.at(-1)?.date || r.anchor,r.repeat) : null;
  }
  function sync() {
    let count=0;
    for (const src of sources()) {
      if (rows().some(r=>r.key===src.key)) continue;
      const r={...src,id:DS.uid(),module:'reviews-v1',stage:0,intervals:[...config().intervals],repeat:config().repeat,history:[],notes:'',difficulty:'normal',due:null};
      r.due=nextDue(r); S().reviews.push(r); count++;
    }
    return count;
  }
  function complete(id, minutes, difficulty, notes) {
    const r=rows().find(x=>x.id===id);
    if (!r || !r.due || r.due>today()) return DS.notify('Revisão indisponível para conclusão.','error');
    if (!Number.isInteger(minutes)||minutes<0||minutes>1440) return DS.notify('Informe minutos entre 0 e 1440.','error');
    const entry={id:DS.uid(),date:today(),due:r.due,minutes,difficulty,notes,stage:r.stage};
    r.history.push(entry); r.stage++; r.difficulty=difficulty; r.notes=notes;
    const next=nextDue(r);
    r.due=next && next<=today() ? add(today(),1) : next;
    if(minutes>0) S().studyLogs.push({id:DS.uid(),sourceId:entry.id,date:entry.date,subjectId:r.subjectId,type:'review',title:r.title,minutes});
    DS.commit('Revisão concluída.');
  }
  function undo(id) {
    const r=rows().find(x=>x.id===id); if(!r?.history.length || !confirm('Desfazer a última revisão deste conteúdo?')) return;
    const e=r.history.pop(); r.stage=e.stage; r.due=e.due;
    r.difficulty=r.history.at(-1)?.difficulty || 'normal'; r.notes=r.history.at(-1)?.notes || '';
    S().studyLogs=S().studyLogs.filter(l=>l.sourceId!==e.id); DS.commit('Revisão reaberta.');
  }
  function postpone(id,date) {
    const r=rows().find(x=>x.id===id); if(!r?.due || !validDate(date)||date<today()) return DS.notify('Selecione uma data válida, a partir de hoje.','error');
    r.due=date; DS.commit('Revisão reagendada.');
  }
  function stats() { const a=rows(); return {today:a.filter(r=>r.due===today()).length,late:a.filter(r=>r.due&&r.due<today()).length,upcoming:a.filter(r=>r.due>today()).length,done:a.reduce((n,r)=>n+r.history.length,0)}; }
  function render() {
    const root=$('reviews-list'); if(!root)return;
    const c=config(), st=stats();
    const list=rows().filter(r=>filter==='all'||(filter==='due'&&r.due&&r.due<=today())||(filter==='future'&&r.due>today())||(filter==='history'&&r.history.length)).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
    root.innerHTML=`<div class="panel"><h2>Revisões inteligentes</h2><div class="result-grid">${[['Hoje',st.today],['Atrasadas',st.late],['Concluídas',st.done],['Próximas',st.upcoming]].map(([k,v])=>`<div class="result-item"><small>${k}</small><h3>${v}</h3></div>`).join('')}</div><button class="primary-button mt-20" id="rv-sync">Sincronizar conteúdos estudados</button></div>
    <div class="panel"><h2>Configurações de revisão</h2><form id="rv-config"><label>Intervalos em dias após o estudo (separados por vírgula)</label><input id="rv-intervals" required value="${esc(c.intervals.join(','))}"><label>Repetir após a última revisão (0 = não repetir)</label><input id="rv-repeat" type="number" min="0" max="3650" value="${c.repeat}" required><label>Minutos sugeridos por revisão</label><input id="rv-minutes" type="number" min="1" max="1440" value="${c.minutes}" required><p class="text-muted">Os novos intervalos valem para novos conteúdos. Revisões existentes preservam seu ciclo.</p><button class="primary-button" type="submit">Salvar configurações</button></form></div>
    <div class="panel"><h2>Agenda de revisões</h2><label>Situação</label><select id="rv-filter">${[['due','Hoje e atrasadas'],['future','Próximas'],['history','Histórico'],['all','Todas']].map(([v,t])=>`<option value="${v}" ${filter===v?'selected':''}>${t}</option>`).join('')}</select><div class="mt-20">${list.length?list.map(card).join(''):'<div class="empty-state">Nenhuma revisão nesta situação.</div>'}</div></div>`;
    $('rv-sync').onclick=()=>{const n=sync();DS.commit(`${n} novos ciclos de revisão cadastrados.`);};
    $('rv-filter').onchange=e=>{filter=e.target.value;render();};
    $('rv-config').onsubmit=e=>{e.preventDefault();const intervals=$('rv-intervals').value.split(',').map(x=>Number(x.trim()));const repeat=Number($('rv-repeat').value),minutes=Number($('rv-minutes').value);if(!intervals.length||intervals.some((n,i)=>!Number.isInteger(n)||n<1||n>3650||(i>0&&n<=intervals[i-1]))||!Number.isInteger(repeat)||repeat<0||repeat>3650||!Number.isInteger(minutes)||minutes<1||minutes>1440)return DS.notify('Use intervalos inteiros, positivos e crescentes.','error');S().settings.reviewConfig={intervals,repeat,minutes};DS.commit('Configurações salvas.');};
    root.querySelectorAll('[data-rv-card]').forEach(el=>{const id=el.dataset.rvCard;const check=el.querySelector('[data-finish]');if(check)check.onchange=()=>{if(check.checked){complete(id,Number(el.querySelector('[data-minutes]').value),el.querySelector('[data-difficulty]').value,el.querySelector('[data-notes]').value.trim());if(check.isConnected)check.checked=false;}};const move=el.querySelector('[data-move]');if(move)move.onclick=()=>postpone(id,el.querySelector('[data-date]').value);const back=el.querySelector('[data-undo]');if(back)back.onclick=()=>undo(id);});
  }
  function card(r) {
    const type={pdf:'Doutrina — PDF',law:'Lei seca',error:'Caderno de erros'}[r.type];
    const due=r.due?DS.formatDate(r.due):'Ciclo concluído';
    return `<article class="review-card" data-rv-card="${esc(r.id)}"><p class="text-gold">${esc(DS.subjectName(r.subjectId))} · ${esc(type)}</p><h3>${esc(r.title)}</h3><p>${esc(r.detail)}</p><p>Próxima revisão: <strong>${esc(due)}</strong>${r.due&&r.due<today()?' — Atrasada':''}</p><p>Revisões realizadas: ${r.history.length}</p>${r.due&&r.due<=today()?`<label>Minutos efetivamente estudados (sugestão: ${config().minutes})</label><input data-minutes type="number" min="0" max="1440" value="0"><label>Dificuldade percebida</label><select data-difficulty><option value="easy">Fácil</option><option value="normal" selected>Normal</option><option value="hard">Difícil</option></select><label>Anotações</label><textarea data-notes>${esc(r.notes)}</textarea><label class="task-completion"><input type="checkbox" data-finish style="appearance:auto;width:22px;height:22px;accent-color:#36b584"><span>Revisão finalizada</span></label>`:''}${r.due?`<div class="card-actions"><input type="date" data-date min="${today()}" value="${r.due<today()?today():esc(r.due)}"><button type="button" class="secondary-button" data-move>Reagendar</button></div>`:''}${r.history.length?`<details><summary>Histórico</summary>${r.history.map(e=>`<p>${esc(DS.formatDate(e.date))} · ${e.minutes} min · ${esc({easy:'Fácil',normal:'Normal',hard:'Difícil'}[e.difficulty])} — ${esc(e.notes)}</p>`).join('')}<button type="button" class="secondary-button" data-undo>Desfazer última revisão</button></details>`:''}</article>`;
  }
  function refresh(){ensure();if(sync())DS.saveState();if(document.querySelector('.page.active')?.id==='reviews')render();}
  function init(){if(initialized||!window.DeltaStudy?.getState())return;DS=window.DeltaStudy;initialized=true;ensure();DS.saveState();refresh();document.addEventListener('delta:updated',refresh);document.addEventListener('delta:page',refresh);}
  window.DeltaReviews={init,refresh,render,sync,getStatistics:stats};
  document.addEventListener('delta:ready',init);if(document.readyState==='complete')init();
})();
