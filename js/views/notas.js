/* ============ Notas e ideias ============ */
Views.notas = {
  title: 'Notas e ideias',
  filter: 'todas', q: '',

  render(el) {
    const d = Store.data, q = this.q.toLowerCase();
    let list = d.notes.filter(n =>
      (this.filter === 'todas' || (this.filter === 'fixadas' ? n.pinned : n.kind === this.filter)) &&
      (!q || (n.title + ' ' + n.body + ' ' + n.tags.join(' ')).toLowerCase().includes(q)));
    list = list.sort((a, b) => (b.pinned - a.pinned) || (b.updated - a.updated));
    el.innerHTML = `
      ${UI.head('Notas e ideias', `${d.notes.length} no total`, `<button class="btn" id="n-idea">${icon('bulb', 'sm')} Ideia</button><button class="btn primary" id="n-new">${icon('plus', 'sm')} Nota</button>`)}
      <div class="flex wrap mb" style="gap:10px">
        <div class="chips" id="n-f" data-glide>${[['todas', 'Todas'], ['nota', 'Notas'], ['ideia', 'Ideias'], ['fixadas', 'Fixadas']].map(([k, l]) => `<button class="chip ${this.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
        <div style="flex:1;min-width:180px;position:relative"><input class="input" id="n-q" placeholder="Buscar…" value="${esc(this.q)}" style="padding-left:38px"><span style="position:absolute;left:12px;top:12px;color:var(--muted)">${icon('search', 'sm')}</span></div>
      </div>
      ${list.length ? `<div class="grid cards">${list.map(n => `<div class="note-card ${n.kind === 'ideia' ? 'idea' : ''}" data-n="${n.id}">
        <div class="nh"><b class="ellipsis">${esc(n.title || 'Sem título')}</b>${n.pinned ? `<span class="muted">${icon('pin', 'sm')}</span>` : icon('right', 'sm')}</div>
        <div class="nb">${esc(n.body)}</div>
        <div class="nf">${n.kind === 'ideia' ? icon('bulb', 'sm') + 'Ideia' : icon('note', 'sm') + 'Nota'}${n.tags.length ? ' · ' + n.tags.map(t => '#' + esc(t)).join(' ') : ''}</div></div>`).join('')}</div>`
        : UI.empty(q ? 'Nada encontrado' : 'Nada por aqui', q ? 'Tente outra busca.' : 'Capture notas e ideias antes que escapem.')}`;
    $$('#n-f .chip', el).forEach(c => c.onclick = () => { this.filter = c.dataset.f; App.render(); });
    const qi = $('#n-q', el);
    qi.oninput = () => { this.q = qi.value; const pos = qi.selectionStart; App.render(); const n = $('#n-q'); n.focus(); n.setSelectionRange(pos, pos); };
    $('#n-new', el).onclick = () => this.edit(null, 'nota');
    $('#n-idea', el).onclick = () => this.edit(null, 'ideia');
    $$('[data-n]', el).forEach(c => c.onclick = () => this.edit(d.notes.find(n => n.id === c.dataset.n)));
  },

  edit(n, kind = 'nota') {
    const isNew = !n;
    n = n || { id: uid(), kind, title: '', body: '', tags: [], pinned: false, updated: Date.now() };
    const sh = UI.sheet(`
      <div class="sheet-head">
        <div class="seg" data-kind><button data-k="nota" class="${n.kind === 'nota' ? 'on' : ''}">Nota</button><button data-k="ideia" class="${n.kind === 'ideia' ? 'on' : ''}">Ideia</button></div>
        <div class="flex">
          <button class="icon-btn plain" data-pin aria-label="Fixar" style="${n.pinned ? 'background:var(--ink);color:var(--on-ink)' : ''}">${icon('pin', 'sm')}</button>
          ${!isNew ? `<button class="icon-btn plain" data-del aria-label="Excluir">${icon('trash', 'sm')}</button>` : ''}
          <button class="btn primary sm" data-close>Pronto</button></div>
      </div>
      <input class="editor-title" name="title" placeholder="Título" value="${esc(n.title)}">
      <input class="input mt-s mb" name="tags" placeholder="Etiquetas separadas por vírgula" value="${esc(n.tags.join(', '))}" style="min-height:36px;font-size:13.5px">
      <textarea class="editor-body" name="body" placeholder="Escreva…">${esc(n.body)}</textarea>`,
      { cls: 'full', onClose: () => save() });
    const el = sh.el;
    let pinned = n.pinned, deleted = false;
    const save = () => {
      if (deleted) return;
      const title = $('[name=title]', el).value.trim(), body = $('[name=body]', el).value;
      if (!title && !body.trim()) { if (!isNew) { Store.set(d => d.notes = d.notes.filter(x => x.id !== n.id)); App.render(); } return; }
      const kind2 = $('[data-kind] .on', el).dataset.k;
      const tags = $('[name=tags]', el).value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean);
      const changed = title !== n.title || body !== n.body || kind2 !== n.kind || pinned !== n.pinned || tags.join() !== n.tags.join();
      if (!changed && !isNew) return;
      Object.assign(n, { title, body, kind: kind2, tags, pinned, updated: Date.now() });
      Store.set(d => { if (!d.notes.includes(n)) d.notes.push(n); });
      if (App.route === 'notas' || App.route === 'hoje') App.render(); else UI.toast(kind2 === 'ideia' ? 'Ideia salva' : 'Nota salva');
    };
    $$('[data-kind] button', el).forEach(b => b.onclick = () => $$('[data-kind] button', el).forEach(x => x.classList.toggle('on', x === b)));
    $('[data-pin]', el).onclick = e => { pinned = !pinned; e.currentTarget.style.cssText = pinned ? 'background:var(--ink);color:var(--on-ink)' : ''; };
    const del = $('[data-del]', el);
    if (del) del.onclick = async () => {
      if (!await UI.confirm('Excluir esta nota?')) return;
      deleted = true; Store.set(d => d.notes = d.notes.filter(x => x.id !== n.id)); sh.close(); App.render();
    };
    if (isNew) setTimeout(() => $('[name=title]', el).focus(), 60);
  }
};
