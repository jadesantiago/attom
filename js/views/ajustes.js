/* ============ Ajustes ============ */
const VIBES = {
  curta: [150],
  padrao: [200, 100, 200, 100, 300],
  longa: [400, 150, 400, 150, 600],
  insistente: [300, 100, 300, 100, 300, 100, 300, 100, 600]
};

Views.ajustes = {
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
        row('Seu nome', 'Usado na saudação', `<input class="input" id="a-name" value="${esc(s.user)}" style="max-width:180px">`) +
        row('Tema', '', `<div class="seg" id="a-theme">${[['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, l]) => `<button data-t="${k}" class="${s.theme === k ? 'on' : ''}">${l}</button>`).join('')}</div>`) +
        (!App.isStandalone() ? row('Instalar o app', 'Cria atalho no PC e no celular, abre em tela cheia', `<button class="btn primary sm" id="a-install">${icon('download', 'sm')} Instalar</button>`) : row('App instalado', 'Você está usando o Attom instalado', icon('check'))))}

      ${sec('Notificações e lembretes',
        row('Lembretes', 'Liga ou desliga todos os lembretes do app', UI.switchHTML('notif', s.notif)) +
        row('Permissão do navegador', permTxt, perm === 'granted' ? `<button class="btn sm" id="a-test">${icon('bell', 'sm')} Testar</button>` : perm === 'default' ? `<button class="btn sm primary" id="a-perm">Permitir</button>` : '') +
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
        row('Backup', 'Os dados ficam só neste aparelho. Exporte para guardar ou levar para outro aparelho.', `<div class="flex"><button class="btn sm" id="a-exp">${icon('download', 'sm')} Exportar</button><button class="btn sm" id="a-imp">${icon('upload', 'sm')} Importar</button></div>`) +
        row('Apagar tudo', 'Volta ao estado inicial', `<button class="btn sm danger" id="a-reset">Apagar</button>`))}

      <p class="muted" style="font-size:12.5px;margin-top:20px;line-height:1.6">Sobre os lembretes: o navegador entrega as notificações enquanto o Attom está aberto ou em segundo plano. Com o app totalmente fechado, alguns celulares podem atrasar ou segurar os avisos. No iPhone, as notificações exigem o app instalado na Tela de Início (iOS 16.4+), e o iOS não permite vibração personalizada.</p>
      </div>`;

    const save = () => { Store.save(); };
    $('#a-name', el).onchange = e => { s.user = e.target.value.trim(); save(); };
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
    $('#a-reset', el).onclick = async () => {
      if (!await UI.confirm('Todos os seus dados neste aparelho serão apagados. Isso não pode ser desfeito.', 'Apagar tudo')) return;
      Store.reset(); App.applyTheme(); App.go('hoje'); App.render();
    };
  }
};
