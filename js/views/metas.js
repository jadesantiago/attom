/* ============ Metas 2027 ============ */
const AREAS = ['Estudos', 'Carreira', 'Saúde', 'Leitura', 'Finanças', 'Pessoal'];

Views.metas = {
  title: 'Metas 2027',

  pct(g) {
    if (g.done) return 1;
    if (+g.target > 0) return Math.min(1, (+g.current || 0) / +g.target);
    if (g.milestones.length) return g.milestones.filter(m => m.done).length / g.milestones.length;
    return 0;
  },

  render(el) {
    const d = Store.data, t = todayISO();
    const start = '2027-01-01', end = '2027-12-31';
    const until = diffDays(t, start), left = diffDays(t, end);
    const yearPct = t < start ? 0 : t > end ? 1 : (diffDays(start, t) + 1) / 365;
    const overall = d.goals.length ? d.goals.reduce((a, g) => a + this.pct(g), 0) / d.goals.length : 0;
    const areas = AREAS.filter(a => d.goals.some(g => g.area === a)).concat([...new Set(d.goals.map(g => g.area))].filter(a => !AREAS.includes(a)));

    el.innerHTML = `
      <div class="head"><div><div class="year">2027</div><div class="sub">${until > 0 ? `Começa em ${until} dias. Hora de planejar.` : left >= 0 ? `${left} dias restantes no ano` : 'Ano encerrado'}</div></div>
        <div class="actions"><button class="btn primary" id="g-add">${icon('plus', 'sm')} Meta</button></div></div>
      <div class="grid two mb">
        <div class="card"><div class="flex between"><span class="lbl">Progresso das metas</span><b>${Math.round(overall * 100)}%</b></div><div class="progress mt-s"><i style="width:${overall * 100}%"></i></div></div>
        <div class="card"><div class="flex between"><span class="lbl">Ano decorrido</span><b>${Math.round(yearPct * 100)}%</b></div><div class="progress mt-s"><i style="width:${yearPct * 100}%;background:var(--accent)"></i></div></div>
      </div>
      ${d.goals.length ? areas.map(a => `<div class="h2">${esc(a)}</div><div class="grid two">${d.goals.filter(g => g.area === a).map(g => this.card(g)).join('')}</div>`).join('')
        : UI.empty('Nenhuma meta ainda', 'Defina o que você quer conquistar em 2027.')}`;
    $('#g-add', el).onclick = () => this.edit(null);
    $$('[data-g]', el).forEach(c => c.onclick = e => { if (!e.target.closest('button')) this.edit(d.goals.find(g => g.id === c.dataset.g)); });
    $$('[data-inc]', el).forEach(b => b.onclick = () => {
      const g = d.goals.find(x => x.id === b.dataset.inc);
      g.current = Math.max(0, (+g.current || 0) + +b.dataset.v);
      if (+g.target > 0 && g.current >= +g.target && +b.dataset.v > 0) { Reminders.vibrate([80, 50, 80, 50, 200]); UI.toast('Meta batida! 🎉'); }
      Store.save(); App.render();
    });
    $$('[data-ms]', el).forEach(b => b.onclick = () => {
      const [gid, mid] = b.dataset.ms.split(':'), g = d.goals.find(x => x.id === gid), m = g.milestones.find(x => x.id === mid);
      m.done = !m.done; Store.save(); App.render();
    });
    $$('[data-gdone]', el).forEach(b => b.onclick = () => { const g = d.goals.find(x => x.id === b.dataset.gdone); g.done = !g.done; Store.save(); App.render(); });
  },

  card(g) {
    const p = this.pct(g);
    return `<div class="card white" data-g="${g.id}" style="cursor:pointer">
      <div class="flex between" style="align-items:flex-start"><h3 style="${g.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(g.title)}</h3>${UI.ring(p, 40, 4, p >= 1 ? 'var(--ok)' : 'var(--ink)')}</div>
      ${+g.target > 0 ? `<div class="flex between mt-s"><span><b style="font-size:20px">${g.current || 0}</b><span class="muted"> / ${g.target} ${esc(g.unit || '')}</span></span>
        <span class="flex"><button class="icon-btn sm" data-inc="${g.id}" data-v="-1" aria-label="Diminuir">−</button><button class="icon-btn sm" data-inc="${g.id}" data-v="1" aria-label="Aumentar">${icon('plus', 'sm')}</button></span></div>` : ''}
      ${g.milestones.length ? `<div class="list mt-s" style="gap:4px">${g.milestones.map(m => `<button class="flex" data-ms="${g.id}:${m.id}" style="text-align:left;padding:4px 0;gap:10px"><span class="check ${m.done ? 'on' : ''}" style="width:20px;height:20px">${icon('check')}</span><span style="${m.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(m.t)}</span></button>`).join('')}</div>` : ''}
      ${!(+g.target > 0) && !g.milestones.length ? `<button class="btn sm mt-s" data-gdone="${g.id}">${g.done ? 'Reabrir' : icon('check', 'sm') + ' Marcar como concluída'}</button>` : ''}
      ${g.due ? `<div class="muted mt-s" style="font-size:12.5px">Prazo ${fmtDate(g.due, { short: true })}</div>` : ''}</div>`;
  },

  edit(g) {
    const isNew = !g;
    g = g ? JSON.parse(JSON.stringify(g)) : { id: uid(), title: '', area: 'Pessoal', target: '', current: 0, unit: '', due: '2027-12-31', milestones: [], notes: '', done: false };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Nova meta' : 'Meta'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Meta</label><input class="input" name="title" value="${esc(g.title)}" placeholder="Ex.: Correr 10 km"></div>
      <div class="field"><label>Área</label><div class="chips" data-chips="area">${AREAS.map(a => `<button type="button" class="chip ${g.area === a ? 'on' : ''}" data-val="${a}">${a}</button>`).join('')}</div></div>
      <div class="lbl" style="margin-bottom:6px">Medir por número (opcional)</div>
      <div class="fields-3"><div class="field"><label>Atual</label><input class="input" type="number" name="current" value="${g.current}"></div>
        <div class="field"><label>Alvo</label><input class="input" type="number" name="target" value="${g.target}"></div>
        <div class="field"><label>Unidade</label><input class="input" name="unit" value="${esc(g.unit)}" placeholder="livros"></div></div>
      <div class="field"><label>Etapas (uma por linha, opcional)</label><textarea class="textarea" name="ms" style="min-height:90px">${esc(g.milestones.map(m => (m.done ? '[x] ' : '') + m.t).join('\n'))}</textarea></div>
      <div class="field"><label>Prazo</label><input class="input" type="date" name="due" value="${g.due}"></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    UI.bindChips(sh.el, 'area');
    $('[data-s]', sh.el).onclick = () => {
      const f = UI.form(sh.el); if (!f.title) return;
      const old = g.milestones;
      g.milestones = f.ms.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const done = /^\[x\]\s*/i.test(l), t = l.replace(/^\[x\]\s*/i, '');
        const prev = old.find(m => m.t === t);
        return { id: prev ? prev.id : uid(), t, done: done || (prev ? prev.done : false) };
      });
      Object.assign(g, { title: f.title, area: UI.chipVal(sh.el, 'area') || 'Pessoal', current: f.current || 0, target: f.target, unit: f.unit, due: f.due });
      Store.set(d => { const i = d.goals.findIndex(x => x.id === g.id); i >= 0 ? d.goals[i] = g : d.goals.push(g); });
      sh.close(); App.render();
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = async () => { if (await UI.confirm(`Excluir "${g.title}"?`)) { Store.set(d => d.goals = d.goals.filter(x => x.id !== g.id)); sh.close(); App.render(); } };
  }
};
