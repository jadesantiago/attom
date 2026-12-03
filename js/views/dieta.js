/* ============ Dieta + Água ============ */
const MEALS = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia'];

Views.dieta = {
  title: 'Dieta e água',
  sel: null,

  day(iso) {
    const days = Store.data.diet.days;
    if (!days[iso]) days[iso] = { water: 0, meals: [] };
    return days[iso];
  },

  addWater(ml) {
    const day = this.day(todayISO());
    day.water = Math.max(0, (day.water || 0) + ml);
    day.lastAdd = Date.now();
    Store.save();
    const goal = Store.data.settings.water.goal;
    if (ml > 0 && day.water >= goal && day.water - ml < goal) { Reminders.vibrate([80, 50, 200]); UI.toast('Meta de água batida! 💧'); }
    else UI.toast(ml > 0 ? `+${ml} ml · ${day.water} ml hoje` : `${day.water} ml hoje`);
    if (App.route === 'dieta') App.render();
  },

  render(el) {
    const d = Store.data, s = d.settings, t = todayISO();
    if (!this.sel) this.sel = t;
    const day = this.day(this.sel), w = s.water;
    const pct = Math.min(1, (day.water || 0) / w.goal);
    const week = [...Array(7)].map((_, i) => addDays(t, i - 6));
    const kcal = day.meals.reduce((a, m) => a + (+m.kcal || 0), 0);
    const prot = day.meals.reduce((a, m) => a + (+m.prot || 0), 0);

    el.innerHTML = `
      ${UI.head('Dieta e água', fmtDate(this.sel), `<button class="icon-btn" id="dt-prev" aria-label="Dia anterior">${icon('left')}</button><button class="btn sm" id="dt-today">Hoje</button><button class="icon-btn" id="dt-next" aria-label="Próximo dia">${icon('right')}</button>`)}
      <div class="grid two" style="align-items:start">
        <div>
          <div class="card white">
            <div class="water">
              <div class="glass"><i style="height:${pct * 100}%"></i><b>${Math.round(pct * 100)}%</b></div>
              <div style="flex:1">
                <div class="lbl">Água ${this.sel === t ? 'hoje' : ''}</div>
                <div style="font-size:28px;font-weight:700;letter-spacing:-.02em">${day.water || 0}<span class="muted" style="font-size:15px;font-weight:500"> / ${w.goal} ml</span></div>
                <div class="muted" style="font-size:13px">${Math.max(0, Math.ceil((w.goal - (day.water || 0)) / w.cup))} copos de ${w.cup} ml para a meta</div>
                <div class="flex wrap mt-s">
                  ${[w.cup, 500].filter((v, i, a) => a.indexOf(v) === i).map(v => `<button class="btn sm primary" data-w="${v}">+${v} ml</button>`).join('')}
                  <button class="btn sm" data-w="-${w.cup}" aria-label="Desfazer">−${w.cup}</button>
                </div>
              </div>
            </div>
            <div class="divider"></div>
            <div class="wbars">${week.map(x => { const v = (d.diet.days[x] || {}).water || 0; return `<div><i class="${v >= w.goal ? 'met' : ''}" style="height:${Math.max(4, Math.min(1, v / w.goal) * 64)}px"></i>${DOW1[parseISO(x).getDay()]}</div>`; }).join('')}</div>
            <div class="setting" style="padding-bottom:0"><div><div class="t">Lembrete de água</div><div class="d">${w.remind ? `A cada ${w.every} min, das ${w.from} às ${w.to}` : 'Desligado'}</div></div>${UI.switchHTML('wrem', w.remind)}</div>
          </div>
        </div>
        <div>
          <div class="macro">
            <div class="card"><div class="flex between"><span class="lbl">Calorias</span>${UI.ring(kcal / s.diet.kcal, 34, 4)}</div><div style="font-size:22px;font-weight:650">${kcal}<span class="muted" style="font-size:13px;font-weight:500"> / ${s.diet.kcal} kcal</span></div></div>
            <div class="card"><div class="flex between"><span class="lbl">Proteína</span>${UI.ring(prot / s.diet.prot, 34, 4, 'var(--accent)')}</div><div style="font-size:22px;font-weight:650">${prot}<span class="muted" style="font-size:13px;font-weight:500"> / ${s.diet.prot} g</span></div></div>
          </div>
          <div class="h2">Refeições <span class="flex"><button class="btn sm ghost" id="dt-copy" title="Copiar refeições do dia anterior">${icon('repeat', 'sm')} Repetir ontem</button><button class="btn sm" id="dt-add">${icon('plus', 'sm')} Alimento</button></span></div>
          ${day.meals.length ? MEALS.filter(m => day.meals.some(x => x.meal === m)).map(m => {
            const items = day.meals.filter(x => x.meal === m);
            return `<div class="section-label">${m}<span style="margin-left:auto">${items.reduce((a, x) => a + (+x.kcal || 0), 0)} kcal</span></div>
              <div class="list">${items.map(x => `<div class="row click" data-m="${x.id}"><span class="grow"><span class="title">${esc(x.food)}</span>${x.qty ? `<span class="muted" style="font-size:13px"> · ${esc(x.qty)}</span>` : ''}</span><span class="muted" style="font-size:13px">${x.kcal || 0} kcal${x.prot ? ' · ' + x.prot + ' g prot' : ''}</span></div>`).join('')}</div>`;
          }).join('') : UI.empty('Nada registrado', 'Anote o que comeu para acompanhar calorias e proteína.')}
          <button class="btn sm ghost mt" id="dt-goals">${icon('settings', 'sm')} Metas diárias</button>
        </div>
      </div>`;

    $('#dt-prev', el).onclick = () => { this.sel = addDays(this.sel, -1); App.render(); };
    $('#dt-next', el).onclick = () => { this.sel = addDays(this.sel, 1); App.render(); };
    $('#dt-today', el).onclick = () => { this.sel = t; App.render(); };
    $$('[data-w]', el).forEach(b => b.onclick = () => {
      if (this.sel === t) this.addWater(+b.dataset.w);
      else { day.water = Math.max(0, (day.water || 0) + +b.dataset.w); Store.save(); App.render(); }
    });
    $('[name=wrem]', el).onchange = e => { w.remind = e.target.checked; Store.save(); if (w.remind) Reminders.ensurePermission(); App.render(); };
    $('#dt-add', el).onclick = () => this.editMeal(null);
    $$('[data-m]', el).forEach(r => r.onclick = () => this.editMeal(day.meals.find(x => x.id === r.dataset.m)));
    $('#dt-copy', el).onclick = () => {
      const prev = (d.diet.days[addDays(this.sel, -1)] || {}).meals || [];
      if (!prev.length) { UI.toast('Nada registrado no dia anterior'); return; }
      day.meals.push(...prev.map(m => ({ ...m, id: uid() }))); Store.save(); App.render(); UI.toast(`${prev.length} itens copiados`);
    };
    $('#dt-goals', el).onclick = () => {
      const sh = UI.sheet(`<div class="sheet-head"><h2>Metas diárias</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
        <div class="fields-2"><div class="field"><label>Calorias (kcal)</label><input class="input" type="number" name="kcal" value="${s.diet.kcal}"></div>
        <div class="field"><label>Proteína (g)</label><input class="input" type="number" name="prot" value="${s.diet.prot}"></div></div>
        <div class="fields-2"><div class="field"><label>Água (ml)</label><input class="input" type="number" name="goal" value="${w.goal}"></div>
        <div class="field"><label>Tamanho do copo (ml)</label><input class="input" type="number" name="cup" value="${w.cup}"></div></div>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
      $('[data-s]', sh.el).onclick = () => {
        const f = UI.form(sh.el);
        s.diet.kcal = f.kcal || 2000; s.diet.prot = f.prot || 100; w.goal = f.goal || 2000; w.cup = f.cup || 250;
        Store.save(); sh.close(); App.render();
      };
    };
  },

  editMeal(m) {
    const isNew = !m, day = this.day(this.sel);
    const h = new Date().getHours();
    const guess = h < 10 ? MEALS[0] : h < 12 ? MEALS[1] : h < 15 ? MEALS[2] : h < 18 ? MEALS[3] : h < 21 ? MEALS[4] : MEALS[5];
    m = m ? { ...m } : { id: uid(), meal: guess, food: '', qty: '', kcal: '', prot: '' };
    // suggestions from past foods
    const past = {};
    Object.values(Store.data.diet.days).forEach(dd => (dd.meals || []).forEach(x => past[x.food] = x));
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Adicionar alimento' : 'Alimento'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="field"><label>Refeição</label><div class="chips" data-chips="meal">${MEALS.map(x => `<button type="button" class="chip ${m.meal === x ? 'on' : ''}" data-val="${x}">${x}</button>`).join('')}</div></div>
      <div class="field"><label>Alimento</label><input class="input" name="food" list="foods" value="${esc(m.food)}" placeholder="Ex.: Ovos mexidos"><datalist id="foods">${Object.keys(past).map(f => `<option value="${esc(f)}">`).join('')}</datalist></div>
      <div class="fields-3"><div class="field"><label>Porção</label><input class="input" name="qty" value="${esc(m.qty)}" placeholder="2 un"></div>
        <div class="field"><label>Kcal</label><input class="input" type="number" name="kcal" value="${m.kcal}"></div>
        <div class="field"><label>Proteína (g)</label><input class="input" type="number" name="prot" value="${m.prot}"></div></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    UI.bindChips(sh.el, 'meal');
    $('[name=food]', sh.el).onchange = e => {
      const p = past[e.target.value];
      if (p && isNew) { $('[name=qty]', sh.el).value = p.qty || ''; $('[name=kcal]', sh.el).value = p.kcal || ''; $('[name=prot]', sh.el).value = p.prot || ''; }
    };
    $('[data-s]', sh.el).onclick = () => {
      const f = UI.form(sh.el); if (!f.food) return;
      Object.assign(m, { food: f.food, qty: f.qty, kcal: f.kcal || 0, prot: f.prot || 0, meal: UI.chipVal(sh.el, 'meal') || guess });
      const i = day.meals.findIndex(x => x.id === m.id); i >= 0 ? day.meals[i] = m : day.meals.push(m);
      Store.save(); sh.close(); App.render();
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = () => { day.meals = day.meals.filter(x => x.id !== m.id); Store.save(); sh.close(); App.render(); };
  }
};
