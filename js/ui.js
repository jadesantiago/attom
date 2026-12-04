/* ============ UI helpers ============ */
const Views = {};
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function $(sel, root = document) { return root.querySelector(sel); }
function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

/* Quick choices in the task editor; anything else goes through "Outro" */
const REM_QUICK = [[0, 'Na hora'], [10, '10 min'], [60, '1 h']];

const UI = {
  toast(msg, action) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action.label)}</button>` : ''}`;
    if (action) el.querySelector('button').onclick = () => { action.fn(); el.remove(); };
    box.appendChild(el);
    setTimeout(() => el.remove(), action ? 5000 : 2600);
  },

  /* Opens a sheet (bottom sheet on mobile, dialog on desktop). Returns {el, close}. */
  sheet(html, opts = {}) {
    const root = document.getElementById('sheet-root');
    const bd = document.createElement('div'); bd.className = 'backdrop';
    const sh = document.createElement('div');
    sh.className = 'sheet ' + (opts.cls || '');
    sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
    sh.innerHTML = html;
    root.append(bd, sh);
    UI.enhance(sh);
    UI.glide(sh);
    document.body.style.overflow = 'hidden';
    const close = () => {
      Morph.close(true); DatePick.close(true); TimePick.close(true);
      bd.remove(); sh.remove();
      if (!root.children.length) document.body.style.overflow = '';
      opts.onClose && opts.onClose();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = e => { if (e.key === 'Escape' && root.lastElementChild === sh && !Morph.el && !DatePick.el && !TimePick.el) close(); };
    document.addEventListener('keydown', onKey);
    if (!opts.sticky) bd.onclick = close;
    UI.dragToClose(sh, bd, close);
    $$('[data-close]', sh).forEach(b => b.onclick = close);
    const first = sh.querySelector('input:not([type=checkbox]):not([type=file]):not([type=hidden]), textarea');
    if (first && !opts.noFocus && window.innerWidth > 700) setTimeout(() => first.focus(), 50);
    return { el: sh, close };
  },

  /* Bottom sheets on the phone: pull down to dismiss. Starts only when the sheet is scrolled to the
     top and the finger moves mostly downward, so scrolling the content still works. */
  dragToClose(sh, bd, close) {
    const phone = () => !matchMedia('(min-width: 700px)').matches && !sh.classList.contains('full');
    let y0 = 0, x0 = 0, t0 = 0, dy = 0, state = null;
    sh.addEventListener('touchstart', e => {
      if (!phone() || e.touches.length !== 1 || Morph.el || DatePick.el || TimePick.el) { state = 'no'; return; }
      if (e.target.closest('input[type=range], .dayblocks, .sw, textarea')) { state = 'no'; return; }
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now(); dy = 0;
      state = sh.scrollTop <= 0 ? null : 'no';
    }, { passive: true });
    sh.addEventListener('touchmove', e => {
      if (state === 'no') return;
      const ny = e.touches[0].clientY - y0, nx = e.touches[0].clientX - x0;
      if (state === null) {
        if (Math.abs(ny) < 6 && Math.abs(nx) < 6) return;
        if (ny <= 0 || Math.abs(nx) > ny) { state = 'no'; return; }
        state = 'drag';
        sh.style.animation = 'none'; sh.style.transition = 'none'; bd.style.transition = 'none';
        if (document.activeElement && sh.contains(document.activeElement)) document.activeElement.blur();
      }
      e.preventDefault();
      dy = Math.max(0, ny);
      sh.style.transform = `translateY(${dy}px)`;
      bd.style.opacity = String(Math.max(0, 1 - dy / (sh.offsetHeight * 1.1)));
    }, { passive: false });
    const end = () => {
      if (state !== 'drag') { state = null; return; }
      state = null;
      const v = dy / Math.max(1, performance.now() - t0), h = sh.offsetHeight;
      if (dy > Math.min(140, h * 0.35) || (v > 0.5 && dy > 30)) {
        sh.style.transition = 'transform .24s cubic-bezier(0.32, 0.72, 0, 1)'; bd.style.transition = 'opacity .24s';
        sh.style.transform = `translateY(${h + 20}px)`; bd.style.opacity = '0';
        if (navigator.vibrate) navigator.vibrate(8);
        setTimeout(close, 230);
      } else {
        sh.style.transition = 'transform .42s var(--spring)'; bd.style.transition = 'opacity .3s';
        sh.style.transform = ''; bd.style.opacity = '';
      }
    };
    sh.addEventListener('touchend', end);
    sh.addEventListener('touchcancel', end);
  },

  confirm(msg, okLabel = 'Excluir') {
    return new Promise(res => {
      const s = UI.sheet(`
        <div class="sheet-head"><h2>Tem certeza?</h2></div>
        <p class="muted">${esc(msg)}</p>
        <div class="sheet-foot"><button class="btn" data-no>Cancelar</button><button class="btn primary" data-yes>${esc(okLabel)}</button></div>`,
        { onClose: () => res(false) });
      $('[data-no]', s.el).onclick = () => s.close();
      $('[data-yes]', s.el).onclick = () => { res(true); s.close(); };
    });
  },

  head(title, sub = '', actions = '') {
    return `<div class="head"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="actions">${actions}</div></div>`;
  },

  empty(title, text, btn = '') {
    return `<div class="empty"><b>${esc(title)}</b>${esc(text)}${btn ? `<div>${btn}</div>` : ''}</div>`;
  },

  switchHTML(name, checked) {
    return `<label class="switch"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span></span></label>`;
  },

  tagChips(selected, name = 'tag') {
    return `<div class="chips" data-chips="${name}">${Object.entries(TAGS).map(([k, v]) =>
      `<button type="button" class="chip ${selected === k ? 'on' : ''}" data-val="${k}"><span class="dot ${k}"></span>${v}</button>`).join('')}</div>`;
  },

  /* Reminder chooser: on/off switch + multiple offsets */
  reminderBox(remind, list, hasTime = true) {
    const set = new Set(list || []);
    const custom = (list || []).filter(m => !REM_QUICK.some(o => o[0] === m));
    const lab = m => m >= 1440 && m % 1440 === 0 ? `${m / 1440} ${m === 1440 ? 'dia' : 'dias'}` : m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`;
    return `<div class="rem-box" data-rem>
      <div class="rem-top"><span class="rem-t">${icon('bell', 'sm')}Lembrar antes</span>${UI.switchHTML('remind', remind && hasTime)}</div>
      <div data-rem-opts class="${remind && hasTime ? '' : 'hidden'}">
        <div class="chips rem-chips">${REM_QUICK.map(([m, l]) =>
          `<button type="button" class="chip ${set.has(m) ? 'on' : ''}" data-min="${m}">${l}</button>`).join('')}
          ${custom.map(m => `<button type="button" class="chip on" data-min="${m}">${lab(m)}</button>`).join('')}
          <button type="button" class="chip ghost" data-rem-other>${icon('plus', 'sm')}Outro</button>
          <label class="rem-other hidden"><input type="number" min="1" max="10080" inputmode="numeric" placeholder="0" data-rem-custom aria-label="Minutos antes"><span>min</span></label>
        </div>
      </div>
    </div>`;
  },
  bindReminderBox(root) {
    const box = $('[data-rem]', root); if (!box) return;
    const sw = $('input[name=remind]', box);
    sw.onchange = () => {
      $('[data-rem-opts]', box).classList.toggle('hidden', !sw.checked);
      if (sw.checked) Reminders.ensurePermission();
    };
    const bindChip = c => c.onclick = () => c.classList.toggle('on');
    $$('[data-min]', box).forEach(bindChip);
    const other = $('[data-rem-other]', box), wrap = $('.rem-other', box), inp = $('[data-rem-custom]', box);
    const lab = m => m >= 1440 && m % 1440 === 0 ? `${m / 1440} ${m === 1440 ? 'dia' : 'dias'}` : m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`;
    const commit = () => {
      const v = parseInt(inp.value, 10);
      wrap.classList.add('hidden'); other.classList.remove('hidden'); inp.value = '';
      if (!v || v < 1) return;
      const has = $(`[data-min="${v}"]`, box);
      if (has) { has.classList.add('on'); return; }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip on'; b.dataset.min = v;
      b.textContent = lab(v); bindChip(b); other.before(b);
    };
    other.onclick = () => { other.classList.add('hidden'); wrap.classList.remove('hidden'); inp.focus(); };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') { e.stopPropagation(); inp.value = ''; commit(); } };
    inp.onblur = commit;
  },
  readReminderBox(root) {
    const box = $('[data-rem]', root); if (!box) return { remind: false, reminders: [] };
    const remind = $('input[name=remind]', box).checked;
    const reminders = $$('[data-min].on', box).map(b => +b.dataset.min).sort((a, b) => a - b);
    return { remind: remind && reminders.length > 0, reminders };
  },

  bindChips(root, name, multi = false) {
    const wrap = $(`[data-chips="${name}"]`, root); if (!wrap) return;
    $$('.chip', wrap).forEach(c => c.onclick = () => {
      if (!multi) $$('.chip', wrap).forEach(x => x !== c && x.classList.remove('on'));
      c.classList.toggle('on', multi ? !c.classList.contains('on') : true);
    });
  },
  /* Sliding indicator (beUI Tabs / Dock / sidebar pill), for every .seg and every [data-glide].
     The selected child carries class "on" (or data-glide-on="sel" / "active").
     Pages are rebuilt on each render, so the last position of each group (by id) is kept and the
     indicator springs from there; groups that live on (dock, sidebar) follow class changes and resizes. */
  glidePos: {},
  glide(root = document) {
    const SEL = '.seg, [data-glide]';
    const list = $$(SEL, root);
    if (root.matches && root.matches(SEL)) list.unshift(root);
    list.forEach(wrap => {
      if (wrap._glideInd && wrap.contains(wrap._glideInd)) return;
      (wrap._glideObs || []).forEach(o => o.disconnect());
      const cls = wrap.dataset.glideOn || 'on', key = wrap.id || '';
      const ind = document.createElement('i');
      ind.className = 'glide'; ind.setAttribute('aria-hidden', 'true');
      wrap.prepend(ind); wrap._glideInd = ind; wrap.classList.add('has-glide');
      const current = () => $(`:scope > .${cls}`, wrap);
      const set = (p, animate) => {
        if (!animate) ind.style.transition = 'none';
        Object.assign(ind.style, { opacity: 1, width: p.w + 'px', height: p.h + 'px', transform: `translate(${p.x}px, ${p.y}px)` });
        if (!animate) { void ind.offsetWidth; ind.style.transition = ''; }
      };
      const place = animate => {
        const on = current();
        if (!on || !on.offsetWidth) { ind.style.opacity = 0; return; }
        const p = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
        set(p, animate && ind.style.opacity === '1');
        if (key) UI.glidePos[key] = p;
      };
      const prev = key && UI.glidePos[key], on = current();
      if (prev && on) {
        // start where the old indicator was; hold the new label's color until the pill arrives
        on.classList.add('glide-hold'); set(prev, false);
        place(true); on.classList.remove('glide-hold');
      } else place(false);
      wrap._glide = place;
      const mo = new MutationObserver(m => { if (m.some(x => x.target !== wrap && x.target !== ind)) place(true); });
      mo.observe(wrap, { subtree: true, attributes: true, attributeFilter: ['class'] });
      let size = wrap.offsetWidth + 'x' + wrap.offsetHeight;
      const ro = new ResizeObserver(() => {            // sidebar folding, window resize: follow without springing
        const s = wrap.offsetWidth + 'x' + wrap.offsetHeight;
        if (s !== size) { size = s; place(false); }
      });
      ro.observe(wrap);
      if (!wrap._glideEnd) {                            // settle exactly once the wrap's own size transition ends
        wrap._glideEnd = e => { if (e.target === wrap && wrap._glide) wrap._glide(false); };
        wrap.addEventListener('transitionend', wrap._glideEnd);
      }
      wrap._glideObs = [mo, ro];
    });
  },
  glideRefresh() { $$('.has-glide').forEach(w => w._glide && w._glide(false)); },

  /* Checkbox draw-on (beUI Checkbox): the click is seen before the handler re-renders,
     then the same box in the new DOM draws its checkmark if it just turned on. */
  watchChecks() {
    document.addEventListener('click', e => {
      const btn = e.target.closest('button, [role=button]');
      const chk = e.target.closest('.check') || (btn && $('.check', btn));
      if (!chk) return;
      const host = [chk, ...(btn && btn.contains(chk) ? [btn] : [])].find(el => Object.keys(el.dataset).length);
      if (!host) return;
      const [k, v] = Object.entries(host.dataset)[0];
      const attr = `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`;
      const sel = host === chk ? `.check${attr}` : `${attr} .check`;
      const was = chk.classList.contains('on');
      setTimeout(() => {
        const now = $(sel);
        if (now && !was && now.classList.contains('on')) {
          now.classList.remove('draw'); void now.offsetWidth; now.classList.add('draw');
        }
      }, 0);
    }, true);
  },

  /* Swap native controls for the app's own: every select.select becomes a morph select and every
     date input a popover calendar. The native element stays (hidden) and keeps the value, so forms,
     .value reads and change handlers work unchanged. */
  enhance(root) {
    $$('select.select', root).forEach(s => Morph.attach(s));
    $$('input[type=date]', root).forEach(i => DatePick.attach(i));
    $$('input[type=time]', root).forEach(i => TimePick.attach(i));
  },

  chipVal(root, name) { const c = $(`[data-chips="${name}"] .chip.on`, root); return c ? c.dataset.val : null; },
  chipVals(root, name) { return $$(`[data-chips="${name}"] .chip.on`, root).map(c => c.dataset.val); },

  form(root) {
    const o = {};
    $$('[name]', root).forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'number') o[el.name] = el.value === '' ? '' : Number(el.value);
      else o[el.name] = el.value.trim();
    });
    return o;
  },

  ring(pct, size = 44, stroke = 5, color = 'var(--ink)') {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.min(1, Math.max(0, pct)));
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg);flex:none">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--card-2)" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>`;
  },

  pickFile(accept) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
      i.onchange = () => res(i.files[0] || null); i.click();
    });
  },

  download(name, text, type = 'application/json') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
};

/* Smooth page scrolling (beUI Smooth Scroll, Lenis-style): the wheel sets a target and the page
   eases toward it every frame. Mouse and trackpad only; touch keeps the phone's native momentum.
   Anything that scrolls on its own (sheets, text areas, lists) and pinch-zoom keep native scrolling. */
const Smooth = {
  y: 0, target: 0, raf: 0, setY: 0, t: 0,
  init() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    this.y = this.target = scrollY;
    addEventListener('wheel', e => this.wheel(e), { passive: false });
    addEventListener('scroll', () => { if (!this.raf) this.y = this.target = scrollY; }, { passive: true });
  },
  max() { return Math.max(0, document.documentElement.scrollHeight - innerHeight); },
  ownScroll(el, dy) {
    for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY) || el.scrollHeight <= el.clientHeight + 1) continue;
      if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
    }
    return false;
  },
  wheel(e) {
    if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (document.body.style.overflow === 'hidden') return;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    if (this.ownScroll(e.target, dy)) return;
    e.preventDefault();
    if (!this.raf) { this.y = this.target = scrollY; this.setY = scrollY; this.t = performance.now(); }
    this.target = Math.max(0, Math.min(this.max(), this.target + dy));
    if (!this.raf) this.raf = requestAnimationFrame(t => this.step(t));
  },
  step(now) {
    if (Math.abs(scrollY - this.setY) > 2) return this.stop();   // something else moved the page (navigation, keys)
    const dt = Math.min(64, now - this.t); this.t = now;
    this.target = Math.min(this.target, this.max());
    this.y += (this.target - this.y) * (1 - Math.pow(0.9, dt / 16.67));   // lerp 0.1 per 60 Hz frame
    if (Math.abs(this.target - this.y) < 0.5) this.y = this.target;
    scrollTo(0, this.y); this.setY = scrollY;
    this.raf = this.y === this.target ? 0 : requestAnimationFrame(t => this.step(t));
  },
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.y = this.target = scrollY; }
};

/* Context menu (beUI Context Menu): grows from the pointer on right-click, long-press or Shift+F10.
   items: [{ label, icon, danger, onSelect } | { sep: true } | { heading }] */
const Ctx = {
  el: null, openedAt: 0, longAt: 0,
  open(x, y, items, title = 'Ações') {
    this.close(true);
    const m = document.createElement('div');
    m.className = 'ctx'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', title);
    m.innerHTML = items.map((it, i) => it.sep ? '<div class="ctx-sep" role="separator"></div>'
      : it.heading ? `<div class="ctx-label">${esc(it.heading)}</div>`
      : `<button type="button" role="menuitem" class="ctx-item ${it.danger ? 'danger' : ''}" data-i="${i}" tabindex="-1">${it.icon ? icon(it.icon, 'sm') : ''}<span>${esc(it.label)}</span></button>`).join('');
    document.body.appendChild(m);
    // place at the pointer, flipped to stay on screen; the menu grows out of that corner
    const r = m.getBoundingClientRect(), pad = 8;
    const left = x + r.width > innerWidth - pad ? Math.max(pad, x - r.width) : x;
    const top = y + r.height > innerHeight - pad ? Math.max(pad, y - r.height) : y;
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m.style.transformOrigin = `${x - left}px ${y - top}px`;
    this.el = m; this.openedAt = Date.now(); this.items = items;
    const btns = $$('.ctx-item', m);
    const focus = i => btns[(i + btns.length) % btns.length].focus();
    m.addEventListener('click', e => {
      const b = e.target.closest('.ctx-item'); if (!b) return;
      const it = items[+b.dataset.i]; this.close(); it.onSelect && it.onSelect();
    });
    m.addEventListener('keydown', e => {
      const i = btns.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); focus(i + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); focus(i < 0 ? -1 : i - 1); }
      else if (e.key === 'Home') { e.preventDefault(); focus(0); }
      else if (e.key === 'End') { e.preventDefault(); focus(-1); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); this.close(); }
      else if (e.key.length === 1) {               // typeahead
        const k = e.key.toLowerCase(), j = btns.findIndex((b, n) => n > i && b.textContent.trim().toLowerCase().startsWith(k));
        const j2 = j >= 0 ? j : btns.findIndex(b => b.textContent.trim().toLowerCase().startsWith(k));
        if (j2 >= 0) focus(j2);
      }
    });
    if (btns.length) btns[0].focus({ preventScroll: true });
    setTimeout(() => {
      this._out = e => { if (!m.contains(e.target)) this.close(); };
      document.addEventListener('pointerdown', this._out, true);
      addEventListener('scroll', this._out2 = () => this.close(), { passive: true, once: true });
      addEventListener('resize', this._out2, { once: true });
    }, 0);
  },
  close(now = false) {
    const m = this.el; if (!m) return;
    this.el = null;
    document.removeEventListener('pointerdown', this._out, true);
    removeEventListener('scroll', this._out2); removeEventListener('resize', this._out2);
    if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) return m.remove();
    m.classList.add('out'); setTimeout(() => m.remove(), 140);
  },
  /* Attach to an element: getItems() returns the items (or null for no menu). */
  bind(el, getItems, title) {
    const openAt = (x, y) => { const it = getItems(); if (it && it.length) { Reminders.vibrate([10]); this.open(x, y, it, title); } };
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (Date.now() - this.longAt < 700) return;            // Android fires this after our long-press
      openAt(e.clientX, e.clientY);
    });
    let timer = null, sx = 0, sy = 0, fired = false;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      fired = false; sx = e.clientX; sy = e.clientY;
      timer = setTimeout(() => { fired = true; this.longAt = Date.now(); openAt(sx, sy); }, 480);
    });
    const cancel = () => clearTimeout(timer);
    el.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) cancel(); });
    el.addEventListener('pointerup', cancel); el.addEventListener('pointercancel', cancel);
    el.addEventListener('click', e => { if (fired) { e.preventDefault(); e.stopImmediatePropagation(); fired = false; } }, true);
    el.addEventListener('keydown', e => {
      if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
        e.preventDefault(); const r = el.getBoundingClientRect(); openAt(r.left + 16, r.top + r.height / 2);
      }
    });
    // visible trigger for people who don't know about right-click / long-press
    const more = $('[data-ctx-more]', el);
    if (more) more.addEventListener('click', e => {
      e.stopPropagation(); const r = more.getBoundingClientRect(); openAt(r.right - 4, r.bottom + 4);
    });
  }
};

/* Scroll reveal (beUI Scroll Reveal): after a screen opens, blocks below the fold slide up 16px out of
   an 8px blur as they enter the viewport, once, lightly staggered. Blocks already on screen and
   re-renders after an action never animate, so nothing flashes. */
const Reveal = {
  SEL: '.task, .tl-item, .row, .note-card, .proj, .ex-row, .hl, .shop-item, .card, .water-card, .glance, .err, .subj-grid, .month, .countdown, .h2, .section-label, .empty, .shelf, .grid.cards > *',
  io: null,
  run(root) {
    this.stop();
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const all = $$(this.SEL, root).filter(el => !el.parentElement.closest(this.SEL));
    const late = all.filter(el => { const r = el.getBoundingClientRect(); return r.height && r.top > innerHeight - 16; });
    if (!late.length) return;
    late.forEach(el => el.classList.add('reveal'));
    this.io = new IntersectionObserver(entries => {
      let n = 0;
      entries.filter(e => e.isIntersecting).forEach(e => {
        const el = e.target; this.io.unobserve(el);
        el.style.setProperty('--d', Math.min(n++, 5) * 60 + 'ms');
        el.classList.add('in');
        const done = ev => {
          if (ev.target !== el || ev.propertyName !== 'opacity') return;
          el.classList.remove('reveal', 'in'); el.style.removeProperty('--d'); el.removeEventListener('transitionend', done);
        };
        el.addEventListener('transitionend', done);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    late.forEach(el => this.io.observe(el));
  },
  stop() { if (this.io) { this.io.disconnect(); this.io = null; } }
};

/* Morph select (beUI Morph Select): the trigger grows into the list as one surface, then folds back.
   Attached to every select.select by UI.enhance; the native select stays hidden and keeps the value. */
const Morph = {
  el: null, sel: null,
  attach(sel) {
    if (sel._btn) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'mselect';
    btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    if (sel.style.cssText) btn.style.cssText = sel.style.cssText;
    const lab = (sel.closest('.field') && $(':scope > label', sel.closest('.field'))) || (sel.closest('.setting') && $('.t', sel.closest('.setting')));
    const name = lab ? lab.textContent.trim() : '';
    btn.innerHTML = `<span class="mv"></span>${icon('down', 'sm')}`;
    sel.after(btn); sel.hidden = true; sel.tabIndex = -1;
    const sync = () => {
      const o = sel.options[sel.selectedIndex];
      $('.mv', btn).textContent = o ? o.text : '';
      btn.setAttribute('aria-label', (name ? name + ': ' : '') + (o ? o.text : ''));
    };
    sel._btn = btn; sel._sync = sync; sync();
    sel.addEventListener('change', sync);
    btn.addEventListener('click', () => this.sel === sel ? this.close() : this.open(sel));
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.open(sel); } });
  },
  open(sel) {
    this.close(true);
    const btn = sel._btn, r = btn.getBoundingClientRect(), cur = sel.selectedIndex, opts = [...sel.options];
    const p = document.createElement('div');
    p.className = 'morph';
    p.innerHTML = `<div class="mh"><span class="mv"></span>${icon('down', 'sm')}</div>
      <div class="ml" role="listbox" aria-label="${esc(btn.getAttribute('aria-label') || '')}">${opts.map((o, i) =>
        `<button type="button" role="option" class="mi ${i === cur ? 'on' : ''}" aria-selected="${i === cur}" data-i="${i}" tabindex="-1" ${o.disabled ? 'disabled' : ''}><span>${esc(o.text)}</span>${icon('check', 'sm')}</button>`).join('')}</div>`;
    $('.mh .mv', p).textContent = opts[cur] ? opts[cur].text : '';
    p.style.minWidth = r.width + 'px';
    document.body.appendChild(p);
    // measure the open size, then start from the trigger's box and grow into it
    const W = Math.min(Math.max(r.width, p.offsetWidth), innerWidth - 16), full = p.offsetHeight;
    const below = innerHeight - r.top - 8, above = r.bottom - 8;
    const up = full > below && above > below, H = Math.min(full, up ? above : below);
    const ml = $('.ml', p), onEl = $('.mi.on', p);
    if (onEl && H < full) { p.style.height = H + 'px'; ml.scrollTop = onEl.offsetTop - ml.offsetTop - (ml.clientHeight - onEl.offsetHeight) / 2; }
    Object.assign(p.style, { minWidth: '0', width: r.width + 'px', height: r.height + 'px', left: Math.max(8, Math.min(r.left, innerWidth - W - 8)) + 'px' });
    if (up) { p.classList.add('up'); p.style.bottom = (innerHeight - r.bottom) + 'px'; } else p.style.top = r.top + 'px';
    btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    void p.offsetWidth;
    p.classList.add('open');
    Object.assign(p.style, { width: W + 'px', height: H + 'px' });
    this.el = p; this.sel = sel;

    const items = $$('.mi:not(:disabled)', p);
    const focus = b => b && b.focus();
    p.addEventListener('click', e => {
      const b = e.target.closest('.mi'); if (b) return this.pick(+b.dataset.i);
      if (e.target.closest('.mh')) this.close();
    });
    p.addEventListener('keydown', e => {
      const i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); focus(items[Math.min(items.length - 1, i + 1)]); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); focus(items[Math.max(0, i - 1)]); }
      else if (e.key === 'Home') { e.preventDefault(); focus(items[0]); }
      else if (e.key === 'End') { e.preventDefault(); focus(items[items.length - 1]); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); this.close(); }
      else if (e.key.length === 1 && e.key !== ' ') {          // typeahead
        const k = e.key.toLowerCase(), hit = b => b.textContent.trim().toLowerCase().startsWith(k);
        focus(items.find((b, n) => n > i && hit(b)) || items.find(hit));
      }
    });
    const start = items.find(b => +b.dataset.i === cur) || items[0];
    if (start) start.focus({ preventScroll: true });
    setTimeout(() => {
      if (this.el !== p) return;
      this._out = e => { if (!p.contains(e.target) && !btn.contains(e.target)) this.close(); };
      this._scroll = e => { if (!(e.target instanceof Node) || !p.contains(e.target)) this.close(true); };
      this._resize = () => this.close(true);
      document.addEventListener('pointerdown', this._out, true);
      addEventListener('scroll', this._scroll, true);
      addEventListener('resize', this._resize);
    }, 0);
  },
  pick(i) {
    const sel = this.sel, p = this.el; if (!sel) return;
    const changed = sel.selectedIndex !== i;
    sel.selectedIndex = i; sel._sync();
    $('.mh .mv', p).textContent = sel.options[i].text;
    $$('.mi', p).forEach(b => { const on = +b.dataset.i === i; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    this.close();
    if (changed) sel.dispatchEvent(new Event('change', { bubbles: true }));
  },
  close(now = false) {
    const p = this.el; if (!p) return;
    const btn = this.sel._btn;
    this.el = this.sel = null;
    document.removeEventListener('pointerdown', this._out, true);
    removeEventListener('scroll', this._scroll, true); removeEventListener('resize', this._resize);
    btn.setAttribute('aria-expanded', 'false');
    btn.classList.remove('open');            // the folding panel still covers it, and it can take focus again
    if (p.contains(document.activeElement) && btn.isConnected) btn.focus({ preventScroll: true });
    const done = () => p.remove();
    if (now || !btn.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    const r = btn.getBoundingClientRect();
    p.classList.remove('open'); p.classList.add('closing');
    Object.assign(p.style, { width: r.width + 'px', height: r.height + 'px' });
    setTimeout(done, 240);
  }
};

/* Date picker (beUI Date Range Picker, single mode): a popover calendar that closes on pick.
   Attached to every input[type=date] by UI.enhance; the input becomes hidden and keeps the ISO value. */
const DatePick = {
  el: null, inp: null, view: '', focus: '', mode: 'days',
  label(iso) { const d = parseISO(iso); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; },
  attach(inp) {
    if (inp._dpBtn) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'dselect';
    btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = `${icon('calendar', 'sm')}<span class="dv"></span>${icon('down', 'sm')}`;
    const lab = inp.closest('.field') && $(':scope > label', inp.closest('.field'));
    const name = lab ? lab.textContent.trim() : 'Data';
    inp.after(btn); inp.type = 'hidden';
    const sync = () => {
      const v = inp.value;
      $('.dv', btn).textContent = v ? this.label(v) : 'Sem data';
      btn.classList.toggle('empty', !v);
      btn.setAttribute('aria-label', `${name}: ${v ? fmtDate(v) + ' de ' + v.slice(0, 4) : 'sem data'}`);
    };
    inp._dpBtn = btn; inp._sync = sync; sync();
    btn.addEventListener('click', () => this.inp === inp ? this.close() : this.open(inp));
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); this.open(inp); } });
  },
  open(inp) {
    this.close(true);
    const btn = inp._dpBtn, v = inp.value || todayISO();
    this.inp = inp; this.focus = v; this.view = v.slice(0, 7); this.mode = 'days';
    const p = document.createElement('div');
    p.className = 'dp'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Escolher data');
    document.body.appendChild(p); this.el = p;
    this.draw();
    const r = btn.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
    const below = innerHeight - r.bottom - 8, up = h + 6 > below && r.top - 8 > below;
    const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
    p.style.left = left + 'px';
    p.style.top = (up ? Math.max(8, r.top - h - 6) : Math.max(8, Math.min(r.bottom + 6, innerHeight - h - 8))) + 'px';
    p.style.transformOrigin = `${Math.min(w, Math.max(0, r.left + 24 - left))}px ${up ? '100%' : '0'}`;
    btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    p.addEventListener('click', e => this.onClick(e));
    p.addEventListener('keydown', e => this.onKey(e));
    this.focusDay();
    setTimeout(() => {
      if (this.el !== p) return;
      this._out = e => { if (!p.contains(e.target) && !btn.contains(e.target)) this.close(); };
      this._scroll = e => { if (!(e.target instanceof Node) || !p.contains(e.target)) this.close(true); };
      this._resize = () => this.close(true);
      document.addEventListener('pointerdown', this._out, true);
      addEventListener('scroll', this._scroll, true);
      addEventListener('resize', this._resize);
    }, 0);
  },
  draw(dir = 0) {
    const p = this.el, t = todayISO(), [y, m] = this.view.split('-').map(Number);
    const nav = (n, a, b) => `<div class="dp-nav"><button type="button" class="icon-btn plain sm" data-step="-${n}" aria-label="${a}">${icon('left', 'sm')}</button><button type="button" class="icon-btn plain sm" data-step="${n}" aria-label="${b}">${icon('right', 'sm')}</button></div>`;
    const foot = `<div class="dp-foot"><button type="button" class="btn sm ghost" data-today>Hoje</button>${this.inp.required ? '' : '<button type="button" class="btn sm ghost" data-clear>Limpar</button>'}</div>`;
    if (this.mode === 'months') {
      p.innerHTML = `<div class="dp-head"><button type="button" class="dp-title" data-mode aria-label="Voltar aos dias">${y}${icon('down', 'sm')}</button>${nav(12, 'Ano anterior', 'Próximo ano')}</div>
        <div class="dp-months ${dir ? (dir > 0 ? 'nx' : 'pv') : ''}" data-glide data-glide-on="sel">${MONTHS.map((n, i) => {
          const ym = `${y}-${pad(i + 1)}`;
          return `<button type="button" data-m="${i}" class="${i + 1 === m ? 'sel' : ''} ${ym === t.slice(0, 7) ? 'today' : ''}">${n.slice(0, 3)}</button>`;
        }).join('')}</div>${foot}`;
      UI.glide(p);
      return;
    }
    const first = new Date(y, m - 1, 1), start = addDays(toISO(first), -first.getDay());
    const sel = this.inp.value, min = this.inp.min || '', max = this.inp.max || '';
    const name = MONTHS[m - 1];
    p.innerHTML = `<div class="dp-head"><button type="button" class="dp-title" data-mode aria-label="Escolher mês e ano">${name[0].toUpperCase() + name.slice(1)} ${y}${icon('down', 'sm')}</button>${nav(1, 'Mês anterior', 'Próximo mês')}</div>
      <div class="dp-dow" aria-hidden="true">${DOW1.map(x => `<span>${x}</span>`).join('')}</div>
      <div class="dp-grid ${dir ? (dir > 0 ? 'nx' : 'pv') : ''}" data-glide data-glide-on="sel">${[...Array(42)].map((_, i) => {
        const c = addDays(start, i);
        if (c.slice(0, 7) !== this.view) return '<span class="blank"></span>';
        const dis = (min && c < min) || (max && c > max);
        return `<button type="button" data-d="${c}" class="${c === sel ? 'sel' : ''} ${c === t ? 'today' : ''}" tabindex="${c === this.focus ? 0 : -1}" ${dis ? 'disabled' : ''} aria-label="${fmtDate(c)}${c === t ? ', hoje' : ''}" aria-pressed="${c === sel}">${+c.slice(8)}</button>`;
      }).join('')}</div>${foot}`;
    UI.glide(p);
  },
  onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.d) return this.pick(b.dataset.d, b);
    if (b.dataset.step) {
      const [y, m] = this.view.split('-').map(Number), n = +b.dataset.step;
      this.view = toISO(new Date(y, m - 1 + n, 1)).slice(0, 7);
      this.focus = this.clampDay(this.focus);
      this.draw(Math.sign(n)); $(`[data-step="${n}"]`, this.el).focus({ preventScroll: true });
      return;
    }
    if ('mode' in b.dataset) { this.mode = this.mode === 'days' ? 'months' : 'days'; this.draw(); $('[data-mode]', this.el).focus({ preventScroll: true }); return; }
    if (b.dataset.m) {
      $$('[data-m]', this.el).forEach(x => x.classList.toggle('sel', x === b));
      this.view = `${this.view.slice(0, 4)}-${pad(+b.dataset.m + 1)}`;
      this.focus = this.clampDay(this.focus);
      setTimeout(() => { if (!this.el) return; this.mode = 'days'; this.draw(); this.focusDay(); }, 160);
      return;
    }
    if ('today' in b.dataset) return this.pick(todayISO());
    if ('clear' in b.dataset) return this.pick('');
  },
  clampDay(iso) {
    const [y, m] = this.view.split('-').map(Number), last = new Date(y, m, 0).getDate();
    return `${this.view}-${pad(Math.min(+iso.slice(8), last))}`;
  },
  onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return this.close(); }
    if (e.key === 'Tab') {                                     // keep focus inside the popover
      const f = $$('button:not(:disabled)', this.el).filter(x => x.tabIndex !== -1);
      const i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      return;
    }
    if (!e.target.closest('[data-d]')) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step) { e.preventDefault(); this.moveFocus(addDays(this.focus, step)); }
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const d = parseISO(this.focus); d.setDate(1); d.setMonth(d.getMonth() + (e.key === 'PageUp' ? -1 : 1));
      this.view = toISO(d).slice(0, 7); this.moveFocus(this.clampDay(this.focus));
    }
  },
  moveFocus(iso) {
    const old = this.view; this.focus = iso;
    if (iso.slice(0, 7) !== this.view || $(`[data-d="${iso}"]`, this.el) === null) { this.view = iso.slice(0, 7); this.draw(iso.slice(0, 7) > old ? 1 : -1); }
    else $$('[data-d]', this.el).forEach(x => x.tabIndex = x.dataset.d === iso ? 0 : -1);
    this.focusDay();
  },
  focusDay() {
    const b = this.el && ($(`[data-d="${this.focus}"]`, this.el) || $('[data-step]', this.el));
    if (b) b.focus({ preventScroll: true });
  },
  pick(iso, b) {
    const inp = this.inp, p = this.el;
    if (b) $$('.dp-grid > button', p).forEach(x => x.classList.toggle('sel', x === b));
    const changed = inp.value !== iso;
    inp.value = iso; inp._sync();
    if (changed) { inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
    setTimeout(() => { if (this.el === p) this.close(); }, b ? 220 : 0);   // let the pill land first
  },
  close(now = false) {
    const p = this.el; if (!p) return;
    const btn = this.inp._dpBtn;
    this.el = this.inp = null;
    document.removeEventListener('pointerdown', this._out, true);
    removeEventListener('scroll', this._scroll, true); removeEventListener('resize', this._resize);
    btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');
    if (p.contains(document.activeElement) && btn.isConnected) btn.focus({ preventScroll: true });
    if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) return p.remove();
    p.classList.add('out'); setTimeout(() => p.remove(), 140);
  }
};

/* Fluid slider (beUI Fluid Range Slider): no thumb; the fill slides under the label and value and
   flips their color where it passes. Drag, tap, or arrow keys; touch only takes horizontal drags. */
const Fluid = {
  html({ id, label, value = 0, min = 0, max = 100, step = 1, format = v => v + '%' }) {
    const row = `<div class="fl-row"><span class="fl-l">${esc(label)}</span><span class="fl-v">${esc(format(value))}</span></div>`;
    return `<div class="fluid" id="${id}" role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}" aria-valuetext="${esc(format(value))}"
      data-min="${min}" data-max="${max}" data-step="${step}" style="--p:${(value - min) / (max - min) * 100}%">${row}<div class="fl-fill" aria-hidden="true">${row}</div></div>`;
  },
  bind(el, { format = v => v + '%', onInput, onChange } = {}) {
    const min = +el.dataset.min, max = +el.dataset.max, step = +el.dataset.step || 1;
    let v = +el.getAttribute('aria-valuenow');
    const set = (nv, commit) => {
      nv = Math.min(max, Math.max(min, Math.round(nv / step) * step));
      if (nv !== v) {
        v = nv;
        el.style.setProperty('--p', (v - min) / (max - min) * 100 + '%');
        $$('.fl-v', el).forEach(s => s.textContent = format(v));
        el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', format(v));
        onInput && onInput(v);
      }
      if (commit) onChange && onChange(v);
    };
    const at = x => { const r = el.getBoundingClientRect(); return min + (x - r.left) / r.width * (max - min); };
    let drag = null;
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      drag = { x: e.clientX, y: e.clientY, from: v, live: e.pointerType !== 'touch' };
      if (drag.live) { el.setPointerCapture(e.pointerId); set(at(e.clientX)); }
    });
    el.addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.live) {                                       // touch: start only on a horizontal drag
        const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
        if (dy > 8 && dy > dx) { drag = null; return; }
        if (dx < 6) return;
        drag.live = true; el.setPointerCapture(e.pointerId);
      }
      el.classList.add('drag'); set(at(e.clientX));
    });
    const end = e => {
      if (!drag) return;
      if (!drag.live && e.type === 'pointerup') set(at(e.clientX));   // a tap
      const from = drag.from; drag = null; el.classList.remove('drag');
      if (e.type === 'pointerup' && v !== from) onChange && onChange(v);
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', e => {
      const big = Math.max(step, (max - min) / 10);
      const k = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big }[e.key];
      if (k) { e.preventDefault(); set(v + k, true); }
      else if (e.key === 'Home') { e.preventDefault(); set(min, true); }
      else if (e.key === 'End') { e.preventDefault(); set(max, true); }
    });
  }
};

/* ============ Morphing modal (beUI): a floating panel whose height morphs between views ============
   MModal.open({ views: { id: { title, rows: [{ label, icon, danger, onSelect }] , text } }, start })
   A row's onSelect gets the modal api; return a view id from it to morph there, or call api.close(). */
const MModal = {
  cur: null,
  open({ views, start, onClose }) {
    this.close(true);
    const bd = document.createElement('div'); bd.className = 'mm-bd';
    const pn = document.createElement('div'); pn.className = 'mm';
    pn.setAttribute('role', 'dialog'); pn.setAttribute('aria-modal', 'true');
    const inner = document.createElement('div'); inner.className = 'mm-in'; pn.appendChild(inner);
    document.body.append(bd, pn);
    const prevFocus = document.activeElement;
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--spring').trim() || 'ease-out';
    const api = {
      el: pn,
      go: id => draw(id, true),
      close: instant => close(instant)
    };
    const draw = (id, morph) => {
      const v = views[id]; if (!v) return;
      const h0 = pn.getBoundingClientRect().height;
      inner.innerHTML = `<div class="mm-head"><h2 id="mm-t">${esc(v.title)}</h2><button class="mm-x" data-mm-x aria-label="Fechar">${icon('x', 'sm')}</button></div>
        ${v.text ? `<p class="mm-text">${esc(v.text)}</p>` : ''}
        <div class="mm-rows">${v.rows.map((r, i) => `<button class="mm-row ${r.danger ? 'danger' : ''} ${r.primary ? 'primary' : ''}" data-i="${i}">${r.icon ? icon(r.icon, 'sm') : ''}<span>${esc(r.label)}</span></button>`).join('')}</div>`;
      pn.setAttribute('aria-labelledby', 'mm-t');
      $('[data-mm-x]', inner).onclick = () => close();
      $$('.mm-row', inner).forEach(b => b.onclick = () => {
        const next = v.rows[+b.dataset.i].onSelect(api);
        if (typeof next === 'string') draw(next, true);
      });
      if (morph) {
        const h1 = pn.getBoundingClientRect().height;
        pn.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 480, easing: spring });
        inner.animate([{ opacity: 0, filter: 'blur(4px)', transform: 'scale(.98)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 260, easing: 'ease-out' });
      }
      const f = $('.mm-row', inner); f && f.focus({ preventScroll: true });
    };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === 'Tab') {  // keep focus inside
        const f = $$('button', pn), a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    const close = (instant) => {
      if (this.cur !== api) return;
      this.cur = null;
      document.removeEventListener('keydown', onKey, true);
      const done = () => { bd.remove(); pn.remove(); };
      if (instant) done();
      else {
        bd.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
        pn.animate([{ opacity: 1, transform: 'translate(-50%, 0) scale(1)' }, { opacity: 0, transform: 'translate(-50%, 12px) scale(.96)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).onfinish = done;
      }
      prevFocus && prevFocus.focus && prevFocus.focus({ preventScroll: true });
      onClose && onClose();
    };
    api._close = close;
    bd.onclick = () => close();
    document.addEventListener('keydown', onKey, true);
    this.cur = api;
    draw(start, false);
    return api;
  },
  close(instant) { if (this.cur) this.cur._close(instant); }
};

/* Swipeable rows (beUI Swipeable List). Drag a row sideways to reveal its actions; a long swipe
   runs the action nearest the edge. Markup: Swipe.row(inner, { left: [...], right: [...] }), where
   left actions show when dragging right. Each action: { id, label, icon, tone: ok|warn|danger }. */
const Swipe = {
  W: 76,          // width of one action button
  open: null,     // the row currently held open

  row(inner, { key, left = [], right = [] }) {
    const acts = (list, side) => list.length ? `<div class="sw-acts ${side}">${list.map(a =>
      `<button type="button" class="sw-act ${a.tone || ''}" data-sw-act="${a.id}" tabindex="-1">${icon(a.icon)}<span>${a.label}</span></button>`).join('')}</div>` : '';
    return `<div class="sw" data-sw="${key}" data-l="${left.map(a => a.id).join(' ')}" data-r="${right.map(a => a.id).join(' ')}">
      ${acts(left, 'l')}${acts(right, 'r')}<div class="sw-fg">${inner}</div></div>`;
  },

  bind(root, onAction) {
    $$('.sw', root).forEach(row => this.attach(row, onAction));
  },

  closeOpen(except) {
    const o = this.open;
    if (o && o !== except) { this.slide(o, 0); this.open = null; }
  },

  slide(row, x, ms = 380) {
    const fg = row.querySelector('.sw-fg');
    fg.style.transition = ms ? `transform ${ms}ms var(--spring)` : 'none';
    fg.style.transform = x ? `translateX(${x}px)` : '';
    const settle = () => {
      row.style.setProperty('--sx', Math.abs(x) + 'px');
      if (x) { row.classList.toggle('to-l', x > 0); row.classList.toggle('to-r', x < 0); }
      else row.classList.remove('to-l', 'to-r');
    };
    clearTimeout(row._swT);
    if (!ms) return settle();
    // While animating, keep the strip as wide as the widest point so no gap opens behind the row
    const was = parseFloat(row.style.getPropertyValue('--sx')) || 0;
    row.style.setProperty('--sx', Math.max(was, Math.abs(x)) + 'px');
    if (x) { row.classList.toggle('to-l', x > 0); row.classList.toggle('to-r', x < 0); }
    row._swT = setTimeout(settle, ms);
  },

  attach(row, onAction) {
    const fg = row.querySelector('.sw-fg');
    const L = row.dataset.l ? row.dataset.l.split(' ') : [], R = row.dataset.r ? row.dataset.r.split(' ') : [];
    let x0 = 0, y0 = 0, base = 0, x = 0, axis = null, id = null, t0 = 0, dragEnd = 0;
    const run = act => {
      this.open = null;
      const w = row.offsetWidth, dir = L.includes(act) ? 1 : -1;
      if (act === R[R.length - 1] || act === L[0]) this.slide(row, dir * w, 260); // fly out for the edge action
      setTimeout(() => onAction(row.dataset.sw, act, row), 200);
    };
    row.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('.sw-act')) return;
      x0 = e.clientX; y0 = e.clientY; axis = null; id = e.pointerId; t0 = performance.now();
      const m = /translateX\((-?[\d.]+)px\)/.exec(fg.style.transform); base = m ? +m[1] : 0; x = base;
    });
    row.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
        if (axis === 'y') { id = null; return; }
        try { row.setPointerCapture(id); } catch (x) { } this.closeOpen(row);
      }
      let nx = base + dx;
      if (nx > 0 && !L.length || nx < 0 && !R.length) nx = nx / 6;          // nothing on that side: resist
      const max = (nx > 0 ? L.length : R.length) * this.W;
      if (Math.abs(nx) > max) nx = Math.sign(nx) * (max + (Math.abs(nx) - max) * 0.55); // stretch past the buttons
      x = nx; this.slide(row, x, 0);
      row.classList.toggle('arm', Math.abs(x) > row.offsetWidth * 0.55);
    });
    const end = e => {
      if (e.pointerId !== id) return; id = null;
      if (axis !== 'x') return;
      dragEnd = performance.now();
      const v = (x - base) / Math.max(1, performance.now() - t0);  // px per ms
      const w = row.offsetWidth, side = x > 0 ? L : R;
      row.classList.remove('arm');
      if (side.length && Math.abs(x) > w * 0.55) return run(x > 0 ? L[0] : R[R.length - 1]);
      const width = side.length * this.W;
      const keep = side.length && (Math.abs(x) > width / 2 || Math.sign(v) === Math.sign(x) && Math.abs(v) > 0.4 && Math.abs(x) > 24);
      this.slide(row, keep ? Math.sign(x) * width : 0);
      this.open = keep ? row : null;
    };
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
    // A drag is not a tap: stop the click that follows it, and a tap on an open row just closes it
    row.addEventListener('click', e => {
      if (performance.now() - dragEnd < 350) { e.stopPropagation(); e.preventDefault(); return; }
      const a = e.target.closest('.sw-act');
      if (a) { e.stopPropagation(); return run(a.dataset.swAct); }
      if (this.open === row) { e.stopPropagation(); e.preventDefault(); this.closeOpen(); }
    }, true);
  }
};
document.addEventListener('pointerdown', e => { if (Swipe.open && !Swipe.open.contains(e.target)) Swipe.closeOpen(); }, true);

/* Time wheel (beUI Wheel Picker): every input[type=time] becomes a button that opens two wheels,
   hours 00–23 and minutes 00–59. The rows tilt away like a drum; the middle band is the value.
   Scroll, drag, mouse wheel, tap a row or use the arrow keys. The value is written when a wheel
   settles, so change handlers keep working on the (now hidden) input. */
const TimePick = {
  el: null, inp: null, H: 36,
  attach(inp) {
    if (inp._tpBtn) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'dselect tsel';
    btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = `${icon('clock', 'sm')}<span class="dv"></span>${icon('down', 'sm')}`;
    if (inp.style.width) btn.style.width = inp.style.width;
    const lab = inp.closest('.field') && $(':scope > label', inp.closest('.field'));
    const name = lab ? lab.textContent.trim() : 'Horário';
    inp.after(btn); inp.type = 'hidden';
    const sync = () => {
      $('.dv', btn).textContent = inp.value || '--:--';
      btn.classList.toggle('empty', !inp.value);
      btn.setAttribute('aria-label', `${name}: ${inp.value || 'sem horário'}`);
    };
    inp._tpBtn = btn; inp._sync = sync; sync();
    btn.addEventListener('click', () => this.inp === inp ? this.close() : this.open(inp));
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); this.open(inp); } });
  },
  open(inp) {
    this.close(true); DatePick.close(true); Morph.close(true);
    const btn = inp._tpBtn;
    let v = inp.value;
    if (!v) { const d = new Date(Date.now() + 15 * 60000); v = `${pad(d.getHours())}:${pad(Math.floor(d.getMinutes() / 5) * 5)}`; }
    const [h, m] = v.split(':').map(Number);
    this.inp = inp;
    const p = document.createElement('div');
    p.className = 'tp'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Escolher horário');
    const col = (n, cur, lbl) => `<div class="tw" tabindex="0" role="listbox" aria-label="${lbl}" data-n="${n}">
      <div class="tw-pad"></div>${[...Array(n)].map((_, i) => `<div class="tw-i" role="option" data-v="${i}" aria-selected="${i === cur}">${pad(i)}</div>`).join('')}<div class="tw-pad"></div></div>`;
    p.innerHTML = `<div class="tp-wheels"><div class="tp-band" aria-hidden="true"></div>${col(24, h, 'Horas')}<span class="tp-colon" aria-hidden="true">:</span>${col(60, m, 'Minutos')}</div>
      <div class="dp-foot">${inp.required ? '<span></span>' : '<button type="button" class="btn sm ghost" data-clear>Limpar</button>'}<button type="button" class="btn sm primary" data-done>Pronto</button></div>`;
    document.body.appendChild(p); this.el = p;
    const [wh, wm] = $$('.tw', p);
    this.wheel(wh, h); this.wheel(wm, m);

    const r = btn.getBoundingClientRect(), w = p.offsetWidth, ph = p.offsetHeight;
    const below = innerHeight - r.bottom - 8, up = ph + 6 > below && r.top - 8 > below;
    const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
    p.style.left = left + 'px';
    p.style.top = (up ? Math.max(8, r.top - ph - 6) : Math.max(8, Math.min(r.bottom + 6, innerHeight - ph - 8))) + 'px';
    p.style.transformOrigin = `${Math.min(w, Math.max(0, r.left + 24 - left))}px ${up ? '100%' : '0'}`;
    btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    wh.focus({ preventScroll: true });

    p.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b && 'done' in b.dataset) { this.commit(); return this.close(); }
      if (b && 'clear' in b.dataset) { this.set(''); return this.close(); }
      const it = e.target.closest('.tw-i');
      if (it) it.parentElement.scrollTo({ top: +it.dataset.v * this.H, behavior: 'smooth' });
    });
    p.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return this.close(); }
      if (e.key === 'Enter') { e.preventDefault(); this.commit(); return this.close(); }
      const tw = e.target.closest('.tw'); if (!tw) return;
      const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
      if (step) { e.preventDefault(); tw.scrollTo({ top: (this.idx(tw) + step) * this.H, behavior: 'smooth' }); }
      if (e.key === 'ArrowRight' && tw === wh) { e.preventDefault(); wm.focus(); }
      if (e.key === 'ArrowLeft' && tw === wm) { e.preventDefault(); wh.focus(); }
    });
    setTimeout(() => {
      if (this.el !== p) return;
      this._out = e => { if (!p.contains(e.target) && !btn.contains(e.target)) { this.commit(); this.close(); } };
      this._scroll = e => { if (!(e.target instanceof Node) || !p.contains(e.target)) this.close(true); };
      this._resize = () => this.close(true);
      document.addEventListener('pointerdown', this._out, true);
      addEventListener('scroll', this._scroll, true);
      addEventListener('resize', this._resize);
    }, 0);
  },
  idx(tw) { return Math.max(0, Math.min(+tw.dataset.n - 1, Math.round(tw.scrollTop / this.H))); },
  wheel(tw, cur) {
    const items = $$('.tw-i', tw), H = this.H;
    tw.scrollTop = cur * H;
    let raf = 0, settle = 0, last = cur;
    const paint = () => {
      raf = 0;
      const c = tw.scrollTop / H;
      items.forEach((it, i) => {
        const d = Math.max(-3, Math.min(3, i - c)), a = Math.abs(d);
        it.style.transform = `rotateX(${-d * 22}deg) scale(${1 - a * 0.06})`;
        it.style.opacity = String(Math.max(0.12, 1 - a * 0.3));
      });
      const i = this.idx(tw);
      if (i !== last) {
        if (items[last]) items[last].setAttribute('aria-selected', 'false');
        items[i].setAttribute('aria-selected', 'true'); last = i;
        if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) navigator.vibrate(4);   // a light tick per row
      }
    };
    paint();
    tw.addEventListener('scroll', () => {
      if (!raf) raf = requestAnimationFrame(paint);
      clearTimeout(settle); settle = setTimeout(() => { if (this.el && this.el.contains(tw)) this.commit(); }, 160);
    }, { passive: true });
  },
  value() {
    if (!this.el) return '';
    const [wh, wm] = $$('.tw', this.el);
    return `${pad(this.idx(wh))}:${pad(this.idx(wm))}`;
  },
  commit() { if (this.el) this.set(this.value()); },
  set(v) {
    const inp = this.inp; if (!inp || inp.value === v) return;
    inp.value = v; inp._sync();
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  },
  close(now = false) {
    const p = this.el; if (!p) return;
    const btn = this.inp._tpBtn;
    this.el = this.inp = null;
    document.removeEventListener('pointerdown', this._out, true);
    removeEventListener('scroll', this._scroll, true); removeEventListener('resize', this._resize);
    btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');
    if (p.contains(document.activeElement) && btn.isConnected) btn.focus({ preventScroll: true });
    if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) return p.remove();
    p.classList.add('out'); setTimeout(() => p.remove(), 140);
  }
};
