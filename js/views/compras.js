/* ============ Lista de compras ============ */
const SHOP_CATS = {
  hortifruti: ['Hortifruti', 'leaf'], carnes: ['Carnes e ovos', 'egg'], laticinios: ['Laticínios', 'milk'],
  padaria: ['Padaria', 'wheat'], mercearia: ['Mercearia', 'can'], bebidas: ['Bebidas', 'cup'],
  congelados: ['Congelados', 'snow'], higiene: ['Higiene', 'bottle'], limpeza: ['Limpeza', 'bucket'], outros: ['Outros', 'bag']
};
const CAT_GUESS = [
  [/banana|maçã|maca|tomate|alface|cebola|alho|batata|cenoura|fruta|laranja|limão|limao|abacate|brócolis|brocolis|verdura|legume|mamão|mamao|uva|morango/i, 'hortifruti'],
  [/frango|carne|peixe|ovo|patinho|alcatra|linguiça|linguica|atum|sardinha|peito/i, 'carnes'],
  [/leite|queijo|iogurte|manteiga|requeijão|requeijao|whey|creme de leite/i, 'laticinios'],
  [/pão|pao|bolo|torrada|biscoito/i, 'padaria'],
  [/arroz|feijão|feijao|macarrão|macarrao|aveia|café|cafe|açúcar|acucar|óleo|oleo|azeite|farinha|sal|tempero|molho|granola|pasta de amendoim/i, 'mercearia'],
  [/água|agua|suco|refrigerante|cerveja|chá|cha/i, 'bebidas'],
  [/sabonete|shampoo|condicionador|pasta de dente|escova|desodorante|papel higiênico|papel higienico|absorvente/i, 'higiene'],
  [/detergente|sabão|sabao|amaciante|esponja|desinfetante|água sanitária|saco de lixo/i, 'limpeza']
];

