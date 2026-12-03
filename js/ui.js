/* ============ UI helpers ============ */
const Views = {};
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function $(sel, root = document) { return root.querySelector(sel); }
function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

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
    UI.glide(sh);
    document.body.style.overflow = 'hidden';
    const close = () => {
      bd.remove(); sh.remove();
      if (!root.children.length) document.body.style.overflow = '';
      opts.onClose && opts.onClose();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = e => { if (e.key === 'Escape' && root.lastElementChild === sh) close(); };
    document.addEventListener('keydown', onKey);
    if (!opts.sticky) bd.onclick = close;
    $$('[data-close]', sh).forEach(b => b.onclick = close);
    const first = sh.querySelector('input:not([type=checkbox]):not([type=file]), textarea');
    if (first && !opts.noFocus && window.innerWidth > 700) setTimeout(() => first.focus(), 50);
    return { el: sh, close };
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
    const custom = (list || []).filter(m => !REMINDER_OPTS.some(o => o[0] === m));
    return `<div class="rem-box" data-rem>
      <div class="setting"><div><div class="t">Lembrar</div><div class="d">${hasTime ? 'Notificação com vibração antes do horário' : 'Defina um horário para poder lembrar'}</div></div>${UI.switchHTML('remind', remind && hasTime)}</div>
      <div data-rem-opts class="${remind && hasTime ? '' : 'hidden'}">
        <div class="lbl" style="margin-bottom:8px">Horários do lembrete (pode escolher vários)</div>
        <div class="chips">${REMINDER_OPTS.map(([m, l]) =>
          `<button type="button" class="chip ${set.has(m) ? 'on' : ''}" data-min="${m}">${l}${m ? ' antes' : ''}</button>`).join('')}
          ${custom.map(m => `<button type="button" class="chip on" data-min="${m}">${m} min antes</button>`).join('')}
        </div>
        <div class="input-row mt-s"><input class="input" type="number" min="1" max="10080" placeholder="Outro: minutos antes" data-rem-custom><button type="button" class="btn" data-rem-add>Adicionar</button></div>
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
    $('[data-rem-add]', box).onclick = () => {
      const inp = $('[data-rem-custom]', box); const v = parseInt(inp.value, 10);
      if (!v || v < 1) return;
      if ($(`[data-min="${v}"]`, box)) { $(`[data-min="${v}"]`, box).classList.add('on'); inp.value = ''; return; }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip on'; b.dataset.min = v;
      b.textContent = `${v} min antes`; bindChip(b);
      $('.chips', box).appendChild(b); inp.value = '';
    };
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
