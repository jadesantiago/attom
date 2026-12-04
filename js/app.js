/* ============ App shell: routing, navigation, install, quick add ============ */
const NAV = [
  { group: null, items: [['hoje', 'Hoje', 'home'], ['calendario', 'Calendário', 'calendar'], ['foco', 'Foco', 'timer']] },
  { group: 'Leitura e ideias', items: [['livros', 'Livros', 'book'], ['notas', 'Notas e ideias', 'note']] },
  { group: 'Estudos', items: [['estudos', 'Hub UEMG', 'study']] },
  { group: 'Saúde', items: [['treinos', 'Treinos', 'dumbbell'], ['dieta', 'Dieta e água', 'drop']] },
  { group: 'Planejamento', items: [['projetos', 'Projetos', 'folder'], ['metas', 'Metas 2027', 'target'], ['compras', 'Compras', 'cart']] }
];

const App = {
  route: 'hoje', params: [], installEvt: null,

  init() {
    if (!Auth.ok()) return Auth.show(() => App.init());
    Store.load();
    Views.dieta.seedPlan();
    this.applyTheme();
    window.addEventListener('hashchange', () => this.render(true));
    if (document.fonts) document.fonts.ready.then(() => UI.glideRefresh());
    UI.watchChecks();
    Smooth.init();
    this.setRail(localStorage.getItem('attom:rail') === '1', false);
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.installEvt = e; this.refreshChrome(); });
    window.addEventListener('appinstalled', () => { this.installEvt = null; UI.toast('Attom instalado'); this.refreshChrome(); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.applyTheme());
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW', err));
    }
    document.addEventListener('keydown', e => {
      if (e.target.matches('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n') { e.preventDefault(); this.quickAdd(); }
      if (e.key === '[') { e.preventDefault(); this.setRail(!document.querySelector('.app').classList.contains('rail')); }
    });
    if (!location.hash) location.hash = '#/hoje';
    this.render(true);
    Reminders.start();
    Push.start();
    Sync.init();
    // Re-read the linked Kindle file silently when the browser still has permission.
    if (Store.data.kindle.fileName && 'showOpenFilePicker' in window) {
      Views.livros.syncHandle(false).then(ok => { if (ok && this.route === 'livros') this.render(); });
    }
  },

  applyTheme() {
    const t = Store.data.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    $$('meta[name=theme-color]').forEach(m => m.setAttribute('content', dark ? '#151515' : '#F7F5F2'));
  },

  isStandalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
  isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },

  async install() {
    if (this.installEvt) {
      this.installEvt.prompt();
      await this.installEvt.userChoice;
      this.installEvt = null; this.refreshChrome();
      return;
    }
    UI.sheet(`
      <div class="sheet-head"><h2>Instalar o Attom</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      ${this.isIOS() ? `<ol class="steps">
        <li>Abra este endereço no <b>Safari</b>.</li>
        <li>Toque em <b>Compartilhar</b> ${icon('share', 'sm')}.</li>
        <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
        <li>Abra o Attom pelo ícone e ative as notificações em Ajustes.</li></ol>`
      : `<ol class="steps">
        <li><b>No PC (Chrome ou Edge):</b> clique no ícone de instalar na barra de endereço, ou menu ⋮ → <b>Instalar Attom</b>.</li>
        <li><b>No Android (Chrome):</b> menu ⋮ → <b>Adicionar à tela inicial</b> → <b>Instalar</b>.</li>
        <li>Depois abra pelo atalho e ative as notificações em Ajustes.</li></ol>`}
      <p class="muted" style="font-size:13px">A instalação só aparece quando o app é aberto por um endereço https:// (ou localhost).</p>`);
  },

  parse() {
    const h = location.hash.replace(/^#\/?/, '') || 'hoje';
    const [route, ...params] = h.split('/').map(decodeURIComponent);
    return { route: Views[route] ? route : 'hoje', params };
  },

  render(nav = false) {
    const { route, params } = this.parse();
    const same = route === this.route && params.join('/') === this.params.join('/');
    const y = window.scrollY;
    this.route = route; this.params = params;
    const main = $('#main');
    const page = document.createElement('div'); page.className = 'page';
    main.innerHTML = ''; main.appendChild(page);
    try { Views[route].render(page, params); }
    catch (e) { console.error(e); page.innerHTML = UI.empty('Algo deu errado', String(e.message || e)); }
    Media.hydrate(page);
    UI.enhance(page);
    UI.glide(page);
    this.refreshChrome();
    Ctx.close(true); Morph.close(true); DatePick.close(true); TimePick.close(true);
    if (nav && !same) { window.scrollTo(0, 0); Reveal.run(page); }
    else { window.scrollTo(0, y); Reveal.stop(); }
    document.title = route === 'hoje' ? 'Attom' : `${Views[route].title} · Attom`;
  },

  go(path) { location.hash = '#/' + path; },

  counts() {
    const d = Store.data, t = todayISO();
    return {
      hoje: eventsOn(t).filter(e => !isDone(e, t)).length || '',
      compras: d.shopping.filter(s => !s.done).length || '',
      estudos: d.topics.filter(x => x.next <= t).length || ''
    };
  },

  // Sidebar and dock are built once; later calls only move the active state and update counts,
  // so navigating never repaints them. Both use the sliding pill from UI.glide.
  refreshChrome() {
    const c = this.counts();
    const sb = $('#sidebar'), install = String(!this.isStandalone());
    if (sb.dataset.install !== install) {
      sb.dataset.install = install;
      sb.dataset.glide = ''; sb.dataset.glideOn = 'active';
      const item = (r, l, i) => `<a class="nav-item" data-r="${r}" href="#/${r}" data-tip="${l}">${icon(i)}<span class="lb">${l}</span><span class="count"></span></a>`;
      sb.innerHTML = `<div class="brand"><img src="icons/icon-192.png" alt=""><span class="lb">Attom</span></div>
        <button class="btn primary sb-add" id="sb-add" data-tip="Adicionar (N)">${icon('plus', 'sm')}<span class="lb">Adicionar</span><span class="kbd lb">N</span></button>
        ${NAV.map(g => `${g.group ? `<div class="nav-group"><span class="lb">${g.group}</span></div>` : ''}${g.items.map(([r, l, i]) => item(r, l, i)).join('')}`).join('')}
        <div class="spacer"></div>
        ${install === 'true' ? `<a class="nav-item" href="javascript:void 0" id="sb-install" data-tip="Instalar app">${icon('download')}<span class="lb">Instalar app</span></a>` : ''}
        ${item('ajustes', 'Ajustes', 'settings')}
        <button class="nav-item" id="sb-rail" data-tip="Expandir menu ([)">${icon('panel')}<span class="lb">Recolher menu</span></button>`;
      $('#sb-add').onclick = () => this.quickAdd();
      $('#sb-rail').onclick = () => this.setRail(!$('.app').classList.contains('rail'));
      const si = $('#sb-install'); if (si) si.onclick = () => this.install();
      this.setRail($('.app').classList.contains('rail'), false);
    }
    $$('[data-r]', sb).forEach(a => {
      a.classList.toggle('active', a.dataset.r === this.route);
      const n = $('.count', a); if (n) n.textContent = c[a.dataset.r] || '';
    });

    const dock = $('#dock');
    if (!dock.firstElementChild) {
      dock.dataset.glide = ''; dock.dataset.glideOn = 'active';
      dock.innerHTML = `
        <a href="#/hoje" data-r="hoje" aria-label="Hoje">${icon('home')}</a>
        <a href="#/calendario" data-r="calendario" aria-label="Calendário">${icon('calendar')}</a>
        <a href="#/foco" data-r="foco" aria-label="Foco">${icon('timer')}</a>
        <button id="dock-menu" aria-label="Todas as seções">${icon('grid')}</button>
        <span class="dock-sep" aria-hidden="true"></span>
        <button class="add" id="dock-add" aria-label="Adicionar">${icon('plus')}</button>`;
      $('#dock-add').onclick = () => this.quickAdd();
      $('#dock-menu').onclick = () => this.menu();
    }
    $$('[data-r]', dock).forEach(a => a.classList.toggle('active', a.dataset.r === this.route));
    $('#dock-menu').classList.toggle('active', !['hoje', 'calendario', 'foco'].includes(this.route));
    UI.glide(sb); UI.glide(dock);
  },

  // Animated sidebar: folds into an icon rail (desktop). Kept per device, not synced.
  setRail(on, save = true) {
    const app = $('.app'); app.classList.toggle('rail', on);
    if (save) localStorage.setItem('attom:rail', on ? '1' : '0');
    $$('#sidebar [data-tip]').forEach(el => { if (on) el.title = el.dataset.tip; else el.removeAttribute('title'); });
    const t = $('#sb-rail .lb'); if (t) t.textContent = on ? 'Expandir menu' : 'Recolher menu';
  },

  menu() {
    const all = NAV.flatMap(g => g.items).concat([['ajustes', 'Ajustes', 'settings']]);
    const s = UI.sheet(`
      <div class="sheet-head"><h2>Attom</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="menu-grid">${all.map(([r, l, i]) => `<a href="#/${r}" class="${this.route === r ? 'active' : ''}">${icon(i)}${l}</a>`).join('')}</div>
      ${!this.isStandalone() ? `<button class="btn block mt" id="m-install">${icon('download', 'sm')} Instalar app neste aparelho</button>` : ''}`);
    $$('.menu-grid a', s.el).forEach(a => a.addEventListener('click', () => s.close()));
    const mi = $('#m-install', s.el); if (mi) mi.onclick = () => { s.close(); this.install(); };
  },

  quickAdd() {
    const opts = [
      ['tarefa', 'Tarefa', 'check'], ['compromisso', 'Compromisso', 'calendar'], ['nota', 'Nota', 'note'],
      ['ideia', 'Ideia', 'bulb'], ['compra', 'Item de compra', 'cart'], ['livro', 'Livro', 'book'],
      ['conteudo', 'Conteúdo de estudo', 'study'], ['agua', `Água +${Store.data.settings.water.cup} ml`, 'drop']
    ];
    const s = UI.sheet(`
      <div class="sheet-head"><h2>Adicionar</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="menu-grid">${opts.map(([k, l, i]) => `<a href="javascript:void 0" data-k="${k}">${icon(i)}${l}</a>`).join('')}</div>`);
    $$('[data-k]', s.el).forEach(a => a.onclick = () => {
      s.close();
      const k = a.dataset.k, sel = this.route === 'calendario' && Views.calendario.sel ? Views.calendario.sel : todayISO();
      if (k === 'tarefa' || k === 'compromisso') Views.calendario.edit(null, { kind: k, date: sel });
      else if (k === 'nota' || k === 'ideia') Views.notas.edit(null, k);
      else if (k === 'compra') Views.compras.edit(null);
      else if (k === 'livro') Views.livros.edit(null);
      else if (k === 'conteudo') Views.estudos.editTopic(null);
      else if (k === 'agua') Views.dieta.addWater(Store.data.settings.water.cup);
    });
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
