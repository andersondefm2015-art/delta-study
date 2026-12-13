/* Delta Study — Missão 09. Importação sem apagar histórico. */
(() => {
  'use strict';
  let DS, busy = false;
  const norm = s => String(s || '').normalize('NFC').trim().toLowerCase();
  const state = () => DS.getState();
  async function importContents() {
    if (busy) return;
    busy = true;
    try {
      const response = await fetch('data/contents.json?v=1.0', {cache:'no-store'});
      if (!response.ok) throw Error('Não foi possível abrir data/contents.json: ' + response.status);
      const catalog = await response.json();
      if (!Array.isArray(catalog)) throw Error('Catálogo inválido.');
      const s = state();
      const missing = catalog.filter(f => !s.materials.some(m => norm(m.filename) === norm(f.filename)));
      if (missing.length) throw Error('Importe primeiro o catálogo inicial. Faltam ' + missing.length + ' materiais.');
      let added = 0;
      for (const file of catalog) {
        const m = s.materials.find(x => norm(x.filename) === norm(file.filename));
        m.totalPages = file.totalPages;
        for (const c of file.contents) {
          const existing = s.contents.find(x => x.materialId === m.id && Number(x.startPage) === c.startPage && Number(x.endPage) === c.endPage);
          if (existing) continue;
          // Não sobrepor intervalos cadastrados manualmente.
          if (s.contents.some(x => x.materialId === m.id && Number(x.startPage) <= c.endPage && Number(x.endPage) >= c.startPage)) continue;
          s.contents.push({...c, id:DS.uid(), materialId:m.id, subjectId:m.subjectId,
            order:s.materials.indexOf(m)*100000+c.startPage,
            totalPages:c.endPage-c.startPage+1, initialLastPage:c.startPage-1,
            lastPage:c.startPage-1, initialCompleted:false, completed:false,
            pagesRead:0, status:'pending', articles:[], lawName:'', createdAt:DS.today()});
          added++;
        }
      }
      DS.commit(added+' conteúdos novos importados. Registros anteriores preservados.');
    } catch(e) { DS.notify(e.message,'error'); } finally {busy=false;}
  }
  function syncProgress() {
    for(const c of state().contents) {
      const start=Number(c.startPage), end=Number(c.endPage);
      if (!Number.isFinite(start)||!Number.isFinite(end)) continue;
      if (c.lastPage === undefined) c.lastPage=c.completed ? end : Math.min(end,start-1+Math.max(0,Number(c.pagesRead)||0));
      c.pagesRead=Math.max(0,Math.min(end,Number(c.lastPage))-start+1);
      if(c.order==null) c.order=Math.max(0,state().materials.findIndex(m=>m.id===c.materialId))*100000+start;
    }
  }
  // Adaptar apenas dias novos, sem alterar tarefas com registros.
  function adaptPortuguese() {
    let changed=false;
    const s=state();
    for(const day of s.planning) {
      const subject=s.subjects.find(x=>x.id===day.subjectId);
      if (!subject || subject.hasLegislation!==false || day.type!=='study' || day.date<DS.today()) continue;
      if ((day.tasks||[]).some(t=>t.completed||Number(t.actualMinutes)>0||t.notes||t.status==='partial'||t.status==='in-progress') || s.studyLogs.some(l=>l.date===day.date&&Number(l.minutes)>0)) continue;
      const law=day.tasks.filter(t=>t.type==='law');
      if(!law.length) continue;
      const theory=day.tasks.find(t=>t.type==='theory');
      if(!theory) continue;
      theory.plannedMinutes=Number(theory.plannedMinutes||0)+law.reduce((n,t)=>n+Number(t.plannedMinutes||0),0);
      day.tasks=day.tasks.filter(t=>t.type!=='law');
      // Mantém os intervalos originais para não duplicar páginas de dias posteriores.
      changed=true;
    }
    return changed;
  }
  function refresh(){
    syncProgress();
    const changed=adaptPortuguese();
    DS.saveState();
    window.DeltaMaterials?.render();
    if(changed){window.DeltaPlanner?.renderPlanning();window.DeltaDailyStudy?.render();}
    const root=document.getElementById('materials-list');
    if(!root || document.getElementById('import-contents-v1')) return;
    const b=document.createElement('button');
    b.id='import-contents-v1'; b.type='button'; b.className='primary-button';
    b.textContent='Importar conteúdos dos 23 PDFs'; b.addEventListener('click',importContents);
    root.prepend(b);
  }
  function init(){DS=window.DeltaStudy;if(!DS)return;refresh();document.addEventListener('delta:updated',refresh);document.addEventListener('delta:page',e=>{if(e.detail?.page==='materials')refresh();});}
  document.addEventListener('delta:ready',init);
})();
