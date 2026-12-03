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
  /* Sliding indicator for single-choice tabs: every .seg and every .chips[data-glide].
     The page is rebuilt on each render, so the last position of each group (by id) is kept
     and the indicator springs from there to the new tab instead of appearing in place. */
  glidePos: {},
  glide(root = document) {
    $$('.seg, .chips[data-glide]', root).forEach(wrap => {
      if (wrap._glide) return;
      const key = wrap.id || '';
      const ind = document.createElement('i');
      ind.className = 'glide'; ind.setAttribute('aria-hidden', 'true');
      wrap.prepend(ind); wrap.classList.add('has-glide');
      const set = (p, animate) => {
        if (!animate) ind.style.transition = 'none';
        Object.assign(ind.style, { opacity: 1, width: p.w + 'px', height: p.h + 'px', transform: `translate(${p.x}px, ${p.y}px)` });
        if (!animate) { void ind.offsetWidth; ind.style.transition = ''; }
      };
      const place = animate => {
        const on = $(':scope > .on', wrap);
        if (!on || !on.offsetWidth) { ind.style.opacity = 0; return; }
        const p = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
        set(p, animate);
        if (key) UI.glidePos[key] = p;
      };
      const prev = key && UI.glidePos[key];
      if (prev) {
        // start where the old indicator was; hold the new label's color until it slides in
        wrap.classList.add('glide-from'); set(prev, false);
        place(true); wrap.classList.remove('glide-from');
      } else place(false);
      wrap._glide = place;
      new MutationObserver(m => { if (m.some(x => x.target !== wrap)) place(true); })
        .observe(wrap, { subtree: true, attributes: true, attributeFilter: ['class'] });
    });
  },
  glideRefresh() { $$('.has-glide').forEach(w => w._glide && w._glide(false)); },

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
