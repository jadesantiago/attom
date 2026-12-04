/* Attom login. The check happens on the server (api/login.js), which hands back a signed
 * session token valid for 30 days. The token is kept here so the app also opens offline
 * while it is valid, and it is sent with every call to the app's own APIs. */
const Auth = {
  KEY: 'attom:auth',

  session() { try { return JSON.parse(localStorage.getItem(this.KEY)) || null; } catch (e) { return null; } },
  ok() { const s = this.session(); return !!(s && s.token && s.exp > Date.now()); },
  headers() { const s = this.session(); return s && s.token ? { Authorization: 'Bearer ' + s.token } : {}; },

  logout() {
    localStorage.removeItem(this.KEY);
    location.reload();
  },

  // The server rejected the token (expired or the secret changed): ask for the password again.
  expired() {
    if (!this.ok()) return;
    localStorage.removeItem(this.KEY);
    location.reload();
  },

  show(done) {
    document.body.classList.add('locked');
    const el = document.createElement('main');
    el.className = 'login';
    el.innerHTML = `
      <form class="login-card" novalidate autocomplete="on">
        <div class="login-mark" aria-hidden="true">A</div>
        <h1 class="login-title">Entrar no Attom</h1>
        <p class="login-sub">Seus dados ficam protegidos por senha.</p>
        <label class="fld">
          <span class="fld-ic">${icon('user')}</span>
          <input name="username" id="lg-user" autocomplete="username" autocapitalize="words" spellcheck="false" placeholder=" " required>
          <span class="fld-lb">Usuário</span>
        </label>
        <label class="fld">
          <span class="fld-ic">${icon('lock')}</span>
          <input name="password" id="lg-pass" type="password" autocomplete="current-password" placeholder=" " required>
          <span class="fld-lb">Senha</span>
          <button type="button" class="fld-eye" aria-label="Mostrar senha" aria-pressed="false">${icon('eye')}</button>
        </label>
        <p class="login-err" role="alert" aria-live="assertive"></p>
        <button class="login-btn" type="submit"><span class="lb-t">Entrar</span><span class="lb-spin" aria-hidden="true"></span>
          <svg class="lb-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>
      </form>`;
    document.body.appendChild(el);

    const form = el.querySelector('form'), user = el.querySelector('#lg-user'), pass = el.querySelector('#lg-pass');
    const err = el.querySelector('.login-err'), btn = el.querySelector('.login-btn'), eye = el.querySelector('.fld-eye');
    const last = localStorage.getItem('attom:lastUser');
    if (last) user.value = last;
    setTimeout(() => (last ? pass : user).focus({ preventScroll: true }), 60);

    eye.onclick = () => {
      const show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      eye.innerHTML = icon(show ? 'eyeoff' : 'eye');
      eye.setAttribute('aria-pressed', String(show));
      eye.setAttribute('aria-label', show ? 'Esconder senha' : 'Mostrar senha');
      pass.focus({ preventScroll: true });
    };
    [user, pass].forEach(i => i.addEventListener('input', () => {
      i.closest('.fld').classList.remove('bad');
      if (!el.querySelector('.fld.bad')) err.textContent = '';
    }));

    const fail = (msg, fields) => {
      err.textContent = msg;
      fields.forEach(f => {
        const box = f.closest('.fld');
        box.classList.add('bad');
        box.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' },
          { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }],
          { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      });
      if (navigator.vibrate) navigator.vibrate(40);
    };

    form.onsubmit = async e => {
      e.preventDefault();
      if (btn.classList.contains('busy') || btn.classList.contains('done')) return;
      const empty = [user, pass].filter(i => !i.value.trim());
      if (empty.length) { fail(empty.length === 2 ? 'Preencha usuário e senha' : empty[0] === user ? 'Preencha o usuário' : 'Preencha a senha', empty); empty[0].focus(); return; }
      btn.classList.add('busy'); err.textContent = '';
      let r = null;
      try {
        r = await fetch('api/login', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user: user.value, pass: pass.value }) });
      } catch (x) { /* offline */ }
      btn.classList.remove('busy');
      if (!r) return fail('Sem conexão. Conecte-se para entrar pela primeira vez.', []);
      if (r.status === 401) { pass.select(); return fail('Usuário ou senha incorretos', [user, pass]); }
      if (!r.ok) return fail('Não foi possível entrar agora. Tente de novo em instantes.', []);
      const s = await r.json();
      localStorage.setItem(this.KEY, JSON.stringify({ token: s.token, exp: s.exp }));
      localStorage.setItem('attom:lastUser', user.value.trim());
      btn.classList.add('done');
      setTimeout(() => {
        el.classList.add('out');
        document.body.classList.remove('locked');
        done();
        setTimeout(() => el.remove(), 420);
      }, 520);
    };
  }
};
