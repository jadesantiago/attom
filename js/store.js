/* ============ Data store (localStorage) + media store (IndexedDB) ============ */
const KEY = 'attom:v1';

const TAGS = {
  estudos: 'Estudos',
  profissao: 'Profissão',
  lazer: 'Lazer',
  rotina: 'Rotina'
};

const SUBJECTS_UEMG = [
  'Língua Portuguesa', 'Literatura', 'Redação', 'Matemática', 'Física', 'Química',
  'Biologia', 'História', 'Geografia', 'Língua Estrangeira'
];

const REMINDER_OPTS = [
  [0, 'Na hora'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'],
  [60, '1 h'], [120, '2 h'], [1440, '1 dia']
];

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function defaults() {
  return {
    v: 1,
    settings: {
      theme: 'auto',
      notif: true,                 // master switch for reminders
      vibrate: true,
      vibratePattern: [200, 100, 200, 100, 300],
      defaultRemind: true,
      defaultReminders: [15],
      user: '',
      water: { goal: 2500, cup: 250, remind: true, every: 90, from: '08:00', to: '21:00' },
      pomodoro: { focus: 25, short: 5, long: 15, every: 4, autoNext: false, notify: true },
      study: { examName: 'Vestibular UEMG', examDate: '', remind: true, remindAt: '19:00', dailyGoal: 20 },
      workout: { remind: false, days: [1, 3, 5], at: '18:00', weekGoal: 4 },
      diet: { kcal: 2000, prot: 120 }
    },
    events: [],
    books: [],
    subjects: SUBJECTS_UEMG.slice(),
    questions: [],          // legacy question bank (no longer shown)
    topics: [],             // conteúdos: spaced reviews, sub-topics, notes
    exercises: [],          // exercise sessions per conteúdo
    mistakes: [],           // caderno de erros
    pomo: { sessions: [] , timer: null },
    workouts: [],
    workoutLog: [],
    shopping: [],
    notes: [],
    projects: [],
    goals: [],
    diet: { days: {} },
    kindle: { lastSync: null, fileName: '' },
    fired: {}
  };
}

function deepMerge(base, over) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
  const out = { ...base };
  for (const k in over) {
    out[k] = (k in base && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k]))
      ? deepMerge(base[k], over[k]) : over[k];
  }
  return out;
}

const Store = {
  data: null,
  listeners: new Set(),
  load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    this.data = raw ? deepMerge(defaults(), raw) : seed(defaults());
    if (!raw) this.save();
    return this.data;
  },
  rev: 0, // bumps on every save; lets cloud sync detect edits made while it was waiting on the network
  save() {
    this.rev++;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); }
    catch (e) { UI && UI.toast('Sem espaço para salvar. Exporte um backup em Ajustes.'); }
    this.listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  },
  set(fn) { fn(this.data); this.save(); },
  onChange(fn) { this.listeners.add(fn); },
  exportJSON() { return JSON.stringify(this.data, null, 2); },
  importJSON(text) {
    const obj = JSON.parse(text);
    if (!obj || typeof obj !== 'object' || !obj.settings) throw new Error('Arquivo inválido');
    this.data = deepMerge(defaults(), obj);
    this.save();
  },
  reset() { this.data = seed(defaults()); this.save(); }
};

/* A few starter items so the app is not empty on first open */
function seed(d) {
  const t = todayISO();
  d.events.push(
    { id: uid(), kind: 'tarefa', title: 'Revisar funções do 1º grau', date: t, start: '08:00', end: '08:50', tag: 'estudos', done: false, remind: true, reminders: [10], repeat: 'none', notes: '' },
    { id: uid(), kind: 'tarefa', title: 'Treino de pernas', date: t, start: '18:00', end: '19:00', tag: 'rotina', done: false, remind: true, reminders: [30], repeat: 'none', notes: '' },
    { id: uid(), kind: 'compromisso', title: 'Leitura antes de dormir', date: t, start: '22:00', end: '22:30', tag: 'lazer', done: false, remind: false, reminders: [], repeat: 'daily', notes: '' }
  );
  d.books.push(
    { id: uid(), title: 'Hábitos Atômicos', author: 'James Clear', cover: '', status: 'lendo', progress: 40, rating: 0, review: '', notes: '', highlights: [
      { id: uid(), text: 'Você não sobe ao nível das suas metas. Você cai ao nível dos seus sistemas.', loc: '', note: '', date: t }
    ], added: t },
    { id: uid(), title: 'Trabalho Focado', author: 'Cal Newport', cover: '', status: 'quero', progress: 0, rating: 0, review: '', notes: '', highlights: [], added: t }
  );
  d.topics.push({ id: uid(), subject: 'Matemática', title: 'Funções do 1º grau', created: t, stage: 0, next: t, history: [], notes: '', items: [
    { id: uid(), t: 'Coeficiente angular e linear', done: true }, { id: uid(), t: 'Gráfico e raiz', done: false }
  ] });
  d.workouts.push({ id: uid(), name: 'Treino A · Pernas', exercises: [
    { id: uid(), name: 'Agachamento livre', gif: '', sets: 4, reps: '10', weight: '', rest: 90 },
    { id: uid(), name: 'Leg press', gif: '', sets: 4, reps: '12', weight: '', rest: 75 },
    { id: uid(), name: 'Cadeira extensora', gif: '', sets: 3, reps: '15', weight: '', rest: 60 }
  ]});
  d.shopping.push(
    { id: uid(), name: 'Banana', qty: '1 dúzia', cat: 'hortifruti', done: false },
    { id: uid(), name: 'Ovos', qty: '30', cat: 'mercearia', done: false },
    { id: uid(), name: 'Iogurte natural', qty: '4', cat: 'laticinios', done: false }
  );
  d.notes.push(
    { id: uid(), kind: 'ideia', title: 'Rotina da manhã', body: 'Acordar 6h\nÁgua + alongamento\n30 min de leitura', tags: ['rotina'], pinned: true, updated: Date.now() },
    { id: uid(), kind: 'nota', title: 'Bem-vinda ao Attom', body: 'Seus dados ficam salvos neste aparelho. Para ter tudo também no celular ou no PC, ative a sincronização na nuvem em Ajustes.', tags: [], pinned: false, updated: Date.now() }
  );
  d.projects.push({ id: uid(), name: 'Preparação UEMG', desc: 'Plano de estudos até a prova.', color: '#4D6FA8', status: 'andamento', due: '', tasks: [
    { id: uid(), t: 'Montar cronograma semanal', done: true }, { id: uid(), t: 'Resolver 2 provas anteriores', done: false }
  ], notes: '' });
  d.goals.push(
    { id: uid(), title: 'Ler 24 livros', area: 'Leitura', target: 24, current: 0, unit: 'livros', due: '2027-12-31', milestones: [], notes: '' },
    { id: uid(), title: 'Passar no vestibular UEMG', area: 'Estudos', target: 0, current: 0, unit: '', due: '2027-12-31', milestones: [
      { id: uid(), t: 'Fechar todo o conteúdo de Matemática', done: false }, { id: uid(), t: 'Fazer 10 simulados', done: false }
    ], notes: '' }
  );
  return d;
}

