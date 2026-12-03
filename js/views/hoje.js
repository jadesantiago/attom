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

    const hour = new Date().getHours();
    const hello = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
    const name = d.settings.user ? `, ${esc(d.settings.user)}` : '';

    const notifBanner = Reminders.supported() && Reminders.permission() === 'default' && d.settings.notif
      ? `<div class="banner">${icon('bell')}<div class="grow"><b>Ative as notificações</b>Para receber lembretes com vibração.</div><button class="btn sm" id="h-notif">Ativar</button></div>` : '';
    const installBanner = App.installEvt && !App.isStandalone()
      ? `<div class="banner" style="background:var(--card);color:var(--ink)">${icon('download')}<div class="grow"><b>Instale o Attom</b>Atalho na área de trabalho ou tela inicial.</div><button class="btn sm primary" id="h-install">Instalar</button></div>` : '';

    const groups = [
      ['Manhã', 'sunrise', e => e.start && toMin(e.start) < 720],
      ['Tarde', 'sun', e => e.start && toMin(e.start) >= 720 && toMin(e.start) < 1080],
      ['Noite', 'moon', e => e.start && toMin(e.start) >= 1080],
      ['Sem horário', 'list', e => !e.start]
    ];

    el.innerHTML = `
      ${notifBanner}${installBanner}
      <div class="head">
        <div><h1>${sel === t ? 'hoje' : esc(relDay(sel).toLowerCase())}</h1><div class="sub">${hello}${name} · ${fmtDate(sel)}</div></div>
        <div class="actions">
          <span class="chip">${icon('check')}${done}/${evs.length}</span>
          <span class="chip">${icon('clock')}${hrs(doneMin)} de ${hrs(planned)} h</span>
        </div>
      </div>
      <div class="grid dash">
        <div>
          <div class="week">${week.map(w => {
            const n = eventsOn(w).length;
            return `<button class="${w === sel ? 'sel' : ''} ${w === t ? 'today' : ''}" data-day="${w}"><span>${DOW[parseISO(w).getDay()]}</span><b>${parseISO(w).getDate()}</b><span class="dots">${'<i></i>'.repeat(Math.min(n, 3))}</span></button>`;
          }).join('')}</div>
          ${evs.length ? groups.map(([label, ic, f]) => {
            const items = evs.filter(f);
            if (!items.length) return '';
            return `<div class="section-label">${icon(ic)}${label}</div><div class="list">${items.map(e => this.taskCard(e, sel)).join('')}</div>`;
          }).join('') : UI.empty(sel === t ? 'Dia livre' : 'Nada neste dia', 'Adicione tarefas e compromissos com blocos de tempo.', `<button class="btn primary" id="h-add">${icon('plus', 'sm')} Nova tarefa</button>`)}
          ${evs.length ? `<button class="btn ghost mt" id="h-add">${icon('plus', 'sm')} Nova tarefa</button>` : ''}
        </div>
        <div>${this.side()}</div>
      </div>`;

    $$('[data-day]', el).forEach(b => b.onclick = () => { this.sel = b.dataset.day; App.render(); });
    $$('[data-check]', el).forEach(b => b.onclick = e => {
      e.stopPropagation();
      const ev = d.events.find(x => x.id === b.dataset.check);
      Store.set(() => toggleDone(ev, sel));
      if (isDone(ev, sel)) Reminders.vibrate([30]);
      App.render();
    });
    $$('[data-open]', el).forEach(b => b.onclick = () => Views.calendario.edit(d.events.find(x => x.id === b.dataset.open), { date: sel }));
    $$('#h-add', el).forEach(b => b.onclick = () => Views.calendario.edit(null, { date: sel }));
    const hn = $('#h-notif', el); if (hn) hn.onclick = () => Reminders.ensurePermission().then(() => App.render());
    const hi = $('#h-install', el); if (hi) hi.onclick = () => App.install();
    const nh = $('#h-next-hl', el); if (nh) nh.onclick = () => { this.hlOffset = (this.hlOffset || 0) + 1; App.render(); };
    $$('[data-water]', el).forEach(b => b.onclick = e => { e.preventDefault(); Views.dieta.addWater(+b.dataset.water); App.render(); });
  },

  taskCard(e, iso) {
    const done = isDone(e, iso);
    const dur = e.start && e.end ? toMin(e.end) - toMin(e.start) : 0;
    const durTxt = dur > 0 ? (dur >= 60 ? `${Math.floor(dur / 60)}h${dur % 60 ? pad(dur % 60) : ''}` : `${dur} min`) : '';
    return `<div class="task ${done ? 'done' : ''} ${e.kind === 'compromisso' ? 'event' : ''}">
      <button class="check ${e.kind === 'compromisso' ? 'round' : ''} ${done ? 'on' : ''}" data-check="${e.id}" aria-label="Concluir">${icon('check')}</button>
      <div class="body" data-open="${e.id}">
        <div class="txt">${e.tag ? `<b>${TAGS[e.tag]}:</b> ` : ''}${esc(e.title)}</div>
        <div class="meta">${e.start ? `<span>${e.start}${e.end ? '–' + e.end : ''}</span>` : ''}
          ${e.kind === 'compromisso' ? '<span>Compromisso</span>' : ''}
          ${e.repeat && e.repeat !== 'none' ? `<span class="flex" style="gap:3px">${icon('repeat', 'sm')}</span>` : ''}
          ${e.remind ? `<span class="flex bell" style="gap:3px">${icon('bell', 'sm')}${e.reminders.map(m => m === 0 ? 'na hora' : m >= 60 ? (m / 60).toString().replace('.', ',') + 'h' : m + 'min').join(', ')}</span>` : ''}
        </div>
      </div>
      <div class="side">${durTxt ? `<span class="pill">${durTxt}</span>` : ''}</div>
    </div>`;
  },

  side() {
    const d = Store.data, t = todayISO(), s = d.settings;
    // highlight of the day (Readwise style daily review)
    const all = d.books.flatMap(b => b.highlights.map(h => ({ ...h, book: b })));
    let hl = '';
    if (all.length) {
      const seed = diffDays('2026-01-01', t) + (this.hlOffset || 0);
      const h = all[((seed % all.length) + all.length) % all.length];
      hl = `<div class="highlight-card mb">
        <div class="flex between" style="margin-bottom:12px"><span class="lbl">Destaque do dia</span><button class="icon-btn plain sm" id="h-next-hl" aria-label="Outro destaque">${icon('refresh', 'sm')}</button></div>
        <blockquote>${esc(h.text)}</blockquote>
        <div class="src">${icon('book', 'sm')}<a href="#/livros/${h.book.id}">${esc(h.book.title)}</a>${h.book.author ? ' · ' + esc(h.book.author) : ''}</div></div>`;
    }
    const day = d.diet.days[t] || {};
    const water = day.water || 0;
    const focusMin = d.pomo.sessions.filter(x => x.date === t).reduce((a, x) => a + x.min, 0);
    const dueTopics = d.topics.filter(x => x.next <= t).length;
    const streak = Views.treinos.streak();
    const shop = d.shopping.filter(x => !x.done).length;
    const goals = d.goals.length ? Math.round(d.goals.reduce((a, g) => a + Views.metas.pct(g), 0) / d.goals.length * 100) : 0;
    const kcal = (day.meals || []).reduce((a, m) => a + (+m.kcal || 0), 0);
    return `${hl}
      <div class="tiles">
        <a class="tile" href="#/dieta"><div class="top">Água <button class="icon-btn sm" data-water="${s.water.cup}" aria-label="Adicionar ${s.water.cup} ml de água" style="background:var(--surface);color:var(--ink);margin:-6px -4px -6px 0">${icon('plus', 'sm')}</button></div>
          <div class="big">${(water / 1000).toFixed(1).replace('.', ',')}<small> / ${(s.water.goal / 1000).toFixed(1).replace('.', ',')} L</small></div>
          <div class="progress"><i style="width:${Math.min(100, water / s.water.goal * 100)}%;background:#5D8CC2"></i></div></a>
        <a class="tile" href="#/foco"><div class="top">Foco hoje ${icon('timer', 'sm')}</div><div class="big">${focusMin}<small> min</small></div></a>
        <a class="tile" href="#/estudos"><div class="top">Revisões ${icon('study', 'sm')}</div><div class="big">${dueTopics}<small> ${dueTopics === 1 ? 'tópico' : 'tópicos'}</small></div></a>
        <a class="tile" href="#/treinos"><div class="top">Sequência ${icon('flame', 'sm')}</div><div class="big">${streak}<small> ${streak === 1 ? 'dia' : 'dias'}</small></div></a>
        <a class="tile" href="#/dieta"><div class="top">Calorias ${icon('coffee', 'sm')}</div><div class="big">${kcal}<small> / ${s.diet.kcal}</small></div></a>
        <a class="tile" href="#/compras"><div class="top">Compras ${icon('cart', 'sm')}</div><div class="big">${shop}<small> ${shop === 1 ? 'item' : 'itens'}</small></div></a>
        <a class="tile" href="#/metas" style="grid-column:1/-1"><div class="top">Metas 2027 ${icon('target', 'sm')}</div>
          <div class="flex between"><div class="big">${goals}%<small> concluído</small></div><span class="muted" style="font-size:13px">${d.goals.length} metas</span></div>
          <div class="progress"><i style="width:${goals}%"></i></div></a>
      </div>`;
  }
};
