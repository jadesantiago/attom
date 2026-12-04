/* ============ Ajustes ============ */
const VIBES = {
  curta: [150],
  padrao: [200, 100, 200, 100, 300],
  longa: [400, 150, 400, 150, 600],
  insistente: [300, 100, 300, 100, 300, 100, 300, 100, 600]
};

Views.ajustes = {
  async pushStatus(el) {
    const out = $('#a-push', el); if (!out) return;
    const say = t => { if (out.isConnected) out.textContent = t; };
    if (!Push.supported()) return say('Este navegador não recebe push. No iPhone, instale o app na Tela de Início.');
    if (!Store.data.settings.notif) return say('Desligado junto com os lembretes');
    if (Notification.permission !== 'granted') return say('Permita as notificações acima para ativar');
    const cfg = await Push.config();
    if (!cfg.configured) return say('Falta ativar o agendador no servidor (Upstash QStash)');
    await Push.sync(true);
    const n = Object.values(Push.state.sched).filter(v => v.at > Date.now()).length;
    say(Push.active ? `Ativo · ${n} ${n === 1 ? 'lembrete agendado' : 'lembretes agendados'} para as próximas 48 h` : Push.lastError ? 'Não funciona neste navegador: ' + Push.lastError : 'Não consegui agendar agora. Tente de novo mais tarde.');
  },

  async pushTest(el) {
    const btn = $('#a-ptest', el), txt = $('#a-ptest-t', el); if (!btn) return;
    const say = t => { if (txt.isConnected) txt.textContent = t; };
    btn.onclick = async () => {
      btn.disabled = true; say('Agendando…');
      try {
        await Push.test();
        say('Agendado. Feche o app agora (deslize para fora dos recentes) e bloqueie a tela. Chega em cerca de 20 s.');
        UI.toast('Teste agendado. Feche o app agora');
      } catch (e) { say('Não consegui agendar: ' + e.message); }
      btn.disabled = false;
    };
    const r = await Push.testResult();
    if (!r) return;
    const when = new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (r.gone) {
      say(`Último teste (${when}): o serviço de push do navegador recusou a inscrição nova logo de cara. ${navigator.brave !== undefined ? 'O push do Brave não está funcionando neste aparelho: use o Attom pelo Chrome ou Edge para receber lembretes com o app fechado.' : 'Tente outro navegador (Chrome ou Edge).'}`);
    } else if (r.state === 'DELIVERED') say(`Último teste (${when}): o servidor entregou ao serviço de push. Se não apareceu, o bloqueio está no aparelho (veja a nota abaixo).`);
    else if (r.state === 'FAILED' || r.state === 'ERROR') say(`Último teste (${when}) falhou no servidor${r.error ? ': ' + r.error : ''}.`);
    else if (r.pending) say(`Teste agendado para ${when}.`);
  },

  title: 'Ajustes',

  render(el) {
    const d = Store.data, s = d.settings, perm = Reminders.permission();
    const vibName = Object.keys(VIBES).find(k => JSON.stringify(VIBES[k]) === JSON.stringify(s.vibratePattern)) || 'padrao';
    const permTxt = { granted: 'Permitidas', denied: 'Bloqueadas no navegador', default: 'Ainda não permitidas', unsupported: 'Não suportadas neste navegador' }[perm];
    const sec = (title, body) => `<div class="h2">${title}</div><div class="card white" style="padding:2px 18px">${body}</div>`;
    const row = (t, dsc, ctrl) => `<div class="setting"><div><div class="t">${t}</div>${dsc ? `<div class="d">${dsc}</div>` : ''}</div>${ctrl}</div>`;

    el.innerHTML = `
      ${UI.head('Ajustes')}
      <div style="max-width:720px">
      ${sec('Geral',
                row('Tema', '', `<div class="seg" id="a-theme">${[['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, l]) => `<button data-t="${k}" class="${s.theme === k ? 'on' : ''}">${l}</button>`).join('')}</div>`) +
        (!App.isStandalone() ? row('Instalar o app', 'Cria atalho no PC e no celular, abre em tela cheia', `<button class="btn primary sm" id="a-install">${icon('download', 'sm')} Instalar</button>`) : row('App instalado', 'Você está usando o Attom instalado', icon('check'))))}

      ${sec('Sincronização na nuvem', this.syncSection())}

      ${sec('Notificações e lembretes',
        row('Lembretes', 'Liga ou desliga todos os lembretes do app', UI.switchHTML('notif', s.notif)) +
        row('Permissão do navegador', permTxt, perm === 'granted' ? `<button class="btn sm" id="a-test">${icon('bell', 'sm')} Testar</button>` : perm === 'default' ? `<button class="btn sm primary" id="a-perm">Permitir</button>` : '') +
        row('Com o app fechado', '<span id="a-push">Verificando…</span>', '') +
        (perm === 'granted' ? row('Testar com o app fechado', '<span id="a-ptest-t">Envia um aviso em 20 s. Feche o app logo depois de tocar.</span>', `<button class="btn sm" id="a-ptest">${icon('bell', 'sm')} Enviar teste</button>`) : '') +
        row('Som do Attom', 'Toca com o app aberto. Para usar também com o app fechado, baixe e escolha nas configurações do celular (veja abaixo).', `<div class="flex"><button class="icon-btn sm" id="a-chime" aria-label="Ouvir o som">${icon('play', 'sm')}</button><a class="btn sm" href="sounds/notificacao.mp3" download="Attom.mp3">${icon('download', 'sm')} Baixar</a></div>`) +
        row('Vibrar', navigator.vibrate ? 'Vibra o celular quando a notificação aparece' : 'Este aparelho/navegador não permite vibração', UI.switchHTML('vibrate', s.vibrate)) +
        row('Padrão de vibração', '', `<div class="flex"><select class="select" id="a-vib" style="width:auto">${Object.keys(VIBES).map(k => `<option value="${k}" ${vibName === k ? 'selected' : ''}>${{ curta: 'Curta', padrao: 'Padrão', longa: 'Longa', insistente: 'Insistente' }[k]}</option>`).join('')}</select><button class="icon-btn sm" id="a-vibtest" aria-label="Testar vibração">${icon('vibrate', 'sm')}</button></div>`) +
        row('Lembrar novas tarefas por padrão', 'Você ainda pode mudar em cada tarefa', UI.switchHTML('defaultRemind', s.defaultRemind)) +
        `<div class="setting" style="display:block"><div class="t">Horários padrão do lembrete</div><div class="d" style="margin-bottom:10px">Usados ao criar uma tarefa nova</div>
          <div class="chips" data-chips="defrem">${REMINDER_OPTS.map(([m, l]) => `<button type="button" class="chip ${s.defaultReminders.includes(m) ? 'on' : ''}" data-val="${m}">${l}${m ? ' antes' : ''}</button>`).join('')}</div></div>`)}

      ${sec('Água',
        row('Lembrar de beber água', 'Só avisa se a meta do dia ainda não foi batida', UI.switchHTML('w_remind', s.water.remind)) +
        row('Intervalo', '', `<select class="select" id="a-wevery" style="width:auto">${[30, 45, 60, 90, 120, 180].map(v => `<option value="${v}" ${s.water.every === v ? 'selected' : ''}>a cada ${v < 60 ? v + ' min' : (v / 60).toString().replace('.', ',') + ' h'}</option>`).join('')}</select>`) +
        row('Janela de horário', '', `<div class="flex"><input class="input" type="time" id="a-wfrom" value="${s.water.from}" style="width:auto"><span class="muted">até</span><input class="input" type="time" id="a-wto" value="${s.water.to}" style="width:auto"></div>`) +
        row('Meta diária', '', `<div class="flex"><input class="input" type="number" id="a-wgoal" value="${s.water.goal}" style="width:100px"><span class="muted">ml</span></div>`))}

      ${sec('Estudos',
        row('Lembrar das revisões do dia', 'Avisa se houver tópicos para revisar', UI.switchHTML('st_remind', s.study.remind)) +
        row('Horário', '', `<input class="input" type="time" id="a-stat" value="${s.study.remindAt}" style="width:auto">`))}

      ${sec('Treinos',
        row('Lembrar de treinar', 'Não avisa se você já treinou no dia', UI.switchHTML('wk_remind', s.workout.remind)) +
        `<div class="setting" style="display:block"><div class="t" style="margin-bottom:10px">Dias de treino</div>
          <div class="chips" data-chips="wkdays">${DOW.map((n, i) => `<button type="button" class="chip ${s.workout.days.includes(i) ? 'on' : ''}" data-val="${i}">${n}</button>`).join('')}</div></div>` +
        row('Horário', '', `<input class="input" type="time" id="a-wkat" value="${s.workout.at}" style="width:auto">`) +
        row('Meta semanal', '', `<div class="flex"><input class="input" type="number" min="1" max="7" id="a-wkgoal" value="${s.workout.weekGoal}" style="width:80px"><span class="muted">dias</span></div>`))}

      ${sec('Seus dados',
        row('Backup', Sync.enabled() ? 'Cópia extra em arquivo, além da nuvem.' : 'Sem a nuvem, os dados ficam só neste aparelho. Exporte para guardar uma cópia.', `<div class="flex"><button class="btn sm" id="a-exp">${icon('download', 'sm')} Exportar</button><button class="btn sm" id="a-imp">${icon('upload', 'sm')} Importar</button></div>`) +
        row('Apagar tudo', 'Volta ao estado inicial', `<button class="btn sm danger" id="a-reset">Apagar</button>`))}

      ${sec('Conta',
        row('Sair', 'Pede usuário e senha de novo ao abrir. Seus dados continuam neste aparelho.', `<button class="btn sm" id="a-logout">${icon('logout', 'sm')} Sair</button>`))}

      <p class="muted small" style="margin-top:20px;line-height:1.6">Sobre os lembretes: com o app fechado eles chegam como notificação push, inclusive com a tela bloqueada. Para aparecerem na tela de bloqueio, deixe as notificações do Attom (ou do navegador) liberadas para a tela de bloqueio nas configurações do celular. Modo economia de bateria pode atrasar alguns minutos; no Android, deixe o Chrome (ou o Attom) sem restrição de bateria. No computador, o push só chega se o navegador continuar rodando em segundo plano: no Chrome, ative em Configurações › Sistema › "Continuar executando apps em segundo plano quando o Google Chrome for fechado" (no Edge, a opção equivalente em Sistema e desempenho). Som com o app fechado: o navegador usa o som que o celular define para ele. No Android, baixe o som acima e escolha em Configurações › Notificações › Chrome (ou Attom) › categoria do site attom-phi.vercel.app › Som. No iPhone, as notificações exigem o app instalado na Tela de Início (iOS 16.4+), e o iOS não permite vibração personalizada.</p>
      </div>`;

    const save = () => { Store.save(); };
    this.pushStatus(el);
    this.pushTest(el);
    $('#a-chime', el).onclick = () => Reminders.chime();
    $('#a-logout', el).onclick = () => Auth.logout();
    $$('#a-theme button', el).forEach(b => b.onclick = () => { s.theme = b.dataset.t; save(); App.applyTheme(); App.render(); });
    const ins = $('#a-install', el); if (ins) ins.onclick = () => App.install();
    const sw = (name, fn) => { const i = $(`[name=${name}]`, el); if (i) i.onchange = () => { fn(i.checked); save(); if (i.checked && name !== 'vibrate' && name !== 'defaultRemind') Reminders.ensurePermission(); }; };
    sw('notif', v => s.notif = v);
    sw('vibrate', v => s.vibrate = v);
    sw('defaultRemind', v => s.defaultRemind = v);
    sw('w_remind', v => s.water.remind = v);
    sw('st_remind', v => s.study.remind = v);
    sw('wk_remind', v => s.workout.remind = v);
    const permBtn = $('#a-perm', el); if (permBtn) permBtn.onclick = () => Reminders.ensurePermission().then(() => App.render());
    const test = $('#a-test', el); if (test) test.onclick = () => Reminders.notify('Teste do Attom', 'Assim aparecem seus lembretes', { tag: 'test' });
    $('#a-vib', el).onchange = e => { s.vibratePattern = VIBES[e.target.value]; save(); Reminders.vibrate(); };
    $('#a-vibtest', el).onclick = () => { if (!navigator.vibrate) UI.toast('Vibração não suportada aqui'); Reminders.vibrate(); };
    UI.bindChips(el, 'defrem', true);
    $$('[data-chips=defrem] .chip', el).forEach(c => c.addEventListener('click', () => { s.defaultReminders = UI.chipVals(el, 'defrem').map(Number).sort((a, b) => a - b); save(); }));
    UI.bindChips(el, 'wkdays', true);
    $$('[data-chips=wkdays] .chip', el).forEach(c => c.addEventListener('click', () => { s.workout.days = UI.chipVals(el, 'wkdays').map(Number); save(); }));
    $('#a-wevery', el).onchange = e => { s.water.every = +e.target.value; save(); };
    $('#a-wfrom', el).onchange = e => { s.water.from = e.target.value; save(); };
    $('#a-wto', el).onchange = e => { s.water.to = e.target.value; save(); };
    $('#a-wgoal', el).onchange = e => { s.water.goal = +e.target.value || 2000; save(); };
    $('#a-stat', el).onchange = e => { s.study.remindAt = e.target.value; save(); };
    $('#a-wkat', el).onchange = e => { s.workout.at = e.target.value; save(); };
    $('#a-wkgoal', el).onchange = e => { s.workout.weekGoal = +e.target.value || 3; save(); };
    $('#a-exp', el).onclick = () => { UI.download(`attom-backup-${todayISO()}.json`, Store.exportJSON()); UI.toast('Backup exportado'); };
    $('#a-imp', el).onclick = async () => {
      const f = await UI.pickFile('.json,application/json'); if (!f) return;
      if (!await UI.confirm('Importar vai substituir todos os dados atuais deste aparelho.', 'Importar')) return;
      try { Store.importJSON(await f.text()); App.applyTheme(); App.render(); UI.toast('Backup importado'); }
      catch (e) { UI.toast('Arquivo inválido'); }
    };
    this.bindSync(el);
    $('#a-reset', el).onclick = async () => {
      if (!await UI.confirm('Todos os seus dados neste aparelho serão apagados. Isso não pode ser desfeito.', 'Apagar tudo')) return;
      Store.reset(); App.applyTheme(); App.go('hoje'); App.render();
    };
  },

  /* ---------- cloud sync ---------- */
  syncSection() {
    if (!Sync.enabled()) {
      return `<div class="setting" style="display:block">
          <div class="t">Mesmos dados no PC e no celular</div>
          <div class="d" style="margin-bottom:12px">Tudo é criptografado neste aparelho antes de ir para a nuvem. Sem conta e sem senha: os aparelhos se conectam por um código secreto.</div>
          <div class="flex wrap"><button class="btn primary" id="sy-create">${icon('cloud', 'sm')} Ativar neste aparelho</button>
          <button class="btn" id="sy-join">Já tenho um código</button></div></div>`;
    }
    return `<div class="setting"><div><div class="t flex" style="gap:8px">${icon('cloud', 'sm')} Ligada</div><div class="d" id="sy-status">${esc(Sync.statusText())}</div></div>
        <button class="btn sm" id="sy-now">${icon('refresh', 'sm')} Sincronizar</button></div>
      <div class="setting"><div><div class="t">Conectar outro aparelho</div><div class="d">Mostra o QR code e o código secreto</div></div>
        <button class="btn sm primary" id="sy-connect">${icon('qr', 'sm')} Conectar</button></div>
      <div class="setting"><div><div class="t">Desligar neste aparelho</div><div class="d">Os dados continuam aqui e na nuvem</div></div>
        <button class="btn sm danger" id="sy-off">Desligar</button></div>`;
  },

  bindSync(el) {
    const on = (id, fn) => { const b = $(id, el); if (b) b.onclick = fn; };
    on('#sy-create', async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Ativando…';
      try { await Sync.create(); App.render(); this.connectDialog(true); }
      catch (err) { UI.toast('Não deu para ativar: ' + (err.message || 'sem conexão')); App.render(); }
    });
    on('#sy-join', () => this.joinDialog(''));
    on('#sy-now', async () => { await Sync.syncNow(); App.render(); });
    on('#sy-connect', () => this.connectDialog(false));
    on('#sy-off', async () => {
      if (!await UI.confirm('Este aparelho para de sincronizar. Para voltar, você vai precisar do código.', 'Desligar')) return;
      Sync.disable(); App.render();
    });
    const st = $('#sy-status', el);
    if (st) {
      const upd = () => { if (document.body.contains(st)) st.textContent = Sync.statusText(); else document.removeEventListener('attom-sync', upd); };
      document.addEventListener('attom-sync', upd);
    }
  },

  connectDialog(first) {
    const code = Sync.meta.code, link = Sync.link();
    const s = UI.sheet(`
      <div class="sheet-head"><h2>${first ? 'Sincronização ativada' : 'Conectar outro aparelho'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <p class="muted" style="margin-top:0;font-size:14px">No celular, aponte a câmera para o QR code e abra o link. Ou abra o Attom lá e vá em Ajustes → <b>Já tenho um código</b>.</p>
      <div style="display:flex;justify-content:center;margin:8px 0 16px"><div id="sy-qr" style="background:#fff;padding:16px;border-radius:16px;width:228px;height:228px;display:grid;place-items:center" class="muted">Gerando QR…</div></div>
      <div class="card" style="text-align:center"><div class="lbl">Código secreto</div>
        <div style="font:600 19px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.04em;margin-top:6px;word-break:break-all">${esc(code)}</div></div>
      <div class="flex mt" style="justify-content:center">
        <button class="btn" id="sy-copy">${icon('copy', 'sm')} Copiar código</button>
        ${navigator.share ? `<button class="btn" id="sy-share">${icon('share', 'sm')} Enviar link</button>` : ''}</div>
      <p class="muted small" style="margin-bottom:0">Guarde esse código: quem tiver ele consegue abrir seus dados. Se perder, os dados continuam nos aparelhos conectados e você pode ativar de novo.</p>`);
    $('#sy-copy', s.el).onclick = async () => { try { await navigator.clipboard.writeText(code); UI.toast('Código copiado'); } catch (e) { UI.toast(code); } };
    const sh = $('#sy-share', s.el);
    if (sh) sh.onclick = async () => { try { await navigator.share({ title: 'Attom', text: 'Conectar ao Attom', url: link }); } catch (e) {} };
    this.loadQR().then(() => {
      const box = $('#sy-qr', s.el); if (!box) return;
      box.innerHTML = '';
      new QRCode(box, { text: link, width: 200, height: 200, colorDark: '#1A1918', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    }).catch(() => { const box = $('#sy-qr', s.el); if (box) box.textContent = 'Sem internet para gerar o QR. Use o código.'; });
  },

  loadQR() {
    if (window.QRCode) return Promise.resolve();
    return new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
      sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
    });
  },

  joinDialog(prefill) {
    if (Sync.enabled()) {
      if (prefill && Sync.norm(prefill) === Sync.norm(Sync.meta.code)) { UI.toast('Este aparelho já está conectado'); return; }
      UI.toast('Desligue a sincronização atual antes de entrar com outro código'); return;
    }
    const s = UI.sheet(`
      <div class="sheet-head"><h2>Entrar com código</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Código secreto</label>
        <input class="input" id="sy-code" value="${esc(prefill ? Sync.fmt(prefill) : '')}" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" style="font:600 17px ui-monospace,Consolas,monospace;letter-spacing:.04em"></div>
      <div class="lbl" style="margin-bottom:8px">E os dados que já estão neste aparelho?</div>
      <label class="row white" style="cursor:pointer;margin-bottom:8px;align-items:flex-start"><input type="radio" name="sy-mode" value="replace" checked style="accent-color:var(--ink);margin-top:3px">
        <span><b>Usar os dados da nuvem</b><br><span class="muted" style="font-size:13px">Recomendado para um aparelho novo. Os exemplos deste aparelho são descartados.</span></span></label>
      <label class="row white" style="cursor:pointer;align-items:flex-start"><input type="radio" name="sy-mode" value="merge" style="accent-color:var(--ink);margin-top:3px">
        <span><b>Juntar com os dados deste aparelho</b><br><span class="muted" style="font-size:13px">Mantém o que você já criou aqui e soma com a nuvem.</span></span></label>
      <div class="sheet-foot"><button class="btn primary" id="sy-go">Conectar</button></div>`);
    const inp = $('#sy-code', s.el);
    inp.oninput = () => { const p = inp.selectionStart === inp.value.length; const f = Sync.fmt(inp.value); if (f !== inp.value) { inp.value = f; if (p) inp.setSelectionRange(f.length, f.length); } };
    $('#sy-go', s.el).onclick = async e => {
      const b = e.currentTarget;
      const mode = $('[name=sy-mode]:checked', s.el).value;
      b.disabled = true; b.textContent = 'Conectando…';
      try {
        await Sync.join(inp.value, mode);
        s.close(); App.render(); UI.toast('Conectado. Seus dados estão sincronizados.');
      } catch (err) {
        b.disabled = false; b.textContent = 'Conectar';
        UI.toast(err.message || 'Sem conexão');
      }
    };
  }
};
