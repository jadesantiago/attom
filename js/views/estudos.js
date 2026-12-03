/* ============ Hub UEMG: matérias → conteúdos (revisão espaçada, tópicos, exercícios) e caderno de erros ============ */
const INTERVALS = [1, 3, 7, 15, 30, 60]; // days between reviews
const ERR_KINDS = { conteudo: 'Não sabia o conteúdo', atencao: 'Falta de atenção', interpretacao: 'Interpretação', calculo: 'Cálculo' };

Views.estudos = {
  title: 'Hub UEMG',
  tab: 'materias', errSubj: '', errDone: false,

  render(el, params) {
    const d = Store.data;
    d.topics.forEach(x => { x.items = x.items || []; x.notes = x.notes || ''; });
    if (params[0] === 'm' && params[1]) return this.subjectPage(el, params[1]);
    if (params[0] === 'c' && params[1]) return this.topicPage(el, params[1]);

    const s = d.settings.study, t = todayISO();
    const due = d.topics.filter(x => x.next <= t);
    const open = d.mistakes.filter(m => !m.solved);
    const days = s.examDate ? diffDays(t, s.examDate) : null;
    const acc = this.accuracy(d.exercises.filter(e => e.date >= addDays(t, -6)));

    el.innerHTML = `
      ${UI.head('Hub UEMG', esc(s.examName || 'Vestibular'), `<button class="btn" id="e-err">${icon('alert', 'sm')} Registrar erro</button><button class="btn primary" id="e-add">${icon('plus', 'sm')} Adicionar conteúdo</button>`)}
      <div class="grid two mb">
        <div class="countdown">
          <div><div class="l">${esc(s.examName || 'Prova')}</div>
            ${days !== null ? `<div class="n">${Math.max(0, days)}</div><div class="l">${days > 0 ? 'dias até a prova' : days === 0 ? 'a prova é hoje' : 'prova já passou'} · ${fmtDate(s.examDate, { short: true })}</div>`
              : `<div class="n sm">Defina a data</div><div class="l">para ver a contagem regressiva</div>`}</div>
          <button class="btn sm" id="e-date" style="background:var(--on-ink);color:var(--ink)">${icon('calendar', 'sm')} Data</button>
        </div>
        <div class="stats card">
          <div class="stat"><span class="k">Revisões hoje</span><span class="v">${due.length}</span></div>
          <div class="stat"><span class="k">Erros abertos</span><span class="v">${open.length}</span></div>
          <div class="stat"><span class="k">Acerto em 7 dias</span><span class="v">${acc.total ? acc.pct + '%' : '–'}</span></div>
        </div>
      </div>
      <div class="seg mb" id="e-tabs">${[['materias', 'Matérias'], ['revisoes', 'Revisões'], ['erros', 'Caderno de erros']].map(([k, l]) => `<button data-t="${k}" class="${this.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="e-body">${this.tab === 'revisoes' ? this.reviews() : this.tab === 'erros' ? this.mistakes() : this.subjects()}</div>`;

    $$('#e-tabs button', el).forEach(b => b.onclick = () => { this.tab = b.dataset.t; App.render(); });
    $('#e-add', el).onclick = () => this.editTopic(null);
    $('#e-err', el).onclick = () => this.editMistake(null, { subject: this.tab === 'erros' ? this.errSubj : '' });
    $('#e-date', el).onclick = () => {
      const sh = UI.sheet(`<div class="sheet-head"><h2>Data da prova</h2><button class="icon-btn plain" data-close aria-label="Fechar">${icon('x')}</button></div>
        <div class="field"><label>Nome</label><input class="input" name="examName" value="${esc(s.examName)}"></div>
        <div class="field"><label>Data</label><input class="input" type="date" name="examDate" value="${s.examDate}"></div>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
      $('[data-s]', sh.el).onclick = () => { Object.assign(s, UI.form(sh.el)); Store.save(); sh.close(); App.render(); };
    };
    this.bind(el);
  },

  accuracy(list) {
    const total = list.reduce((a, e) => a + (+e.total || 0), 0), right = list.reduce((a, e) => a + (+e.right || 0), 0);
    return { total, right, pct: total ? Math.round(right / total * 100) : 0 };
  },

  /* ---------- Matérias ---------- */
  subjects() {
    const d = Store.data, t = todayISO();
    return `<div class="subj-grid">${d.subjects.map(sub => {
      const tp = d.topics.filter(x => x.subject === sub);
      const dueN = tp.filter(x => x.next <= t).length;
      const errN = d.mistakes.filter(m => m.subject === sub && !m.solved).length;
      const acc = this.accuracy(d.exercises.filter(e => e.subject === sub));
      return `<a class="subj" href="#/estudos/m/${esc(encodeURIComponent(sub))}" data-subj="${esc(sub)}">
        <span class="sn">${esc(sub)}</span>
        <span class="sc">${tp.length ? `${tp.length} ${tp.length === 1 ? 'conteúdo' : 'conteúdos'}` : 'Nenhum conteúdo'}${acc.total ? ` · ${acc.pct}% de acerto` : ''}</span>
        <span class="sf">${dueN ? `<span class="due">${dueN} para revisar</span>` : ''}${errN ? `<span>${errN} ${errN === 1 ? 'erro' : 'erros'}</span>` : ''}</span>
      </a>`;
    }).join('')}
      <button class="subj add" id="e-newsubj">${icon('plus', 'sm')} Matéria</button></div>`;
  },

  subjectMenu(sub) {
    const d = Store.data;
    return [
      { label: 'Abrir', icon: 'right', onSelect: () => App.go('estudos/m/' + encodeURIComponent(sub)) },
      { label: 'Adicionar conteúdo', icon: 'plus', onSelect: () => this.editTopic(null, sub) },
      { label: 'Renomear', icon: 'edit', onSelect: () => this.editSubject(sub) },
      { sep: true },
      { label: 'Excluir matéria', icon: 'trash', danger: true, onSelect: async () => {
        const n = d.topics.filter(x => x.subject === sub).length;
        if (!await UI.confirm(n ? `Excluir ${sub} e ${n} ${n === 1 ? 'conteúdo' : 'conteúdos'}? Os erros registrados continuam no caderno.` : `Excluir ${sub}?`)) return;
        const ids = new Set(d.topics.filter(x => x.subject === sub).map(x => x.id));
        Store.set(dd => {
          dd.subjects = dd.subjects.filter(x => x !== sub);
          dd.topics = dd.topics.filter(x => !ids.has(x.id));
          dd.exercises = dd.exercises.filter(e => !ids.has(e.topic));
          dd.mistakes.forEach(m => { if (ids.has(m.topic)) m.topic = ''; });
        });
        if (App.params[0] === 'm') App.go('estudos'); else App.render();
      } }
    ];
  },

  editSubject(old) {
    const d = Store.data;
    const sh = UI.sheet(`<div class="sheet-head"><h2>${old ? 'Renomear matéria' : 'Nova matéria'}</h2><button class="icon-btn plain" data-close aria-label="Fechar">${icon('x')}</button></div>
      <div class="field"><label>Nome</label><input class="input" name="name" value="${esc(old || '')}" placeholder="Ex.: Filosofia"></div>
      <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
    const save = () => {
      const name = $('[name=name]', sh.el).value.trim(); if (!name) return;
      if (name !== old && d.subjects.includes(name)) { UI.toast('Essa matéria já existe'); return; }
      Store.set(dd => {
        if (!old) { dd.subjects.push(name); return; }
        dd.subjects = dd.subjects.map(x => x === old ? name : x);
        [dd.topics, dd.exercises, dd.mistakes].forEach(list => list.forEach(x => { if (x.subject === old) x.subject = name; }));
      });
      sh.close();
      if (old && App.params[0] === 'm') App.go('estudos/m/' + encodeURIComponent(name)); else App.render();
    };
    $('[data-s]', sh.el).onclick = save;
    $('[name=name]', sh.el).onkeydown = e => { if (e.key === 'Enter') save(); };
  },

  subjectPage(el, sub) {
    const d = Store.data, t = todayISO();
    if (!d.subjects.includes(sub) && !d.topics.some(x => x.subject === sub)) { el.innerHTML = UI.empty('Matéria não encontrada', ''); return; }
    const tp = d.topics.filter(x => x.subject === sub)
      .sort((a, b) => (a.next <= t) === (b.next <= t) ? a.title.localeCompare(b.title, 'pt') : a.next <= t ? -1 : 1);
    const errs = d.mistakes.filter(m => m.subject === sub && !m.solved);
    const acc = this.accuracy(d.exercises.filter(e => e.subject === sub));
    el.innerHTML = `
      <button class="btn ghost sm mb" onclick="App.go('estudos')">${icon('left', 'sm')} Hub UEMG</button>
      ${UI.head(esc(sub), `${tp.length} ${tp.length === 1 ? 'conteúdo' : 'conteúdos'}${acc.total ? ` · ${acc.pct}% de acerto em ${fmtNum(acc.total)} exercícios` : ''}`,
        `<button class="icon-btn" id="s-more" aria-label="Mais ações">${icon('more')}</button><button class="btn primary" id="s-add">${icon('plus', 'sm')} Adicionar conteúdo</button>`)}
      ${tp.length ? `<div class="list">${tp.map(x => this.topicRow(x)).join('')}</div>`
        : UI.empty('Nenhum conteúdo ainda', 'Adicione o que estudou. O Attom agenda as revisões e guarda tópicos, exercícios e erros de cada conteúdo.', `<button class="btn primary" id="s-add2">${icon('plus', 'sm')} Adicionar conteúdo</button>`)}
      <div class="h2">Erros abertos<button class="btn sm ghost" id="s-err">${icon('plus', 'sm')} Registrar erro</button></div>
      ${errs.length ? `<div class="list">${errs.slice(0, 4).map(m => this.errCard(m)).join('')}</div>
        ${errs.length > 4 ? `<button class="btn ghost mt-s" id="s-allerr">Ver os ${errs.length} erros</button>` : ''}`
        : '<div class="card muted small">Nenhum erro aberto nesta matéria.</div>'}`;
    $('#s-add', el).onclick = () => this.editTopic(null, sub);
    const a2 = $('#s-add2', el); if (a2) a2.onclick = () => this.editTopic(null, sub);
    $('#s-err', el).onclick = () => this.editMistake(null, { subject: sub });
    const ae = $('#s-allerr', el); if (ae) ae.onclick = () => { this.tab = 'erros'; this.errSubj = sub; this.errDone = false; App.go('estudos'); };
    $('#s-more', el).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); Ctx.open(r.right - 4, r.bottom + 4, this.subjectMenu(sub).slice(2), sub); };
    this.bind(el);
  },

  /* ---------- Conteúdos ---------- */
  reviewTxt(x) {
    const t = todayISO();
    if (x.next < t) return '<span class="warn-txt">revisão atrasada</span>';
    if (x.next === t) return '<span class="due-txt">revisar hoje</span>';
    return `<span>revisão ${relDay(x.next).toLowerCase()}</span>`;
  },

  topicRow(x) {
    const d = Store.data;
    const items = x.items || [], done = items.filter(i => i.done).length;
    const acc = this.accuracy(d.exercises.filter(e => e.topic === x.id));
    const errN = d.mistakes.filter(m => m.topic === x.id && !m.solved).length;
    return `<div class="row white click" data-tp="${x.id}" role="button" tabindex="0">
      <div class="grow"><div class="title">${esc(x.title)}</div>
        <div class="meta">${this.reviewTxt(x)}${items.length ? `<span>· ${done}/${items.length} tópicos</span>` : ''}${acc.total ? `<span>· ${acc.pct}% em ${fmtNum(acc.total)} exercícios</span>` : ''}${errN ? `<span>· ${errN} ${errN === 1 ? 'erro' : 'erros'}</span>` : ''}</div></div>
      <button class="icon-btn plain sm" data-ctx-more aria-label="Mais ações">${icon('more', 'sm')}</button>
    </div>`;
  },

  topicMenu(x) {
    return [
      { label: 'Abrir', icon: 'right', onSelect: () => App.go('estudos/c/' + x.id) },
      { label: 'Editar', icon: 'edit', onSelect: () => this.editTopic(x) },
      { label: 'Registrar exercícios', icon: 'check', onSelect: () => this.editExercise(null, x) },
      { label: 'Registrar erro', icon: 'alert', onSelect: () => this.editMistake(null, { subject: x.subject, topic: x.id }) },
      { sep: true },
      { label: 'Excluir conteúdo', icon: 'trash', danger: true, onSelect: () => this.removeTopic(x) }
    ];
  },

  async removeTopic(x) {
    if (!await UI.confirm(`Excluir "${x.title}" com seus tópicos e exercícios?`)) return;
    Store.set(d => {
      d.topics = d.topics.filter(y => y.id !== x.id);
      d.exercises = d.exercises.filter(e => e.topic !== x.id);
      d.mistakes.forEach(m => { if (m.topic === x.id) m.topic = ''; });
    });
    if (App.params[0] === 'c') App.go('estudos/m/' + encodeURIComponent(x.subject)); else App.render();
  },

  topicPage(el, id) {
    const d = Store.data, t = todayISO(), x = d.topics.find(y => y.id === id);
    if (!x) { el.innerHTML = UI.empty('Conteúdo não encontrado', ''); return; }
    const ex = d.exercises.filter(e => e.topic === x.id).sort((a, b) => b.date.localeCompare(a.date));
    const acc = this.accuracy(ex);
    const errs = d.mistakes.filter(m => m.topic === x.id).sort((a, b) => a.solved - b.solved || b.date.localeCompare(a.date));
    const done = x.items.filter(i => i.done).length;
    el.innerHTML = `
      <button class="btn ghost sm mb" id="tp-back">${icon('left', 'sm')} ${esc(x.subject)}</button>
      <div class="head"><div><h1>${esc(x.title)}</h1><div class="sub">${esc(x.subject)} · ${this.reviewTxt(x)}${x.history.length ? ` · ${x.history.length} ${x.history.length === 1 ? 'revisão feita' : 'revisões feitas'}` : ''}</div></div>
        <div class="actions">${x.next <= t ? `<button class="btn" data-hard="${x.id}">Difícil</button><button class="btn primary" data-ok="${x.id}">${icon('check', 'sm')} Revisei</button>` : ''}
          <button class="icon-btn" id="tp-more" aria-label="Mais ações">${icon('more')}</button></div></div>
      <div class="grid two">
        <div>
          <div class="h2">Tópicos<span class="link">${x.items.length ? `${done} de ${x.items.length}` : ''}</span></div>
          <div class="card subtopics">
            ${x.items.map(i => `<div class="sub-item ${i.done ? 'done' : ''}">
              <button class="check sm ${i.done ? 'on' : ''}" data-it="${i.id}" aria-label="Concluir">${icon('check')}</button>
              <span class="grow">${esc(i.t)}</span>
              <button class="icon-btn plain sm" data-itdel="${i.id}" aria-label="Remover tópico">${icon('x', 'sm')}</button></div>`).join('')}
            <div class="input-row"><input class="input" id="tp-new" placeholder="Novo tópico"><button class="btn" id="tp-addit">${icon('plus', 'sm')}</button></div>
          </div>
          <div class="h2">Anotações</div>
          <textarea class="textarea" id="tp-notes" placeholder="Resumo, fórmulas, macetes…" style="min-height:140px">${esc(x.notes)}</textarea>
        </div>
        <div>
          <div class="h2">Exercícios<button class="btn sm ghost" id="tp-ex">${icon('plus', 'sm')} Registrar</button></div>
          ${ex.length ? `<div class="card ex-sum"><div class="stat"><span class="k">Feitos</span><span class="v">${fmtNum(acc.total)}</span></div><div class="stat"><span class="k">Acertos</span><span class="v">${fmtNum(acc.right)}</span></div><div class="stat"><span class="k">Aproveitamento</span><span class="v">${acc.pct}%</span></div></div>
            <div class="list mt-s">${ex.map(e => { const p = e.total ? Math.round(e.right / e.total * 100) : 0; return `<div class="row white" data-exr="${e.id}">
              <div class="grow"><div class="title">${esc(e.title || 'Exercícios')}</div><div class="meta"><span>${relDay(e.date)}</span><span>· ${e.right} de ${e.total}</span></div></div>
              <span class="pill">${p}%</span><button class="icon-btn plain sm" data-ctx-more aria-label="Mais ações">${icon('more', 'sm')}</button></div>`; }).join('')}</div>`
            : '<div class="card muted small">Registre as listas e simulados que fizer deste conteúdo para acompanhar o acerto.</div>'}
          <div class="h2">Erros<button class="btn sm ghost" id="tp-err">${icon('plus', 'sm')} Registrar erro</button></div>
          ${errs.length ? `<div class="list">${errs.map(m => this.errCard(m)).join('')}</div>` : '<div class="card muted small">Nenhum erro registrado neste conteúdo.</div>'}
        </div>
      </div>`;

    const save = () => Store.save();
    $('#tp-back', el).onclick = () => App.go('estudos/m/' + encodeURIComponent(x.subject));
    $('#tp-more', el).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); Ctx.open(r.right - 4, r.bottom + 4, this.topicMenu(x).slice(1), x.title); };
    $('#tp-ex', el).onclick = () => this.editExercise(null, x);
    $('#tp-err', el).onclick = () => this.editMistake(null, { subject: x.subject, topic: x.id });
    $('#tp-notes', el).onchange = e => { x.notes = e.target.value; save(); UI.toast('Anotações salvas'); };
    const add = () => {
      const inp = $('#tp-new', el), v = inp.value.trim(); if (!v) return;
      x.items.push({ id: uid(), t: v, done: false }); save(); App.render(); setTimeout(() => $('#tp-new') && $('#tp-new').focus(), 0);
    };
    $('#tp-addit', el).onclick = add;
    $('#tp-new', el).onkeydown = e => { if (e.key === 'Enter') add(); };
    $$('[data-it]', el).forEach(b => b.onclick = () => { const i = x.items.find(y => y.id === b.dataset.it); i.done = !i.done; save(); App.render(); });
    $$('[data-itdel]', el).forEach(b => b.onclick = () => { x.items = x.items.filter(y => y.id !== b.dataset.itdel); save(); App.render(); });
    $$('[data-exr]', el).forEach(r => {
      const e = d.exercises.find(y => y.id === r.dataset.exr);
      Ctx.bind(r, () => [
        { label: 'Editar', icon: 'edit', onSelect: () => this.editExercise(e, x) },
        { label: 'Excluir', icon: 'trash', danger: true, onSelect: () => { Store.set(dd => dd.exercises = dd.exercises.filter(y => y.id !== e.id)); App.render(); } }
      ], e.title || 'Exercícios');
    });
    this.bind(el);
  },

  /* ---------- Revisões ---------- */
  reviews() {
    const d = Store.data, t = todayISO();
    const due = d.topics.filter(x => x.next <= t).sort((a, b) => a.next.localeCompare(b.next));
    const upcoming = d.topics.filter(x => x.next > t).sort((a, b) => a.next.localeCompare(b.next)).slice(0, 12);
    const row = (x, isDue) => `<div class="row ${isDue ? '' : 'white'} click" data-tp="${x.id}" role="button" tabindex="0">
      <div class="grow"><div class="title">${esc(x.title)}</div>
        <div class="meta"><span>${esc(x.subject)}</span><span>· ${x.history.length + 1}ª revisão</span>${!isDue ? `<span>· ${relDay(x.next)}</span>` : x.next < t ? '<span class="warn-txt">· atrasada</span>' : ''}</div></div>
      ${isDue ? `<button class="btn sm" data-hard="${x.id}" title="Revisar de novo amanhã">Difícil</button><button class="btn sm primary" data-ok="${x.id}">${icon('check', 'sm')} Revisei</button>`
        : `<button class="icon-btn plain sm" data-ctx-more aria-label="Mais ações">${icon('more', 'sm')}</button>`}</div>`;
    return `
      <p class="muted small" style="margin-top:0">Cada conteúdo volta em 1, 3, 7, 15, 30 e 60 dias. Marque Difícil para rever amanhã.</p>
      ${due.length ? `<div class="list">${due.map(x => row(x, true)).join('')}</div>` : UI.empty('Nenhuma revisão hoje', 'Adicione os conteúdos que estudar e o Attom agenda as revisões.', `<button class="btn primary" id="e-add2">${icon('plus', 'sm')} Adicionar conteúdo</button>`)}
      ${upcoming.length ? `<div class="h2">Próximas</div><div class="list">${upcoming.map(x => row(x, false)).join('')}</div>` : ''}`;
  },

  /* ---------- Caderno de erros ---------- */
  mistakes() {
    const d = Store.data;
    const subs = d.subjects.filter(s => d.mistakes.some(m => m.subject === s));
    if (this.errSubj && !subs.includes(this.errSubj)) this.errSubj = '';
    const list = d.mistakes.filter(m => !!m.solved === this.errDone && (!this.errSubj || m.subject === this.errSubj))
      .sort((a, b) => b.date.localeCompare(a.date));
    const nOpen = d.mistakes.filter(m => !m.solved).length, nDone = d.mistakes.length - nOpen;
    return `
      <div class="flex between wrap mb">
        <div class="seg sm" id="e-errdone"><button data-v="0" class="${!this.errDone ? 'on' : ''}">Para revisar ${nOpen ? `<span class="n">${nOpen}</span>` : ''}</button><button data-v="1" class="${this.errDone ? 'on' : ''}">Entendidos ${nDone ? `<span class="n">${nDone}</span>` : ''}</button></div>
      </div>
      ${subs.length > 1 ? `<div class="chips scroll mb" id="e-errsubj" data-glide><button class="chip ${!this.errSubj ? 'on' : ''}" data-s="">Todas</button>${subs.map(s => `<button class="chip ${this.errSubj === s ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      ${list.length ? `<div class="list">${list.map(m => this.errCard(m)).join('')}</div>`
        : this.errDone ? UI.empty('Nada aqui ainda', 'Quando entender um erro, marque Entendi e ele vem para cá.')
        : UI.empty('Caderno de erros vazio', 'Anote cada questão que errar: o que caiu, onde errou e como resolver. Revise antes da prova.', `<button class="btn primary" id="e-err2">${icon('plus', 'sm')} Registrar erro</button>`)}`;
  },

  errCard(m) {
    const d = Store.data, tp = m.topic && d.topics.find(x => x.id === m.topic);
    return `<article class="err ${m.solved ? 'solved' : ''}" data-err="${m.id}">
      <div class="err-top"><span class="tag estudos">${esc(m.subject)}</span>
        <span class="muted small grow ellipsis">${[ERR_KINDS[m.kind], m.source, fmtDate(m.date, { short: true })].filter(Boolean).map(esc).join(' · ')}</span>
        <button class="icon-btn plain sm" data-ctx-more aria-label="Mais ações">${icon('more', 'sm')}</button></div>
      <div class="err-q">${esc(m.title)}</div>
      ${m.image ? `<img class="err-img" data-media="${esc(m.image)}" alt="Foto da questão">` : ''}
      ${m.wrong ? `<div class="err-k"><span>Onde errei</span>${esc(m.wrong)}</div>` : ''}
      ${m.fix ? `<div class="err-k fix"><span>Como resolver</span>${esc(m.fix)}</div>` : ''}
      <div class="err-foot">${tp ? `<a href="#/estudos/c/${tp.id}" class="muted small">${icon('layers', 'sm')}${esc(tp.title)}</a>` : '<span></span>'}
        <button class="btn sm ${m.solved ? '' : 'primary'}" data-solve="${m.id}">${m.solved ? 'Reabrir' : `${icon('check', 'sm')} Entendi`}</button></div>
    </article>`;
  },

  mistakeMenu(m) {
    return [
      { label: 'Editar', icon: 'edit', onSelect: () => this.editMistake(m) },
      { label: m.solved ? 'Reabrir' : 'Marcar como entendido', icon: m.solved ? 'refresh' : 'check', onSelect: () => this.toggleSolved(m) },
      { sep: true },
      { label: 'Excluir', icon: 'trash', danger: true, onSelect: async () => {
        if (!await UI.confirm('Excluir este erro do caderno?')) return;
        Store.set(d => d.mistakes = d.mistakes.filter(y => y.id !== m.id)); App.render();
      } }
    ];
  },

  toggleSolved(m) {
    m.solved = !m.solved;
    if (m.solved) { m.reviews = (m.reviews || 0) + 1; Reminders.vibrate([30]); }
    Store.save(); App.render();
    UI.toast(m.solved ? 'Erro marcado como entendido' : 'Erro reaberto');
  },

  /* ---------- shared bindings ---------- */
  bind(el) {
    const d = Store.data, t = todayISO();
    $$('#e-add2', el).forEach(b => b.onclick = () => this.editTopic(null));
    $$('#e-err2', el).forEach(b => b.onclick = () => this.editMistake(null, { subject: this.errSubj }));
    const ns = $('#e-newsubj', el); if (ns) ns.onclick = () => this.editSubject(null);
    $$('[data-subj]', el).forEach(a => Ctx.bind(a, () => this.subjectMenu(a.dataset.subj), a.dataset.subj));
    $$('[data-tp]', el).forEach(r => {
      const x = d.topics.find(y => y.id === r.dataset.tp);
      r.addEventListener('click', e => { if (!e.target.closest('button')) App.go('estudos/c/' + x.id); });
      r.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === r) App.go('estudos/c/' + x.id); });
      Ctx.bind(r, () => this.topicMenu(x), x.title);
    });
    $$('[data-ok]', el).forEach(b => b.onclick = e => {
      e.stopPropagation();
      const x = d.topics.find(y => y.id === b.dataset.ok);
      x.history.push({ date: t, ok: true });
      x.stage = Math.min(x.stage + 1, INTERVALS.length - 1);
      x.next = addDays(t, INTERVALS[x.stage]);
      Store.save(); Reminders.vibrate([30]); UI.toast(`Próxima revisão: ${relDay(x.next).toLowerCase()}`); App.render();
    });
    $$('[data-hard]', el).forEach(b => b.onclick = e => {
      e.stopPropagation();
      const x = d.topics.find(y => y.id === b.dataset.hard);
      x.history.push({ date: t, ok: false }); x.stage = 0; x.next = addDays(t, 1);
      Store.save(); UI.toast('Volta amanhã'); App.render();
    });
    $$('[data-err]', el).forEach(c => {
      const m = d.mistakes.find(y => y.id === c.dataset.err);
      Ctx.bind(c, () => this.mistakeMenu(m), 'Erro');
    });
    $$('[data-solve]', el).forEach(b => b.onclick = () => this.toggleSolved(d.mistakes.find(y => y.id === b.dataset.solve)));
    $$('#e-errdone button', el).forEach(b => b.onclick = () => { this.errDone = b.dataset.v === '1'; App.render(); });
    $$('#e-errsubj .chip', el).forEach(c => c.onclick = () => { this.errSubj = c.dataset.s; App.render(); });
  },

  subjectSelect(val, name = 'subject') {
    const subs = Store.data.subjects;
    return `<select class="select" name="${name}">${subs.map(s => `<option ${s === val ? 'selected' : ''}>${esc(s)}</option>`).join('')}${val && !subs.includes(val) ? `<option selected>${esc(val)}</option>` : ''}</select>`;
  },

  topicOptions(subject, val) {
    return `<option value="">Sem conteúdo</option>${Store.data.topics.filter(x => x.subject === subject).map(x => `<option value="${x.id}" ${x.id === val ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}`;
  },

  /* ---------- sheets ---------- */
  editTopic(x, subject) {
    const isNew = !x, t = todayISO();
    x = x || { id: uid(), subject: subject || Store.data.subjects[0], title: '', created: t, stage: 0, next: addDays(t, 1), history: [], notes: '', items: [] };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Adicionar conteúdo' : 'Editar conteúdo'}</h2><button class="icon-btn plain" data-close aria-label="Fechar">${icon('x')}</button></div>
      <div class="field"><label>Matéria</label>${this.subjectSelect(x.subject)}</div>
      <div class="field"><label>Conteúdo</label><input class="input" name="title" value="${esc(x.title)}" placeholder="Ex.: Revolução Industrial"></div>
      ${isNew ? `<div class="field"><label>Tópicos (um por linha, opcional)</label><textarea class="textarea" name="items" style="min-height:88px" placeholder="Causas&#10;1ª e 2ª fases&#10;Consequências sociais"></textarea></div>` : ''}
      <div class="field"><label>${isNew ? 'Primeira revisão' : 'Próxima revisão'}</label><input class="input" type="date" name="next" value="${x.next}" required></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del aria-label="Excluir">${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    $('[data-s]', sh.el).onclick = () => {
      const f = UI.form(sh.el); if (!f.title) { $('[name=title]', sh.el).focus(); return; }
      Object.assign(x, { subject: f.subject, title: f.title, next: f.next || addDays(t, 1) });
      if (isNew && f.items) x.items = f.items.split('\n').map(s => s.trim()).filter(Boolean).map(s => ({ id: uid(), t: s, done: false }));
      Store.set(d => { if (isNew) d.topics.push(x); }); sh.close(); App.render();
      if (isNew) UI.toast(`Primeira revisão ${relDay(x.next).toLowerCase()}`);
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = () => { sh.close(); this.removeTopic(x); };
  },

  editExercise(e, topic) {
    const isNew = !e;
    e = e ? { ...e } : { id: uid(), topic: topic.id, subject: topic.subject, date: todayISO(), title: '', total: '', right: '' };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Registrar exercícios' : 'Editar exercícios'}</h2><button class="icon-btn plain" data-close aria-label="Fechar">${icon('x')}</button></div>
      <p class="muted small" style="margin-top:0">${esc(topic.title)} · ${esc(topic.subject)}</p>
      <div class="field"><label>Descrição</label><input class="input" name="title" value="${esc(e.title)}" placeholder="Ex.: Lista 3, UEMG 2023"></div>
      <div class="fields-2"><div class="field"><label>Feitos</label><input class="input" type="number" min="1" inputmode="numeric" name="total" value="${e.total}"></div>
        <div class="field"><label>Acertos</label><input class="input" type="number" min="0" inputmode="numeric" name="right" value="${e.right}"></div></div>
      <div class="field"><label>Data</label><input class="input" type="date" name="date" value="${e.date}" required></div>
      <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
    $('[data-s]', sh.el).onclick = () => {
      const f = UI.form(sh.el);
      if (!f.total || f.total < 1) { $('[name=total]', sh.el).focus(); return; }
      if (f.right === '' || f.right < 0 || f.right > f.total) { UI.toast('Os acertos precisam estar entre 0 e o total'); return; }
      Object.assign(e, { title: f.title, total: f.total, right: f.right, date: f.date || todayISO() });
      Store.set(d => { const i = d.exercises.findIndex(y => y.id === e.id); i >= 0 ? d.exercises[i] = e : d.exercises.push(e); });
      sh.close(); App.render();
    };
  },

  editMistake(m, preset = {}) {
    const isNew = !m, d = Store.data;
    m = m ? { ...m } : { id: uid(), subject: preset.subject || d.subjects[0], topic: preset.topic || '', date: todayISO(), title: '', source: '', kind: 'conteudo', wrong: '', fix: '', image: '', solved: false, reviews: 0 };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Registrar erro' : 'Editar erro'}</h2><button class="icon-btn plain" data-close aria-label="Fechar">${icon('x')}</button></div>
      <div class="fields-2"><div class="field"><label>Matéria</label>${this.subjectSelect(m.subject)}</div>
        <div class="field"><label>Conteúdo</label><select class="select" name="topic">${this.topicOptions(m.subject, m.topic)}</select></div></div>
      <div class="field"><label>Questão</label><textarea class="textarea" name="title" style="min-height:88px" placeholder="O que caiu, em poucas palavras ou copiado da prova">${esc(m.title)}</textarea></div>
      <div class="field"><label>Tipo de erro</label><div class="chips" data-chips="kind">${Object.entries(ERR_KINDS).map(([k, l]) => `<button type="button" class="chip ${m.kind === k ? 'on' : ''}" data-val="${k}">${l}</button>`).join('')}</div></div>
      <div class="field"><label>Onde errei</label><textarea class="textarea" name="wrong" style="min-height:72px" placeholder="Ex.: confundi seno com cosseno">${esc(m.wrong)}</textarea></div>
      <div class="field"><label>Como resolver</label><textarea class="textarea" name="fix" style="min-height:72px" placeholder="O caminho certo, a regra ou a fórmula">${esc(m.fix)}</textarea></div>
      <div class="fields-2"><div class="field"><label>Fonte</label><input class="input" name="source" value="${esc(m.source)}" placeholder="UEMG 2024"></div>
        <div class="field"><label>Data</label><input class="input" type="date" name="date" value="${m.date}" required></div></div>
      <div class="field"><label>Foto da questão</label><div class="flex wrap"><button type="button" class="btn sm" id="m-img">${icon('image2', 'sm')} ${m.image ? 'Trocar foto' : 'Adicionar foto'}</button>${m.image ? `<button type="button" class="btn sm ghost danger" id="m-imgrm">Remover</button>` : ''}<span class="muted small" id="m-imgst"></span></div></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del aria-label="Excluir">${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`, { cls: 'wide' });
    const el = sh.el;
    UI.bindChips(el, 'kind');
    const subj = $('[name=subject]', el), tsel = $('[name=topic]', el);
    subj.addEventListener('change', () => { tsel.innerHTML = this.topicOptions(subj.value, ''); tsel._sync && tsel._sync(); });
    let image = m.image;
    $('#m-img', el).onclick = async () => {
      const f = await UI.pickFile('image/*'); if (!f) return;
      image = await Media.put(f); $('#m-imgst', el).textContent = 'Foto anexada';
    };
    const rm = $('#m-imgrm', el); if (rm) rm.onclick = () => { image = ''; rm.remove(); $('#m-imgst', el).textContent = 'Foto removida'; };
    $('[data-s]', el).onclick = () => {
      const f = UI.form(el); if (!f.title) { $('[name=title]', el).focus(); return; }
      Object.assign(m, { subject: f.subject, topic: f.topic, title: f.title, wrong: f.wrong, fix: f.fix, source: f.source, date: f.date || todayISO(), kind: UI.chipVal(el, 'kind') || 'conteudo', image });
      Store.set(dd => { const i = dd.mistakes.findIndex(y => y.id === m.id); i >= 0 ? dd.mistakes[i] = m : dd.mistakes.unshift(m); });
      sh.close();
      if (App.route === 'estudos') App.render(); else UI.toast('Erro salvo no caderno');
    };
    const del = $('[data-del]', el);
    if (del) del.onclick = async () => {
      if (!await UI.confirm('Excluir este erro do caderno?')) return;
      Store.set(dd => dd.mistakes = dd.mistakes.filter(y => y.id !== m.id)); sh.close(); App.render();
    };
  }
};
