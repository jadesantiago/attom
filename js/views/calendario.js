/* ============ Calendário: month + day time blocks, tags, reminders ============ */
Views.calendario = {
  title: 'Calendário',
  sel: null, month: null, mode: 'mes', filter: [],

  render(el) {
    const t = todayISO();
    if (!this.sel) this.sel = t;
    if (!this.month) this.month = this.sel.slice(0, 7);
    const [y, m] = this.month.split('-').map(Number);

    el.innerHTML = `
      ${UI.head('Calendário', 'Tarefas, compromissos e blocos de tempo',
        `<div class="seg" id="c-mode"><button data-m="mes" class="${this.mode === 'mes' ? 'on' : ''}">Mês</button><button data-m="dia" class="${this.mode === 'dia' ? 'on' : ''}">Blocos do dia</button></div>
         <button class="btn primary" id="c-add">${icon('plus', 'sm')} Novo</button>`)}
      <div class="chips scroll mb" id="c-filter">${Object.entries(TAGS).map(([k, v]) =>
        `<button class="chip ${this.filter.includes(k) ? 'on' : ''}" data-tag="${k}"><span class="dot ${k}"></span>${v}</button>`).join('')}</div>
      <div class="grid two" style="align-items:start">
        <div class="month">
          <div class="month-head">
            <button class="icon-btn plain" id="c-prev" aria-label="Mês anterior">${icon('left')}</button>
            <h2>${MONTHS[m - 1]} ${y}</h2>
            <button class="icon-btn plain" id="c-next" aria-label="Próximo mês">${icon('right')}</button>
          </div>
          ${this.monthGrid(y, m)}
          <div class="flex mt-s" style="justify-content:center"><button class="btn sm ghost" id="c-today">Hoje</button></div>
        </div>
        <div class="day-pane ${this.shown && this.shown !== this.sel ? 'swap' : ''}">
          <div class="h2" style="margin-top:4px">${fmtDate(this.sel)}<button class="btn sm" id="c-add2">${icon('plus', 'sm')} Adicionar</button></div>
          ${this.mode === 'mes' ? this.dayList() : this.dayBlocks()}
        </div>
      </div>`;

    this.shown = this.sel;
    $$('#c-mode button', el).forEach(b => b.onclick = () => { this.mode = b.dataset.m; App.render(); });
    $$('#c-filter .chip', el).forEach(b => b.onclick = () => {
      const k = b.dataset.tag, i = this.filter.indexOf(k);
      i >= 0 ? this.filter.splice(i, 1) : this.filter.push(k); App.render();
    });
    $('#c-prev', el).onclick = () => { this.month = toISO(new Date(y, m - 2, 1)).slice(0, 7); App.render(); };
    $('#c-next', el).onclick = () => { this.month = toISO(new Date(y, m, 1)).slice(0, 7); App.render(); };
    $('#c-today', el).onclick = () => { this.sel = t; this.month = t.slice(0, 7); App.render(); };
    $('#c-add', el).onclick = $('#c-add2', el).onclick = () => this.edit(null, { date: this.sel });
    $$('[data-d]', el).forEach(b => b.onclick = () => { this.sel = b.dataset.d; this.month = this.sel.slice(0, 7); App.render(); });
    $$('[data-ev]', el).forEach(b => b.onclick = () => this.edit(Store.data.events.find(e => e.id === b.dataset.ev), { date: this.sel }));
    $$('[data-check]', el).forEach(b => b.onclick = e => {
      e.stopPropagation();
      const ev = Store.data.events.find(x => x.id === b.dataset.check);
      Store.set(() => toggleDone(ev, this.sel)); App.render();
    });
    const nowLine = $('.dayblocks .now', el);
    if (nowLine && this.sel === t) setTimeout(() => nowLine.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
  },

  visible(iso) { return eventsOn(iso).filter(e => !this.filter.length || this.filter.includes(e.tag)); },

  monthGrid(y, m) {
    const first = new Date(y, m - 1, 1), start = addDays(toISO(first), -((first.getDay() + 6) % 7));
    const t = todayISO();
    let html = `<div class="mgrid" id="mg-${y}-${m}" data-glide data-glide-on="sel">` + ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<div class="dow">${x}</div>`).join('');
    for (let i = 0; i < 42; i++) {
      const iso = addDays(start, i), dt = parseISO(iso);
      if (i === 35 && dt.getMonth() !== m - 1) break;
      const tags = [...new Set(this.visible(iso).map(e => e.tag))].slice(0, 3);
      html += `<button data-d="${iso}" class="${dt.getMonth() !== m - 1 ? 'out' : ''} ${iso === t ? 'today' : ''} ${iso === this.sel ? 'sel' : ''}">
        ${dt.getDate()}<span class="ds">${tags.map(k => `<i style="background:var(--tag-${k})"></i>`).join('')}</span></button>`;
    }
    return html + '</div>';
  },

  dayList() {
    const evs = this.visible(this.sel);
    if (!evs.length) return UI.empty('Nada marcado', 'Toque em Adicionar para criar um bloco de tempo.');
    return `<div class="timeline">${evs.map(e => {
      const done = isDone(e, this.sel);
      return `<div class="tl-item">
        <div class="tl-time">${e.start || '—'}${e.end ? `<br><span style="opacity:.7">${e.end}</span>` : ''}</div>
        <div class="tl-rail"><span class="dot ${e.tag || ''}" style="${e.tag ? '' : 'background:var(--faint)'}"></span></div>
        <div class="row white click ${done ? 'done' : ''}" data-ev="${e.id}" style="margin-bottom:8px">
          <button class="check ${e.kind === 'compromisso' ? 'round' : ''} ${done ? 'on' : ''}" data-check="${e.id}" aria-label="Concluir">${icon('check')}</button>
          <div class="grow"><div class="title">${esc(e.title)}</div>
            <div class="meta">${e.tag ? `<span class="tag ${e.tag}">${TAGS[e.tag]}</span>` : ''}${e.kind === 'compromisso' ? '<span>Compromisso</span>' : '<span>Tarefa</span>'}
            ${e.remind ? icon('bell', 'sm') : ''}${e.repeat && e.repeat !== 'none' ? icon('repeat', 'sm') : ''}</div></div>
        </div></div>`;
    }).join('')}</div>`;
  },

  dayBlocks() {
    const evs = this.visible(this.sel).filter(e => e.start);
    const loose = this.visible(this.sel).filter(e => !e.start);
    const from = Math.min(6, ...evs.map(e => Math.floor(toMin(e.start) / 60)));
    const to = 24, H = 56; // px per hour
    let html = `<div class="dayblocks" style="height:${(to - from) * H}px">`;
    for (let h = from; h < to; h++) html += `<div class="hr" style="top:${(h - from) * H}px"><span>${pad(h)}:00</span></div>`;
    // lay out overlapping blocks in columns
    const cols = [];
    evs.forEach(e => {
      const s = toMin(e.start), en = e.end ? Math.max(toMin(e.end), s + 20) : s + 30;
      let c = 0; while (cols[c] && cols[c] > s) c++;
      cols[c] = en; e._c = c; e._s = s; e._e = en;
    });
    const ncol = Math.max(1, cols.length);
    evs.forEach(e => {
      const top = (e._s / 60 - from) * H, h = Math.max(24, (e._e - e._s) / 60 * H - 3);
      const k = e.tag || 'rotina';
      html += `<div class="blk" data-ev="${e.id}" style="top:${top}px;height:${h}px;left:calc(6px + ${e._c} * (100% - 10px) / ${ncol});right:auto;width:calc((100% - 10px) / ${ncol} - 4px);background:var(--tag-${k}-bg);border-color:var(--tag-${k});${isDone(e, this.sel) ? 'opacity:.5;text-decoration:line-through' : ''}">
        <b>${esc(e.title)}</b><span class="muted">${e.start}${e.end ? '–' + e.end : ''}</span></div>`;
    });
    if (this.sel === todayISO()) {
      const n = new Date(), nm = n.getHours() * 60 + n.getMinutes();
      if (nm / 60 >= from) html += `<div class="now" style="top:${(nm / 60 - from) * H}px"></div>`;
    }
    html += '</div>';
    if (loose.length) html = `<div class="list mb">${loose.map(e => `<div class="row click" data-ev="${e.id}"><span class="dot ${e.tag || ''}"></span><div class="grow title">${esc(e.title)}</div><span class="muted" style="font-size:12px">sem horário</span></div>`).join('')}</div>` + html;
    return html;
  },

  /* Task / appointment editor */
  edit(ev, defs = {}) {
    const d = Store.data, s = d.settings, isNew = !ev;
    const now = new Date(), nextH = Math.min(23, now.getHours() + 1);
    ev = ev ? { ...ev } : {
      id: uid(), kind: defs.kind || 'tarefa', title: '', date: defs.date || todayISO(),
      start: `${pad(nextH)}:00`, end: `${pad(Math.min(23, nextH + 1))}:00`, tag: defs.tag || 'rotina',
      done: false, remind: s.defaultRemind, reminders: s.defaultReminders.slice(), repeat: 'none', notes: ''
    };
    const sh = UI.sheet(`
      <div class="sheet-head"><h2>${isNew ? 'Novo' : 'Editar'}</h2><button class="icon-btn plain" data-close aria-label="Fechar">${icon('x')}</button></div>
      <div class="seg mb" data-kind><button type="button" data-k="tarefa" class="${ev.kind === 'tarefa' ? 'on' : ''}">Tarefa</button><button type="button" data-k="compromisso" class="${ev.kind === 'compromisso' ? 'on' : ''}">Compromisso</button></div>
      <div class="field"><input class="input title-in" name="title" placeholder="O que vai fazer?" value="${esc(ev.title)}"></div>
      <div class="field"><label>Etiqueta</label>${UI.tagChips(ev.tag)}</div>
      <div class="field"><label>Data</label><input class="input" type="date" name="date" value="${ev.date}" required></div>
      <div class="fields-2">
        <div class="field"><label>Início</label><input class="input" type="time" name="start" value="${ev.start || ''}"></div>
        <div class="field"><label>Fim (bloco de tempo)</label><input class="input" type="time" name="end" value="${ev.end || ''}"></div>
      </div>
      <div class="field"><label>Repetir</label><select class="select" name="repeat">
        ${[['none', 'Não repete'], ['daily', 'Todo dia'], ['weekdays', 'Dias úteis (seg–sex)'], ['weekly', 'Toda semana'], ['monthly', 'Todo mês']].map(([v, l]) => `<option value="${v}" ${ev.repeat === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select></div>
      ${UI.reminderBox(ev.remind, ev.reminders, true)}
      <div class="field"><label>Notas</label><textarea class="textarea" name="notes" placeholder="Detalhes, links…" style="min-height:70px">${esc(ev.notes || '')}</textarea></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-save>Salvar</button></div>`);
    const el = sh.el;
    UI.bindChips(el, 'tag'); UI.bindReminderBox(el);
    $$('[data-kind] button', el).forEach(b => b.onclick = () => { $$('[data-kind] button', el).forEach(x => x.classList.toggle('on', x === b)); });
    $('[data-save]', el).onclick = () => {
      const f = UI.form(el);
      if (!f.title) { $('[name=title]', el).focus(); return; }
      if (f.start && f.end && toMin(f.end) <= toMin(f.start)) { UI.toast('O fim precisa ser depois do início'); return; }
      const r = UI.readReminderBox(el);
      if (r.remind && !f.start) { UI.toast('Defina um horário de início para lembrar'); return; }
      Object.assign(ev, {
        kind: $('[data-kind] .on', el).dataset.k, title: f.title, date: f.date || todayISO(),
        start: f.start, end: f.end, tag: UI.chipVal(el, 'tag'), repeat: f.repeat, notes: f.notes,
        remind: r.remind, reminders: r.reminders
      });
      // re-arm reminders that were already fired if time changed
      Object.keys(d.fired).filter(k => k.startsWith(`ev:${ev.id}:`)).forEach(k => delete d.fired[k]);
      Store.set(data => {
        const i = data.events.findIndex(x => x.id === ev.id);
        i >= 0 ? data.events[i] = ev : data.events.push(ev);
      });
      if (ev.remind && s.notif) Reminders.ensurePermission();
      sh.close(); App.render(); Reminders.check();
      UI.toast(isNew ? 'Adicionado' : 'Salvo');
    };
    const del = $('[data-del]', el);
    if (del) del.onclick = async () => {
      if (!await UI.confirm(`Excluir "${ev.title}"${ev.repeat !== 'none' ? ' e todas as repetições' : ''}?`)) return;
      Store.set(data => data.events = data.events.filter(x => x.id !== ev.id));
      sh.close(); App.render();
    };
  }
};
