/* ============ Reminders: permission, scheduling, notifications + vibration ============ */
const Reminders = {
  timer: null,

  supported() { return 'Notification' in window; },
  permission() { return this.supported() ? Notification.permission : 'unsupported'; },

  async ensurePermission() {
    if (!this.supported()) { UI.toast('Este navegador não suporta notificações.'); return 'unsupported'; }
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') {
      UI.toast('Notificações bloqueadas. Libere nas configurações do navegador.');
      return 'denied';
    }
    const p = await Notification.requestPermission();
    if (p === 'granted') {
      UI.toast('Notificações ativadas');
      if (window.Push) Push.sync(true);
      this.notify('Attom', 'Os lembretes vão aparecer assim', { tag: 'welcome' });
    }
    App.refreshChrome();
    return p;
  },

  vibrate(pattern) {
    const s = Store.data.settings;
    if (!s.vibrate) return;
    // Browsers block vibration until the user has interacted with the page once.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try { navigator.vibrate && navigator.vibrate(pattern || s.vibratePattern); } catch (e) {}
  },

  /* The Attom sound, played by the page while it is open (the system plays its own when closed) */
  chime() {
    try {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      this._chime = this._chime || new Audio('sounds/notificacao.mp3');
      this._chime.currentTime = 0; this._chime.play().catch(() => {});
    } catch (e) {}
  },

  async notify(title, body, opts = {}) {
    const s = Store.data.settings;
    const pattern = s.vibrate ? s.vibratePattern : undefined;
    // Already scheduled as a push and the app is not on screen: the push brings it, once
    if (opts.push && document.visibilityState !== 'visible' && window.Push && Push.covers(opts.push)) return;
    // Always vibrate the device directly too (works while the app is open on Android).
    this.vibrate(pattern);
    const onScreen = document.visibilityState === 'visible';
    if (onScreen) { UI.toast(`${title} · ${body}`); this.chime(); }
    if (this.permission() !== 'granted') return;
    const options = {
      body, tag: opts.tag || uid(), renotify: true,
      icon: 'icons/icon-192.png', badge: 'icons/badge-96.png',
      vibrate: pattern, requireInteraction: !!opts.sticky,
      silent: onScreen,   // the app already played its own sound data: { url: opts.url || './index.html#/hoje' }
    };
    try {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg) await reg.showNotification(title, options);
      else new Notification(title, options);
    } catch (e) {
      try { new Notification(title, options); } catch (_) {}
    }
  },

  start() {
    this.check();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.check(), 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.check(); });
  },

  fired(key) { return !!Store.data.fired[key]; },
  mark(key) { Store.data.fired[key] = Date.now(); this.dirty = true; },

  check() {
    const d = Store.data, s = d.settings, now = Date.now();
    this.dirty = false;
    // Pomodoro completion runs regardless of the reminders switch.
    if (window.Foco) Foco.tick();
    if (!s.notif) { this.flush(); return; }
    const LATE = 30 * 60000; // fire up to 30 min late (e.g. phone was asleep), otherwise skip silently
    const today = todayISO();

    // Calendar tasks and appointments
    for (let i = 0; i <= 7; i++) {
      const iso = addDays(today, i);
      for (const ev of eventsOn(iso)) {
        if (!ev.remind || !ev.start || isDone(ev, iso)) continue;
        const startAt = parseISO(iso).getTime() + toMin(ev.start) * 60000;
        let send = false;
        for (const m of ev.reminders || []) {
          const at = startAt - m * 60000, key = `ev:${ev.id}:${iso}:${m}`;
          if (now < at || this.fired(key)) continue;
          this.mark(key);
          if (now - at <= LATE) send = true;
        }
        // Several offsets due at once (e.g. app was closed) → one notification with the real time left.
        if (send) {
          const left = Math.round((startAt - now) / 60000);
          const when = left <= 0 ? `Agora · ${ev.start}` : left >= 1440 ? `Amanhã às ${ev.start}`
            : `Em ${left >= 60 ? Math.floor(left / 60) + ' h' + (left % 60 ? ' ' + left % 60 + ' min' : '') : left + ' min'} · ${ev.start}`;
          this.notify(ev.title, `${when}${ev.tag ? ' · ' + TAGS[ev.tag] : ''}`, { tag: `ev:${ev.id}:${iso}`, url: './index.html#/calendario', push: `ev:${ev.id}:${iso}:` });
        }
      }
    }

    // Water
    const w = s.water, day = d.diet.days[today];
    const drank = day ? day.water || 0 : 0;
    if (w.remind && drank < w.goal) {
      const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
      if (nowMin >= toMin(w.from) && nowMin <= toMin(w.to)) {
        const last = Math.max(d.fired['water:last'] || 0, (day && day.lastAdd) || 0, this.startedAt || 0);
        if (now - last >= w.every * 60000) {
          d.fired['water:last'] = now; this.dirty = true;
          this.notify('Hora de beber água', `${drank} de ${w.goal} ml hoje`, { tag: 'water', url: './index.html#/dieta', push: 'water:' });
        }
      }
    }

    // Study reviews of the day
    const st = s.study;
    if (st.remind && st.remindAt) {
      const at = parseISO(today).getTime() + toMin(st.remindAt) * 60000, key = `study:${today}`;
      if (now >= at && !this.fired(key)) {
        this.mark(key);
        const due = d.topics.filter(t => t.next <= today).length;
        if (now - at <= LATE && due) this.notify('Revisões do dia', `${due} ${due === 1 ? 'tópico para revisar' : 'tópicos para revisar'}`, { tag: key, url: './index.html#/estudos', push: key });
      }
    }

    // Workout
    const wk = s.workout;
    if (wk.remind && wk.at && wk.days.includes(new Date().getDay())) {
      const at = parseISO(today).getTime() + toMin(wk.at) * 60000, key = `wk:${today}`;
      if (now >= at && !this.fired(key)) {
        this.mark(key);
        const trained = d.workoutLog.some(l => l.date === today);
        if (now - at <= LATE && !trained) this.notify('Hora do treino', 'Bora manter a sequência', { tag: key, url: './index.html#/treinos', push: key });
      }
    }

    this.flush();
    if (window.Push) Push.sync();
  },

  /* Reminders due in the next two days, for scheduling as pushes.
     Same rules as check(); keys match the ones check() and the push dedupe use. */
  upcoming() {
    const d = Store.data, s = d.settings, now = Date.now(), until = now + 48 * 3600000, out = [];
    const add = (key, at, title, body, url, tag) => {
      if (at <= now || at > until) return;
      out.push({ key, at, title, body, url, tag, h: `${at}|${title}|${body}` });
    };
    const today = todayISO();
    const left = m => m >= 1440 ? 'Amanhã' : m >= 60 ? `Em ${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}` : `Em ${m} min`;

    for (let i = 0; i <= 2; i++) {
      const iso = addDays(today, i);
      for (const ev of eventsOn(iso)) {
        if (!ev.remind || !ev.start || isDone(ev, iso)) continue;
        const startAt = parseISO(iso).getTime() + toMin(ev.start) * 60000;
        for (const m of ev.reminders || []) {
          add(`ev:${ev.id}:${iso}:${m}`, startAt - m * 60000, ev.title,
            `${m ? left(m) : 'Agora'} · ${ev.start}${ev.tag ? ' · ' + TAGS[ev.tag] : ''}`, './index.html#/calendario', `ev:${ev.id}:${iso}`);
        }
      }
    }

    // Water: next reminder counts from the last glass, then every interval inside the daily window (next 24 h)
    const w = s.water;
    if (w.remind) {
      const day = d.diet.days[today], drank = day ? day.water || 0 : 0;
      let t = Math.max(d.fired['water:last'] || 0, (day && day.lastAdd) || 0, now - w.every * 60000) + w.every * 60000;
      for (let n = 0; n < 16 && t <= now + 24 * 3600000; n++) {
        const dt = new Date(t), mins = dt.getHours() * 60 + dt.getMinutes(), iso = toISO(dt);
        if (mins < toMin(w.from)) { t = parseISO(iso).getTime() + toMin(w.from) * 60000; }
        else if (mins > toMin(w.to)) { t = parseISO(addDays(iso, 1)).getTime() + toMin(w.from) * 60000; }
        if (!(toISO(new Date(t)) === today && drank >= w.goal)) add(`water:${t}`, t, 'Hora de beber água', `Meta de ${fmtL(w.goal)} hoje`, './index.html#/dieta', 'water');
        t += w.every * 60000;
      }
    }

    for (let i = 0; i <= 2; i++) {
      const iso = addDays(today, i), dow = parseISO(iso).getDay();
      const st = s.study;
      if (st.remind && st.remindAt) {
        const due = d.topics.filter(t => t.next <= iso).length;
        if (due) add(`study:${iso}`, parseISO(iso).getTime() + toMin(st.remindAt) * 60000, 'Revisões do dia', `${due} ${due === 1 ? 'tópico para revisar' : 'tópicos para revisar'}`, './index.html#/estudos', `study:${iso}`);
      }
      const wk = s.workout;
      if (wk.remind && wk.at && wk.days.includes(dow) && !d.workoutLog.some(l => l.date === iso)) {
        add(`wk:${iso}`, parseISO(iso).getTime() + toMin(wk.at) * 60000, 'Hora do treino', 'Bora manter a sequência', './index.html#/treinos', `wk:${iso}`);
      }
    }
    return out.sort((a, b) => a.at - b.at).slice(0, 60);
  },

  flush() {
    if (!this.dirty) return;
    // prune keys older than 10 days
    const lim = Date.now() - 10 * 86400000;
    for (const k in Store.data.fired) if (k !== 'water:last' && Store.data.fired[k] < lim) delete Store.data.fired[k];
    try { localStorage.setItem(KEY, JSON.stringify(Store.data)); } catch (e) {}
    this.dirty = false;
  }
};
Reminders.startedAt = Date.now() - 60 * 60000; // allow a water reminder soon after opening, not instantly
