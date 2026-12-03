/* ============ Projetos ============ */
const PSTATUS = { ideia: 'Ideia', andamento: 'Em andamento', pausado: 'Pausado', concluido: 'Concluído' };
const PCOLORS = ['#4D6FA8', '#B57A2E', '#4F8A5B', '#8C6F9E', '#C0573F', '#1A1918', '#5F8E95'];

Views.projetos = {
  title: 'Projetos',
  filter: 'ativos',

  render(el, params) {
    if (params[0]) return this.detail(el, params[0]);
    const d = Store.data;
    const list = d.projects.filter(p => this.filter === 'todos' || (this.filter === 'ativos' ? p.status !== 'concluido' : p.status === 'concluido'));
    el.innerHTML = `
      ${UI.head('Projetos', `${d.projects.filter(p => p.status === 'andamento').length} em andamento`, `<button class="btn primary" id="p-add">${icon('plus', 'sm')} Projeto</button>`)}
      <div class="chips mb" id="p-f" data-glide>${[['ativos', 'Ativos'], ['concluidos', 'Concluídos'], ['todos', 'Todos']].map(([k, l]) => `<button class="chip ${this.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      ${list.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${list.map(p => {
        const done = p.tasks.filter(t => t.done).length, pct = p.tasks.length ? done / p.tasks.length : (p.status === 'concluido' ? 1 : 0);
        return `<div class="proj" data-p="${p.id}">
          <div class="ph"><div class="flex"><span class="swatch" style="background:${p.color}"></span><h3>${esc(p.name)}</h3></div><span class="pill" style="background:var(--card)">${PSTATUS[p.status]}</span></div>
          ${p.desc ? `<div class="pd">${esc(p.desc)}</div>` : ''}
          <div class="progress"><i style="width:${pct * 100}%;background:${p.color}"></i></div>
          <div class="pf"><span>${done}/${p.tasks.length} tarefas</span><span>${p.due ? 'até ' + fmtDate(p.due, { short: true }) : ''}</span></div></div>`;
      }).join('')}</div>` : UI.empty('Nenhum projeto', 'Organize objetivos maiores em projetos com tarefas.')}`;
    $$('#p-f .chip', el).forEach(c => c.onclick = () => { this.filter = c.dataset.f; App.render(); });
    $('#p-add', el).onclick = () => this.edit(null);
    $$('[data-p]', el).forEach(c => c.onclick = () => App.go('projetos/' + c.dataset.p));
  },

  detail(el, id) {
    const d = Store.data, p = d.projects.find(x => x.id === id);
    if (!p) { el.innerHTML = UI.empty('Projeto não encontrado', ''); return; }
    const done = p.tasks.filter(t => t.done).length;
    el.innerHTML = `
      <button class="btn ghost sm mb" onclick="App.go('projetos')">${icon('left', 'sm')} Projetos</button>
      ${UI.head(`<span class="flex" style="gap:12px"><span class="swatch" style="background:${p.color};width:16px;height:16px"></span>${esc(p.name)}</span>`, esc(p.desc || ''), `<button class="btn" id="pd-edit">${icon('edit', 'sm')} Editar</button>`)}
      <div class="flex wrap mb"><div class="seg" id="pd-st">${Object.entries(PSTATUS).map(([k, l]) => `<button data-s="${k}" class="${p.status === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${p.due ? `<span class="chip">${icon('calendar')}${fmtDate(p.due, { short: true })}</span>` : ''}</div>
      <div class="grid two">
        <div>
          <div class="h2">Tarefas <span class="link">${done}/${p.tasks.length}</span></div>
          <form class="input-row mb" id="pd-form"><input class="input" name="t" placeholder="Nova tarefa…"><button class="btn primary" type="submit">${icon('plus', 'sm')}</button></form>
          <div class="list">${p.tasks.map(t => `<div class="row ${t.done ? 'done' : ''}">
            <button class="check ${t.done ? 'on' : ''}" data-t="${t.id}">${icon('check')}</button><span class="grow title">${esc(t.t)}</span>
            <button class="icon-btn plain sm" data-cal="${t.id}" title="Agendar no calendário">${icon('calendar', 'sm')}</button>
            <button class="icon-btn plain sm" data-td="${t.id}" aria-label="Remover">${icon('x', 'sm')}</button></div>`).join('')}</div>
        </div>
        <div><div class="h2">Notas</div><textarea class="textarea" id="pd-notes" style="min-height:220px" placeholder="Links, decisões, próximos passos…">${esc(p.notes || '')}</textarea></div>
      </div>`;
    $$('#pd-st button', el).forEach(b => b.onclick = () => { p.status = b.dataset.s; Store.save(); App.render(); });
    $('#pd-edit', el).onclick = () => this.edit(p);
    $('#pd-form', el).onsubmit = e => { e.preventDefault(); const v = e.target.t.value.trim(); if (!v) return; p.tasks.push({ id: uid(), t: v, done: false }); Store.save(); App.render(); setTimeout(() => $('#pd-form input').focus(), 0); };
    $$('[data-t]', el).forEach(b => b.onclick = () => { const t = p.tasks.find(x => x.id === b.dataset.t); t.done = !t.done; Store.save(); App.render(); });
    $$('[data-td]', el).forEach(b => b.onclick = () => { p.tasks = p.tasks.filter(x => x.id !== b.dataset.td); Store.save(); App.render(); });
    $$('[data-cal]', el).forEach(b => b.onclick = () => {
      const t = p.tasks.find(x => x.id === b.dataset.cal);
      Views.calendario.edit(null, { date: todayISO(), tag: 'profissao' });
      setTimeout(() => { const i = $('#sheet-root [name=title]'); if (i) i.value = `${p.name}: ${t.t}`; }, 30);
    });
    $('#pd-notes', el).onchange = e => { p.notes = e.target.value; Store.save(); UI.toast('Notas salvas'); };
  },

  edit(p) {
    const isNew = !p;
    p = p ? { ...p } : { id: uid(), name: '', desc: '', color: PCOLORS[Store.data.projects.length % PCOLORS.length], status: 'andamento', due: '', tasks: [], notes: '' };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Novo projeto' : 'Projeto'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Nome</label><input class="input" name="name" value="${esc(p.name)}"></div>
      <div class="field"><label>Descrição</label><input class="input" name="desc" value="${esc(p.desc)}"></div>
      <div class="fields-2"><div class="field"><label>Prazo</label><input class="input" type="date" name="due" value="${p.due}"></div>
      <div class="field"><label>Status</label><select class="select" name="status">${Object.entries(PSTATUS).map(([k, l]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <div class="field"><label>Cor</label><div class="chips" data-chips="color">${PCOLORS.map(c => `<button type="button" class="chip ${p.color === c ? 'on' : ''}" data-val="${c}" style="width:36px;padding:0;justify-content:center"><span class="swatch" style="background:${c}"></span></button>`).join('')}</div></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    UI.bindChips(sh.el, 'color');
    $('[data-s]', sh.el).onclick = () => {
      const f = UI.form(sh.el); if (!f.name) return;
      Object.assign(p, f, { color: UI.chipVal(sh.el, 'color') || p.color });
      Store.set(d => { const i = d.projects.findIndex(x => x.id === p.id); i >= 0 ? d.projects[i] = p : d.projects.push(p); });
      sh.close(); if (isNew) App.go('projetos/' + p.id); else App.render();
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = async () => { if (await UI.confirm(`Excluir "${p.name}"?`)) { Store.set(d => d.projects = d.projects.filter(x => x.id !== p.id)); sh.close(); App.go('projetos'); } };
  }
};
