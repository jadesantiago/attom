/* ============ Livros: shelves, notes, reviews, Kindle highlights ============ */
const STATUS = { lendo: 'Lendo', quero: 'Quero ler', lido: 'Lidos' };
const COVER_COLORS = [
  ['#E9E2D6', '#2B2A28'], ['#1F2A44', '#F2EDE4'], ['#C9553A', '#FBF1E6'], ['#2F4A3A', '#EEF0E6'],
  ['#E8C468', '#2A2416'], ['#3C3A63', '#ECEAF5'], ['#D9D4CC', '#7A3B2E'], ['#14191F', '#E8B04A']
];

Views.livros = {
  title: 'Livros',
  tab: 'todos',

  render(el, params) {
    if (params[0]) return this.detail(el, params[0]);
    const d = Store.data;
    const year = new Date().getFullYear();
    const readYear = d.books.filter(b => b.status === 'lido' && (b.finished || '').startsWith(String(year))).length;
    const hlCount = d.books.reduce((a, b) => a + b.highlights.length, 0);
    const shelves = this.tab === 'todos' ? ['lendo', 'quero', 'lido'] : [this.tab];

    el.innerHTML = `
      ${UI.head('Livros', `${d.books.length} livros · ${hlCount} destaques`,
        `<button class="btn" id="b-kindle">${icon('tablet', 'sm')} Kindle</button><button class="btn primary" id="b-add">${icon('plus', 'sm')} Livro</button>`)}
      <div class="stats card mb">
        <div class="stat"><span class="k">Lendo</span><span class="v">${d.books.filter(b => b.status === 'lendo').length}</span></div>
        <div class="stat"><span class="k">Lidos em ${year}</span><span class="v">${readYear}</span></div>
        <div class="stat"><span class="k">Quero ler</span><span class="v">${d.books.filter(b => b.status === 'quero').length}</span></div>
      </div>
      <div class="chips scroll mb" id="b-tabs" data-glide>${[['todos', 'Todos'], ...Object.entries(STATUS), ['destaques', 'Destaques']].map(([k, l]) =>
        `<button class="chip ${this.tab === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div>
      ${this.tab === 'destaques' ? this.allHighlights() : shelves.map(st => {
        const list = d.books.filter(b => b.status === st);
        return `<div class="h2">${STATUS[st]}<span class="link">${list.length} ${list.length === 1 ? 'livro' : 'livros'}</span></div>
          ${list.length ? `<div class="shelf">${list.map(b => this.bookTile(b)).join('')}</div>`
            : `<div class="card muted" style="font-size:14px">Nenhum livro aqui ainda.</div>`}`;
      }).join('')}`;

    $$('#b-tabs .chip', el).forEach(c => c.onclick = () => { this.tab = c.dataset.t; App.render(); });
    $('#b-add', el).onclick = () => this.edit(null);
    $('#b-kindle', el).onclick = () => this.kindle();
    $$('[data-book]', el).forEach(t => {
      const b = d.books.find(x => x.id === t.dataset.book);
      t.onclick = () => App.go('livros/' + b.id);
      t.onkeydown = e => { if (e.key === 'Enter') App.go('livros/' + b.id); };
      Ctx.bind(t, () => [{ label: 'Abrir', icon: 'book', onSelect: () => App.go('livros/' + b.id) }, ...this.bookMenu(b)], b.title);
    });
  },

  bookMenu(b) {
    return [
      { label: 'Editar livro', icon: 'edit', onSelect: () => this.edit(b) },
      { label: 'Trocar capa', icon: 'upload', onSelect: () => this.uploadCover(b) },
      { label: 'Buscar capa online', icon: 'search', onSelect: () => this.edit(b, { findCover: true }) },
      ...(b.cover ? [{ label: 'Remover capa', icon: 'x', onSelect: () => { b.cover = ''; Store.save(); App.render(); } }] : []),
      { sep: true },
      { label: 'Excluir livro', icon: 'trash', danger: true, onSelect: () => this.remove(b) }
    ];
  },

  async uploadCover(b) {
    const f = await UI.pickFile('image/*'); if (!f) return;
    b.cover = await Media.put(f); Store.save(); App.render(); UI.toast('Capa atualizada');
  },

  async remove(b) {
    if (!await UI.confirm(`Excluir "${b.title}" e ${b.highlights.length ? 'seus ' + b.highlights.length + ' destaques' : 'suas notas'}?`)) return;
    Store.set(d => d.books = d.books.filter(x => x.id !== b.id));
    if (App.route === 'livros' && App.params[0]) App.go('livros'); else App.render();
    UI.toast('Livro excluído');
  },

  coverHTML(b) {
    let h = 0; for (const c of b.title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const [bg, fg] = COVER_COLORS[h % COVER_COLORS.length];
    const img = b.cover ? (b.cover.startsWith('idb:') ? `<img data-media="${b.cover}" alt="">` : `<img src="${esc(b.cover)}" alt="" onerror="this.remove()">`) : '';
    return `<div class="cover" style="background:${bg};color:${fg}">${img}<div class="ct">${esc(b.title)}</div><div class="ca">${esc(b.author || '')}</div></div>`;
  },

  bookTile(b) {
    return `<div class="book" data-book="${b.id}" role="button" tabindex="0">${this.coverHTML(b)}
      <div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author || '')}</div>
      ${b.status === 'lendo' ? `<div class="progress bar"><i style="width:${b.progress || 0}%"></i></div>` : ''}
      ${b.status === 'lido' && b.rating ? `<div class="ba stars-txt">${'★'.repeat(b.rating)}</div>` : ''}</div>`;
  },

  allHighlights() {
    const all = Store.data.books.flatMap(b => b.highlights.map(h => ({ ...h, book: b })))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!all.length) return UI.empty('Sem destaques ainda', 'Importe do Kindle ou adicione manualmente dentro de um livro.');
    return `<div class="list">${all.slice(0, 200).map(h => `<div class="hl">
      <p>${esc(h.text)}</p>${h.note ? `<div class="hn">${esc(h.note)}</div>` : ''}
      <div class="hm"><a href="#/livros/${h.book.id}">${esc(h.book.title)}</a><span>${h.loc ? 'pos. ' + esc(h.loc) : ''}</span></div></div>`).join('')}</div>`;
  },

  detail(el, id) {
    const d = Store.data, b = d.books.find(x => x.id === id);
    if (!b) { el.innerHTML = UI.empty('Livro não encontrado', ''); return; }
    el.innerHTML = `
      <button class="btn ghost sm mb" onclick="App.go('livros')">${icon('left', 'sm')} Livros</button>
      <div class="book-hero">${this.coverHTML(b)}
        <div style="min-width:0">
          <h1>${esc(b.title)}</h1>
          <div class="muted mt-s">${esc(b.author || 'Autor desconhecido')}</div>
          <div class="stars mt-s" id="bk-stars">${[1, 2, 3, 4, 5].map(n => `<button data-r="${n}" class="${n <= (b.rating || 0) ? 'on' : ''}" aria-label="${n} estrelas">${icon('star', 'sm')}</button>`).join('')}</div>
        </div>
      </div>
      <div class="flex wrap mb">
        <div class="seg" id="bk-status">${Object.entries({ quero: 'Quero ler', lendo: 'Lendo', lido: 'Lido' }).map(([k, l]) => `<button data-s="${k}" class="${b.status === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <button class="btn sm" id="bk-edit">${icon('edit', 'sm')} Editar</button>
        <button class="icon-btn sm" id="bk-more" aria-label="Mais ações">${icon('more', 'sm')}</button>
      </div>
      ${b.status === 'lendo' ? `<div class="mb bk-prog">${Fluid.html({ id: 'bk-prog', label: 'Progresso', value: b.progress || 0 })}</div>` : ''}
      <div class="grid two">
        <div>
          <div class="h2">Resenha<button class="btn sm ghost" id="bk-rev">${icon('edit', 'sm')} ${b.review ? 'Editar' : 'Escrever'}</button></div>
          ${b.review ? `<div class="card white review">${esc(b.review).replace(/\n/g, '<br>')}</div>` : '<div class="card muted" style="font-size:14px">O que achou do livro? Escreva quando terminar.</div>'}
          <div class="h2">Notas</div>
          <textarea class="textarea" id="bk-notes" placeholder="Anotações livres sobre o livro…" style="min-height:140px">${esc(b.notes || '')}</textarea>
        </div>
        <div>
          <div class="h2">Destaques <span class="link">${b.highlights.length}</span><button class="btn sm ghost" id="bk-addhl">${icon('plus', 'sm')} Destaque</button></div>
          <div class="list">${b.highlights.length ? b.highlights.map(h => `<div class="hl">
            ${h.text ? `<p>${esc(h.text)}</p>` : ''}${h.note ? `<div class="hn">${icon('edit', 'sm')} ${esc(h.note)}</div>` : ''}
            <div class="hm"><span>${[h.page ? 'pág. ' + esc(h.page) : '', h.loc ? 'pos. ' + esc(h.loc) : '', h.src === 'kindle' ? 'Kindle' : ''].filter(Boolean).join(' · ')}</span>
            <span class="flex"><button class="icon-btn plain sm" data-hle="${h.id}" aria-label="Editar">${icon('edit', 'sm')}</button><button class="icon-btn plain sm" data-hld="${h.id}" aria-label="Excluir">${icon('trash', 'sm')}</button></span></div></div>`).join('')
            : '<div class="card muted" style="font-size:14px">Importe do Kindle ou adicione trechos à mão.</div>'}</div>
        </div>
      </div>`;

    const save = () => Store.save();
    $$('#bk-stars button', el).forEach(s => s.onclick = () => { b.rating = +s.dataset.r === b.rating ? 0 : +s.dataset.r; save(); App.render(); });
    $$('#bk-status button', el).forEach(s => s.onclick = () => {
      b.status = s.dataset.s;
      if (b.status === 'lido') { b.finished = todayISO(); b.progress = 100; }
      if (b.status === 'lendo' && !b.started) b.started = todayISO();
      save(); App.render();
    });
    const pr = $('#bk-prog', el);
    if (pr) Fluid.bind(pr, { onChange: v => {
      b.progress = v; save();
      if (v === 100) UI.toast('Chegou ao fim. Marcar como lido?', { label: 'Marcar', fn: () => { b.status = 'lido'; b.finished = todayISO(); save(); App.render(); } });
    } });
    $('#bk-more', el).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); Ctx.open(r.right - 4, r.bottom + 4, this.bookMenu(b).slice(1), b.title); };
    Ctx.bind($('.book-hero .cover', el), () => this.bookMenu(b), b.title);
    $('#bk-notes', el).onchange = e => { b.notes = e.target.value; save(); UI.toast('Notas salvas'); };
    $('#bk-edit', el).onclick = () => this.edit(b);
    $('#bk-rev', el).onclick = () => {
      const s = UI.sheet(`<div class="sheet-head"><h2>Resenha</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
        <textarea class="textarea serif" style="min-height:260px;font-size:17px" placeholder="Sua opinião, o que fica do livro, para quem recomendaria…">${esc(b.review || '')}</textarea>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`, { cls: 'wide' });
      $('[data-s]', s.el).onclick = () => { b.review = $('textarea', s.el).value.trim(); save(); s.close(); App.render(); };
    };
    const hlEditor = h => {
      const isNew = !h; h = h || { id: uid(), text: '', note: '', loc: '', page: '', date: todayISO(), src: 'manual' };
      const s = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Novo destaque' : 'Editar destaque'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
        <div class="field"><label>Trecho</label><textarea class="textarea serif" name="text" style="font-size:17px">${esc(h.text)}</textarea></div>
        <div class="field"><label>Sua nota</label><textarea class="textarea" name="note" style="min-height:70px">${esc(h.note)}</textarea></div>
        <div class="fields-2"><div class="field"><label>Página</label><input class="input" name="page" value="${esc(h.page || '')}"></div><div class="field"><label>Posição</label><input class="input" name="loc" value="${esc(h.loc || '')}"></div></div>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
      $('[data-s]', s.el).onclick = () => {
        const f = UI.form(s.el); if (!f.text && !f.note) return;
        Object.assign(h, f); if (isNew) b.highlights.unshift(h); save(); s.close(); App.render();
      };
    };
    $('#bk-addhl', el).onclick = () => hlEditor(null);
    $$('[data-hle]', el).forEach(x => x.onclick = () => hlEditor(b.highlights.find(h => h.id === x.dataset.hle)));
    $$('[data-hld]', el).forEach(x => x.onclick = async () => {
      if (!await UI.confirm('Excluir este destaque?')) return;
      b.highlights = b.highlights.filter(h => h.id !== x.dataset.hld); save(); App.render();
    });
  },

  edit(orig, opts = {}) {
    const isNew = !orig;
    const b = orig ? { ...orig } : { id: uid(), title: '', author: '', cover: '', status: 'quero', progress: 0, rating: 0, review: '', notes: '', highlights: [], added: todayISO() };
    let cover = b.cover || '';
    const s = UI.sheet(`
      <div class="sheet-head"><h2>${isNew ? 'Adicionar livro' : 'Editar livro'}</h2><button class="icon-btn plain" data-close aria-label="Fechar">${icon('x')}</button></div>
      <div class="field"><label>${isNew ? 'Buscar na Open Library' : 'Buscar capa na Open Library'}</label><div class="input-row"><input class="input" id="ol-q" placeholder="Título ou autor" value="${isNew ? '' : esc([b.title, b.author].filter(Boolean).join(' '))}"><button class="btn" id="ol-go" aria-label="Buscar">${icon('search', 'sm')}</button></div><div class="search-res" id="ol-res"></div></div>
      <div class="divider"></div>
      <div class="cover-edit">
        <div class="cv-prev" id="cv-prev"></div>
        <div class="grow">
          <div class="field"><label>Título</label><input class="input" name="title" value="${esc(b.title)}"></div>
          <div class="field"><label>Autor</label><input class="input" name="author" value="${esc(b.author)}"></div>
        </div>
      </div>
      <div class="field"><label>Estante</label><select class="select" name="status">${Object.entries({ quero: 'Quero ler', lendo: 'Lendo', lido: 'Lido' }).map(([k, l]) => `<option value="${k}" ${b.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Capa</label>
        <div class="flex wrap"><button class="btn sm" id="cv-up" type="button">${icon('upload', 'sm')} Enviar imagem</button><button class="btn sm ghost danger" id="cv-rm" type="button">Remover capa</button></div>
        <input class="input mt-s" id="cv-url" value="${cover && !cover.startsWith('idb:') ? esc(cover) : ''}" placeholder="ou cole o link de uma imagem"></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del aria-label="Excluir livro">${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-save>Salvar</button></div>`, { noFocus: true });
    const el = s.el;
    const preview = () => {
      $('#cv-prev', el).innerHTML = this.coverHTML({ title: $('[name=title]', el).value || 'Sem título', author: $('[name=author]', el).value, cover });
      Media.hydrate($('#cv-prev', el));
      $('#cv-rm', el).hidden = !cover;
    };
    preview();
    $('[name=title]', el).addEventListener('input', preview);
    $('[name=author]', el).addEventListener('input', preview);
    $('#cv-url', el).addEventListener('change', e => { cover = e.target.value.trim(); preview(); });
    $('#cv-up', el).onclick = async () => {
      const f = await UI.pickFile('image/*'); if (!f) return;
      cover = await Media.put(f); $('#cv-url', el).value = ''; preview();
    };
    $('#cv-rm', el).onclick = () => { cover = ''; $('#cv-url', el).value = ''; preview(); };
    const go = async () => {
      const q = $('#ol-q', el).value.trim(); if (!q) return;
      const res = $('#ol-res', el); res.innerHTML = '<div class="muted" style="padding:8px">Buscando…</div>';
      try {
        const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=10&fields=title,author_name,cover_i`);
        const docs = (await r.json()).docs.filter(x => isNew || x.cover_i);
        res.innerHTML = docs.length ? docs.map((x, i) => `<button type="button" data-i="${i}">
          ${x.cover_i ? `<img src="https://covers.openlibrary.org/b/id/${x.cover_i}-S.jpg" alt="">` : '<img alt="">'}
          <div><div style="font-weight:500">${esc(x.title)}</div><div class="muted small">${esc((x.author_name || []).join(', '))}</div></div></button>`).join('')
          : `<div class="muted" style="padding:8px">${isNew ? 'Nada encontrado. Preencha à mão.' : 'Nenhuma capa encontrada.'}</div>`;
        $$('[data-i]', res).forEach(btn => btn.onclick = () => {
          const x = docs[+btn.dataset.i];
          if (isNew || !$('[name=title]', el).value) $('[name=title]', el).value = x.title || '';
          if (isNew || !$('[name=author]', el).value) $('[name=author]', el).value = (x.author_name || [])[0] || '';
          if (x.cover_i) { cover = `https://covers.openlibrary.org/b/id/${x.cover_i}-L.jpg`; $('#cv-url', el).value = cover; }
          res.innerHTML = ''; preview();
        });
      } catch (e) { res.innerHTML = '<div class="muted" style="padding:8px">Sem conexão. Preencha à mão.</div>'; }
    };
    $('#ol-go', el).onclick = go;
    $('#ol-q', el).onkeydown = e => { if (e.key === 'Enter') go(); };
    if (opts.findCover) go();
    if (innerWidth > 700) setTimeout(() => (isNew || opts.findCover ? $('#ol-q', el) : $('[name=title]', el)).focus(), 50);
    $('[data-save]', el).onclick = () => {
      const f = UI.form(el);
      if (!f.title) { $('[name=title]', el).focus(); return; }
      cover = $('#cv-url', el).value.trim() || (cover.startsWith('idb:') ? cover : '');
      Object.assign(b, { title: f.title, author: f.author, status: f.status, cover });
      if (b.status === 'lido' && !b.finished) { b.finished = todayISO(); b.progress = 100; }
      if (b.status === 'lendo' && !b.started) b.started = todayISO();
      Store.set(d => { const i = d.books.findIndex(x => x.id === b.id); i >= 0 ? d.books[i] = b : d.books.push(b); });
      s.close(); App.render();
      UI.toast(isNew ? 'Livro adicionado' : 'Livro salvo');
    };
    const del = $('[data-del]', el);
    if (del) del.onclick = () => { s.close(); this.remove(orig); };
  },

  /* ---------- Kindle ---------- */
  kindle() {
    const k = Store.data.kindle, fsa = 'showOpenFilePicker' in window;
    const s = UI.sheet(`
      <div class="sheet-head"><h2>Destaques do Kindle</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <p class="muted" style="margin-top:0;font-size:14px">O Kindle guarda todos os seus destaques e notas no arquivo <b>My Clippings.txt</b>. O Attom lê esse arquivo e só adiciona o que for novo.</p>
      <ol class="steps mb">
        <li>Conecte o Kindle no computador pelo cabo USB.</li>
        <li>Abra a unidade do Kindle → pasta <b>documents</b>.</li>
        <li>Selecione o arquivo <b>My Clippings.txt</b> abaixo.</li>
      </ol>
      ${fsa ? `<div class="card mb"><div class="flex between wrap"><div><b>Sincronização com 1 clique</b><div class="muted small">${k.fileName ? `Vinculado a ${esc(k.fileName)}${k.lastSync ? ' · última vez ' + new Date(k.lastSync).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}` : 'Vincule o arquivo uma vez; depois é só conectar o Kindle e tocar em Sincronizar.'}</div></div>
        <div class="flex">${k.fileName ? `<button class="btn primary sm" id="k-sync">${icon('refresh', 'sm')} Sincronizar</button>` : ''}<button class="btn sm" id="k-link">${k.fileName ? 'Trocar' : 'Vincular arquivo'}</button></div></div></div>` : ''}
      <div class="drop" id="k-drop">${icon('upload', 'lg')}<div class="mt-s"><b style="color:var(--ink)">Escolher My Clippings.txt</b><br><span style="font-size:13px">ou arraste o arquivo para cá</span></div></div>
      <details class="mt"><summary class="muted" style="cursor:pointer;font-size:14px">Colar destaques de outro lugar (ex.: read.amazon.com/notebook)</summary>
        <div class="field mt-s"><select class="select" id="k-book">${Store.data.books.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('')}<option value="__new">+ Novo livro…</option></select></div>
        <textarea class="textarea" id="k-paste" placeholder="Um destaque por parágrafo (separe com uma linha em branco)"></textarea>
        <button class="btn mt-s" id="k-paste-go">Importar texto colado</button>
      </details>`);
    const el = s.el;
    const handleText = (text, name) => {
      const r = this.importClippings(text);
      if (name) Store.data.kindle.fileName = name;
      Store.data.kindle.lastSync = Date.now(); Store.save();
      s.close(); App.render();
      UI.toast(r.added ? `${r.added} destaques novos em ${r.books} livros` : 'Tudo já estava sincronizado');
    };
    const drop = $('#k-drop', el);
    drop.onclick = async () => { const f = await UI.pickFile('.txt,text/plain'); if (f) handleText(await f.text(), f.name); };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = async e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) handleText(await f.text(), f.name); };
    const link = $('#k-link', el);
    if (link) link.onclick = async () => {
      try {
        const [h] = await window.showOpenFilePicker({ types: [{ description: 'My Clippings', accept: { 'text/plain': ['.txt'] } }] });
        await Media.setKey('kindle-handle', h);
        const f = await h.getFile(); handleText(await f.text(), f.name);
      } catch (e) { if (e.name !== 'AbortError') UI.toast('Não foi possível abrir o arquivo'); }
    };
    const sync = $('#k-sync', el);
    if (sync) sync.onclick = async () => {
      const ok = await this.syncHandle(true);
      if (ok) { s.close(); App.render(); }
    };
    $('#k-paste-go', el).onclick = () => {
      const txt = $('#k-paste', el).value.trim(); if (!txt) return;
      let bid = $('#k-book', el).value;
      if (bid === '__new') {
        const t = prompt('Título do livro'); if (!t) return;
        const nb = { id: uid(), title: t, author: '', cover: '', status: 'lendo', progress: 0, rating: 0, review: '', notes: '', highlights: [], added: todayISO() };
        Store.data.books.push(nb); bid = nb.id;
      }
      const b = Store.data.books.find(x => x.id === bid);
      const have = new Set(b.highlights.map(h => h.text));
      let n = 0;
      txt.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).forEach(p => {
        if (have.has(p)) return; b.highlights.push({ id: uid(), text: p, note: '', loc: '', page: '', date: todayISO(), src: 'kindle' }); n++;
      });
      Store.save(); s.close(); App.render(); UI.toast(`${n} destaques adicionados`);
    };
  },

  /* Re-read the linked My Clippings.txt (desktop Chrome/Edge). */
  async syncHandle(interactive) {
    try {
      const h = await Media.getKey('kindle-handle'); if (!h) return false;
      let p = await h.queryPermission({ mode: 'read' });
      if (p !== 'granted' && interactive) p = await h.requestPermission({ mode: 'read' });
      if (p !== 'granted') return false;
      const f = await h.getFile();
      const r = this.importClippings(await f.text());
      Store.data.kindle.lastSync = Date.now(); Store.save();
      if (interactive || r.added) UI.toast(r.added ? `Kindle: ${r.added} destaques novos` : 'Kindle já sincronizado');
      return true;
    } catch (e) {
      if (interactive) UI.toast('Kindle não encontrado. Conecte o cabo e tente de novo.');
      return false;
    }
  },

  parseClippings(text) {
    text = text.replace(/﻿/g, '').replace(/\r/g, '');
    const out = [];
    for (const chunk of text.split('==========')) {
      const lines = chunk.split('\n').map(l => l.trim());
      while (lines.length && !lines[0]) lines.shift();
      if (lines.length < 2) continue;
      const head = lines[0], meta = lines[1], body = lines.slice(2).join('\n').trim();
      if (!body || /marcador|bookmark|marque-page|lesezeichen/i.test(meta)) continue;
      const isNote = /\b(nota|note|notiz)\b/i.test(meta) && !/destaque|highlight|surlignement|markierung/i.test(meta);
      let title = head, author = '';
      const m = head.match(/^(.*)\(([^()]*)\)\s*$/);
      if (m) { title = m[1].trim(); author = m[2].trim(); }
      const loc = (meta.match(/(?:posi[çc][ãa]o|location|loc\.?|emplacement|position)\s*([\d\-–]+)/i) || [])[1] || '';
      const page = (meta.match(/(?:p[áa]gina|page|seite)\s*([\d\-–]+)/i) || [])[1] || '';
      out.push({ title, author, isNote, loc, page, text: body });
    }
    return out;
  },

  importClippings(text) {
    const d = Store.data, items = this.parseClippings(text);
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    let added = 0; const touched = new Set();
    for (const it of items) {
      let b = d.books.find(x => norm(x.title) === norm(it.title));
      if (!b) {
        b = { id: uid(), title: it.title, author: it.author, cover: '', status: 'lendo', progress: 0, rating: 0, review: '', notes: '', highlights: [], added: todayISO(), src: 'kindle' };
        d.books.push(b);
      }
      if (it.isNote) {
        const end = l => (l || '').split(/[-–]/).pop();
        const target = b.highlights.find(h => h.src === 'kindle' && h.loc && end(h.loc) === end(it.loc));
        if (target) { if (!(target.note || '').includes(it.text)) { target.note = target.note ? target.note + '\n' + it.text : it.text; added++; touched.add(b.id); } continue; }
        if (b.highlights.some(h => !h.text && h.note === it.text)) continue;
        b.highlights.push({ id: uid(), text: '', note: it.text, loc: it.loc, page: it.page, date: todayISO(), src: 'kindle' });
      } else {
        if (b.highlights.some(h => h.text === it.text)) continue;
        b.highlights.push({ id: uid(), text: it.text, note: '', loc: it.loc, page: it.page, date: todayISO(), src: 'kindle' });
      }
      added++; touched.add(b.id);
    }
    return { added, books: touched.size };
  }
};
