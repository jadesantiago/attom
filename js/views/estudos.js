/* ============ Hub de Estudos: UEMG countdown, spaced reviews, question bank ============ */
const INTERVALS = [1, 3, 7, 15, 30, 60]; // days between reviews

Views.estudos = {
  title: 'Estudos',
  tab: 'revisoes', subj: '', practice: null,

  render(el) {
    const d = Store.data, s = d.settings.study, t = todayISO();
    const due = d.topics.filter(x => x.next <= t);
    const answeredToday = d.questions.reduce((a, q) => a + q.attempts.filter(x => x.date === t).length, 0);
    const days = s.examDate ? diffDays(t, s.examDate) : null;

    el.innerHTML = `
      ${UI.head('Estudos', esc(s.examName || 'Vestibular'), `<button class="btn" id="e-topic">${icon('plus', 'sm')} Tópico</button><button class="btn primary" id="e-q">${icon('plus', 'sm')} Questão</button>`)}
      <div class="grid two mb">
        <div class="countdown">
          <div><div class="l">${esc(s.examName || 'Prova')}</div>
            ${days !== null ? `<div class="n">${Math.max(0, days)}</div><div class="l">${days > 0 ? 'dias até a prova' : days === 0 ? 'É hoje. Boa prova!' : 'prova já passou'} · ${fmtDate(s.examDate, { short: true })}</div>`
              : `<div class="n" style="font-size:24px;margin-top:8px">Defina a data</div><div class="l">para ver a contagem regressiva</div>`}</div>
          <button class="btn sm" id="e-date" style="background:var(--on-ink);color:var(--ink)">${icon('calendar', 'sm')} Data</button>
        </div>
        <div class="card">
          <div class="flex between"><span class="lbl">Questões hoje</span><span class="muted" style="font-size:13px">meta ${s.dailyGoal}</span></div>
          <div class="flex between mt-s"><div class="stat"><span class="v">${answeredToday}<span class="muted" style="font-size:14px;font-weight:500"> / ${s.dailyGoal}</span></span></div>${UI.ring(answeredToday / (s.dailyGoal || 1), 52, 6)}</div>
          <div class="flex between mt-s"><span class="muted" style="font-size:13px">Revisões pendentes</span><b>${due.length}</b></div>
        </div>
      </div>
      <div class="seg mb" id="e-tabs">${[['revisoes', 'Revisões do dia'], ['questoes', 'Questões'], ['materias', 'Desempenho']].map(([k, l]) => `<button data-t="${k}" class="${this.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="e-body">${this.tab === 'revisoes' ? this.reviews() : this.tab === 'questoes' ? this.questions() : this.performance()}</div>`;

    $$('#e-tabs button', el).forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.practice = null; App.render(); });
    $('#e-topic', el).onclick = () => this.editTopic(null);
    $('#e-q', el).onclick = () => this.editQuestion(null);
    $('#e-date', el).onclick = () => {
      const sh = UI.sheet(`<div class="sheet-head"><h2>Data da prova</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
        <div class="field"><label>Nome</label><input class="input" name="examName" value="${esc(s.examName)}"></div>
        <div class="field"><label>Data</label><input class="input" type="date" name="examDate" value="${s.examDate}"></div>
        <div class="field"><label>Meta diária de questões</label><input class="input" type="number" min="1" name="dailyGoal" value="${s.dailyGoal}"></div>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
      $('[data-s]', sh.el).onclick = () => { Object.assign(s, UI.form(sh.el)); Store.save(); sh.close(); App.render(); };
    };
    this.bind(el);
  },

  reviews() {
    const d = Store.data, t = todayISO();
    const due = d.topics.filter(x => x.next <= t).sort((a, b) => a.next.localeCompare(b.next));
    const upcoming = d.topics.filter(x => x.next > t).sort((a, b) => a.next.localeCompare(b.next)).slice(0, 12);
    const row = (x, isDue) => `<div class="row ${isDue ? '' : 'white'}">
      <div class="grow"><div class="title">${esc(x.title)}</div>
        <div class="meta"><span>${esc(x.subject)}</span><span>· ${x.stage === 0 && !x.history.length ? '1ª revisão' : `${x.history.length + 1}ª revisão`}</span>${!isDue ? `<span>· ${relDay(x.next)}</span>` : x.next < t ? `<span style="color:var(--warn)">· atrasada</span>` : ''}</div></div>
      ${isDue ? `<button class="btn sm" data-hard="${x.id}" title="Revisar de novo amanhã">Difícil</button><button class="btn sm primary" data-ok="${x.id}">${icon('check', 'sm')} Revisei</button>`
        : `<button class="icon-btn plain sm" data-topic="${x.id}" aria-label="Editar">${icon('more', 'sm')}</button>`}</div>`;
    return `
      <p class="muted" style="font-size:13.5px;margin-top:0">Revisão espaçada: cada tópico volta em 1, 3, 7, 15, 30 e 60 dias. Marque “Difícil” para rever amanhã.</p>
      ${due.length ? `<div class="list">${due.map(x => row(x, true)).join('')}</div>` : UI.empty('Nenhuma revisão hoje', 'Adicione os tópicos que estudar e o Attom agenda as revisões.', `<button class="btn primary" id="e-topic2">${icon('plus', 'sm')} Estudei um tópico</button>`)}
      ${upcoming.length ? `<div class="h2">Próximas</div><div class="list">${upcoming.map(x => row(x, false)).join('')}</div>` : ''}`;
  },

  questions() {
    const d = Store.data;
    if (this.practice) return this.practiceView();
    const list = d.questions.filter(q => !this.subj || q.subject === this.subj);
    const subs = [...new Set(d.questions.map(q => q.subject))];
    return `
      <div class="chips scroll mb" id="e-subj"><button class="chip ${!this.subj ? 'on' : ''}" data-s="">Todas</button>${subs.map(s => `<button class="chip ${this.subj === s ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div class="flex wrap mb"><button class="btn primary" id="e-start" ${list.length ? '' : 'disabled'}>${icon('play', 'sm')} Praticar ${list.length} ${list.length === 1 ? 'questão' : 'questões'}</button>
        <button class="btn" id="e-wrong">${icon('refresh', 'sm')} Refazer erradas</button></div>
      ${list.length ? `<div class="list">${list.map(q => {
        const last = q.attempts[q.attempts.length - 1];
        return `<div class="row white click" data-qe="${q.id}"><div class="grow"><div class="title ellipsis">${esc(q.statement)}</div>
          <div class="meta"><span>${esc(q.subject)}</span>${q.source ? `<span>· ${esc(q.source)}</span>` : ''}<span>· ${q.attempts.length} tentativas</span></div></div>
          ${last ? `<span class="pill" style="color:${last.correct ? 'var(--ok)' : 'var(--warn)'}">${last.correct ? 'acertou' : 'errou'}</span>` : ''}</div>`;
      }).join('')}</div>` : UI.empty('Sem questões', 'Cadastre questões de provas anteriores da UEMG para praticar.')}`;
  },

  startPractice(onlyWrong) {
    const d = Store.data;
    let pool = d.questions.filter(q => !this.subj || q.subject === this.subj);
    if (onlyWrong) pool = pool.filter(q => q.attempts.length && !q.attempts[q.attempts.length - 1].correct);
    if (!pool.length) { UI.toast(onlyWrong ? 'Nenhuma questão errada' : 'Nenhuma questão'); return; }
    // unseen first, then shuffled
    pool = pool.sort(() => Math.random() - .5).sort((a, b) => a.attempts.length - b.attempts.length);
    this.practice = { ids: pool.map(q => q.id), i: 0, right: 0, answered: null };
    App.render();
  },

  practiceView() {
    const p = this.practice, d = Store.data;
    if (p.i >= p.ids.length) {
      return `<div class="q-card" style="text-align:center"><div class="year" style="font-size:54px">${p.right}/${p.ids.length}</div>
        <p class="muted">acertos nesta rodada</p><div class="flex" style="justify-content:center"><button class="btn" id="p-exit">Voltar</button><button class="btn primary" id="p-again">Praticar de novo</button></div></div>`;
    }
    const q = d.questions.find(x => x.id === p.ids[p.i]);
    const a = p.answered;
    return `<div class="flex between mb"><button class="btn ghost sm" id="p-exit">${icon('x', 'sm')} Sair</button><span class="muted" style="font-size:13.5px">${p.i + 1} de ${p.ids.length} · ${p.right} acertos</span></div>
      <div class="q-card">
        <div class="flex between mb"><span class="tag estudos">${esc(q.subject)}</span><span class="muted" style="font-size:12.5px">${esc(q.source || '')}</span></div>
        <div class="q-statement">${esc(q.statement)}</div>
        <div class="opts">${q.options.map((o, i) => o === '' ? '' : `<button class="opt ${a !== null ? (i === q.answer ? 'right' : i === a ? 'wrong' : '') : ''}" data-opt="${i}" ${a !== null ? 'disabled' : ''}><span class="letter">${'ABCDE'[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>
        ${a !== null ? `${q.explanation ? `<div class="card mt"><span class="lbl">Resolução</span><div class="mt-s" style="white-space:pre-wrap">${esc(q.explanation)}</div></div>` : ''}
          <button class="btn primary block mt" id="p-next">Próxima ${icon('right', 'sm')}</button>` : ''}
      </div>`;
  },

  performance() {
    const d = Store.data;
    const by = {};
    d.questions.forEach(q => q.attempts.forEach(a => { by[q.subject] = by[q.subject] || { t: 0, c: 0 }; by[q.subject].t++; if (a.correct) by[q.subject].c++; }));
    const tot = Object.values(by).reduce((a, x) => ({ t: a.t + x.t, c: a.c + x.c }), { t: 0, c: 0 });
    const topicsBy = {};
    d.topics.forEach(x => topicsBy[x.subject] = (topicsBy[x.subject] || 0) + 1);
    return `
      <div class="stats card mb">
        <div class="stat"><span class="k">Respondidas</span><span class="v">${tot.t}</span></div>
        <div class="stat"><span class="k">Acertos</span><span class="v">${tot.t ? Math.round(tot.c / tot.t * 100) : 0}%</span></div>
        <div class="stat"><span class="k">Tópicos</span><span class="v">${d.topics.length}</span></div>
      </div>
      <div class="grid two">
        <div class="card white"><h3 class="mb">Acerto por matéria</h3>
          ${Object.keys(by).length ? `<div class="bar-chart">${Object.entries(by).sort((a, b) => a[1].c / a[1].t - b[1].c / b[1].t).map(([s, x]) => {
            const p = Math.round(x.c / x.t * 100);
            return `<div class="br"><span class="ellipsis">${esc(s)}</span><div class="progress"><i style="width:${p}%;background:${p >= 70 ? 'var(--ok)' : p >= 50 ? 'var(--accent)' : 'var(--warn)'}"></i></div><span class="v">${p}%</span></div>`;
          }).join('')}</div>` : '<p class="muted">Responda questões para ver seu desempenho.</p>'}</div>
        <div class="card white"><h3 class="mb">Matérias</h3>
          <div class="list">${d.subjects.map(s => `<div class="flex between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${esc(s)}</span><span class="muted" style="font-size:13px">${topicsBy[s] || 0} tópicos · ${d.questions.filter(q => q.subject === s).length} questões</span></div>`).join('')}</div>
          <button class="btn sm mt" id="e-subjects">${icon('edit', 'sm')} Editar matérias</button></div>
      </div>`;
  },

  bind(el) {
    const d = Store.data, t = todayISO();
    const t2 = $('#e-topic2', el); if (t2) t2.onclick = () => this.editTopic(null);
    $$('[data-ok]', el).forEach(b => b.onclick = () => {
      const x = d.topics.find(y => y.id === b.dataset.ok);
      x.history.push({ date: t, ok: true });
      x.stage = Math.min(x.stage + 1, INTERVALS.length - 1);
      x.next = addDays(t, INTERVALS[x.stage]);
      Store.save(); Reminders.vibrate([30]); UI.toast(`Próxima revisão: ${relDay(x.next).toLowerCase()}`); App.render();
    });
    $$('[data-hard]', el).forEach(b => b.onclick = () => {
      const x = d.topics.find(y => y.id === b.dataset.hard);
      x.history.push({ date: t, ok: false }); x.stage = 0; x.next = addDays(t, 1);
      Store.save(); UI.toast('Volta amanhã'); App.render();
    });
    $$('[data-topic]', el).forEach(b => b.onclick = () => this.editTopic(d.topics.find(y => y.id === b.dataset.topic)));
    $$('#e-subj .chip', el).forEach(c => c.onclick = () => { this.subj = c.dataset.s; App.render(); });
    const st = $('#e-start', el); if (st) st.onclick = () => this.startPractice(false);
    const sw = $('#e-wrong', el); if (sw) sw.onclick = () => this.startPractice(true);
    $$('[data-qe]', el).forEach(r => r.onclick = () => this.editQuestion(d.questions.find(q => q.id === r.dataset.qe)));
    const ex = $('#p-exit', el); if (ex) ex.onclick = () => { this.practice = null; App.render(); };
    const ag = $('#p-again', el); if (ag) ag.onclick = () => this.startPractice(false);
    $$('[data-opt]', el).forEach(o => o.onclick = () => {
      const p = this.practice, q = d.questions.find(x => x.id === p.ids[p.i]);
      p.answered = +o.dataset.opt;
      const ok = p.answered === q.answer; if (ok) p.right++;
      q.attempts.push({ date: t, correct: ok });
      Store.save(); Reminders.vibrate(ok ? [40] : [80, 60, 80]); App.render();
    });
    const nx = $('#p-next', el); if (nx) nx.onclick = () => { this.practice.i++; this.practice.answered = null; App.render(); };
    const es = $('#e-subjects', el);
    if (es) es.onclick = () => {
      const sh = UI.sheet(`<div class="sheet-head"><h2>Matérias</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
        <div class="field"><label>Uma por linha</label><textarea class="textarea" style="min-height:240px">${esc(d.subjects.join('\n'))}</textarea></div>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
      $('[data-s]', sh.el).onclick = () => { d.subjects = $('textarea', sh.el).value.split('\n').map(x => x.trim()).filter(Boolean); Store.save(); sh.close(); App.render(); };
    };
  },

  subjectSelect(val) {
    const subs = Store.data.subjects;
    return `<select class="select" name="subject">${subs.map(s => `<option ${s === val ? 'selected' : ''}>${esc(s)}</option>`).join('')}${val && !subs.includes(val) ? `<option selected>${esc(val)}</option>` : ''}</select>`;
  },

  editTopic(x) {
    const isNew = !x, t = todayISO();
    x = x || { id: uid(), subject: Store.data.subjects[0], title: '', created: t, stage: 0, next: addDays(t, 1), history: [] };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Estudei um tópico' : 'Tópico'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Matéria</label>${this.subjectSelect(x.subject)}</div>
      <div class="field"><label>Tópico</label><input class="input" name="title" value="${esc(x.title)}" placeholder="Ex.: Revolução Industrial"></div>
      <div class="field"><label>Próxima revisão</label><input class="input" type="date" name="next" value="${x.next}"></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    $('[data-s]', sh.el).onclick = () => {
      const f = UI.form(sh.el); if (!f.title) return;
      Object.assign(x, f);
      Store.set(d => { if (isNew) d.topics.push(x); }); sh.close(); App.render();
      if (isNew) UI.toast(`1ª revisão ${relDay(x.next).toLowerCase()}`);
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = async () => { if (await UI.confirm('Excluir este tópico?')) { Store.set(d => d.topics = d.topics.filter(y => y.id !== x.id)); sh.close(); App.render(); } };
  },

  editQuestion(q) {
    const isNew = !q;
    q = q || { id: uid(), subject: Store.data.subjects[0], source: '', statement: '', options: ['', '', '', '', ''], answer: 0, explanation: '', attempts: [] };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Nova questão' : 'Editar questão'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="fields-2"><div class="field"><label>Matéria</label>${this.subjectSelect(q.subject)}</div>
        <div class="field"><label>Fonte</label><input class="input" name="source" value="${esc(q.source)}" placeholder="UEMG 2024"></div></div>
      <div class="field"><label>Enunciado</label><textarea class="textarea" name="statement">${esc(q.statement)}</textarea></div>
      <div class="lbl" style="margin-bottom:6px">Alternativas · marque a correta</div>
      ${q.options.map((o, i) => `<div class="input-row" style="margin-bottom:8px;align-items:center">
        <label class="flex" style="gap:6px;width:44px;cursor:pointer"><input type="radio" name="ans" value="${i}" ${q.answer === i ? 'checked' : ''} style="accent-color:var(--ink)"><b>${'ABCDE'[i]}</b></label>
        <input class="input" data-o="${i}" value="${esc(o)}"></div>`).join('')}
      <div class="field mt-s"><label>Resolução (opcional)</label><textarea class="textarea" name="explanation" style="min-height:70px">${esc(q.explanation)}</textarea></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`, { cls: 'wide' });
    $('[data-s]', sh.el).onclick = () => {
      const st = $('[name=statement]', sh.el).value.trim(); if (!st) return;
      const opts = $$('[data-o]', sh.el).map(i => i.value.trim());
      if (opts.filter(Boolean).length < 2) { UI.toast('Preencha pelo menos 2 alternativas'); return; }
      const ans = +($('[name=ans]:checked', sh.el) || { value: 0 }).value;
      if (!opts[ans]) { UI.toast('A alternativa correta está vazia'); return; }
      Object.assign(q, { subject: $('[name=subject]', sh.el).value, source: $('[name=source]', sh.el).value.trim(), statement: st, options: opts, answer: ans, explanation: $('[name=explanation]', sh.el).value.trim() });
      Store.set(d => { if (isNew) d.questions.push(q); }); sh.close();
      if (App.route === 'estudos') { this.tab = 'questoes'; App.render(); } else UI.toast('Questão salva');
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = async () => { if (await UI.confirm('Excluir esta questão?')) { Store.set(d => d.questions = d.questions.filter(y => y.id !== q.id)); sh.close(); App.render(); } };
  }
};
