/* ============ Dieta + Água ============ */
const MEALS = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia'];
const MEAL_ICONS = { 'Café da manhã': 'sunrise', 'Lanche da manhã': 'coffee', 'Almoço': 'sun', 'Lanche da tarde': 'cup', 'Jantar': 'moon', 'Ceia': 'star' };

/* Ready-made days. Values per portion, rounded from TACO and labels. */
const DIET_PLANS = [
  { id: 'treino-manha', name: 'Dia de treino de manhã', desc: 'Café 1 h antes do treino, whey logo depois', items: [
    ['Café da manhã', 'Banana', '1 média', 90, 1],
    ['Café da manhã', 'Aveia em flocos', '30 g (3 col. sopa)', 115, 4],
    ['Café da manhã', 'Ovos mexidos', '2 un', 155, 13],
    ['Café da manhã', 'Café sem açúcar', '1 xícara', 5, 0],
    ['Lanche da manhã', 'Whey protein com água (pós-treino)', '1 scoop (30 g)', 120, 24],
    ['Lanche da manhã', 'Banana', '1 média', 90, 1],
    ['Almoço', 'Arroz', '4 col. sopa (120 g)', 155, 3],
    ['Almoço', 'Feijão', '1 concha (100 g)', 75, 5],
    ['Almoço', 'Peito de frango grelhado', '120 g', 195, 38],
    ['Almoço', 'Salada verde com azeite', 'à vontade + 1 col. chá', 45, 1],
    ['Lanche da tarde', 'Pão integral', '2 fatias', 140, 6],
    ['Lanche da tarde', 'Ovos cozidos', '2 un', 155, 13],
    ['Lanche da tarde', 'Maçã ou mamão', '1 porção', 70, 0],
    ['Jantar', 'Patinho moído', '100 g', 220, 36],
    ['Jantar', 'Batata-doce cozida', '150 g', 115, 1],
    ['Jantar', 'Legumes refogados', '1 prato raso', 60, 2],
    ['Ceia', 'Iogurte natural', '1 pote (170 g)', 105, 6]
  ] }
];

