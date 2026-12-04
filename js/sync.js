/* ============ Cloud sync: end-to-end encrypted, three-way merge ============
 * A random sync code (100 bits) is the only secret. From it we derive:
 *   id  = SHA-256("attom-id:" + code)      -> where the blob lives on the server
 *   key = PBKDF2(code) -> AES-GCM 256       -> encrypts everything before it leaves the device
 * The server only ever sees id + ciphertext.
 * Merging: we keep the last synced state ("base") and merge local and remote
 * changes against it, item by item (by id), so edits on PC and phone combine
 * instead of one overwriting the other.
 */
const SYNC_KEY = 'attom:sync';
const SYNC_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32, no I L O U

function sameJSON(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function isPlainObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

/* Three-way merge. undefined = absent. prefer decides true conflicts on plain values. */
function merge3(b, l, r, prefer = 'local') {
  if (sameJSON(l, r)) return l;
  if (sameJSON(b, l)) return r;          // only remote changed (or added / deleted)
  if (sameJSON(b, r)) return l;          // only local changed
  if (l === undefined) return r;         // deleted here, edited there -> keep the edit
  if (r === undefined) return l;
  if (isPlainObj(l) && isPlainObj(r)) {
    const bo = isPlainObj(b) ? b : {}, out = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const v = merge3(bo[k], l[k], r[k], prefer);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(l) && Array.isArray(r)) {
    const ba = Array.isArray(b) ? b : [];
    const ided = a => a.length > 0 && a.every(x => isPlainObj(x) && typeof x.id === 'string');
    if ((ided(l) || !l.length) && (ided(r) || !r.length) && (ided(l) || ided(r))) {
      const map = a => new Map(a.filter(x => isPlainObj(x) && x.id).map(x => [x.id, x]));
      const B = map(ba), L = map(l), R = map(r), out = [];
      for (const id of [...L.keys(), ...[...R.keys()].filter(k => !L.has(k))]) {
        const v = merge3(B.get(id), L.get(id), R.get(id), prefer);
        if (v !== undefined) out.push(v);
      }
      return out;
    }
    // arrays without ids (sessions, logs, tags…): merge as sets
    const key = x => JSON.stringify(x);
    const bs = new Set(ba.map(key)), ls = new Set(l.map(key)), rs = new Set(r.map(key));
    return [...l.filter(x => rs.has(key(x)) || !bs.has(key(x))), ...r.filter(x => !ls.has(key(x)) && !bs.has(key(x)))];
  }
  return prefer === 'remote' ? r : l;
}

const Sync = {
  meta: null, busy: false, again: false, timer: null, applying: false, lastPull: 0,
  status: 'off', lastError: '', _key: null, _keyFor: '',

  /* ---------- setup ---------- */
  init() {
    try { this.meta = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null'); } catch (e) { this.meta = null; }
    Store.onChange(() => { if (!this.applying && this.enabled()) this.schedule(1000); });
    // Coming back to the app: on the phone that is visibilitychange; on the computer, switching
    // windows only fires focus. Either way, fetch what the other device changed right away.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.syncNow(); });
    window.addEventListener('focus', () => { if (Date.now() - this.lastPull > 3000) this.syncNow(); });
    window.addEventListener('pageshow', e => { if (e.persisted) this.syncNow(); });
    window.addEventListener('online', () => this.syncNow());
    window.addEventListener('offline', () => this.setStatus('offline'));
    // While the app is on screen, check every 20 s (every 60 s if it is visible but not focused)
    setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - this.lastPull >= (document.hasFocus() ? 20000 : 60000) - 500) this.syncNow();
    }, 5000);
    if (this.enabled()) { this.setStatus('idle'); this.syncNow(); }
  },
  enabled() { return !!(this.meta && this.meta.code && this.meta.id); },
  saveMeta() {
    try {
      if (this.meta) localStorage.setItem(SYNC_KEY, JSON.stringify(this.meta));
      else localStorage.removeItem(SYNC_KEY);
    } catch (e) { UI.toast('Sem espaço para salvar a sincronização'); }
  },
  setStatus(s, err) {
    this.status = s; if (err !== undefined) this.lastError = err;
    document.dispatchEvent(new CustomEvent('attom-sync', { detail: s }));
  },
  statusText() {
    if (!this.enabled()) return 'Desligada';
    if (!navigator.onLine) return 'Sem internet · sincroniza quando voltar';
    if (this.status === 'syncing') return 'Sincronizando…';
    if (this.status === 'error') return `Erro: ${this.lastError}`;
    if (this.meta.lastSync) return `Sincronizado ${new Date(this.meta.lastSync).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`;
    return 'Aguardando primeira sincronização';
  },

  /* ---------- code / crypto ---------- */
  genCode() {
    const b = crypto.getRandomValues(new Uint8Array(20));
    return [...b].map(x => SYNC_ALPHABET[x & 31]).join('').match(/.{4}/g).join('-');
  },
  norm(c) { return String(c || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, ''); },
  valid(c) { const n = this.norm(c); return n.length === 20 && [...n].every(ch => SYNC_ALPHABET.includes(ch)); },
  fmt(c) { return (this.norm(c).match(/.{1,4}/g) || []).join('-'); },
  async idFor(code) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('attom-id:' + this.norm(code)));
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  },
  async keyFor(code) {
    const n = this.norm(code);
    if (this._key && this._keyFor === n) return this._key;
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(n), 'PBKDF2', false, ['deriveKey']);
    this._key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: new TextEncoder().encode('attom-sync-v1'), iterations: 150000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    this._keyFor = n;
    return this._key;
  },
  b64(buf) {
    const a = new Uint8Array(buf); let s = '';
    for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
    return btoa(s);
  },
  unb64(s) { const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; },
  async gzip(bytes, compress) {
    const stream = new Blob([bytes]).stream().pipeThrough(compress ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  },
  async encrypt(obj, key) {
    let bytes = new TextEncoder().encode(JSON.stringify(obj)), z = false;
    if ('CompressionStream' in window) { bytes = await this.gzip(bytes, true); z = true; }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
    return { v: 1, iv: this.b64(iv), data: this.b64(ct), z };
  },
  async decrypt(p, key) {
    let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: this.unb64(p.iv) }, key, this.unb64(p.data)));
    if (p.z) bytes = await this.gzip(bytes, false);
    return JSON.parse(new TextDecoder().decode(bytes));
  },

  /* ---------- server ---------- */
  async pull(id) {
    const r = await fetch(`api/sync?id=${id}`, { cache: 'no-store', headers: Auth.headers() });
    if (r.status === 401) Auth.expired();
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`servidor respondeu ${r.status}`);
    return { payload: await r.json(), etag: r.headers.get('x-sync-etag') };
  },
  async push(id, payload, etag) {
    const r = await fetch(`api/sync?id=${id}`, {
      method: 'PUT', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'x-if-match': etag || 'none', ...Auth.headers() },
      body: JSON.stringify(payload)
    });
    if (r.status === 401) Auth.expired();
    if (r.status === 409) return { conflict: true };
    if (r.status === 413) throw new Error('dados grandes demais para sincronizar');
    if (!r.ok) throw new Error(`servidor respondeu ${r.status}`);
    return r.json();
  },

  /* ---------- state helpers ---------- */
  /* Per-device things that should NOT travel: fired reminder keys, Kindle file link, running pomodoro. */
  pick(data) {
    const o = JSON.parse(JSON.stringify(data));
    delete o.fired; delete o.kindle;
    if (o.pomo) delete o.pomo.timer;
    return o;
  },
  apply(merged) {
    const d = Store.data;
    // Copy: meta.base keeps `merged`, and sharing objects with Store.data would make every later
    // edit change the base too, so the next sync saw "no local change" and undid it.
    merged = JSON.parse(JSON.stringify(merged));
    const next = { ...merged, fired: d.fired, kindle: d.kindle, pomo: { ...(merged.pomo || {}), timer: d.pomo.timer } };
    this.applying = true;
    Store.data = deepMerge(defaults(), next);
    Store.save();
    this.applying = false;
  },
  /* Don't swap data under the user's fingers: wait while a sheet is open or a field in the page is focused. */
  busyEditing() {
    if (document.querySelector('#sheet-root').children.length || document.querySelector('.rest')) return true;
    const a = document.activeElement;
    return !!(a && a.matches && a.matches('input, textarea, select') && a.closest('#main'));
  },
  schedule(ms = 2500) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.syncNow(), ms);
  },

  /* ---------- main loop ---------- */
  async syncNow() {
    if (!this.enabled()) return;
    if (!navigator.onLine) { this.setStatus('offline'); return; }
    if (this.busy) { this.again = true; return; }
    this.busy = true; this.lastPull = Date.now(); this.setStatus('syncing');
    let deferred = false;
    try {
      const key = await this.keyFor(this.meta.code), id = this.meta.id;
      for (let attempt = 0; attempt < 4; attempt++) {
        const remote = await this.pull(id);
        const rev = Store.rev;                  // snapshot point for local edits
        const local = this.pick(Store.data);
        let merged = local, remoteState = null;
        if (remote) {
          remoteState = await this.decrypt(remote.payload, key);
          merged = merge3(this.meta.base, local, remoteState, 'local');
        }
        const localChanged = !sameJSON(merged, local);
        if (localChanged && this.busyEditing()) { deferred = true; break; }
        if (!remote || !sameJSON(merged, remoteState)) {
          const res = await this.push(id, await this.encrypt(merged, key), remote ? remote.etag : null);
          if (res.conflict) continue;           // someone wrote in between: pull again and re-merge
        }
        // Edited while we were on the network? Don't overwrite: keep the old base and merge again.
        if (Store.rev !== rev) { if (attempt < 3) continue; deferred = true; break; }
        if (localChanged) { this.apply(merged); App.render(); }
        this.meta.base = merged; this.meta.lastSync = Date.now(); this.saveMeta();
        this.setStatus('ok', '');
        break;
      }
      if (deferred) { this.setStatus('idle'); this.schedule(5000); }
    } catch (e) {
      console.warn('sync', e);
      const msg = e && e.name === 'OperationError' ? 'código não confere com os dados da nuvem' : (e.message || 'falha de conexão');
      if (this.status !== 'error') UI.toast('Não foi possível sincronizar agora');
      this.setStatus('error', msg);
      this.schedule(30000);
    } finally {
      this.busy = false;
      if (this.again) { this.again = false; this.schedule(800); }
    }
  },

  /* ---------- enable / join / disable ---------- */
  async create() {
    const code = this.genCode(), id = await this.idFor(code), key = await this.keyFor(code);
    const local = this.pick(Store.data);
    const res = await this.push(id, await this.encrypt(local, key), null);
    if (res.conflict) throw new Error('tente de novo');
    this.meta = { code: this.fmt(code), id, base: local, lastSync: Date.now(), since: Date.now() };
    this.saveMeta(); this.setStatus('ok', '');
    return this.meta.code;
  },
  async join(code, mode = 'replace') {
    if (!this.valid(code)) throw new Error('Código incompleto. São 20 letras e números.');
    const id = await this.idFor(code), key = await this.keyFor(code);
    const remote = await this.pull(id);
    if (!remote) throw new Error('Nenhum dado encontrado para esse código.');
    let remoteState;
    try { remoteState = await this.decrypt(remote.payload, key); } catch (e) { throw new Error('Código não confere.'); }
    let merged = remoteState;
    if (mode === 'merge') {
      merged = merge3(undefined, this.pick(Store.data), remoteState, 'remote');
      const res = await this.push(id, await this.encrypt(merged, key), remote.etag);
      if (res.conflict) throw new Error('A nuvem mudou agora. Tente de novo.');
    }
    this.apply(merged);
    this.meta = { code: this.fmt(code), id, base: merged, lastSync: Date.now(), since: Date.now() };
    this.saveMeta(); this.setStatus('ok', '');
    App.applyTheme();
  },
  disable() {
    clearTimeout(this.timer);
    this.meta = null; this._key = null; this._keyFor = '';
    this.saveMeta(); this.setStatus('off', '');
  },
  link() { return `${location.origin}${location.pathname}#/sync/${this.norm(this.meta.code)}`; }
};

/* Opening a link like …/#/sync/CODE on another device starts the join flow. */
Views.sync = {
  title: 'Sincronizar',
  render(el, params) {
    el.innerHTML = '';
    history.replaceState(null, '', '#/ajustes');
    setTimeout(() => { App.render(); Views.ajustes.joinDialog(params[0] || ''); }, 0);
  }
};