/* ============ Dates ============ */
function pad(n) { return String(n).padStart(2, '0'); }
function fmtNum(n) { return Number(n || 0).toLocaleString('pt-BR'); }
function fmtL(ml, unit = true) { return (Number(ml || 0) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + (unit ? ' L' : ''); }
function toISO(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function todayISO() { return toISO(new Date()); }
function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
function diffDays(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }
function toMin(hhmm) { if (!hhmm) return null; const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; }
function fromMin(m) { m = ((m % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
const DOW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DOW1 = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function fmtDate(iso, opts = {}) {
  const d = parseISO(iso);
  if (opts.short) return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
  return `${DOW[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}
function relDay(iso) {
  const n = diffDays(todayISO(), iso);
  if (n === 0) return 'Hoje'; if (n === 1) return 'Amanhã'; if (n === -1) return 'Ontem';
  return fmtDate(iso, { short: true });
}

/* Expand recurring events into a given date */
function occursOn(ev, iso) {
  if (ev.date === iso) return true;
  if (!ev.repeat || ev.repeat === 'none') return false;
  if (iso < ev.date) return false;
  if (ev.until && iso > ev.until) return false;
  const d = parseISO(iso), s = parseISO(ev.date);
  switch (ev.repeat) {
    case 'daily': return true;
    case 'weekdays': return d.getDay() >= 1 && d.getDay() <= 5;
    case 'weekly': return d.getDay() === s.getDay();
    case 'monthly': return d.getDate() === s.getDate();
    default: return false;
  }
}
function isDone(ev, iso) { return ev.repeat && ev.repeat !== 'none' ? (ev.doneDates || []).includes(iso) : !!ev.done; }
function eventsOn(iso) {
  return Store.data.events.filter(e => occursOn(e, iso))
    .sort((a, b) => (toMin(a.start) ?? 9999) - (toMin(b.start) ?? 9999));
}
function toggleDone(ev, iso) {
  if (ev.repeat && ev.repeat !== 'none') {
    ev.doneDates = ev.doneDates || [];
    const i = ev.doneDates.indexOf(iso);
    i >= 0 ? ev.doneDates.splice(i, 1) : ev.doneDates.push(iso);
  } else ev.done = !ev.done;
}

/* ============ Media in IndexedDB (GIFs, covers) ============ */
const Media = {
  db: null,
  cache: new Map(),
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('attom-media', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async put(blob) {
    const db = await this.open();
    const id = 'idb:' + uid();
    await new Promise((res, rej) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(blob, id);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    return id;
  },
  async url(ref) {
    if (!ref) return '';
    if (!ref.startsWith('idb:')) return ref;
    if (this.cache.has(ref)) return this.cache.get(ref);
    const db = await this.open();
    const blob = await new Promise(res => {
      const g = db.transaction('files').objectStore('files').get(ref);
      g.onsuccess = () => res(g.result); g.onerror = () => res(null);
    });
    const u = blob ? URL.createObjectURL(blob) : '';
    this.cache.set(ref, u);
    return u;
  },
  async setKey(key, val) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(val, key);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  },
  async getKey(key) {
    const db = await this.open();
    return new Promise(res => {
      const g = db.transaction('files').objectStore('files').get(key);
      g.onsuccess = () => res(g.result); g.onerror = () => res(null);
    });
  },
  /* fill every <img data-media="ref"> inside root */
  hydrate(root = document) {
    root.querySelectorAll('img[data-media]').forEach(img => {
      const hit = this.cache.get(img.dataset.media);   // already loaded: set it now, before the first paint
      if (hit) { img.src = hit; return; }
      this.url(img.dataset.media).then(u => { if (u) img.src = u; else img.remove(); });
    });
  }
};
