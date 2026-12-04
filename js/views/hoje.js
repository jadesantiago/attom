/* ============ Hoje (dashboard) ============ */
Views.hoje = {
  title: 'Hoje',
  sel: null,

  render(el) {
    const d = Store.data, t = todayISO();
    if (!this.sel) this.sel = t;
    const sel = this.sel;
    const evs = eventsOn(sel);
    const done = evs.filter(e => isDone(e, sel)).length;
    const planned = evs.reduce((s, e) => s + (e.start && e.end ? Math.max(0, toMin(e.end) - toMin(e.start)) : 0), 0);
    const doneMin = evs.filter(e => isDone(e, sel)).reduce((s, e) => s + (e.start && e.end ? Math.max(0, toMin(e.end) - toMin(e.start)) : 0), 0);
    const hrs = m => (m / 60).toFixed(m % 60 ? 1 : 0).replace('.', ',');

    // week strip (Mon..Sun around selected)
    const sd = parseISO(sel), monday = addDays(sel, -((sd.getDay() + 6) % 7));
    const week = [...Array(7)].map((_, i) => addDays(monday, i));


    const notifBanner = Reminders.supported() && Reminders.permission() === 'default' && d.settings.notif
      ? `<div class="banner">${icon('bell')}<div class="grow"><b>Ative as notificações</b>Para receber lembretes com vibração.</div><button class="btn sm" id="h-notif">Ativar</button></div>` : '';
    const installBanner = App.installEvt && !App.isStandalone()
      ? `<div class="banner soft">${icon('download')}<div class="grow"><b>Instale o Attom</b>Atalho na área de trabalho ou tela inicial.</div><button class="btn sm primary" id="h-install">Instalar</button></div>` : '';

    const groups = [
      ['Manhã', 'sunrise', e => e.start && toMin(e.start) < 720],
      ['Tarde', 'sun', e => e.start && toMin(e.start) >= 720 && toMin(e.start) < 1080],
      ['Noite', 'moon', e => e.start && toMin(e.start) >= 1080],
      ['Sem horário', 'list', e => !e.start]
    ];

    el.innerHTML = `
      ${notifBanner}${installBanner}
      <div class="head">
        <div><h1>${sel === t ? 'Hoje' : esc(relDay(sel))}</h1><div class="sub">${fmtDate(sel)}</div></div>
        <div class="actions">
          <span class="chip">${icon('check')}${done}/${evs.length}</span>
          <span class="chip">${icon('clock')}${hrs(doneMin)} de ${hrs(planned)} h</span>
        </div>
      </div>
      <div class="grid dash">
        <div>
          <div class="week" id="wk-${monday}" data-glide data-glide-on="sel">${week.map(w => {
            const n = eventsOn(w).length;
            return `<button class="${w === sel ? 'sel' : ''} ${w === t ? 'today' : ''}" data-day="${w}"><span>${DOW[parseISO(w).getDay()]}</span><b>${parseISO(w).getDate()}</b><span class="dots">${'<i></i>'.repeat(Math.min(n, 3))}</span></button>`;
          }).join('')}</div>
          <div class="day-pane ${this.shown && this.shown !== sel ? 'swap' : ''}">
          ${evs.length ? groups.map(([label, ic, f]) => {
            const items = evs.filter(f);
            if (!items.length) return '';
            return `<div class="section-label">${icon(ic)}${label}</div><div class="list">${items.map(e => this.taskCard(e, sel)).join('')}</div>`;
          }).join('') : UI.empty(sel === t ? 'Dia livre' : 'Nada neste dia', 'Adicione tarefas e compromissos com blocos de tempo.', `<button class="btn primary" id="h-add">${icon('plus', 'sm')} Nova tarefa</button>`)}
          ${evs.length ? `<button class="btn ghost mt" id="h-add">${icon('plus', 'sm')} Nova tarefa</button>` : ''}
          </div>
        </div>
        <div>${this.side()}</div>
      </div>`;

    this.shown = sel;
    $$('[data-day]', el).forEach(b => b.onclick = () => { this.sel = b.dataset.day; App.render(); });
    $$('[data-check]', el).forEach(b => b.onclick = e => {
      e.stopPropagation();
      const ev = d.events.find(x => x.id === b.dataset.check);
      Store.set(() => toggleDone(ev, sel));
      if (isDone(ev, sel)) Reminders.vibrate([30]);
      App.render();
    });
    $$('[data-open]', el).forEach(b => b.onclick = () => Views.calendario.edit(d.events.find(x => x.id === b.dataset.open), { date: sel }));
    Swipe.bind(el, (id, act) => this.swipeAction(id, act, sel));
    $$('#h-add', el).forEach(b => b.onclick = () => Views.calendario.edit(null, { date: sel }));
    const hn = $('#h-notif', el); if (hn) hn.onclick = () => Reminders.ensurePermission().then(() => App.render());
    const hi = $('#h-install', el); if (hi) hi.onclick = () => App.install();
    $$('[data-water]', el).forEach(b => b.onclick = e => { e.preventDefault(); Views.dieta.addWater(+b.dataset.water); App.render(); });
  },

  /* Swipe actions on a task row: right = concluir, left = amanhã / apagar */
  async swipeAction(id, act, sel) {
    const d = Store.data, ev = d.events.find(x => x.id === id);
    if (!ev) return App.render();
    if (act === 'done') {
      Store.set(() => toggleDone(ev, sel));
      if (isDone(ev, sel)) Reminders.vibrate([30]);
      return App.render();
    }
    if (act === 'later') {
      const was = ev.date;
      Store.set(() => { ev.date = addDays(sel, 1); Object.keys(d.fired).filter(k => k.startsWith(`ev:${ev.id}:`)).forEach(k => delete d.fired[k]); });
      App.render(); Reminders.check();
      return UI.toast('Movida para amanhã', { label: 'Desfazer', fn: () => { Store.set(() => { ev.date = was; }); App.render(); Reminders.check(); } });
    }
    if (act === 'del') {
      const repeats = ev.repeat && ev.repeat !== 'none';
      if (repeats && !await UI.confirm(`Excluir "${ev.title}" e todas as repetições?`)) return App.render();
      const i = d.events.indexOf(ev);
      Store.set(data => { data.events = data.events.filter(x => x.id !== id); });
      App.render();
      UI.toast(repeats ? 'Excluída' : 'Tarefa apagada', { label: 'Desfazer', fn: () => { Store.set(data => { data.events.splice(Math.min(i, data.events.length), 0, ev); }); App.render(); } });
    }
  },

  taskCard(e, iso) {
    const done = isDone(e, iso);
    const repeats = e.repeat && e.repeat !== 'none';
    return Swipe.row(this.taskInner(e, iso, done), {
      key: e.id,
      left: [{ id: 'done', label: done ? 'Desfazer' : 'Concluir', icon: done ? 'reset' : 'check', tone: 'ok' }],
      right: [...(repeats ? [] : [{ id: 'later', label: 'Amanhã', icon: 'clock', tone: 'warn' }]), { id: 'del', label: 'Apagar', icon: 'trash', tone: 'danger' }]
    });
  },

  taskInner(e, iso, done) {
    const dur = e.start && e.end ? toMin(e.end) - toMin(e.start) : 0;
    const durTxt = dur > 0 ? (dur >= 60 ? `${Math.floor(dur / 60)}h${dur % 60 ? pad(dur % 60) : ''}` : `${dur} min`) : '';
    return `<div class="task ${done ? 'done' : ''} ${e.kind === 'compromisso' ? 'event' : ''}">
      <button class="check ${e.kind === 'compromisso' ? 'round' : ''} ${done ? 'on' : ''}" data-check="${e.id}" aria-label="Concluir">${icon('check')}</button>
      <div class="body" data-open="${e.id}">
        <div class="txt">${e.tag ? `<b>${TAGS[e.tag]}:</b> ` : ''}${esc(e.title)}</div>
        <div class="meta">${e.start ? `<span>${e.start}${e.end ? '–' + e.end : ''}</span>` : ''}
          ${e.kind === 'compromisso' ? '<span>Compromisso</span>' : ''}
          ${e.repeat && e.repeat !== 'none' ? `<span class="flex">${icon('repeat', 'sm')}</span>` : ''}
          ${e.remind ? `<span class="flex bell">${icon('bell', 'sm')}${e.reminders.map(m => m === 0 ? 'na hora' : m >= 60 ? (m / 60).toString().replace('.', ',') + 'h' : m + 'min').join(', ')}</span>` : ''}
        </div>
      </div>
      <div class="side">${durTxt ? `<span class="pill">${durTxt}</span>` : ''}</div>
    </div>`;
  },

  side() {
    const d = Store.data, t = todayISO(), s = d.settings;
    const day = d.diet.days[t] || {};
    const water = day.water || 0;
    const focusMin = d.pomo.sessions.filter(x => x.date === t).reduce((a, x) => a + x.min, 0);
    const dueTopics = d.topics.filter(x => x.next <= t).length;
    const streak = Views.treinos.streak();
    const shop = d.shopping.filter(x => !x.done).length;
    const goals = d.goals.length ? Math.round(d.goals.reduce((a, g) => a + Views.metas.pct(g), 0) / d.goals.length * 100) : 0;
    const kcal = (day.meals || []).reduce((a, m) => a + (+m.kcal || 0), 0);
    const pct = Math.min(1, water / s.water.goal);
    const left = Math.max(0, Math.ceil((s.water.goal - water) / s.water.cup));
    const row = (href, ic, label, value, unit) =>
      `<a href="${href}">${icon(ic)}<span class="lb">${label}</span><span class="vl">${value}${unit ? `<small> ${unit}</small>` : ''}</span>${icon('right', 'chev')}</a>`;
    return `
      <a class="water-card" href="#/dieta">
        <div class="glass-sm"><i style="height:${pct * 100}%"></i></div>
        <div class="grow">
          <span class="k">Água hoje</span>
          <div class="figure">${fmtL(water, false)}<span class="unit"> / ${fmtL(s.water.goal)}</span></div>
          <span class="muted small">${left ? `Faltam ${left} × ${s.water.cup} ml` : 'Meta do dia concluída'}</span>
        </div>
        <button class="btn sm primary" data-water="${s.water.cup}" aria-label="Adicionar ${s.water.cup} ml de água">${icon('plus', 'sm')}${s.water.cup} ml</button>
      </a>
      <div class="glance">
        ${row('#/foco', 'timer', 'Foco hoje', fmtNum(focusMin), 'min')}
        ${row('#/estudos', 'study', 'Revisões pendentes', fmtNum(dueTopics), dueTopics === 1 ? 'tópico' : 'tópicos')}
        ${row('#/treinos', 'flame', 'Sequência de treinos', fmtNum(streak), streak === 1 ? 'dia' : 'dias')}
        ${row('#/dieta', 'coffee', 'Calorias', fmtNum(kcal), `/ ${fmtNum(s.diet.kcal)} kcal`)}
        ${row('#/compras', 'cart', 'Lista de compras', fmtNum(shop), shop === 1 ? 'item' : 'itens')}
        ${row('#/metas', 'target', 'Metas 2027', `${goals}%`, `de ${d.goals.length} ${d.goals.length === 1 ? 'meta' : 'metas'}`)}
      </div>`;
  }
};