Views.dieta = {
  title: 'Dieta e água',
  sel: null,
  openMeal: undefined, // undefined: open the next meal by the clock; null: all closed

  day(iso) {
    const days = Store.data.diet.days;
    if (!days[iso]) days[iso] = { water: 0, meals: [] };
    return days[iso];
  },

  /* Puts a ready-made day on a date. Fixed ids per date, so applying it on two devices gives one copy. */
  applyPlan(iso, plan) {
    const day = this.day(iso);
    plan.items.forEach(([meal, food, qty, kcal, prot], i) => {
      const id = `${plan.id}-${iso}-${i}`;
      if (!day.meals.some(m => m.id === id)) day.meals.push({ id, meal, food, qty, kcal, prot });
    });
    Store.save();
  },

  /* One-time: the plan the user asked for, on 4 Dec 2026, if that day is still empty */
  seedPlan() {
    const s = Store.data.settings.diet, iso = '2026-12-04';
    if (s.seeded) return;
    s.seeded = true;
    const day = (Store.data.diet.days[iso] || {}).meals || [];
    if (todayISO() <= iso && !day.length) this.applyPlan(iso, DIET_PLANS[0]); else Store.save();
  },

  /* Bouncy accordion (beUI): one meal open at a time; the open one springs apart from its neighbours */
  accordion(day) {
    const meals = MEALS.filter(m => day.meals.some(x => x.meal === m));
    if (this.openMeal === undefined) {
      const h = new Date().getHours(), byClock = h < 10 ? 0 : h < 12 ? 1 : h < 15 ? 2 : h < 18 ? 3 : h < 21 ? 4 : 5;
      this.openMeal = meals.find(m => MEALS.indexOf(m) >= byClock) || meals[0];
    }
    const open = meals.indexOf(this.openMeal);
    return `<div class="bacc">${meals.map((m, i) => {
      const items = day.meals.filter(x => x.meal === m);
      const k = items.reduce((a, x) => a + (+x.kcal || 0), 0), g = items.reduce((a, x) => a + (+x.prot || 0), 0);
      const cls = i === open ? 'open' : i === open - 1 ? 'pre' : i === open + 1 ? 'post' : '';
      return `<div class="bacc-item ${cls}" data-meal="${esc(m)}">
        <button class="bacc-trig" aria-expanded="${i === open}" aria-controls="ml-${i}">
          ${icon(MEAL_ICONS[m] || 'drop', 'sm')}<span class="bacc-title">${m}</span>
          <span class="bacc-sum num">${fmtNum(k)} kcal</span><span class="bacc-chev">${icon('down', 'sm')}</span></button>
        <div class="bacc-body" id="ml-${i}" role="region"><div class="bacc-in">
          ${items.map(x => `<button class="meal-item" data-m="${x.id}"><span class="mi-name">${esc(x.food)}${x.qty ? `<span> ${esc(x.qty)}</span>` : ''}</span><span class="num">${fmtNum(x.kcal)} kcal${x.prot ? ` · ${x.prot} g` : ''}</span></button>`).join('')}
          ${g ? `<div class="bacc-foot num">${fmtNum(g)} g de proteína</div>` : ''}
        </div></div></div>`;
    }).join('')}</div>`;
  },
  bindAccordion(el) {
    const items = $$('.bacc-item', el);
    const paint = () => items.forEach((it, i) => {
      const o = items.findIndex(x => x.dataset.meal === this.openMeal);
      it.classList.toggle('open', i === o); it.classList.toggle('pre', o >= 0 && i === o - 1); it.classList.toggle('post', o >= 0 && i === o + 1);
      $('.bacc-trig', it).setAttribute('aria-expanded', i === o);
    });
    items.forEach(it => $('.bacc-trig', it).onclick = () => {
      this.openMeal = this.openMeal === it.dataset.meal ? null : it.dataset.meal; paint();
    });
  },

  /* Meals that came from a ready-made day, on the selected date */
  planItems() {
    const day = this.day(this.sel);
    return day.meals.filter(m => DIET_PLANS.some(p => m.id.startsWith(`${p.id}-${this.sel}-`)));
  },

  removePlan() {
    const day = this.day(this.sel), gone = this.planItems();
    if (!gone.length) return;
    day.meals = day.meals.filter(m => !gone.includes(m)); Store.save(); App.render();
    UI.toast(`Cardápio removido (${gone.length} itens)`, { label: 'Desfazer', fn: () => { day.meals.push(...gone); Store.save(); App.render(); } });
  },

  pickPlan() {
    const used = this.planItems().length;
    const sh = UI.sheet(`<div class="sheet-head"><h2>Cardápios</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="list">${DIET_PLANS.map(p => {
        const k = p.items.reduce((a, x) => a + x[3], 0), g = p.items.reduce((a, x) => a + x[4], 0);
        return `<button class="row click" data-p="${p.id}" style="text-align:left"><span class="grow"><span class="title">${esc(p.name)}</span><br><span class="muted small">${esc(p.desc)}</span></span><span class="muted small num">${fmtNum(k)} kcal · ${g} g prot</span></button>`;
      }).join('')}</div>
      ${used ? `<div class="sheet-foot"><button class="btn danger" data-rm>${icon('trash', 'sm')} Remover cardápio deste dia</button></div>` : ''}`);
    const rm = $('[data-rm]', sh.el);
    if (rm) rm.onclick = () => { sh.close(); this.removePlan(); };
    $$('[data-p]', sh.el).forEach(b => b.onclick = () => {
      this.applyPlan(this.sel, DIET_PLANS.find(p => p.id === b.dataset.p));
      sh.close(); App.render(); UI.toast(`Cardápio adicionado em ${fmtDate(this.sel).toLowerCase()}`);
    });
  },

  addWater(ml) {
    const day = this.day(todayISO());
    day.water = Math.max(0, (day.water || 0) + ml);
    day.lastAdd = Date.now();
    Store.save();
    const goal = Store.data.settings.water.goal;
    if (ml > 0 && day.water >= goal && day.water - ml < goal) { Reminders.vibrate([80, 50, 200]); UI.toast('Meta de água do dia concluída'); }
    else UI.toast(ml > 0 ? `+${ml} ml · ${fmtL(day.water)} hoje` : `${fmtL(day.water)} hoje`);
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
                <div class="figure">${fmtL(day.water, false)}<span class="unit"> / ${fmtL(w.goal)}</span></div>
                <div class="muted small">${(day.water || 0) >= w.goal ? 'Meta do dia concluída' : `Faltam ${Math.ceil((w.goal - (day.water || 0)) / w.cup)} × ${w.cup} ml`}</div>
                <div class="flex wrap mt-s">
                  <button class="btn sm primary" data-w="${w.cup}">+${w.cup} ml</button>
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
            <div class="card"><div class="flex between"><span class="lbl">Calorias</span>${UI.ring(kcal / s.diet.kcal, 34, 4)}</div><div class="figure">${fmtNum(kcal)}<span class="unit"> / ${fmtNum(s.diet.kcal)} kcal</span></div></div>
            <div class="card"><div class="flex between"><span class="lbl">Proteína</span>${UI.ring(prot / s.diet.prot, 34, 4, 'var(--accent)')}</div><div class="figure">${fmtNum(prot)}<span class="unit"> / ${fmtNum(s.diet.prot)} g</span></div></div>
          </div>
          <div class="h2">Refeições <span class="flex"><button class="btn sm ghost" id="dt-plan">${icon('list', 'sm')} Cardápio</button><button class="btn sm ghost" id="dt-copy" title="Copiar refeições do dia anterior">${icon('repeat', 'sm')} Repetir ontem</button><button class="btn sm" id="dt-add">${icon('plus', 'sm')} Alimento</button></span></div>
          ${day.meals.length ? this.accordion(day) : UI.empty('Nada registrado', 'Anote o que comeu para acompanhar calorias e proteína.')}
          <button class="btn sm ghost mt" id="dt-goals">${icon('settings', 'sm')} Metas diárias</button>
        </div>
      </div>`;

    $('#dt-prev', el).onclick = () => { this.sel = addDays(this.sel, -1); this.openMeal = undefined; App.render(); };
    $('#dt-next', el).onclick = () => { this.sel = addDays(this.sel, 1); this.openMeal = undefined; App.render(); };
    $('#dt-today', el).onclick = () => { this.sel = t; this.openMeal = undefined; App.render(); };
    $$('[data-w]', el).forEach(b => b.onclick = () => {
      if (this.sel === t) this.addWater(+b.dataset.w);
      else { day.water = Math.max(0, (day.water || 0) + +b.dataset.w); Store.save(); App.render(); }
    });
    $('[name=wrem]', el).onchange = e => { w.remind = e.target.checked; Store.save(); if (w.remind) Reminders.ensurePermission(); App.render(); };
    $('#dt-add', el).onclick = () => this.editMeal(null);
    $('#dt-plan', el).onclick = () => this.pickPlan();
    $$('[data-m]', el).forEach(r => r.onclick = () => this.editMeal(day.meals.find(x => x.id === r.dataset.m)));
    this.bindAccordion(el);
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
        <div class="field"><label>Garrafa ou copo (ml)</label><input class="input" type="number" name="cup" value="${w.cup}"></div></div>
        <div class="sheet-foot"><button class="btn primary" data-s>Salvar</button></div>`);
      $('[data-s]', sh.el).onclick = () => {
        const f = UI.form(sh.el);
        s.diet.kcal = f.kcal || 2000; s.diet.prot = f.prot || 100; w.goal = f.goal || 2000; w.cup = f.cup || 500;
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
