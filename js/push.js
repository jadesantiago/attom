/* ============ Push: reminders that arrive with the app closed and the screen locked ============
   The page works out the next reminders (Reminders.upcoming), encrypts each one with a key kept
   only on this device, and asks /api/push to schedule it. At that minute the server sends a Web
   Push, and the service worker decrypts it and shows the notification (with vibration).
   Only what changed is sent: the scheduled set is remembered per device in localStorage. */

/* IndexedDB holds the AES key so the service worker can read it too (sw.js has the same helper). */
const PushKeys = {
  db() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('attom-push', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  },
  async get(k) { const db = await this.db(); return new Promise(ok => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); },
  async put(k, v) { const db = await this.db(); return new Promise(ok => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = ok; }); },
  async aes() {
    let k = await this.get('aes');
    if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await this.put('aes', k); }
    return k;
  }
};

const Push = {
  state: null,     // { endpoint, sched: { key: { id, at, h } } }
  lastError: '',
  cfg: null,
  active: false,   // true once this device has reminders scheduled on the server
  busy: false, lastRun: 0, dirty: false, timer: null,

  supported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!window.crypto?.subtle; },

  load() {
    try { this.state = JSON.parse(localStorage.getItem('attom:push') || 'null'); } catch (e) { this.state = null; }
    if (!this.state || typeof this.state.sched !== 'object') this.state = { endpoint: null, sched: {} };
    this.active = Object.keys(this.state.sched).length > 0;
  },
  save() { try { localStorage.setItem('attom:push', JSON.stringify(this.state)); } catch (e) {} },

  start() {
    this.load();
    // Any edit can change a reminder: resync shortly after the last one
    Store.onChange(() => { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.sync(), 2500); });
    setTimeout(() => this.sync(true), 1500);
  },

  /* A reminder this device already handed to the server, due around now: the page leaves the
     system notification to the push so it does not show twice. */
  covers(prefix) {
    if (!this.active) return false;
    const now = Date.now();
    return Object.entries(this.state.sched).some(([k, v]) => k.startsWith(prefix) && v.at <= now + 60000 && v.at >= now - 40 * 60000);
  },

  async config() {
    if (this.cfg) return this.cfg;
    try { const r = await fetch('api/push', { cache: 'no-store' }); this.cfg = r.ok ? await r.json() : { configured: false }; }
    catch (e) { return { configured: false }; } // offline: try again next time
    return this.cfg;
  },

  async api(body) {
    const r = await fetch('api/push', { method: 'POST', headers: { 'Content-Type': 'application/json', ...Auth.headers() }, body: JSON.stringify(body) });
    if (r.status === 401) Auth.expired();
    if (!r.ok) throw new Error('push ' + r.status);
    return r.json();
  },

  async subscription(publicKey) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - publicKey.length % 4) % 4));
      const opts = { userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, c => c.charCodeAt(0)) };
      try { sub = await reg.pushManager.subscribe(opts); }
      catch (e) {
        // The browser's push service sometimes fails once (or holds a stale registration): retry clean
        await new Promise(r => setTimeout(r, 1200));
        const stale = await reg.pushManager.getSubscription(); if (stale) await stale.unsubscribe().catch(() => {});
        try { sub = await reg.pushManager.subscribe(opts); }
        catch (e2) { this.lastError = this.explain(e2); throw new Error(this.lastError); }
      }
    }
    this.lastError = '';
    return sub;
  },

  /* Plain-language reason when the browser itself refuses to register for push */
  explain(e) {
    const m = String(e && e.message || e);
    const brave = navigator.brave !== undefined;
    if (/push service error|registration failed/i.test(m)) {
      if (brave) return 'o Brave vem com o push desligado. Ative em brave://settings/privacy › "Usar serviços do Google para mensagens push" e reabra o navegador.';
      return 'o navegador não conseguiu falar com o serviço de push do Google. Isso acontece com VPN, firewall, bloqueador de anúncios no nível da rede, Brave, ou celular sem serviços do Google. Desligue a VPN/bloqueador e tente de novo; se continuar, use o Chrome.';
    }
    if (/denied|permission/i.test(m)) return 'as notificações estão bloqueadas para o Attom.';
    return m;
  },

  async seal(obj) {
    const key = await PushKeys.aes(), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj))));
    const b64 = a => btoa(String.fromCharCode(...a));
    return { iv: b64(iv), ct: b64(ct) };
  },

  /* "Testar com o app fechado": one push 20 s from now, sent the same way as a real reminder */
  async test() {
    const cfg = await this.config();
    if (!cfg.configured || !cfg.publicKey) throw new Error('servidor sem push');
    // Always start the test from a brand-new subscription: browsers (Brave especially) can keep
    // handing back one the push service has already dropped, which silently loses every reminder.
    const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
    if (old) await old.unsubscribe().catch(() => {});
    this.state.endpoint = null; this.save();
    const sub = (await this.subscription(cfg.publicKey)).toJSON();
    this.sync(true);                                   // move the real reminders to the new subscription
    const s = Store.data.settings, at = Date.now() + 20000, key = 'test:' + at;
    const sealed = await this.seal({ t: 'Teste do Attom', b: 'Chegou com o app fechado. Os lembretes vão funcionar assim.', u: './index.html#/ajustes', g: 'attom-test', v: s.vibrate ? s.vibratePattern : [200, 100, 200] });
    const r = await this.api({ action: 'schedule', sub, items: [{ key, at, ...sealed }] });
    const id = r.ids && r.ids[key];
    if (!id) throw new Error('não agendou');
    localStorage.setItem('attom:pushtest', JSON.stringify({ id, at }));
    return at;
  },

  /* What happened to the last test, read back from the scheduler's log */
  async testResult() {
    let t; try { t = JSON.parse(localStorage.getItem('attom:pushtest')); } catch (e) {}
    if (!t || !t.id) return null;
    try {
      const r = await fetch('api/push?status=' + encodeURIComponent(t.id), { cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json();
      const last = (j.logs || []).find(l => l.state === 'DELIVERED' || l.state === 'FAILED' || l.state === 'ERROR') || (j.logs || [])[0];
      return { at: t.at, pending: !!j.pending && !last, state: last && last.state, gone: !!(last && last.gone), error: last && last.error };
    } catch (e) { return null; }
  },

  /* The push service said this device's subscription no longer exists: make a new one */
  async resubscribe() {
    const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
    if (old) await old.unsubscribe().catch(() => {});
    this.state.endpoint = null; this.state.sched = {}; this.active = false; this.save();
    await this.sync(true);
  },

  async cancelAll() {
    const ids = Object.values(this.state.sched).map(v => v.id);
    this.state.sched = {}; this.active = false; this.save();
    if (ids.length) await this.api({ action: 'cancel', ids }).catch(() => {});
  },

  async sync(force) {
    if (this.busy || !this.supported()) return;
    if (!force && !this.dirty && Date.now() - this.lastRun < 60000) return;
    this.busy = true; this.lastRun = Date.now(); this.dirty = false;
    try {
      const s = Store.data.settings;
      if (!s.notif || Notification.permission !== 'granted') { if (this.active) await this.cancelAll(); return; }
      const cfg = await this.config();
      if (!cfg.configured || !cfg.publicKey) { this.active = false; return; }
      const sub = (await this.subscription(cfg.publicKey)).toJSON();
      if (this.state.endpoint !== sub.endpoint) { await this.cancelAll(); this.state.endpoint = sub.endpoint; }

      const now = Date.now(), sched = this.state.sched;
      const want = new Map(Reminders.upcoming().map(w => [w.key, w]));
      for (const k in sched) if (sched[k].at < now - 40 * 60000) delete sched[k];    // long past
      const cancel = [];
      for (const k in sched) {
        if (sched[k].at <= now) continue;                                            // already sent
        const w = want.get(k);
        if (!w || w.h !== sched[k].h) { cancel.push(sched[k].id); delete sched[k]; }
      }
      const add = [...want.values()].filter(w => !sched[w.key] && w.at > now + 5000);
      if (cancel.length) await this.api({ action: 'cancel', ids: cancel });
      if (add.length) {
        const vib = s.vibrate ? s.vibratePattern : [];
        const items = await Promise.all(add.map(async w => ({ key: w.key, at: w.at, ...(await this.seal({ t: w.title, b: w.body, u: w.url, g: w.tag, v: vib })) })));
        const r = await this.api({ action: 'schedule', sub, items });
        add.forEach(w => { const id = r.ids && r.ids[w.key]; if (id) sched[w.key] = { id, at: w.at, h: w.h }; });
      }
      this.active = true;
      this.save();
    } catch (e) {
      console.warn('Push', e);
    } finally {
      this.busy = false;
    }
  }
};
