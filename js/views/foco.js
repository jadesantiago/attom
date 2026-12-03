/* ============ Foco: Pomodoro ============ */
var Foco = {
  ui: null,
  st() {
    const p = Store.data.pomo;
    if (!p.timer) p.timer = { mode: 'focus', running: false, endAt: 0, remaining: Store.data.settings.pomodoro.focus * 60, count: 0, label: '' };
    return p.timer;
  },
  dur(mode) { const s = Store.data.settings.pomodoro; return (mode === 'focus' ? s.focus : mode === 'short' ? s.short : s.long) * 60; },
  left() { const t = this.st(); return t.running ? Math.max(0, Math.round((t.endAt - Date.now()) / 1000)) : t.remaining; },
  start() { const t = this.st(); t.running = true; t.endAt = Date.now() + t.remaining * 1000; Store.save(); },
  pause() { const t = this.st(); t.remaining = this.left(); t.running = false; Store.save(); },
  setMode(m) { const t = this.st(); t.mode = m; t.running = false; t.remaining = this.dur(m); Store.save(); },
  reset() { this.setMode(this.st().mode); },

  /* Called every few seconds globally (see Reminders.check) and every second on the Foco page */
  tick() {
    const t = this.st();
    if (!t.running || Date.now() < t.endAt) return false;
    const s = Store.data.settings.pomodoro, wasFocus = t.mode === 'focus';
    if (wasFocus) {
      Store.data.pomo.sessions.push({ date: todayISO(), min: s.focus, label: t.label || '', at: Date.now() });
      t.count++;
      t.mode = t.count % s.every === 0 ? 'long' : 'short';
    } else t.mode = 'focus';
    t.remaining = this.dur(t.mode);
    t.running = !!s.autoNext;
    if (t.running) t.endAt = Date.now() + t.remaining * 1000;
    Store.save();
    if (s.notify) {
      Reminders.notify(wasFocus ? 'Foco concluído' : 'Pausa encerrada',
        wasFocus ? `Hora de uma pausa de ${t.mode === 'long' ? s.long : s.short} min` : 'Bora para mais um ciclo de foco', { tag: 'pomo', url: './index.html#/foco', sticky: true });
    } else Reminders.vibrate();
    if (App.route === 'foco') App.render();
    return true;
  }
};

