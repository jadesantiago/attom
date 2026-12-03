/* ============ Treinos: workouts, exercises with GIF, rest timer, day tracker ============ */
Views.treinos = {
  title: 'Treinos',
  month: null,

  streak() {
    const days = new Set(Store.data.workoutLog.map(l => l.date));
    let d = todayISO(), n = 0;
    if (!days.has(d)) d = addDays(d, -1);
    while (days.has(d)) { n++; d = addDays(d, -1); }
    return n;
  },

  render(el, params) {
    if (params[0]) return this.detail(el, params[0]);
    const d = Store.data, t = todayISO(), s = d.settings.workout;
    if (!this.month) this.month = t.slice(0, 7);
    const [y, m] = this.month.split('-').map(Number);
    const days = new Set(d.workoutLog.map(l => l.date));
    const monday = addDays(t, -((parseISO(t).getDay() + 6) % 7));
    const weekCount = [...Array(7)].filter((_, i) => days.has(addDays(monday, i))).length;
    const monthCount = [...days].filter(x => x.startsWith(this.month)).length;
    const yearCount = [...days].filter(x => x.startsWith(String(new Date().getFullYear()))).length;

    const first = new Date(y, m - 1, 1), lead = (first.getDay() + 6) % 7, nDays = new Date(y, m, 0).getDate();
    el.innerHTML = `
      ${UI.head('Treinos', `${yearCount} dias de treino em ${new Date().getFullYear()}`, `<button class="btn primary" id="w-add">${icon('plus', 'sm')} Treino</button>`)}
      <div class="grid two" style="align-items:start">
        <div>
          <div class="stats card">
            <div class="stat"><span class="k">Sequência</span><span class="v">${this.streak()} ${icon('flame', 'sm')}</span></div>
            <div class="stat"><span class="k">Semana</span><span class="v">${weekCount}<span class="unit">/${s.weekGoal}</span></span></div>
            <div class="stat"><span class="k">No mês</span><span class="v">${monthCount}</span></div>
          </div>
          <div class="card white mt">
            <div class="month-head"><button class="icon-btn plain sm" id="w-prev">${icon('left', 'sm')}</button><h2 class="sm">${MONTHS[m - 1]} ${y}</h2><button class="icon-btn plain sm" id="w-next">${icon('right', 'sm')}</button></div>
            <div class="heat">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<span class="hd">${x}</span>`).join('')}
              ${'<i class="blank"></i>'.repeat(lead)}
              ${[...Array(nDays)].map((_, i) => { const iso = `${this.month}-${pad(i + 1)}`; return `<i class="${days.has(iso) ? 'on' : ''} ${iso === t ? 'today' : ''}" data-day="${iso}" role="button" title="Marcar/desmarcar">${i + 1}</i>`; }).join('')}
            </div>
            <p class="muted small" style="margin:12px 0 0">Toque em um dia para marcar que você treinou. Segure (ou clique com o botão direito) para editar ou excluir.</p>
          </div>
        </div>
        <div>
          <div class="h2" style="margin-top:0">Meus treinos</div>
          ${d.workouts.length ? `<div class="list">${d.workouts.map(w => {
            const sets = w.exercises.reduce((a, e) => a + (+e.sets || 0), 0);
            const last = d.workoutLog.filter(l => l.workoutId === w.id).pop();
            return `<div class="ex-row" data-w="${w.id}">
              <div class="thumb">${w.exercises.find(e => e.gif) ? this.img(w.exercises.find(e => e.gif).gif) : icon('dumbbell', 'lg')}</div>
              <div class="grow" style="flex:1;min-width:0"><div class="nm" style="font-weight:500">${esc(w.name)}</div>
                <div class="muted" style="font-size:13px">${w.exercises.length} exercícios · ${sets} séries${last ? ` · último ${relDay(last.date).toLowerCase()}` : ''}</div></div>
              <button class="icon-btn plain sm" data-ctx-more aria-label="Mais ações">${icon('more', 'sm')}</button>
              <button class="icon-btn" data-play="${w.id}" aria-label="Começar">${icon('play', 'sm')}</button></div>`;
          }).join('')}</div>` : UI.empty('Nenhum treino', 'Crie seus treinos com exercícios, séries e descanso.')}
        </div>
      </div>`;

    $('#w-add', el).onclick = () => this.editWorkout(null);
    $('#w-prev', el).onclick = () => { this.month = toISO(new Date(y, m - 2, 1)).slice(0, 7); App.render(); };
    $('#w-next', el).onclick = () => { this.month = toISO(new Date(y, m, 1)).slice(0, 7); App.render(); };
    $$('[data-day]', el).forEach(c => c.onclick = () => {
      const iso = c.dataset.day;
      if (iso > t) return;
      Store.set(dd => {
        if (dd.workoutLog.some(l => l.date === iso)) dd.workoutLog = dd.workoutLog.filter(l => l.date !== iso);
        else dd.workoutLog.push({ date: iso, workoutId: null, name: 'Treino', dur: 0 });
      });
      App.render();
    });
    $$('[data-w]', el).forEach(r => r.onclick = e => { if (!e.target.closest('[data-play]')) App.go('treinos/' + r.dataset.w); });
    $$('[data-play]', el).forEach(b => b.onclick = () => this.play(d.workouts.find(w => w.id === b.dataset.play)));
    $$('[data-w]', el).forEach(r => Ctx.bind(r, () => this.workoutMenu(d.workouts.find(w => w.id === r.dataset.w)), 'Ações do treino'));
    $$('.heat [data-day]', el).forEach(c => Ctx.bind(c, () => this.dayMenu(c.dataset.day), 'Ações do dia'));
  },

  /* ---------- Context menus ---------- */
  workoutMenu(w) {
    if (!w) return null;
    return [
      { heading: w.name },
      { label: 'Começar', icon: 'play', onSelect: () => this.play(w) },
      { label: 'Abrir exercícios', icon: 'list', onSelect: () => App.go('treinos/' + w.id) },
      { label: 'Renomear', icon: 'edit', onSelect: () => this.editWorkout(w) },
      { label: 'Duplicar', icon: 'copy', onSelect: () => {
        const c = { ...w, id: uid(), name: w.name + ' (cópia)', exercises: w.exercises.map(e => ({ ...e, id: uid() })) };
        Store.set(d => d.workouts.splice(d.workouts.indexOf(w) + 1, 0, c)); App.render(); UI.toast('Treino duplicado');
      } },
      { sep: true },
      { label: 'Excluir treino', icon: 'trash', danger: true, onSelect: () => this.removeWorkout(w) }
    ];
  },
  async removeWorkout(w) {
    if (!await UI.confirm(`Excluir "${w.name}" e seus ${w.exercises.length} exercícios?`, 'Excluir')) return;
    Store.set(d => d.workouts = d.workouts.filter(x => x.id !== w.id));
    if (App.route === 'treinos' && App.params[0]) App.go('treinos'); else App.render();
    UI.toast('Treino excluído');
  },
  exerciseMenu(w, e) {
    if (!e) return null;
    const i = w.exercises.indexOf(e), move = to => { w.exercises.splice(i, 1); w.exercises.splice(to, 0, e); Store.save(); App.render(); };
    return [
      { heading: e.name },
      { label: 'Editar', icon: 'edit', onSelect: () => this.editExercise(w, e) },
      ...(i > 0 ? [{ label: 'Mover para cima', icon: 'arrowup', onSelect: () => move(i - 1) }] : []),
      ...(i < w.exercises.length - 1 ? [{ label: 'Mover para baixo', icon: 'arrowdown', onSelect: () => move(i + 1) }] : []),
      { label: 'Duplicar', icon: 'copy', onSelect: () => { w.exercises.splice(i + 1, 0, { ...e, id: uid() }); Store.save(); App.render(); UI.toast('Exercício duplicado'); } },
      { sep: true },
      { label: 'Excluir exercício', icon: 'trash', danger: true, onSelect: async () => {
        if (!await UI.confirm(`Remover "${e.name}" deste treino?`, 'Remover')) return;
        w.exercises = w.exercises.filter(x => x.id !== e.id); Store.save(); App.render(); UI.toast('Exercício removido');
      } }
    ];
  },
  dayMenu(iso) {
    if (iso > todayISO()) return null;
    const logs = Store.data.workoutLog.filter(l => l.date === iso);
    const head = { heading: fmtDate(iso) };
    if (!logs.length) return [head,
      { label: 'Marcar como treinado', icon: 'check', onSelect: () => { Store.set(d => d.workoutLog.push({ date: iso, workoutId: null, name: 'Treino', dur: 0 })); App.render(); } },
      { label: 'Registrar com detalhes', icon: 'edit', onSelect: () => this.editDay(iso) }];
    return [head,
      { label: 'Editar dia', icon: 'edit', onSelect: () => this.editDay(iso) },
      { sep: true },
      { label: 'Excluir dia', icon: 'trash', danger: true, onSelect: async () => {
        if (!await UI.confirm(`Remover o treino de ${fmtDate(iso)}?`, 'Remover')) return;
        Store.set(d => d.workoutLog = d.workoutLog.filter(l => l.date !== iso)); App.render(); UI.toast('Dia removido');
      } }];
  },
  /* Edit a logged day: which workout and how long */
  editDay(iso) {
    const d = Store.data, log = d.workoutLog.find(l => l.date === iso);
    const cur = log ? (log.workoutId || '') : '';
    const sh = UI.sheet(`<div class="sheet-head"><h2>${esc(fmtDate(iso))}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Treino feito</label><div class="chips" data-chips="wk">
        <button type="button" class="chip ${!cur ? 'on' : ''}" data-val="">Treino livre</button>
        ${d.workouts.map(w => `<button type="button" class="chip ${cur === w.id ? 'on' : ''}" data-val="${w.id}">${esc(w.name)}</button>`).join('')}</div></div>
      <div class="field"><label>Duração (min)</label><input class="input" type="number" min="0" name="dur" value="${log && log.dur ? log.dur : ''}" placeholder="45"></div>
      <div class="sheet-foot">${log ? `<button class="btn danger" data-del aria-label="Excluir dia">${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    UI.bindChips(sh.el, 'wk');
    $('[data-s]', sh.el).onclick = () => {
      const wid = UI.chipVal(sh.el, 'wk') || null, w = d.workouts.find(x => x.id === wid);
      const entry = { date: iso, workoutId: wid, name: w ? w.name : 'Treino', dur: +$('[name=dur]', sh.el).value || 0 };
      Store.set(dd => { const i = dd.workoutLog.indexOf(log); i >= 0 ? dd.workoutLog[i] = entry : dd.workoutLog.push(entry); });
      sh.close(); App.render();
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = async () => {
      if (!await UI.confirm(`Remover o treino de ${fmtDate(iso)}?`, 'Remover')) return;
      Store.set(dd => dd.workoutLog = dd.workoutLog.filter(l => l.date !== iso)); sh.close(); App.render();
    };
  },

  img(ref) { return ref ? (ref.startsWith('idb:') ? `<img data-media="${ref}" alt="">` : `<img src="${esc(ref)}" alt="" loading="lazy">`) : ''; },

  detail(el, id) {
    const d = Store.data, w = d.workouts.find(x => x.id === id);
    if (!w) { el.innerHTML = UI.empty('Treino não encontrado', ''); return; }
    const sets = w.exercises.reduce((a, e) => a + (+e.sets || 0), 0);
    const est = Math.round(w.exercises.reduce((a, e) => a + (+e.sets || 0) * (45 + (+e.rest || 0)), 0) / 60);
    const logs = d.workoutLog.filter(l => l.workoutId === w.id).length;
    el.innerHTML = `
      <button class="btn ghost sm mb" onclick="App.go('treinos')">${icon('left', 'sm')} Treinos</button>
      ${UI.head(esc(w.name), '', `<button class="btn" id="wd-more" aria-label="Mais ações">${icon('more', 'sm')}</button><button class="btn" id="wd-edit">${icon('edit', 'sm')} Renomear</button><button class="btn primary" id="wd-play">${icon('play', 'sm')} Começar</button>`)}
      <div class="stats mb" style="padding:0 2px">
        <div class="stat"><span class="k">Séries</span><span class="v">${sets}</span></div>
        <div class="stat"><span class="k">Tempo estimado</span><span class="v">${est} min</span></div>
        <div class="stat"><span class="k">Feito</span><span class="v">${logs}×</span></div>
      </div>
      <div class="h2">Exercícios<button class="btn sm" id="wd-addex">${icon('plus', 'sm')} Exercício</button></div>
      ${w.exercises.length ? `<div class="list">${w.exercises.map((e, i) => `<div class="ex-row" data-ex="${e.id}">
        <div class="thumb">${e.gif ? this.img(e.gif) : icon('image')}</div>
        <div style="flex:1;min-width:0"><div class="nm">${esc(e.name)}</div>
          <div class="muted" style="font-size:13px">${e.sets} × ${esc(e.reps)}${e.weight ? ` · ${esc(e.weight)}` : ''} · descanso ${e.rest}s</div></div>
        <button class="icon-btn plain sm" data-ctx-more aria-label="Mais ações">${icon('more', 'sm')}</button></div>`).join('')}</div>` : UI.empty('Sem exercícios', 'Adicione exercícios com GIF, séries, repetições e descanso.')}`;

    $('#wd-play', el).onclick = () => this.play(w);
    $('#wd-edit', el).onclick = () => this.editWorkout(w);
    $('#wd-more', el).onclick = ev => { const r = ev.currentTarget.getBoundingClientRect(); Ctx.open(r.right - 4, r.bottom + 4, this.workoutMenu(w), 'Ações do treino'); };
    $('#wd-addex', el).onclick = () => this.editExercise(w, null);
    $$('[data-ex]', el).forEach(r => {
      r.onclick = () => this.editExercise(w, w.exercises.find(x => x.id === r.dataset.ex));
      Ctx.bind(r, () => this.exerciseMenu(w, w.exercises.find(x => x.id === r.dataset.ex)), 'Ações do exercício');
    });
  },

  editWorkout(w) {
    const isNew = !w;
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Novo treino' : 'Treino'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Nome</label><input class="input" name="name" value="${esc(w ? w.name : '')}" placeholder="Treino B · Costas e bíceps"></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    $('[data-s]', sh.el).onclick = () => {
      const name = $('[name=name]', sh.el).value.trim(); if (!name) return;
      if (isNew) { w = { id: uid(), name, exercises: [] }; Store.data.workouts.push(w); } else w.name = name;
      Store.save(); sh.close(); App.go('treinos/' + w.id); App.render();
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = () => { sh.close(); this.removeWorkout(w); };
  },

  editExercise(w, e) {
    const isNew = !e;
    e = e ? { ...e } : { id: uid(), name: '', gif: '', sets: 3, reps: '12', weight: '', rest: 60, notes: '' };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Novo exercício' : 'Exercício'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Nome</label><input class="input" name="name" value="${esc(e.name)}" placeholder="Supino reto"></div>
      <div class="field"><label>GIF do movimento</label>
        <div class="gif" id="ex-prev" style="max-width:180px;margin:0 0 8px">${e.gif ? this.img(e.gif) : icon('image', 'lg')}</div>
        <div class="input-row"><input class="input" name="gifurl" value="${e.gif && !e.gif.startsWith('idb:') ? esc(e.gif) : ''}" placeholder="Cole o link de um GIF"><button class="btn" type="button" id="ex-up" title="Enviar do aparelho">${icon('upload', 'sm')}</button></div></div>
      <div class="fields-3">
        <div class="field"><label>Séries</label><input class="input" type="number" min="1" name="sets" value="${e.sets}"></div>
        <div class="field"><label>Repetições</label><input class="input" name="reps" value="${esc(e.reps)}" placeholder="10-12"></div>
        <div class="field"><label>Carga</label><input class="input" name="weight" value="${esc(e.weight)}" placeholder="20 kg"></div>
      </div>
      <div class="field"><label>Descanso entre séries</label><div class="chips" data-chips="rest">${[30, 45, 60, 90, 120, 180].map(v => `<button type="button" class="chip ${+e.rest === v ? 'on' : ''}" data-val="${v}">${v < 60 ? v + 's' : (v / 60).toString().replace('.', ',') + ' min'}</button>`).join('')}</div>
        <input class="input mt-s" type="number" min="0" name="rest" value="${e.rest}" placeholder="segundos"></div>
      <div class="field"><label>Observações</label><input class="input" name="notes" value="${esc(e.notes || '')}" placeholder="Pegada, equipamento, cadência…"></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    const el = sh.el;
    let uploaded = e.gif && e.gif.startsWith('idb:') ? e.gif : '';
    Media.hydrate(el);
    UI.bindChips(el, 'rest');
    $$('[data-chips=rest] .chip', el).forEach(c => c.addEventListener('click', () => $('[name=rest]', el).value = c.dataset.val));
    $('[name=gifurl]', el).oninput = ev => { const v = ev.target.value.trim(); uploaded = ''; $('#ex-prev', el).innerHTML = v ? `<img src="${esc(v)}" alt="">` : icon('image', 'lg'); };
    $('#ex-up', el).onclick = async () => {
      const f = await UI.pickFile('image/*,.gif'); if (!f) return;
      uploaded = await Media.put(f); $('[name=gifurl]', el).value = '';
      $('#ex-prev', el).innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
    };
    $('[data-s]', el).onclick = () => {
      const f = UI.form(el); if (!f.name) return;
      Object.assign(e, { name: f.name, gif: f.gifurl || uploaded, sets: f.sets || 1, reps: f.reps, weight: f.weight, rest: f.rest === '' ? 60 : f.rest, notes: f.notes });
      const i = w.exercises.findIndex(x => x.id === e.id); i >= 0 ? w.exercises[i] = e : w.exercises.push(e);
      Store.save(); sh.close(); App.render();
    };
    const del = $('[data-del]', el);
    if (del) del.onclick = async () => { if (await UI.confirm(`Remover "${e.name}"?`)) { w.exercises = w.exercises.filter(x => x.id !== e.id); Store.save(); sh.close(); App.render(); } };
  },

  /* ---------- Workout player ---------- */
  play(w) {
    if (!w.exercises.length) { UI.toast('Adicione exercícios primeiro'); App.go('treinos/' + w.id); return; }
    const state = { i: 0, set: 0, started: Date.now() };
    let restTimer = null;
    const sh = UI.sheet('', { cls: 'full', sticky: true, noFocus: true });
    const el = sh.el;
    try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => state.lock = l).catch(() => {}); } catch (e) {}

    const finish = () => {
      clearInterval(restTimer);
      const dur = Math.round((Date.now() - state.started) / 60000);
      Store.set(d => {
        d.workoutLog = d.workoutLog.filter(l => !(l.date === todayISO() && !l.workoutId));
        d.workoutLog.push({ date: todayISO(), workoutId: w.id, name: w.name, dur });
      });
      state.lock && state.lock.release && state.lock.release();
      sh.close(); Reminders.vibrate([100, 60, 100, 60, 300]);
      UI.toast(`Treino concluído em ${dur} min. Sequência: ${this.streak()} ${this.streak() === 1 ? 'dia' : 'dias'}`);
      App.render();
    };
    const quit = async () => {
      if (state.i === 0 && state.set === 0) { clearInterval(restTimer); state.lock && state.lock.release && state.lock.release(); sh.close(); return; }
      const s2 = UI.sheet(`<div class="sheet-head"><h2>Sair do treino?</h2></div>
        <div class="sheet-foot" style="flex-direction:column"><button class="btn primary" data-a="save">Salvar como feito</button><button class="btn" data-a="discard">Sair sem salvar</button><button class="btn ghost" data-close>Continuar treinando</button></div>`);
      $$('[data-a]', s2.el).forEach(b => b.onclick = () => {
        s2.close();
        if (b.dataset.a === 'save') finish();
        else { clearInterval(restTimer); state.lock && state.lock.release && state.lock.release(); sh.close(); }
      });
    };

    const rest = (secs, next) => {
      const ov = document.createElement('div'); ov.className = 'rest';
      let end = Date.now() + secs * 1000;
      ov.innerHTML = `<div style="opacity:.7">Descanso</div><div class="n" id="r-n"></div><div style="opacity:.7">${esc(next)}</div>
        <div class="flex"><button class="btn ghost" data-d="-15">−15s</button><button class="btn ghost" data-d="15">+15s</button></div>
        <button class="btn lg" id="r-skip">Pular descanso</button>`;
      document.body.appendChild(ov);
      const stop = () => { clearInterval(restTimer); ov.remove(); };
      const paint = () => {
        const left = Math.max(0, Math.round((end - Date.now()) / 1000));
        $('#r-n', ov).textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
        if (left <= 3 && left > 0) Reminders.vibrate([60]);
        if (left <= 0) {
          stop();
          if (document.visibilityState !== 'visible') Reminders.notify('Descanso acabou', next, { tag: 'rest', url: './index.html#/treinos' });
          else Reminders.vibrate([250, 100, 250]);
        }
      };
      paint(); clearInterval(restTimer); restTimer = setInterval(paint, 250);
      $$('[data-d]', ov).forEach(b => b.onclick = () => { end += +b.dataset.d * 1000; paint(); });
      $('#r-skip', ov).onclick = stop;
    };

    const draw = () => {
      const e = w.exercises[state.i], n = w.exercises.length;
      el.innerHTML = `<div class="player">
        <div class="player-top">
          <button class="icon-btn" data-x aria-label="Fechar">${icon('x')}</button>
          <div class="player-prog">${state.i + 1} / ${n}<div class="progress"><i style="width:${(state.i + 1) / n * 100}%"></i></div></div>
          <button class="icon-btn" data-list aria-label="Lista">${icon('list')}</button>
        </div>
        <h2>${esc(e.name)}</h2>
        <div class="gif">${e.gif ? this.img(e.gif) : `<div style="text-align:center">${icon('dumbbell', 'lg')}<div style="font-size:13px;margin-top:6px">Sem GIF</div></div>`}</div>
        <div class="set-dots">${[...Array(+e.sets || 1)].map((_, k) => `<i class="${k < state.set ? 'on' : ''}"></i>`).join('')}</div>
        <div class="lbl">Informações</div>
        <div class="info-rows">
          <div class="ir"><span>Série</span><b>${Math.min(state.set + 1, e.sets)} de ${e.sets}</b></div>
          <div class="ir"><span>Repetições</span><b>${esc(e.reps || '—')}</b></div>
          ${e.weight ? `<div class="ir"><span>Carga</span><b>${esc(e.weight)}</b></div>` : ''}
          <div class="ir"><span>Descanso</span><b>${e.rest < 60 ? e.rest + ' s' : (e.rest / 60).toString().replace('.', ',') + ' min'}</b></div>
          ${e.notes ? `<div class="ir"><span>Obs.</span><b>${esc(e.notes)}</b></div>` : ''}
        </div>
        <div class="player-foot">
          <button class="icon-btn" data-prev aria-label="Anterior" style="width:54px;height:54px" ${state.i === 0 ? 'disabled' : ''}>${icon('left')}</button>
          <button class="btn primary" data-done>Concluir série</button>
          <button class="icon-btn" data-next aria-label="Próximo exercício" style="width:54px;height:54px">${icon('skip')}</button>
        </div></div>`;
      Media.hydrate(el);
      $('[data-x]', el).onclick = quit;
      $('[data-prev]', el).onclick = () => { if (state.i > 0) { state.i--; state.set = 0; draw(); } };
      $('[data-next]', el).onclick = () => { if (state.i < n - 1) { state.i++; state.set = 0; draw(); } else finish(); };
      $('[data-list]', el).onclick = () => {
        const s2 = UI.sheet(`<div class="sheet-head"><h2>Exercícios</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
          <div class="list">${w.exercises.map((x, k) => `<button class="row click ${k === state.i ? 'on' : ''}" data-k="${k}" style="text-align:left"><span class="grow">${k + 1}. ${esc(x.name)}</span><span class="num" style="font-size:13px;opacity:.7">${x.sets}×${esc(x.reps)}</span></button>`).join('')}</div>`);
        $$('[data-k]', s2.el).forEach(b => b.onclick = () => { state.i = +b.dataset.k; state.set = 0; s2.close(); draw(); });
      };
      $('[data-done]', el).onclick = () => {
        Reminders.vibrate([40]);
        state.set++;
        if (state.set >= e.sets) {
          if (state.i >= n - 1) { finish(); return; }
          state.i++; state.set = 0; draw();
          if (+e.rest > 0) rest(+e.rest, `Próximo: ${w.exercises[state.i].name}`);
        } else {
          draw();
          if (+e.rest > 0) rest(+e.rest, `Série ${state.set + 1} de ${e.sets}`);
        }
      };
    };
    draw();
  }
};