Views.compras = {
  title: 'Compras',
  render(el) {
    const d = Store.data, open = d.shopping.filter(x => !x.done), done = d.shopping.filter(x => x.done);
    const groups = Object.keys(SHOP_CATS).map(k => [k, open.filter(x => x.cat === k)]).filter(([, l]) => l.length);
    el.innerHTML = `
      ${UI.head('Compras', `${open.length} ${open.length === 1 ? 'item' : 'itens'} para comprar`,
        `<button class="icon-btn" id="s-share" aria-label="Compartilhar lista">${icon('share')}</button>`)}
      <form class="input-row mb" id="s-form" autocomplete="off">
        <input class="input" name="q" placeholder="Adicionar item… ex.: 2 leite" style="background:var(--surface);border-color:var(--line)">
        <button class="btn primary" type="submit" aria-label="Adicionar">${icon('plus', 'sm')}</button>
      </form>
      <div style="max-width:720px">
      ${groups.length ? groups.map(([k, l]) => `<div class="section-label"><span>${SHOP_CATS[k][0]}</span></div>
        <div class="list">${l.map(x => this.item(x)).join('')}</div>`).join('') : UI.empty('Lista vazia', 'Digite acima para adicionar. A categoria é escolhida sozinha.')}
      ${done.length ? `<div class="h2">No carrinho <button class="btn sm ghost" id="s-clear">${icon('trash', 'sm')} Limpar</button></div><div class="list">${done.map(x => this.item(x)).join('')}</div>` : ''}
      </div>`;

    $('#s-form', el).onsubmit = e => {
      e.preventDefault();
      const v = e.target.q.value.trim(); if (!v) return;
      const m = v.match(/^(\d+[.,]?\d*\s*(?:x|kg|g|l|ml|un|pct|cx)?)\s+(.+)$/i);
      const name = m ? m[2] : v, qty = m ? m[1] : '';
      const cat = (CAT_GUESS.find(([r]) => r.test(name)) || [0, 'outros'])[1];
      Store.set(dd => dd.shopping.unshift({ id: uid(), name, qty, cat, done: false }));
      App.render(); setTimeout(() => $('#s-form input').focus(), 0);
    };
    $$('[data-tog]', el).forEach(b => b.onclick = () => {
      const x = d.shopping.find(y => y.id === b.dataset.tog);
      Store.set(() => x.done = !x.done); Reminders.vibrate([20]); App.render();
    });
    $$('[data-ed]', el).forEach(b => b.onclick = e => { e.stopPropagation(); this.edit(d.shopping.find(y => y.id === b.dataset.ed)); });
    const cl = $('#s-clear', el);
    if (cl) cl.onclick = () => {
      const removed = d.shopping.filter(x => x.done);
      Store.set(dd => dd.shopping = dd.shopping.filter(x => !x.done)); App.render();
      UI.toast(`${removed.length} removidos`, { label: 'Desfazer', fn: () => { Store.set(dd => dd.shopping.push(...removed)); App.render(); } });
    };
    $('#s-share', el).onclick = async () => {
      const txt = 'Lista de compras\n' + open.map(x => `• ${x.qty ? x.qty + ' ' : ''}${x.name}`).join('\n');
      if (navigator.share) { try { await navigator.share({ text: txt }); } catch (e) {} }
      else { await navigator.clipboard.writeText(txt); UI.toast('Lista copiada'); }
    };
  },

  item(x) {
    return `<div class="shop-item ${x.done ? 'done' : ''}" data-tog="${x.id}" role="button">
      <div class="emo">${icon(SHOP_CATS[x.cat] ? SHOP_CATS[x.cat][1] : 'bag')}</div>
      <div class="grow"><div class="nm">${esc(x.name)}</div><div class="ct">${SHOP_CATS[x.cat] ? SHOP_CATS[x.cat][0] : ''}</div></div>
      ${x.qty ? `<div class="qty">${esc(x.qty)}</div>` : ''}
      <button class="icon-btn plain sm" data-ed="${x.id}" aria-label="Editar">${icon('more', 'sm')}</button></div>`;
  },

  edit(x) {
    const isNew = !x;
    x = x ? { ...x } : { id: uid(), name: '', qty: '', cat: 'outros', done: false };
    const sh = UI.sheet(`<div class="sheet-head"><h2>${isNew ? 'Novo item' : 'Item'}</h2><button class="icon-btn plain" data-close>${icon('x')}</button></div>
      <div class="fields-2"><div class="field"><label>Item</label><input class="input" name="name" value="${esc(x.name)}"></div>
      <div class="field"><label>Quantidade</label><input class="input" name="qty" value="${esc(x.qty)}"></div></div>
      <div class="field"><label>Categoria <span class="cat-name" id="cat-name">${SHOP_CATS[x.cat] ? SHOP_CATS[x.cat][0] : ''}</span></label>
        <div class="chips icons" data-chips="cat" data-glide role="radiogroup" aria-label="Categoria">${Object.entries(SHOP_CATS).map(([k, [l, e]]) => `<button type="button" class="chip icon-chip ${x.cat === k ? 'on' : ''}" data-val="${k}" title="${l}" aria-label="${l}" role="radio" aria-checked="${x.cat === k}">${icon(e)}</button>`).join('')}</div></div>
      <div class="sheet-foot">${!isNew ? `<button class="btn danger" data-del>${icon('trash', 'sm')}</button>` : ''}<button class="btn primary" data-s>Salvar</button></div>`);
    UI.bindChips(sh.el, 'cat');
    $$('[data-chips="cat"] .chip', sh.el).forEach(c => c.addEventListener('click', () => {
      $('#cat-name', sh.el).textContent = c.title;
      $$('[data-chips="cat"] .chip', sh.el).forEach(y => y.setAttribute('aria-checked', y === c));
    }));
    $('[data-s]', sh.el).onclick = () => {
      const f = UI.form(sh.el); if (!f.name) return;
      Object.assign(x, f, { cat: UI.chipVal(sh.el, 'cat') || 'outros' });
      Store.set(d => { const i = d.shopping.findIndex(y => y.id === x.id); i >= 0 ? d.shopping[i] = x : d.shopping.unshift(x); });
      sh.close(); App.render();
    };
    const del = $('[data-del]', sh.el);
    if (del) del.onclick = () => { Store.set(d => d.shopping = d.shopping.filter(y => y.id !== x.id)); sh.close(); App.render(); };
  }
};