Views.foco = {
  title: 'Foco',
  loop: null,

  render(el) {
    const d = Store.data, s = d.settings.pomodoro, t = Foco.st(), today = todayISO();
    const ses = d.pomo.sessions.filter(x => x.date === today);
    const min = ses.reduce((a, x) => a + x.min, 0);
    const week = [...Array(7)].map((_, i) => addDays(today, i - 6));
    const wk = week.map(w => d.pomo.sessions.filter(x => x.date === w).reduce((a, x) => a + x.min, 0));
    const maxW = Math.max(60, ...wk);
    const labels = [...new Set([...eventsOn(today).filter(e => !isDone(e, today)).map(e => e.title), ...d.subjects])];
    const modeName = { focus: 'Foco', short: 'Pausa curta', long: 'Pausa longa' };
    const left0 = Foco.left(), off0 = 282.74 * (1 - left0 / Foco.dur(t.mode));

    el.innerHTML = `
      ${UI.head('Foco', 'Pomodoro', `<button class="icon-btn" id="f-set" aria-label="Configurar">${icon('settings')}</button>`)}
      <div class="grid two" style="align-items:start">
        <div class="card white focus-wrap">
          <div class="seg" id="f-mode">${Object.entries(modeName).map(([k, l]) => `<button data-m="${k}" class="${t.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div class="ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="45"/><circle class="fg" id="f-arc" cx="50" cy="50" r="45" stroke-dasharray="282.74" stroke-dashoffset="${off0}" style="${t.mode !== 'focus' ? 'stroke:var(--ok)' : ''}"/></svg>
            <div class="center"><div class="time" id="f-time">${pad(Math.floor(left0 / 60))}:${pad(left0 % 60)}</div><div class="mode">${modeName[t.mode]}${t.label && t.mode === 'focus' ? ' · ' + esc(t.label) : ''}</div></div></div>
          <div class="pomo-dots">${[...Array(s.every)].map((_, i) => `<i class="${i < t.count % s.every ? 'on' : ''}"></i>`).join('')}</div>
          <div class="focus-ctrl">
            <button class="icon-btn xl" id="f-reset" aria-label="Reiniciar">${icon('reset')}</button>
            <button class="btn primary lg" id="f-play">${t.running ? icon('pause') + ' Pausar' : icon('play') + ' Começar'}</button>
            <button class="icon-btn xl" id="f-skip" aria-label="Pular">${icon('skip')}</button>
          </div>
          <div class="field" style="width:100%;max-width:340px;margin:0"><label>Focando em</label>
            <input class="input" id="f-label" list="f-labels" value="${esc(t.label)}" placeholder="Matéria ou tarefa (opcional)">
            <datalist id="f-labels">${labels.map(l => `<option value="${esc(l)}">`).join('')}</datalist></div>
        </div>
        <div>
          <div class="stats card">
            <div class="stat"><span class="k">Hoje</span><span class="v">${min} min</span></div>
            <div class="stat"><span class="k">Ciclos</span><span class="v">${ses.length}</span></div>
            <div class="stat"><span class="k">Semana</span><span class="v">${Math.round(wk.reduce((a, b) => a + b, 0) / 6) / 10} h</span></div>
          </div>
          <div class="card white mt"><h3 class="mb">Últimos 7 dias</h3>
            <div class="wbars">${wk.map((v, i) => `<div><i style="height:${Math.max(4, v / maxW * 70)}px;${v ? 'background:var(--ink)' : ''}"></i>${DOW1[parseISO(week[i]).getDay()]}</div>`).join('')}</div></div>
          ${ses.length ? `<div class="h2">Sessões de hoje</div><div class="list">${ses.slice().reverse().map(x => `<div class="row"><span class="grow">${esc(x.label || 'Foco')}</span><span class="muted" style="font-size:13px">${new Date(x.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${x.min} min</span></div>`).join('')}</div>` : ''}
        </div>
      </div>`;

    const paint = () => {
      const left = Foco.left(), total = Foco.dur(Foco.st().mode);
      const tx = $('#f-time', el); if (!tx) return;
      tx.textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
      $('#f-arc', el).setAttribute('stroke-dashoffset', 282.74 * (1 - left / total));
      if (Foco.st().running) document.title = `${tx.textContent} · ${modeName[Foco.st().mode]}`;
    };
    paint();
    clearInterval(this.loop);
    this.loop = setInterval(() => {
      if (App.route !== 'foco') { clearInterval(this.loop); return; }
      if (!Foco.tick()) paint();
    }, 1000);

    $$('#f-mode button', el).forEach(b => b.onclick = () => { Foco.setMode(b.dataset.m); App.render(); });
    $('#f-play', el).onclick = () => {
      if (Foco.st().running) Foco.pause();
      else { Foco.start(); if (s.notify) Reminders.ensurePermission(); }
      App.render();
    };
    $('#f-reset', el).onclick = () => { Foco.reset(); App.render(); };
    $('#f-skip', el).onclick = () => { const st = Foco.st(); st.running = true; st.endAt = Date.now() - 1; const n = s.notify; s.notify = false; Foco.tick(); s.notify = n; Store.save(); App.render(); };
    $('#f-label', el).onchange = e => { Foco.st().label = e.target.value.trim(); Store.save(); };
    $('#f-set', el).onclick = () => {
      const sh = UI.sheet(`<div class="sheet-head"><h2>Pomodoro</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
        <div class="fields-3"><div class="field"><label>Foco (min)</label><input class="input" type="number" min="1" name="focus" value="${s.focus}"></div>
        <div class="field"><label>Pausa curta</label><input class="input" type="number" min="1" name="short" value="${s.short}"></div>
        <div class="field"><label>Pausa longa</label><input class="input" type="number" min="1" name="long" value="${s.long}"></div></div>
        <div class="field"><label>Pausa longa a cada</label><input class="input" type="number" min="2" name="every" value="${s.every}"></div>
        <div class="setting"><div><div class="t">Notificar ao terminar</div><div class="d">Notificação com vibração</div></div>${UI.switchHTML('notify', s.notify)}</div>
        <div class="setting"><div><div class="t">Iniciar próximo ciclo sozinho</div></div>${UI.switchHTML('autoNext', s.autoNext)}</div>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
      $('[data-s]', sh.el).onclick = () => {
        Object.assign(s, UI.form(sh.el));
        if (!Foco.st().running) Foco.reset();
        Store.save(); sh.close(); App.render();
      };
    };
  }
};
